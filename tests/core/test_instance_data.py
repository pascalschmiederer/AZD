"""Deleting the data of one removed instance: database rows, state file entries, core.

Removing an instance only detaches it (its history and state stay, also over a reload
in HA); the deletion is a separate request for an instance that is no longer
configured. The database tests write every table with data of two instances, delete
one and compare all rows before and after; a schema check makes sure a future table
with an instance, device or event column is not forgotten.
"""

from __future__ import annotations

import asyncio
import json
import sqlite3
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.config import CONFIG_SCHEMA_VERSION, CoreConfig, InstanceConfig, parse_config
from azd_core.instance_data import InstanceInUseError, owners
from azd_core.model import (
    AddressAssignment,
    Certainty,
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Unit,
)
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage, StorageError
from azd_core.storage.database import Database
from azd_core.storage.instance_db import INSTANCE_COLUMNS, INSTANCE_DELETES
from azd_core.zerostack.history import ZsBucket
from azd_testing import ManualClock

GONE = "00000000-0000-4000-8000-0000000000a1"
STAYS = "00000000-0000-4000-8000-0000000000a2"
HOUR = 3_600_000
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
#: Late enough that every interval and ZeroStack hour of the data is closed.
LATER = T0 + 2 * 24 * HOUR


def _obs(key: DeviceKey, kind: ObservationKind, at: int, value: Any, unit: Unit) -> Observation:
    return Observation(key, kind, at, value, unit, Provenance.COORDINATOR, "test", Quality.GOOD)


def _rows_of(instance_id: str, ieee: str, n: int = 3) -> dict[str, Any]:
    """One device of the instance with values for every table."""
    key = DeviceKey(instance_id, ieee)
    observations = []
    for i in range(n):
        at = T0 + i * 60_000
        observations += [
            _obs(key, ObservationKind.LINK_QUALITY, at, 100 + i, Unit.LQI),
            replace(
                _obs(key, ObservationKind.ROUND_TRIP_TIME, at, 40 + i, Unit.MILLISECONDS),
                way=("self", 1) if i % 2 else ("nwk:0x1234", 2),
            ),
            _obs(key, ObservationKind.LAST_HOP, at, "self", Unit.RAW),
        ]
    event = DiagnosticEvent(
        instance_id=instance_id,
        type=EventType.ADDRESS_CHANGED,
        at=T0,
        certainty=Certainty.OBSERVED,
        summary="test",
        devices=(ieee,),
    )
    snapshot = DeviceSnapshot(key, "Lamp", (AddressAssignment(0x1234, T0),))
    zerostack = [
        ZsBucket(instance_id, ieee, T0, {"n": 2, "sent": 2, "rssi_min": -70}),
        ZsBucket(instance_id, None, T0, {"dup_overflow": 1}, instance_level=True),
    ]
    return {
        "observations": observations,
        "events": [event],
        "devices": [snapshot],
        "zerostack": zerostack,
    }


def _fill(db: Database) -> None:
    for instance_id in (GONE, STAYS):
        rows = _rows_of(instance_id, "0x00124b0000000001")
        db.write(rows["observations"], rows["events"], rows["devices"], LATER, rows["zerostack"])


def _instance_tables(db: sqlite3.Connection) -> dict[str, set[str]]:
    """Tables with a column that ties a row to an instance, with those columns."""
    out: dict[str, set[str]] = {}
    for (table,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'"):
        columns = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
        if columns & INSTANCE_COLUMNS:
            out[table] = columns & INSTANCE_COLUMNS
    return out


def _snapshot(db: sqlite3.Connection, tables: dict[str, set[str]]) -> dict[str, list[Any]]:
    return {t: sorted(map(repr, db.execute(f"SELECT * FROM {t}"))) for t in tables}


def _owned(db: sqlite3.Connection, table: str, columns: set[str], instance_id: str) -> int:
    """Rows of ``table`` that belong to the instance."""
    where = []
    if "instance_id" in columns:
        where.append("instance_id = :i")
    if "device_id" in columns:
        where.append("device_id IN (SELECT id FROM devices WHERE instance_id = :i)")
    if "event_id" in columns:
        where.append("event_id IN (SELECT id FROM events WHERE instance_id = :i)")
    sql = f"SELECT count(*) FROM {table} WHERE {' OR '.join(where)}"
    return int(db.execute(sql, {"i": instance_id}).fetchone()[0])


def test_every_table_with_instance_data_is_deleted(tmp_path: Path) -> None:
    """A new table with an instance, device or event column must join the deletion."""
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        tables = _instance_tables(db._conn())
        assert set(tables) == {table for table, _sql in INSTANCE_DELETES}
        assert "meta" not in tables
        assert "labels" not in tables
    finally:
        db.close()


def test_only_the_rows_of_the_instance_go(tmp_path: Path) -> None:
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        _fill(db)
        conn = db._conn()
        tables = _instance_tables(conn)
        for table, columns in tables.items():
            # Every table really holds data of both instances, or the test proves nothing.
            assert _owned(conn, table, columns, GONE) > 0, table
            assert _owned(conn, table, columns, STAYS) > 0, table
        stays_before = {t: _owned(conn, t, c, STAYS) for t, c in tables.items()}
        counted = db.count_instance(GONE)
        assert counted == {"devices": 1, "events": 1, "observations": 9}

        devices_before = conn.execute("SELECT * FROM devices WHERE instance_id = ?", (STAYS,))
        devices_stay = devices_before.fetchall()
        before = _snapshot(conn, tables)
        deleted = db.delete_instance(GONE)
        assert deleted["observations"] == 9
        assert deleted["devices"] == 1
        assert deleted["events"] == 1
        for table, columns in tables.items():
            assert _owned(conn, table, columns, GONE) == 0, table
            assert _owned(conn, table, columns, STAYS) == stays_before[table], table
        after = _snapshot(conn, tables)
        for table in tables:
            # Nothing else changed: the remaining rows are a subset of the former ones.
            assert set(after[table]) <= set(before[table]), table
            removed = len(before[table]) - len(after[table])
            assert removed == deleted[table], table
        assert conn.execute("SELECT * FROM devices").fetchall() == devices_stay
        assert db.count_instance(GONE) == {"devices": 0, "events": 0, "observations": 0}
        info = db.info()
        assert info["rows"]["devices"] == 1
        assert info["rows"]["observations"] == 9
        # Writing the instance again starts a new device, without old rows.
        _fill(db)
        assert db.count_instance(GONE)["devices"] == 1
    finally:
        db.close()


def test_open_intervals_of_the_instance_are_not_written_again(tmp_path: Path) -> None:
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        for instance_id in (GONE, STAYS):
            rows = _rows_of(instance_id, "0x00124b0000000001")
            db.write(rows["observations"], [], rows["devices"], T0 + 120_000)
        assert db.open_rollups()["entries"] > 0
        db.delete_instance(GONE)
        db.write_open_rollups()
        conn = db._conn()
        assert _owned(conn, "rollups", {"device_id"}, GONE) == 0
        assert _owned(conn, "rollups", {"device_id"}, STAYS) > 0
        orphans = conn.execute(
            "SELECT count(*) FROM rollups WHERE device_id NOT IN (SELECT id FROM devices)"
        ).fetchone()[0]
        assert orphans == 0
    finally:
        db.close()


def test_failed_deletion_changes_nothing(tmp_path: Path) -> None:
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        _fill(db)
        conn = db._conn()
        tables = _instance_tables(conn)
        before = _snapshot(conn, tables)
        conn.execute(
            "CREATE TRIGGER refuse BEFORE DELETE ON devices BEGIN SELECT RAISE(ABORT, 'no'); END"
        )
        with pytest.raises(sqlite3.IntegrityError):
            db.delete_instance(GONE)
        assert _snapshot(conn, tables) == before
        conn.execute("DROP TRIGGER refuse")
        assert db.count_instance(GONE)["devices"] == 1
    finally:
        db.close()


def test_storage_drops_the_buffer_and_refuses_during_a_backup(tmp_path: Path) -> None:
    clock = ManualClock(LATER)
    storage = SqliteStorage(tmp_path / "azd.db", clock)

    async def main() -> None:
        await storage.open()
        try:
            for instance_id in (GONE, STAYS):
                rows = _rows_of(instance_id, "0x00124b0000000001")
                await storage.append_observations(rows["observations"])
                await storage.append_events(rows["events"])
                await storage.save_devices(rows["devices"])
                storage.append_zerostack(rows["zerostack"])
            await storage.pause()
            with pytest.raises(StorageError):
                await storage.delete_instance(GONE)
            await storage.resume()
            # Buffered again after the backup pause wrote the first batch.
            more = _rows_of(GONE, "0x00124b0000000002")
            await storage.append_observations(more["observations"])
            await storage.save_devices(more["devices"])
            deleted = await storage.delete_instance(GONE)
            assert deleted["devices"] == 1
            await storage.flush()
            assert await storage.count_instance(GONE) == {
                "devices": 0,
                "events": 0,
                "observations": 0,
            }
            assert (await storage.count_instance(STAYS))["devices"] == 1
        finally:
            await storage.close()

    asyncio.run(main())
    conn = sqlite3.connect(tmp_path / "azd.db")
    try:
        assert _owned(conn, "observations", {"device_id"}, GONE) == 0
        assert conn.execute("SELECT count(*) FROM devices").fetchone()[0] == 1
    finally:
        conn.close()


def test_memory_storage_deletes_one_instance() -> None:
    async def main() -> None:
        storage = MemoryStorage()
        for instance_id in (GONE, STAYS):
            rows = _rows_of(instance_id, "0x00124b0000000001")
            await storage.append_observations(rows["observations"])
            await storage.append_events(rows["events"])
            await storage.save_devices(rows["devices"])
            storage.append_zerostack(rows["zerostack"])
        counts = {"devices": 1, "events": 1, "observations": 9}
        assert await storage.count_instance(GONE) == counts
        deleted = await storage.delete_instance(GONE)
        assert deleted["zerostack"] == 2
        assert await storage.count_instance(GONE) == dict.fromkeys(counts, 0)
        assert await storage.count_instance(STAYS) == counts

    asyncio.run(main())


# -- the core and its services ------------------------------------------------------------


def _config(*instance_ids: str) -> CoreConfig:
    return parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [
                {"id": i, "name": f"Z{n}", "base_topic": f"z2m_{n}"}
                for n, i in enumerate(instance_ids)
            ],
        }
    )


def _core(path: Path, clock: ManualClock) -> Core:
    config = _config(GONE, STAYS)
    services = CoreServices(
        clock=clock,
        storage=SqliteStorage(path, clock),
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, config, services)


def _seed_services(core: Core, instance_id: str) -> None:
    """Entries of the instance in every service with a state file."""
    from azd_core.diagnosis.rules import Level  # noqa: PLC0415
    from azd_core.diagnosis.state import Track  # noqa: PLC0415
    from azd_core.operations.model import Task  # noqa: PLC0415
    from azd_core.routing.state import DeviceRouting  # noqa: PLC0415

    ieee = "0x00124b0000000001"
    core.routing.state.devices[(instance_id, ieee)] = DeviceRouting(
        route={"relays": [], "at": T0, "first_seen": T0, "records": 1, "complete": True}
    )
    core.routing.state.dirty = True
    core.network_map.state.of(instance_id)
    core.network_map.state.dirty = True
    core.diagnosis.state_file.kept[instance_id] = (T0, {ieee: Track(Level.WARNING)})
    core.infrastructure.monitor.state(instance_id)
    core.zerostack._stored(instance_id)["telemetry"] = True
    task = Task.from_dict(
        {
            "id": f"task-{instance_id[-2:]}",
            "type": "device_read",
            "impact": "read",
            "instance_id": instance_id,
            "state": "succeeded",
            "created_at": T0,
        }
    )
    core.operations._history.append(task)
    core.energy_scan.store.scans.append(
        {"id": f"scan-{instance_id[-2:]}", "instance_id": instance_id, "at": T0, "values": {}}
    )
    core.energy_scan.store.last_interruption[instance_id] = 1000
    core.recording.state.exported.append(instance_id)
    core.outages.observe(instance_id, ieee, ("online", T0))
    core.active_tests.background._last_check[(instance_id, ieee)] = T0
    core.firmware.tracker.instances[instance_id] = {
        "current": {"type": "zStack3x0", "revision": "1", "release": None},
        "since": T0,
        "changes": [],
    }


def _state_files(path: Path) -> dict[str, Any]:
    out = {}
    for item in sorted(path.parent.glob("azd-*.json")):
        out[item.name] = json.loads(item.read_text(encoding="utf-8"))
    return out


def _mentions(data: Any, instance_id: str) -> bool:
    return instance_id in json.dumps(data)


def test_core_deletes_rows_and_entries_of_a_removed_instance(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(LATER)

    async def main() -> None:
        core = _core(path, clock)
        await core.start()
        try:
            for instance_id in (GONE, STAYS):
                rows = _rows_of(instance_id, "0x00124b0000000001")
                await core.services.storage.append_observations(rows["observations"])
                await core.services.storage.append_events(rows["events"])
                await core.services.storage.save_devices(rows["devices"])
                _seed_services(core, instance_id)
            await core.services.storage.flush()

            with pytest.raises(InstanceInUseError):
                await core.delete_instance_data(GONE)
            # Removing the instance (also a reload in HA) keeps everything.
            await core.remove_instance(GONE, persist=False)
            await core.routing.state.save()
            await core.network_map.state.save()
            assert core.routing.count_instance(GONE) == 1
            assert core.network_map.count_instance(GONE) == 1
            assert core.firmware.count_instance(GONE) == 1

            data = await core.instance_data(GONE)
            assert data.rows["devices"] == 1
            assert data.rows["events"] >= 1
            assert set(data.entries) == set(owners(core))
            names_with_entries = {n for n, c in data.entries.items() if c}
            assert names_with_entries == set(owners(core))

            await core.storage_ready()
            await core.services.storage.pause()
            with pytest.raises(StorageError):
                await core.delete_instance_data(GONE)
            await core.services.storage.resume()

            result = await core.delete_instance_data(GONE)
            assert result.failed == []
            assert result.rows["devices"] == 1
            assert result.entries == data.entries
            after = await core.instance_data(GONE)
            assert after.empty, after
            stays = await core.instance_data(STAYS)
            assert stays.rows["devices"] == 1
            assert {n for n, c in stays.entries.items() if c} >= {"routing", "firmware"}
            assert core.identities.devices(GONE) == []
            assert core.energy_scan.store.last_interruption == {STAYS: 1000}
        finally:
            await core.stop()

    asyncio.run(main())
    files = _state_files(path)
    assert files, "the services wrote their state files"
    for name, data in files.items():
        assert not _mentions(data, GONE), name
    for name in ("azd-routing.json", "azd-firmware.json", "azd-zerostack.json"):
        assert _mentions(files[name], STAYS), name


def test_reload_keeps_routing_map_firmware_and_diagnosis(make_core: Any) -> None:
    """Every reload of an HA entry removes and adds its instance: nothing is lost."""
    from azd_core.diagnosis.rules import Level  # noqa: PLC0415
    from azd_core.diagnosis.state import Track  # noqa: PLC0415

    async def main() -> None:
        core = make_core(config=_config(GONE))
        await core.start()
        try:
            _seed_services(core, GONE)
            core.diagnosis._tracks[(GONE, "0x00124b0000000002")] = Track(Level.CRITICAL)
            core.diagnosis._restored.add(GONE)
            instance = core.config.instance(GONE)
            assert instance is not None
            await core.remove_instance(GONE, persist=False)
            await core.add_instance(InstanceConfig(GONE, "Z0", "z2m_0"), persist=False)
            assert core.routing.count_instance(GONE) == 1
            assert core.network_map.count_instance(GONE) == 1
            assert core.firmware.count_instance(GONE) == 1
            kept = core.diagnosis.state_file.kept[GONE][1]
            assert kept["0x00124b0000000002"].confirmed is Level.CRITICAL
        finally:
            await core.stop()

    asyncio.run(main())


def test_recording_of_only_the_deleted_instance_is_released(make_core: Any) -> None:
    async def main() -> None:
        core = make_core(config=_config(STAYS))
        recording = core.recording
        recording.state.state = "stopped"
        recording.state.started_at, recording.state.stopped_at = T0, T0 + HOUR
        recording.state.keep_until = T0 + 2 * HOUR
        recording.state.devices = [[GONE, "0x00124b0000000001"]]
        assert await recording.remove_instance(GONE) == 1
        assert recording.state.state == "idle"
        assert recording.state.last is not None
        assert recording.state.last["outcome"] == "discarded"
        # Mixed: only the pairs of the deleted instance go.
        recording.state.state = "stopped"
        recording.state.started_at, recording.state.stopped_at = T0, T0 + HOUR
        recording.state.keep_until = T0 + 2 * HOUR
        recording.state.devices = [[GONE, "0x00124b0000000001"], [STAYS, "0x00124b0000000001"]]
        assert await recording.remove_instance(GONE) == 1
        assert recording.state.devices == [[STAYS, "0x00124b0000000001"]]
        assert recording.state.state == "stopped"
        assert await recording.remove_instance(GONE) == 0

    asyncio.run(main())


def test_another_base_topic_starts_routing_map_and_firmware_empty(tmp_path: Path) -> None:
    """Same instance id, other base topic (reconfigured entry): another network."""
    path = tmp_path / "azd.db"
    clock = ManualClock(LATER)

    def counts(core: Core) -> tuple[int, int, int]:
        return (
            core.routing.count_instance(GONE),
            core.network_map.count_instance(GONE),
            core.firmware.count_instance(GONE),
        )

    async def main() -> None:
        core = _core(path, clock)
        await core.start()
        _seed_services(core, GONE)
        await core.firmware._save()  # seeded directly; a detected version is saved
        same = core.config.instance(GONE)
        assert same is not None
        await core.remove_instance(GONE, persist=False)
        await core.add_instance(same, persist=False)  # reload: kept
        assert counts(core) == (1, 1, 1)
        await core.stop()
        # After a restart the base topic is known from the routing file.
        core = _core(path, clock)
        await core.start()
        assert counts(core) == (1, 1, 1)
        await core.remove_instance(GONE, persist=False)
        await core.add_instance(InstanceConfig(GONE, "Z0", "other_topic"), persist=False)
        assert counts(core) == (0, 0, 0)
        await core.stop()

    asyncio.run(main())
