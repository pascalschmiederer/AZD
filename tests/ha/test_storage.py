"""History database in Home Assistant: location, background open, Repairs, backup, restart."""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import sqlite3
from datetime import timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import async_fire_mqtt_message, async_fire_time_changed

from custom_components.azd import backup
from custom_components.azd.azd_core.storage import SqliteStorage
from custom_components.azd.const import DOMAIN
from custom_components.azd.hub import HUB_KEY, AzdHub, async_stop_hub

from .conftest import batch, make_entry, now_ms

FRAME = {"type": "frame_rx", "nwk": 0x1A2B, "ieee": "0x00124b0000000001", "lqi": 200}


def _db(hass: HomeAssistant) -> Path:
    return Path(hass.config.path("azd", "azd.db"))


def _hub(hass: HomeAssistant) -> AzdHub:
    return hass.data[HUB_KEY]


async def _setup(hass: HomeAssistant, entry: Any = None) -> Any:
    entry = entry or make_entry()
    if hass.config_entries.async_get_entry(entry.entry_id) is None:
        entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await _hub(hass).core.storage_ready()
    await hass.async_block_till_done()
    return entry


async def _ingest_one(hass: HomeAssistant, seq: int = 0) -> None:
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/azd/events", batch(seq, {**FRAME, "t": now_ms()})
    )
    for _ in range(5):
        await hass.async_block_till_done()
        await asyncio.sleep(0)


async def _command(hass: HomeAssistant, client: Any, command: str, **params: Any) -> Any:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    return message["result"]


def _sqlite(hass: HomeAssistant) -> SqliteStorage:
    storage = _hub(hass).core.services.storage
    assert isinstance(storage, SqliteStorage)
    return storage


def _write(path: Path, data: bytes) -> None:
    path.write_bytes(data)


def _wal_size(path: Path) -> int:
    wal = Path(f"{path}-wal")
    return wal.stat().st_size if wal.exists() else 0


def _rows(path: Path) -> int:
    with sqlite3.connect(path) as db:
        return int(db.execute("SELECT count(*) FROM observations").fetchone()[0])


def _rollup_resolutions(path: Path) -> set[int]:
    """Resolutions with at least one written 5-minute or hourly row."""
    with sqlite3.connect(path) as db:
        return {r for (r,) in db.execute("SELECT DISTINCT resolution FROM rollups")}


async def test_database_lives_in_config_and_survives_a_restart(
    hass: HomeAssistant, mqtt: Any
) -> None:
    entry = await _setup(hass)
    status = _hub(hass).core.status()["storage"]
    assert status["backend"] == "sqlite"
    assert status["path"] == "azd.db"  # readable by every user: no folders
    assert status["ready"] is True
    await _ingest_one(hass)
    # Reload: the shared core keeps running; unloading writes the buffer.
    assert _rollup_resolutions(_db(hass)) == set()  # the running intervals are in memory
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert _rows(_db(hass)) >= 1
    # Unloading also writes the open 5-minute and hourly intervals.
    assert _rollup_resolutions(_db(hass)) == {300_000, 3_600_000}
    await _setup(hass, entry)
    # Restart of the integration's core (as when Home Assistant restarts).
    await async_stop_hub(hass)
    assert _hub_missing(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    core = _hub(hass).core
    await core.storage_ready()
    devices = core.identities.devices(entry.runtime_data)
    assert [d.ieee for d in devices] == ["0x00124b0000000001"]
    stats = core.status()["storage"]
    assert stats["rows"]["observations"] >= 1


def _hub_missing(hass: HomeAssistant) -> bool:
    return HUB_KEY not in hass.data


async def test_setup_does_not_wait_for_the_database(hass: HomeAssistant, mqtt: Any) -> None:
    release = asyncio.Event()
    real_open = SqliteStorage.open

    async def slow_open(self: SqliteStorage) -> Any:
        await release.wait()
        return await real_open(self)

    with patch.object(SqliteStorage, "open", slow_open):
        entry = make_entry()
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)
        assert entry.state is ConfigEntryState.LOADED
        core = _hub(hass).core
        assert core.status()["storage"]["ready"] is False
        # Messages arriving meanwhile wait in the transport queue.
        async_fire_mqtt_message(
            hass, "zigbee2mqtt/bridge/azd/events", batch(0, {**FRAME, "t": now_ms()})
        )
        await asyncio.sleep(0.05)
        assert core.identities.devices(entry.runtime_data) == []
        response = await core.api.handle(
            _request("stats/query", instance_id=entry.runtime_data), _reader()
        )
        assert response.error is not None
        assert response.error.code.value == "unavailable"
        assert "not ready" in response.error.message
        release.set()
        await core.storage_ready()
        for _ in range(5):
            await asyncio.sleep(0.01)
            await hass.async_block_till_done()
    assert core.status()["storage"]["ready"] is True
    assert len(core.identities.devices(entry.runtime_data)) == 1


def _request(command: str, **params: Any) -> Any:
    from custom_components.azd.azd_core.api import ApiRequest

    return ApiRequest("1", command, params)


def _reader() -> Any:
    from custom_components.azd.azd_core.ports import Permission, Principal

    return Principal("test", "test", frozenset({Permission.READ}))


async def test_newer_database_keeps_live_data_and_raises_a_repair(
    hass: HomeAssistant, mqtt: Any
) -> None:
    path = _db(hass)
    path.parent.mkdir(parents=True)
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA user_version = 99")
    before = path.read_bytes()
    entry = await _setup(hass)
    assert entry.state is ConfigEntryState.LOADED
    core = _hub(hass).core
    assert core.storage_failure is not None
    assert core.status()["storage"]["backend"] == "memory"
    await _ingest_one(hass)
    assert len(core.identities.devices(entry.runtime_data)) == 1  # live data keeps working
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "storage_unavailable")
    assert issue is not None
    assert issue.translation_key == "storage_too_new"
    assert issue.translation_placeholders is not None
    assert issue.translation_placeholders["path"] == str(path)
    assert path.read_bytes() == before  # never overwritten


async def test_unusable_folder_raises_a_repair(hass: HomeAssistant, mqtt: Any) -> None:
    _write(Path(hass.config.path("azd")), b"not a folder")
    await _setup(hass)
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "storage_unavailable")
    assert issue is not None
    assert issue.translation_key == "storage_unavailable"
    assert issue.severity is ir.IssueSeverity.ERROR


async def test_damaged_file_is_set_aside_and_reported_once(hass: HomeAssistant, mqtt: Any) -> None:
    path = _db(hass)
    path.parent.mkdir(parents=True)
    path.write_bytes(b"garbage" * 1000)
    await _setup(hass)
    issues = [
        i
        for (domain, issue_id), i in ir.async_get(hass).issues.items()
        if domain == DOMAIN and issue_id.startswith("storage_set_aside_")
    ]
    assert len(issues) == 1
    placeholders = issues[0].translation_placeholders or {}
    assert placeholders["file"].startswith("azd.db.corrupt-")
    assert (path.parent / placeholders["file"]).read_bytes() == b"garbage" * 1000
    assert issues[0].is_persistent is True
    assert ir.async_get(hass).async_get_issue(DOMAIN, "storage_unavailable") is None


async def test_backup_pauses_writing_and_resumes(hass: HomeAssistant, mqtt: Any) -> None:
    await _setup(hass)
    storage = _sqlite(hass)
    await _ingest_one(hass)
    await backup.async_pre_backup(hass)
    assert storage.paused is True
    # The backup copy holds the running 5-minute and hourly intervals.
    assert _rollup_resolutions(_db(hass)) == {300_000, 3_600_000}
    digest = hashlib.sha256(_db(hass).read_bytes()).hexdigest()
    await _ingest_one(hass, 1)
    await storage.flush()
    assert hashlib.sha256(_db(hass).read_bytes()).hexdigest() == digest
    await backup.async_post_backup(hass)
    assert storage.paused is False


async def test_backup_pause_ends_by_itself(
    hass: HomeAssistant, mqtt: Any, caplog: pytest.LogCaptureFixture
) -> None:
    await _setup(hass)
    storage = _sqlite(hass)
    await backup.async_pre_backup(hass)
    assert storage.paused is True
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=29))
    await hass.async_block_till_done()
    assert storage.paused is True
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=31))
    await hass.async_block_till_done()
    assert storage.paused is False
    assert "may be inconsistent" in caplog.text


async def test_cancelled_backup_start_resumes(hass: HomeAssistant, mqtt: Any) -> None:
    await _setup(hass)
    storage = _sqlite(hass)
    entered = asyncio.Event()

    async def stuck() -> None:
        entered.set()
        await asyncio.Event().wait()

    real_call = storage._call

    async def blocking_call(fn: Any, *args: Any) -> Any:
        if fn == storage._db.checkpoint:
            await stuck()
        return await real_call(fn, *args)

    with patch.object(storage, "_call", blocking_call):
        task = asyncio.create_task(backup.async_pre_backup(hass))
        await entered.wait()
        assert storage.paused is True
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
    assert storage.paused is False


async def test_backup_platform_is_registered(hass: HomeAssistant, mqtt: Any) -> None:
    from homeassistant.components.backup.const import DATA_MANAGER

    await _setup(hass)
    assert await async_setup_component(hass, "backup", {})
    await hass.async_block_till_done()
    manager = hass.data[DATA_MANAGER]
    assert DOMAIN in manager.platforms
    storage = _sqlite(hass)
    await manager.async_pre_backup_actions()
    assert storage.paused is True
    await manager.async_post_backup_actions()
    assert storage.paused is False


async def test_storage_settings_are_kept(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_storage: dict[str, Any]
) -> None:
    entry = await _setup(hass)
    client = await hass_ws_client(hass)
    current = await _command(hass, client, "storage/settings")
    assert current["result"]["settings"]["raw_retention_hours"] == 48
    changed = await _command(
        hass, client, "storage/settings/update", raw_retention_hours=24, max_size_mb=512
    )
    assert changed["ok"] is True, changed
    assert hass_storage["azd.settings"]["data"]["storage"]["raw_retention_hours"] == 24
    status = _hub(hass).core.status()["storage"]
    assert status["settings"]["raw_retention_hours"] == 24
    assert status["max_size_bytes"] == 512 * 1024 * 1024
    bad = await _command(hass, client, "storage/settings/update", raw_retention_hours=0)
    assert bad["error"]["code"] == "invalid_request"
    # Instances belong to the integrations page; the core API has no command for them.
    added = await _command(hass, client, "instance/add", name="x", base_topic="x")
    assert added["error"]["code"] == "unknown_command"
    # A restart of the core reads the stored settings again.
    await async_stop_hub(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert _hub(hass).core.config.storage.raw_retention_hours == 24


async def test_read_only_user_cannot_change_storage_settings(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    denied = await _command(hass, client, "storage/settings/update", raw_retention_hours=24)
    assert denied["error"]["code"] == "forbidden"
    allowed = await _command(hass, client, "storage/settings")
    assert allowed["ok"] is True


async def test_stopping_home_assistant_closes_the_database(hass: HomeAssistant, mqtt: Any) -> None:
    from homeassistant.const import EVENT_HOMEASSISTANT_STOP

    await _setup(hass)
    storage = _sqlite(hass)
    await _ingest_one(hass)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)
    await hass.async_block_till_done()
    assert storage.state.value == "closed"
    assert _rows(_db(hass)) >= 1
    assert _wal_size(_db(hass)) == 0


@pytest.mark.parametrize(("stored", "expected"), [(5, 120), (60, 120), (30, 30)])
async def test_old_default_write_interval_is_upgraded(
    hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any], stored: int, expected: int
) -> None:
    # 5 s and 60 s were defaults stored for every installation; other values were chosen.
    hass_storage["azd.settings"] = {
        "version": 1,
        "minor_version": 1,
        "key": "azd.settings",
        "data": {"storage": {"flush_interval_s": stored, "raw_retention_hours": 24}},
    }
    await _setup(hass)
    settings = _sqlite(hass).stats()["settings"]
    assert (settings["flush_interval_s"], settings["raw_retention_hours"]) == (expected, 24)


async def test_buffer_is_written_after_the_backup_and_on_stop(
    hass: HomeAssistant, mqtt: Any
) -> None:
    # Default interval 120 s: neither the end of a backup nor a stop waits for it.
    from homeassistant.const import EVENT_HOMEASSISTANT_STOP

    await _setup(hass)
    storage = _sqlite(hass)
    assert storage.stats()["settings"]["flush_interval_s"] == 120
    await backup.async_pre_backup(hass)
    await _ingest_one(hass)
    assert _rows(_db(hass)) == 0
    await backup.async_post_backup(hass)
    for _ in range(50):  # resume wakes the writer at once
        await asyncio.sleep(0.02)
        if _rows(_db(hass)) == 1:
            break
    assert _rows(_db(hass)) == 1
    await backup.async_pre_backup(hass)
    await _ingest_one(hass, 1)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)  # stop while a backup pause is set
    await hass.async_block_till_done()
    assert storage.state.value == "closed"
    assert _rows(_db(hass)) == 2
