"""SQLite history storage: schema, integrity, buffering, rollups, retention and queries."""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import json
import sqlite3
import stat
import threading
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.memory import MemoryStorage
from azd_core.config import StorageSettings
from azd_core.model import (
    AddressAssignment,
    Certainty,
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
    EventQuery,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.storage import DB_SCHEMA_VERSION, SqliteStorage, StorageError, StorageState
from azd_core.storage.aggregate import Aggregate
from azd_core.storage.database import WAL_AUTOCHECKPOINT_PAGES, Database
from azd_core.storage.schema import migrate
from azd_testing import ManualClock

from .conftest import INSTANCE_ID

OTHER = "00000000-0000-4000-8000-000000000002"
DEVICE = DeviceKey(INSTANCE_ID, "0x00124b0000000001")
ROUTER = DeviceKey(INSTANCE_ID, "0x00124b0000000009")
HOUR = 3_600_000
DAY = 24 * HOUR
#: An hour boundary, so that 5-minute and hourly buckets start here.
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR


def _lqi(at: int, value: int | None, key: DeviceKey = DEVICE) -> Observation:
    reason = None if value is not None else "no frame trailer"
    return Observation(
        key,
        ObservationKind.LINK_QUALITY,
        at,
        value,
        Unit.LQI,
        Provenance.COORDINATOR,
        "coordinator_frame_lqi",
        Quality.GOOD,
        reason,
    )


def _hop(at: int, label: str, quality: Quality = Quality.GOOD) -> Observation:
    return Observation(
        DEVICE,
        ObservationKind.LAST_HOP,
        at,
        label,
        Unit.RAW,
        Provenance.COORDINATOR,
        "mac_source",
        quality,
    )


def _event(at: int, kind: EventType = EventType.ADDRESS_CHANGED, **extra: Any) -> DiagnosticEvent:
    data: dict[str, Any] = {
        "instance_id": INSTANCE_ID,
        "type": kind,
        "at": at,
        "certainty": Certainty.OBSERVED,
        "summary": "test",
        **extra,
    }
    return DiagnosticEvent(**data)


def _run[T](storage: SqliteStorage, work: Callable[[SqliteStorage], Awaitable[T]]) -> T:
    """Open, run ``work`` and close in one event loop."""

    async def main() -> T:
        await storage.open()
        try:
            return await work(storage)
        finally:
            await storage.close()

    return asyncio.run(main())


def _storage(path: Path, clock: ManualClock | None = None, **settings: int) -> SqliteStorage:
    return SqliteStorage(path, clock or ManualClock(T0 + HOUR), StorageSettings(**settings))


# -- files, schema, integrity ---------------------------------------------------------


def test_creates_directory_and_private_file(tmp_path: Path) -> None:
    path = tmp_path / "data" / "azd" / "azd.db"
    storage = _storage(path)

    async def work(s: SqliteStorage) -> None:
        await s.append_observations([_lqi(T0, 200)])
        await s.flush()

    _run(storage, work)
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    with sqlite3.connect(path) as db:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert db.execute("PRAGMA user_version").fetchone()[0] == DB_SCHEMA_VERSION


def test_storage_connection_uses_a_long_wal(tmp_path: Path) -> None:
    # Fewer checkpoints write hot pages less often (load test, docs/ARCHITEKTUR.md).
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        value = db._conn().execute("PRAGMA wal_autocheckpoint").fetchone()[0]
        assert value == WAL_AUTOCHECKPOINT_PAGES > 1000
    finally:
        db.close()


def test_aggregates_get_their_own_counts_only_when_they_count() -> None:
    # Numeric aggregates share one read-only empty mapping (fewer objects to collect).
    first, second = Aggregate(), Aggregate()
    assert first.values is second.values
    assert not first.values
    first.add("self", Quality.GOOD.value)
    first.add(12.0, Quality.GOOD.value, histogram=True)
    second.add(3, Quality.GOOD.value)
    assert dict(first.values) == {"self": 1}
    assert sum(first.hist.values()) == 1
    assert not second.values
    assert not second.hist
    copy = first.copy()
    copy.count_value("self")
    assert dict(first.values) == {"self": 1}
    assert dict(copy.values) == {"self": 2}
    assert Aggregate().copy().values is Aggregate().values


def test_vacuum_keeps_a_reserve_of_free_pages(tmp_path: Path) -> None:
    # Free pages up to the reserve stay for the next writes; only the excess goes back.
    db = Database(tmp_path / "azd.db")
    db.open(T0)
    try:
        conn = db._conn()
        page = int(conn.execute("PRAGMA page_size").fetchone()[0])
        conn.execute("CREATE TABLE filler (data BLOB)")
        conn.executemany("INSERT INTO filler VALUES (?)", [(bytes(page),)] * 300)
        conn.execute("DELETE FROM filler")
        free = int(conn.execute("PRAGMA freelist_count").fetchone()[0])
        assert free >= 300
        db.vacuum_step(10_000, keep_bytes=100 * page)
        assert int(conn.execute("PRAGMA freelist_count").fetchone()[0]) == 100
        db.vacuum_step(10_000, keep_bytes=200 * page)  # below the reserve: nothing moves
        assert int(conn.execute("PRAGMA freelist_count").fetchone()[0]) == 100
        db.vacuum_step(30, keep_bytes=0)  # at most ``pages`` per step
        assert int(conn.execute("PRAGMA freelist_count").fetchone()[0]) == 70
    finally:
        db.close()


def test_migration_lifts_older_database_with_content(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    db = sqlite3.connect(path, autocommit=True)
    assert migrate(db, target=1) == [1]
    db.execute(
        "INSERT INTO events (id, instance_id, type, at, certainty, summary, devices, details) "
        "VALUES ('e1', ?, 'address_changed', ?, 'observed', 'old', ?, '{}')",
        (INSTANCE_ID, T0, json.dumps([DEVICE.ieee])),
    )
    db.execute("INSERT INTO labels (id, text) VALUES (1, 'last_hop'), (2, 'raw'), (3, 'self')")
    db.execute(
        "INSERT INTO devices (id, instance_id, ieee) VALUES (7, ?, ?)", (INSTANCE_ID, DEVICE.ieee)
    )
    for resolution in (300_000, 3_600_000):
        db.execute(
            "INSERT INTO rollups (resolution, device_id, kind_id, bucket, unit_id, count, "
            "missing, degraded, numeric, total, low, high) VALUES (?, 7, 1, ?, 2, 3, 0, 0, 0, "
            "0.0, NULL, NULL)",
            (resolution, T0),
        )
        db.execute(
            "INSERT INTO rollup_values (resolution, device_id, kind_id, bucket, value_id, count) "
            "VALUES (?, 7, 1, ?, 3, 3)",
            (resolution, T0),
        )
    db.close()
    storage = _storage(path)

    async def work(s: SqliteStorage) -> tuple[Any, dict[str, Any]]:
        page = await s.list_events(EventQuery(ieee=DEVICE.ieee))
        query = StatsQuery(INSTANCE_ID, T0, T0 + HOUR, resolution=Resolution.FIVE_MINUTES)
        return page, await s.query_stats(query)

    page, stats = _run(storage, work)
    assert [e.id for e in page.events] == ["e1"]
    assert storage.migrated_to == [2, 3, 4, 5, 6, 7, 8]
    (series,) = stats["series"]
    assert series["summary"]["count"] == 3
    assert series["summary"]["values"] == {"self": 3}
    with sqlite3.connect(path) as check:
        assert check.execute("PRAGMA user_version").fetchone()[0] == DB_SCHEMA_VERSION
        assert check.execute("SELECT count(*) FROM rollups").fetchone()[0] == 2


def test_migration_to_the_slice_index_keeps_the_raw_values(tmp_path: Path) -> None:
    # version 5 replaces the raw index of a version 4 file (beta); raw values
    # written before stay readable and the old index is gone.
    path = tmp_path / "azd.db"
    db = sqlite3.connect(path, autocommit=True)
    assert migrate(db, target=4) == [1, 2, 3, 4]
    labels = ["link_quality", "lqi", "coordinator", "coordinator_frame_lqi", "good"]
    db.executemany("INSERT INTO labels (id, text) VALUES (?, ?)", enumerate(labels, 1))
    db.execute(
        "INSERT INTO devices (id, instance_id, ieee) VALUES (3, ?, ?)", (INSTANCE_ID, DEVICE.ieee)
    )
    times = [T0 + i * 50_000 for i in range(10)]
    db.executemany(
        "INSERT INTO observations (device_id, kind_id, at, num, unit_id, provenance_id, "
        "method_id, quality_id) VALUES (3, 1, ?, ?, 2, 3, 4, 5)",
        [(at, 100 + i) for i, at in enumerate(times)],
    )
    db.close()
    storage = _storage(path)

    async def work(s: SqliteStorage) -> dict[str, Any]:
        query = StatsQuery(INSTANCE_ID, T0, T0 + HOUR, ieee=DEVICE.ieee, resolution=Resolution.RAW)
        return await s.query_stats(query)

    stats = _run(storage, work)
    assert storage.migrated_to == [5, 6, 7, 8]
    (series,) = stats["series"]
    assert [(p["at"], p["value"]) for p in series["points"]] == [
        (at, 100 + i) for i, at in enumerate(times)
    ]
    with sqlite3.connect(path) as check:
        names = {r[0] for r in check.execute("SELECT name FROM sqlite_master WHERE type='index'")}
        assert check.execute("PRAGMA user_version").fetchone()[0] == DB_SCHEMA_VERSION == 8
    assert {"observations_slice", "observations_at"} <= names
    assert "observations_series" not in names


def test_newer_database_is_refused_and_left_unchanged(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE future (x)")
        db.execute("PRAGMA user_version = 99")
    before = hashlib.sha256(path.read_bytes()).hexdigest()
    storage = _storage(path)
    with pytest.raises(StorageError, match="newer than this AZD supports"):
        asyncio.run(storage.open())
    assert storage.state is StorageState.FAILED
    asyncio.run(storage.close())
    assert hashlib.sha256(path.read_bytes()).hexdigest() == before
    assert not list(tmp_path.glob("*.corrupt-*"))


def test_garbage_file_is_set_aside_not_deleted(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    garbage = b"this is not a database" * 500
    path.write_bytes(garbage)
    Path(f"{path}-wal").write_bytes(b"wal of the damaged file")
    storage = _storage(path)

    async def work(s: SqliteStorage) -> dict[str, Any]:
        await s.append_observations([_lqi(T0, 200)])
        await s.flush()
        return s.stats()

    status = _run(storage, work)
    aside = tmp_path / str(status["set_aside"])  # status carries the file name only
    assert aside.read_bytes() == garbage
    assert aside.name.startswith("azd.db.corrupt-")
    assert Path(f"{aside}-wal").read_bytes() == b"wal of the damaged file"
    assert status["set_aside_reason"]
    assert status["rows"]["observations"] == 1


def test_damaged_pages_are_detected_on_open(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"

    async def fill(s: SqliteStorage) -> None:
        await s.append_observations([_lqi(T0 + i, 100 + i % 50) for i in range(20_000)])
        await s.flush()

    _run(_storage(path), fill)
    data = bytearray(path.read_bytes())
    page = 4096
    for offset in range(3 * page, min(len(data), 40 * page), page):
        data[offset + 8 : offset + 400] = b"\xa5" * 392  # damage page contents, keep header
    path.write_bytes(bytes(data))
    storage = _storage(path)
    status = _run(storage, lambda s: asyncio.sleep(0, s.stats()))
    assert status["set_aside"] is not None
    assert (tmp_path / status["set_aside"]).read_bytes() == bytes(data)
    assert status["rows"]["observations"] == 0


# -- buffering ------------------------------------------------------------------------


def _storage_threads() -> list[threading.Thread]:
    return [t for t in threading.enumerate() if t.name.startswith("azd-storage")]


def test_no_worker_thread_outlives_close(tmp_path: Path) -> None:
    """close() returns only after the worker thread has ended, also when it comes during
    a running open (a thread left behind made the HA test teardown fail now and then)."""

    before = set(_storage_threads())

    def left() -> list[threading.Thread]:
        return [t for t in _storage_threads() if t not in before]

    async def main() -> None:
        storage = _storage(tmp_path / "azd.db")
        await storage.open()
        await storage.close()
        assert left() == []
        # Closed while the open still runs in the worker thread.
        storage = _storage(tmp_path / "azd.db")
        opening = asyncio.create_task(storage.open())
        await asyncio.sleep(0)
        await storage.close()
        assert storage.state is StorageState.CLOSED
        assert left() == []
        with contextlib.suppress(StorageError):
            await opening

    asyncio.run(main())


def test_close_writes_the_buffer_and_restart_restores_devices(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    snapshot = DeviceSnapshot(
        DEVICE, "Kitchen", (AddressAssignment(0x1A2B, T0, T0 + 10), AddressAssignment(7, T0 + 10))
    )

    async def write(s: SqliteStorage) -> None:
        await s.append_observations([_lqi(T0, 200)])
        await s.append_events([_event(T0, devices=(DEVICE.ieee,))])
        await s.save_devices([snapshot])

    _run(_storage(path), write)  # no explicit flush: close() writes the buffer

    async def read() -> tuple[Any, ...]:
        storage = _storage(path)
        devices = await storage.open()
        try:
            return devices, storage.stats()["rows"], await storage.recent_events(None, 10)
        finally:
            await storage.close()

    devices, rows, events = asyncio.run(read())
    assert devices == [snapshot]
    assert rows["observations"] == 1
    assert [e.type for e in events] == [EventType.ADDRESS_CHANGED]


def test_overflow_is_counted_and_reported_as_data_gap(tmp_path: Path) -> None:
    storage = _storage(tmp_path / "azd.db", buffer_limit=1_000)

    async def work(s: SqliteStorage) -> tuple[dict[str, Any], list[DiagnosticEvent], Any]:
        await s.append_observations([_lqi(T0 + i, 100) for i in range(1_500)])
        published: list[DiagnosticEvent] = []
        task = asyncio.create_task(s.run(published.append))
        await asyncio.sleep(0.3)  # buffer is over half full: flushed without waiting
        task.cancel()
        result = await s.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + HOUR))
        return s.stats(), published, result

    status, published, result = _run(storage, work)
    assert status["dropped_observations"] == 500
    assert status["rows"]["observations"] == 1_000
    assert status["buffered_observations"] == 0
    (gap,) = published
    assert gap.type is EventType.DATA_GAP
    assert gap.details["dropped_observations"] == 500
    assert gap.details["from"] == T0 + 1_000
    assert gap.details["to"] == T0 + 1_499
    assert result["complete"] is False
    assert result["gaps"][0]["reason"] == "storage_buffer"


def test_interval_flush_and_pause_for_backups(tmp_path: Path) -> None:
    """The background loop writes by interval, never while paused, and again after resume.

    Deterministic: instead of fixed sleeps the test waits for events (a written row,
    loop rounds counted through ``flush``), each bounded by a generous timeout.
    """
    storage = _storage(tmp_path / "azd.db", flush_interval_s=1)
    rounds = 0

    async def until(condition: Callable[[], bool], what: str) -> None:
        loop = asyncio.get_running_loop()
        end = loop.time() + 30.0
        while not condition():
            assert loop.time() < end, f"timed out waiting for {what}"
            await asyncio.sleep(0.01)

    def rows(s: SqliteStorage) -> int:
        return int(s.stats()["rows"]["observations"])

    async def work(s: SqliteStorage) -> list[int]:
        nonlocal rounds
        real_flush = s.flush

        async def counting_flush() -> None:
            nonlocal rounds
            await real_flush()
            rounds += 1

        s.flush = counting_flush  # type: ignore[method-assign]
        task = asyncio.create_task(s.run(lambda _e: None))
        seen = []
        await s.append_observations([_lqi(T0, 1)])
        await until(lambda: rows(s) == 1, "the interval write")
        seen.append(rows(s))
        await s.pause()
        await s.append_observations([_lqi(T0 + 1, 2)])
        # Two complete loop rounds after the pause: at least one full write interval.
        start = rounds
        await until(lambda: rounds >= start + 2, "two loop rounds while paused")
        seen.append(rows(s))
        await s.resume()
        await until(lambda: rows(s) == 2, "the write after resume")
        seen.append(rows(s))
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        return seen

    assert _run(storage, work) == [1, 1, 2]


def test_writes_survive_a_hard_kill(tmp_path: Path) -> None:
    """A SIGKILL loses at most the buffer; committed batches stay and the file is consistent."""
    import os  # noqa: PLC0415
    import signal  # noqa: PLC0415
    import subprocess  # noqa: PLC0415
    import sys  # noqa: PLC0415

    path = tmp_path / "azd.db"
    script = f"""
import asyncio, sys
from azd_core.storage import SqliteStorage
from azd_core.model import DeviceKey, Observation, ObservationKind, Provenance, Unit
sys.path.insert(0, {str(Path(__file__).resolve().parents[1])!r})  # azd_testing
from azd_testing import ManualClock
key = DeviceKey({INSTANCE_ID!r}, {DEVICE.ieee!r})
async def main():
    s = SqliteStorage(sys.argv[1], ManualClock({T0}))
    await s.open()
    batch = 0
    while True:
        await s.append_observations([
            Observation(key, ObservationKind.LINK_QUALITY, {T0} + batch * 1000 + i, i,
                        Unit.LQI, Provenance.COORDINATOR, "m") for i in range(1000)])
        await s.flush()
        batch += 1
        print(batch, flush=True)
asyncio.run(main())
"""
    proc = subprocess.Popen(
        [sys.executable, "-c", script, str(path)], stdout=subprocess.PIPE, text=True
    )
    assert proc.stdout is not None
    committed = 0
    for line in proc.stdout:
        committed = int(line)
        if committed >= 20:
            break
    os.kill(proc.pid, signal.SIGKILL)
    proc.wait()
    with sqlite3.connect(path) as db:
        assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        rows = db.execute("SELECT count(*) FROM observations").fetchone()[0]
    # Every printed batch is committed; a batch is all or nothing.
    assert rows >= committed * 1000
    assert rows % 1000 == 0
    storage = _storage(path)
    status = _run(storage, lambda s: asyncio.sleep(0, s.stats()))
    assert status["set_aside"] is None
    assert status["rows"]["observations"] == rows


# -- rollups, retention, size limit ----------------------------------------------------


def test_rollups_respect_bucket_boundaries(tmp_path: Path) -> None:
    observations = [
        _lqi(T0 - 1, 10),  # last millisecond of the previous hour
        _lqi(T0, 20),  # first millisecond of the hour and of the first 5-minute bucket
        _lqi(T0 + 299_999, 40),
        _lqi(T0 + 300_000, 60),  # next 5-minute bucket
        _lqi(T0 + 300_001, None),  # missing value: counted, never a zero
        _hop(T0 + 1, "self"),
        _hop(T0 + 2, "0x00124b0000000009", Quality.LIMITED),
        _hop(T0 + 3, "self"),
    ]

    async def work(s: SqliteStorage) -> tuple[dict[str, Any], dict[str, Any]]:
        await s.append_observations(observations[:4])
        await s.flush()
        await s.append_observations(observations[4:])  # second flush adds to the same rows
        five = await s.query_stats(
            StatsQuery(INSTANCE_ID, T0 - HOUR, T0 + HOUR, resolution=Resolution.FIVE_MINUTES)
        )
        hour = await s.query_stats(
            StatsQuery(INSTANCE_ID, T0 - HOUR, T0 + HOUR, resolution=Resolution.HOUR)
        )
        return five, hour

    five, hour = _run(_storage(tmp_path / "azd.db"), work)
    lqi = next(s for s in five["series"] if s["kind"] == "link_quality")
    buckets = {b["start"]: b for b in lqi["buckets"]}
    assert set(buckets) == {T0 - 300_000, T0, T0 + 300_000}
    assert buckets[T0]["count"] == 2
    assert (buckets[T0]["min"], buckets[T0]["max"], buckets[T0]["mean"]) == (20, 40, 30)
    assert buckets[T0 + 300_000]["count"] == 2
    assert buckets[T0 + 300_000]["missing"] == 1
    assert buckets[T0 + 300_000]["mean"] == 60
    hops = next(s for s in five["series"] if s["kind"] == "last_hop")
    assert hops["summary"]["values"] == {"0x00124b0000000009": 1, "self": 2}
    assert hops["summary"]["degraded"] == 1
    assert hops["summary"]["mean"] is None
    hourly = next(s for s in hour["series"] if s["kind"] == "link_quality")
    assert [(b["start"], b["count"]) for b in hourly["buckets"]] == [(T0 - HOUR, 1), (T0, 4)]
    assert hourly["summary"] == lqi["summary"]


def test_retention_deletes_by_age_and_query_falls_back(tmp_path: Path) -> None:
    clock = ManualClock(T0)
    storage = _storage(tmp_path / "azd.db", clock)

    async def work(s: SqliteStorage) -> dict[str, Any]:
        await s.append_observations([_lqi(T0 + i * HOUR, 100) for i in range(24)])
        await s.append_events([_event(T0), _event(T0 + 50 * DAY)])
        await s.flush()
        clock.advance(3 * DAY)
        await s.maintain()
        result: dict[str, Any] = {"after_3d": dict(s.stats()["rows"])}
        result["query_1h"] = await s.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + HOUR, ieee=DEVICE.ieee)
        )
        clock.advance(12 * DAY)  # day 15: 5-minute values expire
        await s.maintain()
        result["after_15d"] = dict(s.stats()["rows"])
        clock.advance(80 * DAY)  # day 95: hourly values and the first event expire
        await s.maintain()
        result["after_95d"] = dict(s.stats()["rows"])
        result["events"] = await s.recent_events(None, 10)
        result["purged"] = s.stats()["purged_before"]
        return result

    result = _run(storage, work)
    assert result["after_3d"]["observations"] == 0
    assert result["after_3d"]["rollups_5m"] == 24
    query = result["query_1h"]
    assert query["resolution"] == "5m"  # raw would fit the span but is gone; 5 min covers it
    assert query["complete"] is True
    assert query["series"][0]["summary"]["count"] == 1
    assert result["after_15d"]["rollups_5m"] == 0
    assert result["after_15d"]["rollups_1h"] == 24
    assert result["after_95d"]["rollups_1h"] == 0
    assert [e.at for e in result["events"]] == [T0 + 50 * DAY]
    assert result["purged"]["raw"] == T0 + 3 * DAY - 48 * HOUR


def test_query_reports_deleted_range_as_gap(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def work(s: SqliteStorage) -> dict[str, Any]:
        await s.append_observations([_lqi(T0 + i * HOUR, 100) for i in range(24)])
        await s.flush()
        clock.advance(100 * DAY)
        await s.maintain()
        return await s.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + DAY))

    result = _run(_storage(tmp_path / "azd.db", clock), work)
    assert result["resolution"] == "1h"
    assert result["complete"] is False
    assert result["gaps"][0]["reason"] == "retention"
    assert result["series"] == []


def test_size_limit_deletes_oldest_raw_first(tmp_path: Path) -> None:
    # 4 MB is below the configurable minimum; StorageSettings itself is not validated.
    # One retention step (DELETE_CHUNK rows) must stay well below the limit.
    limit = 4 * 1024 * 1024
    rows = 200_000
    # All raw values (5.5 h from T0) are older than the protected last 6 hours.
    clock = ManualClock(T0 + 12 * HOUR)
    storage = _storage(tmp_path / "azd.db", clock, max_size_mb=4)

    async def work(s: SqliteStorage) -> tuple[dict[str, Any], dict[str, Any], int]:
        for start in range(0, rows, 40_000):  # below the buffer limit
            await s.append_observations(
                [_lqi(T0 + i * 100, i % 200) for i in range(start, start + 40_000)]
            )
            await s.flush()
        before = dict(s.stats())
        await s.maintain()
        oldest = await s.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + 60_000, ieee=DEVICE.ieee, resolution=Resolution.RAW)
        )
        return before, s.stats(), len(oldest["series"])

    before, after, oldest_series = _run(storage, work)
    assert before["used_bytes"] > limit
    assert after["used_bytes"] <= limit
    assert 0 < after["rows"]["observations"] < rows
    assert after["rows"]["rollups_5m"] == before["rows"]["rollups_5m"]
    assert after["purged_before"]["raw"] > T0
    assert oldest_series == 0  # the oldest raw values went first
    # Free pages were returned to the file system (checked after the final checkpoint).
    assert (tmp_path / "azd.db").stat().st_size <= 1.2 * limit
    # The retention actually reached is reported where the limit cut below the setting.
    effective = after["effective_retention"]
    assert before["effective_retention"]["raw_hours"] is None
    assert 6 < effective["raw_hours"] < 12
    assert effective["rollup_5m_days"] is None
    assert effective["rollup_1h_days"] is None
    assert effective["event_days"] is None


def test_size_limit_protects_six_hours_of_raw_data(tmp_path: Path) -> None:
    """Order of ``SHRINK_ORDER``: rollups go before the last 6 hours of raw values."""
    now = T0 + 10 * DAY
    samples = {
        "old": now - 9 * DAY,  # all kinds beyond their protected span
        "mid": now - 3 * DAY,  # hourly value within the protected 7 days
        "recent": now - HOUR,  # raw value within the protected 6 hours
    }
    path = tmp_path / "azd.db"
    storage = _storage(path, ManualClock(now))

    def remaining() -> set[str]:
        with sqlite3.connect(path) as db:
            raw = {at for (at,) in db.execute("SELECT at FROM observations")}
            buckets = set(db.execute("SELECT resolution, bucket FROM rollups"))
        names = {f"raw_{n}" for n, at in samples.items() if at in raw}
        for name, at in samples.items():
            for label, size in (("5m", 300_000), ("1h", HOUR)):
                if (size, at - at % size) in buckets:
                    names.add(f"{label}_{name}")
        return names

    async def work(s: SqliteStorage) -> list[set[str]]:
        await s.append_observations([_lqi(at, 100) for at in samples.values()])
        await s.flush()
        # The hour of "recent" is still open (in memory); write it like a backup would.
        await s._call(s._db.write_open_rollups)
        gone: list[set[str]] = []
        before = remaining()
        assert len(before) == 9
        # Limit 0: every step deletes the next slice until nothing is left.
        while await s._call(s._db.shrink_step, 0, 5_000, now):
            after = remaining()
            gone.append(before - after)
            before = after
        assert before == set()
        return gone

    assert _run(storage, work) == [
        {"raw_old", "raw_mid"},
        {"5m_old"},
        {"5m_mid"},
        {"1h_old"},
        {"5m_recent"},
        {"1h_mid"},
        {"1h_recent"},
        {"raw_recent"},
    ]


# -- queries (identical for SQLite and memory) ----------------------------------------


def _backends(tmp_path: Path) -> list[Any]:
    return [MemoryStorage(), _storage(tmp_path / "azd.db")]


async def _with(storage: Any, work: Callable[[Any], Awaitable[Any]]) -> Any:
    await storage.open()
    try:
        return await work(storage)
    finally:
        await storage.close()


def test_event_filters_and_stable_cursor(tmp_path: Path) -> None:
    events = [
        _event(T0 + (i // 3) * 1000, devices=(DEVICE.ieee,) if i % 2 else (ROUTER.ieee,))
        for i in range(25)
    ]
    events.append(_event(T0, EventType.DATA_GAP))
    events.append(_event(T0 + 5, instance_id=OTHER))

    async def work(s: Any) -> dict[str, Any]:
        await s.append_events(events)
        pages, cursor = [], None
        while True:
            page = await s.list_events(EventQuery(instance_id=INSTANCE_ID, limit=4, cursor=cursor))
            pages.append([e.id for e in page.events])
            if len(pages) == 2:  # a newer event arriving meanwhile must not shift pages
                await s.append_events([_event(T0 + 99_000)])
            cursor = page.next_cursor
            if cursor is None:
                break
        return {
            "pages": pages,
            "device": await s.list_events(EventQuery(ieee=DEVICE.ieee, limit=100)),
            "gaps": await s.list_events(EventQuery(types=(EventType.DATA_GAP,))),
            "window": await s.list_events(EventQuery(start=T0 + 2000, end=T0 + 4000)),
            "recent": await s.recent_events(OTHER, 5),
        }

    results = [asyncio.run(_with(s, work)) for s in _backends(tmp_path)]
    for result in results:
        flat = [i for page in result["pages"] for i in page]
        assert len(flat) == len(set(flat)) == 26
        assert all(len(p) == 4 for p in result["pages"][:-1])
        ordered = sorted(events[:26], key=lambda e: (e.at, e.id), reverse=True)
        assert flat == [e.id for e in ordered]
        assert len(result["device"].events) == 12
        assert [e.type for e in result["gaps"].events] == [EventType.DATA_GAP]
        assert {e.at for e in result["window"].events} == {T0 + 2000, T0 + 3000}
        assert [e.instance_id for e in result["recent"]] == [OTHER]
    assert results[0]["pages"] == results[1]["pages"]


def test_memory_and_sqlite_give_identical_statistics(tmp_path: Path) -> None:
    observations = [_lqi(T0 + i * 7_000, (i * 37) % 255 or None) for i in range(1_200)]
    observations += [
        _hop(T0 + i * 60_000, "self" if i % 3 else "0x00124b0000000009") for i in range(90)
    ]
    observations.append(_lqi(T0 + 5, 99, ROUTER))
    queries = [
        StatsQuery(INSTANCE_ID, T0, T0 + HOUR, ieee=DEVICE.ieee),
        StatsQuery(INSTANCE_ID, T0 + 1234, T0 + 2 * HOUR + 17),
        StatsQuery(INSTANCE_ID, T0, T0 + 3 * DAY, kind=ObservationKind.LAST_HOP),
        StatsQuery(INSTANCE_ID, T0, T0 + HOUR, ieee=DEVICE.ieee, resolution=Resolution.RAW),
    ]

    async def work(s: Any) -> list[dict[str, Any]]:
        await s.append_observations(observations)
        return [await s.query_stats(q) for q in queries]

    memory, sqlite = (asyncio.run(_with(s, work)) for s in _backends(tmp_path))
    assert [r["resolution"] for r in sqlite] == ["raw", "5m", "1h", "raw"]
    assert memory == sqlite
    assert sqlite[1]["start"] == T0
    assert sqlite[1]["end"] == T0 + 2 * HOUR + 300_000
    lqi = sqlite[0]["series"][1]
    assert lqi["kind"] == "link_quality"
    assert lqi["summary"]["missing"] == sum(1 for o in observations[:515] if o.value is None)


def test_raw_query_needs_one_device_and_is_capped(tmp_path: Path) -> None:
    from azd_core.model import ModelError  # noqa: PLC0415

    storage = _storage(tmp_path / "azd.db")

    async def work(s: SqliteStorage) -> dict[str, Any]:
        with pytest.raises(ModelError, match="one device"):
            await s.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + HOUR, resolution=Resolution.RAW))
        await s.append_observations([_lqi(T0 + i * 100, 1) for i in range(12_000)])
        return await s.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + HOUR, ieee=DEVICE.ieee))

    result = _run(storage, work)
    assert result["truncated"] is True
    assert len(result["series"][0]["points"]) == 10_000
    assert result["series"][0]["summary"]["count"] == 12_000
