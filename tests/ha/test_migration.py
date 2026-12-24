"""Update from older AZD versions in Home Assistant.

Each folder in ``daten_migration/`` holds what a Home Assistant installation of an
older version kept, written by that version's own core (``daten_migration/erzeugen.py``):
history database, settings store, state files. The test puts them into a fresh
configuration folder, starts the current integration and checks that profiles,
settings, history, scans and events are still there and the database was migrated.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sqlite3
import time
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd.azd_core.model import EventQuery, Resolution, StatsQuery
from custom_components.azd.azd_core.storage import SqliteStorage
from custom_components.azd.azd_core.storage.schema import DB_SCHEMA_VERSION
from custom_components.azd.const import DOMAIN
from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry

DATA = Path(__file__).parent / "daten_migration"
VERSIONS = sorted(p.name for p in DATA.iterdir() if (p / "stand.json").is_file())


class _ClockAt:
    """Wall clock moved back to shortly after the old data were written.

    Without it, retention would remove the old history before the test looks at it,
    depending on the day the test runs.
    """

    offset_ms = 0

    def now_ms(self) -> int:
        return time.time_ns() // 1_000_000 - self.offset_ms

    def monotonic_ms(self) -> float:
        return time.monotonic_ns() / 1_000_000


def _install(config_dir: Path, version: str, hass_storage: dict[str, Any]) -> dict[str, Any]:
    """Put the files of ``version`` where its Home Assistant installation had them."""
    source = DATA / version
    meta: dict[str, Any] = json.loads((source / "stand.json").read_text(encoding="utf-8"))
    folder = config_dir / "azd"
    folder.mkdir()
    with sqlite3.connect(folder / "azd.db", autocommit=True) as db:
        db.executescript((source / "azd.sql").read_text(encoding="utf-8"))
    db.close()
    for name in meta["state_files"]:
        shutil.copyfile(source / name, folder / name)
    hass_storage["azd.settings"] = json.loads(
        (source / "azd.settings.json").read_text(encoding="utf-8")
    )
    return meta


def _counts(path: Path) -> dict[str, int]:
    with sqlite3.connect(path) as db:
        tables = ("devices", "observations", "rollups", "rollup_values", "events")
        counts = {t: db.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in tables}
        counts["version"] = db.execute("PRAGMA user_version").fetchone()[0]
    db.close()
    return counts


def _event_ids(path: Path) -> set[str]:
    with sqlite3.connect(path) as db:
        ids = {str(row[0]) for row in db.execute("SELECT id FROM events")}
    db.close()
    return ids


def _check_settings(config: Any, old: dict[str, Any]) -> None:
    """The values chosen in the old version still apply."""
    assert config.storage.raw_retention_hours == old["storage"]["raw_retention_hours"]
    assert config.storage.event_retention_days == 120
    assert config.storage.flush_interval_s == 30
    if "metrics" in old:
        assert config.metrics.min_samples == 7
        assert config.operations.history_limit == 750
    if "diagnostics" in old:
        # Own profile, device assignment, exclusion and instance value.
        inst = config.diagnostics["instances"][INSTANCE_ID]
        assert inst["profiles"]["keller"] == {"name": "Keller", "settings": {"min_lqi": 40}}
        device = inst["devices"]["0xa2d0000000000003"]
        assert device["profile"] == "keller"
        assert device["settings"] == {"excluded_warnings": ["far"]}
        assert inst["settings"] == {"max_hops": 6}


async def _check_history(storage: SqliteStorage, meta: dict[str, Any], events: set[str]) -> None:
    """Every old event and the stored 5-minute intervals are found again."""
    page = await storage.list_events(EventQuery(instance_id=INSTANCE_ID, limit=500))
    found = {e.id for e in page.events}
    assert events <= found  # the new start may add events of its own
    assert "ev-migration-0001" in found
    query = StatsQuery(
        INSTANCE_ID,
        meta["time_ms"] - 4 * 3_600_000,
        meta["time_ms"],
        resolution=Resolution.FIVE_MINUTES,
        summary_only=True,
    )
    stats = await storage.query_stats(query)
    assert sum(s["summary"]["count"] for s in stats["series"]) > 0


async def _check_scans(core: Any, meta: dict[str, Any]) -> None:
    """Stored energy scan and network map (versions that had them)."""
    if "azd-energy-scan.json" in meta["state_files"]:
        scans = core.energy_scan.store.of(INSTANCE_ID)
        assert [s["id"] for s in scans] == ["s-migration-0001"]
        assert scans[0]["name"] == "Vor dem Umbau"
    if "azd-networkmap.json" in meta["state_files"]:
        await core.network_map.load()
        state = core.network_map.state.of(INSTANCE_ID)
        assert state.positions["0xa2d0000000000003"] == [120.5, -40.0, True]
        assert "0xa2d0000000000001" in state.tables


@pytest.mark.parametrize("version", VERSIONS)
async def test_update_keeps_the_data_of_an_older_version(
    hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any], version: str
) -> None:
    config_dir = Path(hass.config.config_dir)
    meta = _install(config_dir, version, hass_storage)
    db_path = config_dir / "azd" / "azd.db"
    before = _counts(db_path)
    old_events = _event_ids(db_path)
    assert len(old_events) == before["events"]
    old_settings = hass_storage["azd.settings"]["data"]
    clock = _ClockAt()
    clock.offset_ms = time.time_ns() // 1_000_000 - meta["time_ms"] - 600_000
    assert meta["entry"]["instance_id"] == INSTANCE_ID
    entry = make_entry(meta["entry"]["base_topic"], meta["entry"]["instance_id"])
    entry.add_to_hass(hass)
    with patch("custom_components.azd.hub.SystemClock", lambda: clock):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        core = hass.data[HUB_KEY].core
        await core.storage_ready()
        await hass.async_block_till_done()
        storage = core.services.storage
        assert isinstance(storage, SqliteStorage)
        assert core.storage_failure is None
        assert storage.set_aside is None
        # Database: migrated step by step to the current schema.
        expected_steps = list(range(before["version"] + 1, DB_SCHEMA_VERSION + 1))
        assert storage.migrated_to == expected_steps
        _check_settings(core.config, old_settings)
        await _check_history(storage, meta, old_events)
        assert len(core.identities.devices(entry.runtime_data)) == before["devices"]
        await _check_scans(core, meta)
        # The first save of a changed setting keeps everything else.
        await core.services.config_store.save(
            {**core.config.to_dict(), "metrics": {"min_samples": 9}}
        )
        assert await hass.config_entries.async_unload(entry.entry_id)
        await hass.async_block_till_done()

    after = _counts(db_path)
    assert after["version"] == DB_SCHEMA_VERSION
    for table in ("devices", "rollups", "rollup_values", "events"):
        assert after[table] >= before[table], table
    assert after["observations"] == before["observations"]
    kept = hass_storage["azd.settings"]["data"]
    assert kept["storage"] == old_settings["storage"]
    if "diagnostics" in old_settings:
        assert kept["diagnostics"] == old_settings["diagnostics"]


# -- from the former project ---------------------------------------------------------

FORMER = DATA / "altprojekt" / "z2m.latency"


def _former_installed(hass: HomeAssistant, base_topic: str = "zigbee2mqtt") -> Path:
    """The former integration's store file and config entry, as it left them."""
    path = Path(hass.config.path(".storage", "z2m.latency"))
    path.parent.mkdir(exist_ok=True)
    shutil.copyfile(FORMER, path)
    MockConfigEntry(domain="z2m", title="Zigbee", data={"base_topic": base_topic}).add_to_hass(hass)
    return path


def _write_broken(path: Path) -> None:
    path.parent.mkdir(exist_ok=True)
    path.write_text("{broken", encoding="utf-8")


async def _options_menu(hass: HomeAssistant, entry: Any) -> Any:
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU
    return result


async def test_former_settings_are_taken_over_in_the_options(
    hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any]
) -> None:
    path = _former_installed(hass)
    before = hashlib.sha256(path.read_bytes()).hexdigest()
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    core = hass.data[HUB_KEY].core
    result = await _options_menu(hass, entry)
    assert "former" in result["menu_options"]
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "former"}
    )
    assert result["type"] is FlowResultType.FORM
    placeholders = result["description_placeholders"]
    assert placeholders is not None
    assert (placeholders["settings"], placeholders["profiles"], placeholders["devices"]) == (
        "13",
        "5",
        "4",
    )
    assert placeholders["former_topic"] == "zigbee2mqtt"
    assert "background" in placeholders["skipped"]
    assert INSTANCE_ID not in core.config.diagnostics["instances"]  # preview only
    result = await hass.config_entries.options.async_configure(result["flow_id"], {"confirm": True})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    inst = core.config.diagnostics["instances"][INSTANCE_ID]
    assert inst["profiles"]["keller"]["name"] == "Keller (weit weg)"
    assert inst["devices"]["0x00124b0000a10001"]["profile"] == "thermostat"
    # Saved, so it survives a restart.
    stored = hass_storage["azd.settings"]["data"]["diagnostics"]["instances"][INSTANCE_ID]
    assert stored == inst
    # The former project's file is only read.
    assert hashlib.sha256(path.read_bytes()).hexdigest() == before


async def test_former_import_without_confirmation_changes_nothing(
    hass: HomeAssistant, mqtt: Any
) -> None:
    _former_installed(hass)
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    result = await _options_menu(hass, entry)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "former"}
    )
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"confirm": False}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "former_cancelled"
    assert INSTANCE_ID not in hass.data[HUB_KEY].core.config.diagnostics["instances"]


async def test_former_step_is_offered_only_with_former_settings(
    hass: HomeAssistant, mqtt: Any
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    result = await _options_menu(hass, entry)
    assert "former" not in result["menu_options"]
    # A damaged file is reported, not taken over.
    _write_broken(Path(hass.config.path(".storage", "z2m.latency")))
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "former"}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "former_unreadable"


async def test_setup_proposes_the_former_base_topic(hass: HomeAssistant, mqtt: Any) -> None:
    _former_installed(hass, "heim/zigbee")
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    with patch("custom_components.azd.config_flow.discover_instances", return_value=[]):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"next_step_id": "manual"}
        )
    assert result["data_schema"] is not None
    schema = result["data_schema"].schema
    (key,) = [k for k in schema if str(k) == "base_topic"]
    default = key.default() if callable(key.default) else key.default
    assert default == "heim/zigbee"
