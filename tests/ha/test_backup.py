"""Backup and restore with Home Assistant's own backup.

The backup is made by HA's backup integration while AZD runs and has unwritten data in
its write-ahead log. The test checks what lands in the archive, that the database copy
is complete and consistent on its own, and that AZD starts on the restored files with
history, events and state files.
"""

from __future__ import annotations

import asyncio
import io
import shutil
import sqlite3
import tarfile
from pathlib import Path, PurePath
from typing import Any

from homeassistant.components.backup.const import DATA_MANAGER, EXCLUDE_FROM_BACKUP
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.azd_core.model import EventQuery
from custom_components.azd.azd_core.storage import SqliteStorage
from custom_components.azd.hub import HUB_KEY, async_stop_hub

from .conftest import INSTANCE_ID, batch, make_entry, now_ms


def _db(hass: HomeAssistant) -> Path:
    return Path(hass.config.path("azd", "azd.db"))


def _rows(path: Path) -> tuple[int, int, str]:
    """Observations, events and integrity of a database file, read on its own."""
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as db:
        result = (
            db.execute("SELECT count(*) FROM observations").fetchone()[0],
            db.execute("SELECT count(*) FROM events").fetchone()[0],
            db.execute("PRAGMA integrity_check").fetchone()[0],
        )
    db.close()
    return result


async def _ingest(hass: HomeAssistant, count: int) -> None:
    for seq in range(count):
        frame = {
            "type": "frame_rx",
            "nwk": 0x1A2B + seq,
            "ieee": f"0x00124b000000010{seq}",
            "lqi": 200,
            "t": now_ms(),
        }
        async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/azd/events", batch(seq, frame))
        await hass.async_block_till_done()
    for _ in range(5):
        await hass.async_block_till_done()
        await asyncio.sleep(0)


async def _until_stored(hass: HomeAssistant, batches: int, timeout_s: float = 5.0) -> None:
    """Wait until ``batches`` batches are accepted and no capability check is running.

    ``async_block_till_done`` covers neither: the ingest worker is a background task, and
    the first detection of a capability reads the stored history in the storage's own
    executor before it buffers its event.
    """
    core = hass.data[HUB_KEY].core
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout_s

    def busy() -> bool:
        (instance,) = [i for i in core.status()["instances"] if i["id"] == INSTANCE_ID]
        checking = any(name.startswith("capability:") for name in core.services.tasks.running())
        return bool(instance["ingest"]["batches_accepted"] < batches or checking)

    while busy() and loop.time() < deadline:
        await asyncio.sleep(0.01)
        await hass.async_block_till_done()
    assert not busy()


def _wal_size(path: Path) -> int:
    return Path(f"{path}-wal").stat().st_size


def _archives(folder: Path) -> list[Path]:
    return sorted(folder.glob("*.tar"))


def _same(a: Path, b: Path) -> bool:
    return b.is_file() and a.read_bytes() == b.read_bytes()


def _replace_folder(folder: Path, backup: Path) -> None:
    """Put the folder from the backup in place; the current one is kept aside."""
    folder.rename(folder.with_name("azd-before-restore"))
    shutil.copytree(backup, folder)


def _restore(archive: Path, target: Path) -> list[str]:
    """Unpack the configuration folder of a core backup (like a restore); returns names."""
    with tarfile.open(archive) as outer:
        (member,) = [m for m in outer.getmembers() if m.name.endswith("homeassistant.tar.gz")]
        inner = outer.extractfile(member)
        assert inner is not None
        data = inner.read()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as core:
        names = core.getnames()
        members = [m for m in core.getmembers() if m.name.startswith("data/azd/")]
        core.extractall(target, members=members, filter="data")
    return names


def _excluded(relative: str) -> bool:
    """Whether HA's core backup leaves a path of the configuration folder out."""
    path = PurePath("data", relative)
    return any(path.full_match(f"data/{pattern}") for pattern in EXCLUDE_FROM_BACKUP)


def test_backup_keeps_every_azd_file() -> None:
    # The settings live in .storage/, history and state files in azd/. azd/azd.db-shm is
    # not checked: HA up to 2026.11 leaves out ``*.db-shm`` only directly in the
    # configuration folder, from 2026.12 in every folder. It is SQLite's index of the WAL,
    # rebuilt on open, so the restore test below runs with and without it.
    for kept in (
        ".storage/azd.settings",
        ".storage/core.config_entries",
        "azd/azd.db",
        "azd/azd.db-wal",
        "azd/azd-energy-scan.json",
        "azd/azd-networkmap.json",
        "azd/exports/x.json",
    ):
        assert not _excluded(kept), kept


async def test_backup_while_running_restores_complete_history(
    hass: HomeAssistant, mqtt: Any, tmp_path: Path
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    core = hass.data[HUB_KEY].core
    await core.storage_ready()
    storage = core.services.storage
    assert isinstance(storage, SqliteStorage)
    await _ingest(hass, 3)
    await _until_stored(hass, 3)  # counted below, so nothing may still be on its way
    await storage.flush()
    assert _wal_size(_db(hass)) > 0  # written rows are still only in the WAL
    observations, events, _ = _rows(_db(hass))  # SQLite reads the WAL as well
    assert observations >= 3

    assert await async_setup_component(hass, "backup", {})
    await hass.async_block_till_done()
    manager = hass.data[DATA_MANAGER]
    await manager.async_create_backup(
        agent_ids=["backup.local"],
        include_addons=None,
        include_all_addons=False,
        include_database=False,
        include_folders=None,
        include_homeassistant=True,
        name="azd-test",
        password=None,
    )
    await hass.async_block_till_done()
    assert storage.paused is False  # writing goes on after the backup
    (archive,) = _archives(Path(hass.config.path("backups")))

    restored = tmp_path / "restored"
    names = _restore(archive, restored)
    assert "data/azd/azd.db" in names
    # State files next to the database (here the task journal) are in the backup too.
    state_files = {n for n in names if n.startswith("data/azd/azd-") and n.endswith(".json")}
    assert state_files
    copy = restored / "data" / "azd" / "azd.db"
    # The checkpoint before the backup emptied the WAL, so the copy does not need it.
    wal = copy.with_name("azd.db-wal")
    assert not wal.exists() or wal.stat().st_size == 0
    # The database file alone is complete: the WAL was written into it before the copy.
    lone = tmp_path / "lone.db"
    shutil.copyfile(copy, lone)
    assert _rows(lone) == (observations, events, "ok")

    # Restore: AZD stopped, its folder replaced by the copy from the backup, started.
    await _ingest(hass, 1)  # data after the backup is not in it
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    await async_stop_hub(hass)  # as when Home Assistant stops for the restore
    _replace_folder(_db(hass).parent, restored / "data" / "azd")
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    core = hass.data[HUB_KEY].core
    await core.storage_ready()
    storage = core.services.storage
    assert isinstance(storage, SqliteStorage)
    assert storage.set_aside is None
    assert storage.stats()["rows"]["observations"] == observations
    page = await storage.list_events(EventQuery(instance_id=INSTANCE_ID, limit=500))
    assert len(page.events) >= events
    devices = core.identities.devices(entry.runtime_data)
    assert len(devices) == 3
    for name in state_files:
        assert _same(restored / name, _db(hass).parent / PurePath(name).name), name
