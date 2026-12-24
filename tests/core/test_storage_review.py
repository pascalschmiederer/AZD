"""SQLite storage under adverse conditions: large results, bad data, errors, backups."""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import logging
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.memory import MemoryStorage
from azd_core.config import StorageSettings
from azd_core.model import (
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    IdentityRegistry,
    Observation,
    ObservationKind,
    Provenance,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.storage import SqliteStorage, StorageError, database
from azd_core.storage import sqlite as sqlite_module
from azd_core.storage.aggregate import BUCKET_LIMIT
from azd_core.storage.schema import RAW_SLICE_MS
from azd_testing import ManualClock

from .conftest import INSTANCE_ID

HOUR = 3_600_000
DAY = 24 * HOUR
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
DEVICE = DeviceKey(INSTANCE_ID, "0x00124b0000000001")


def _obs(at: int, value: Any, key: DeviceKey = DEVICE) -> Observation:
    kind = ObservationKind.LAST_HOP if isinstance(value, str) else ObservationKind.LINK_QUALITY
    unit = Unit.RAW if isinstance(value, str) else Unit.LQI
    return Observation(key, kind, at, value, unit, Provenance.COORDINATOR, "m")


def _storage(path: Path, clock: ManualClock | None = None, **settings: int) -> SqliteStorage:
    return SqliteStorage(path, clock or ManualClock(T0 + DAY), StorageSettings(**settings))


def _file_state(path: Path) -> tuple[str, int]:
    with sqlite3.connect(path) as db:
        rows = int(db.execute("SELECT count(*) FROM observations").fetchone()[0])
    return hashlib.sha256(path.read_bytes()).hexdigest(), rows


# -- H1: bounded, paged statistics ------------------------------------------------------


def test_statistics_of_many_devices_come_in_bounded_pages(tmp_path: Path) -> None:
    devices = [DeviceKey(INSTANCE_ID, f"0x00124b{i:010x}") for i in range(300)]
    observations = [_obs(T0 + b * 300_000, b % 200, d) for d in devices for b in range(288)]
    observations += [_obs(T0 + 7, "self", d) for d in devices[:10]]

    async def pages(storage: Any) -> list[dict[str, Any]]:
        await storage.open()
        try:
            await storage.append_observations(observations)
            results, cursor = [], None
            while True:
                query = StatsQuery(INSTANCE_ID, T0, T0 + DAY, cursor=cursor)
                result = await storage.query_stats(query)
                results.append(result)
                cursor = result["next_cursor"]
                if cursor is None:
                    return results
        finally:
            await storage.close()

    sqlite = asyncio.run(pages(_storage(tmp_path / "azd.db", buffer_limit=200_000)))
    memory = asyncio.run(pages(MemoryStorage()))
    assert sqlite == memory
    assert len(sqlite) == 5
    for page in sqlite:
        assert sum(len(s["buckets"]) for s in page["series"]) <= BUCKET_LIMIT
        assert page["resolution"] == "5m"
        assert page["truncated"] is (page["next_cursor"] is not None)
    keys = [(s["ieee"], s["kind"]) for page in sqlite for s in page["series"]]
    assert len(keys) == len(set(keys)) == 310
    assert keys == sorted(keys)
    total = sum(s["summary"]["count"] for page in sqlite for s in page["series"])
    assert total == len(observations)


def test_time_range_uses_the_primary_key(tmp_path: Path) -> None:
    storage = _storage(tmp_path / "azd.db")

    async def work(s: SqliteStorage) -> None:
        await s.open()
        await s.append_observations([_obs(T0, 1), _obs(T0, "self")])
        await s.close()

    asyncio.run(work(storage))
    with sqlite3.connect(tmp_path / "azd.db") as db:

        def plan(sql: str, args: tuple[Any, ...]) -> str:
            rows = db.execute("EXPLAIN QUERY PLAN " + sql, args).fetchall()
            return " | ".join(str(r[3]) for r in rows)

        for sql in (database.ROLLUP_SQL, database.ROLLUP_VALUES_SQL):
            detail = plan(sql, (300_000, 1, 0, 1))
            assert "PRIMARY KEY (resolution=? AND device_id=? AND bucket>? AND bucket<?)" in detail
        for sql in (database.ROLLUP_DELETE_SQL, database.ROLLUP_VALUES_DELETE_SQL):
            detail = plan(sql, (300_000, 1, 0))
            assert "PRIMARY KEY (resolution=? AND device_id=? AND bucket<?)" in detail
        oldest = plan(
            "SELECT min((SELECT min(bucket) FROM rollups r WHERE r.resolution = ? "
            "AND r.device_id = d.id)) FROM devices d",
            (300_000,),
        )
        assert "PRIMARY KEY (resolution=? AND device_id=?)" in oldest
        assert "SCAN r" not in oldest


def test_raw_values_are_read_slice_by_slice(tmp_path: Path) -> None:
    # the raw index is led by the time slice; a device query looks up each slice
    # (device and kind as search keys), never the whole index or the index on ``at``.
    storage = _storage(tmp_path / "azd.db")

    async def work(s: SqliteStorage) -> None:
        await s.open()
        await s.append_observations([_obs(T0, 1)])
        await s.close()

    asyncio.run(work(storage))
    slices = database.raw_slices(T0, T0 + 2 * DAY)
    assert len(slices) == 2 * DAY // RAW_SLICE_MS
    with sqlite3.connect(tmp_path / "azd.db") as db:
        (index_sql,) = db.execute(
            "SELECT sql FROM sqlite_master WHERE name = 'observations_slice'"
        ).fetchone()
        assert f"at / {RAW_SLICE_MS}," in index_sql
        assert db.execute(
            "SELECT count(*) FROM sqlite_master WHERE name = 'observations_series'"
        ).fetchone() == (0,)
        sql = database.RAW_SQL.format(slices=",".join("?" * len(slices)))
        args = (*slices, 1, T0, T0 + 2 * DAY)
        rows = db.execute("EXPLAIN QUERY PLAN " + sql + " AND kind_id = ?", (*args, 1))
        detail = " | ".join(str(r[3]) for r in rows)
        rows = db.execute("EXPLAIN QUERY PLAN " + sql, args)
        detail_all = " | ".join(str(r[3]) for r in rows)
    assert "USING INDEX observations_slice (<expr>=? AND device_id=? AND kind_id=?" in detail
    assert "observations_at" not in detail
    # Without a kind the device is still a search key of every slice.
    assert "USING INDEX observations_slice (<expr>=? AND device_id=?)" in detail_all
    assert "observations_at" not in detail_all


def test_raw_values_across_slice_boundaries(tmp_path: Path) -> None:
    # Values on, just before and just after slice borders; ranges starting and ending
    # inside a slice. SQLite and the in-memory storage must agree on every range.
    width = RAW_SLICE_MS
    base = T0 + 10 * width
    times = [base - 1, base, base + 1, base + width - 1, base + width, base + 3 * width + 7]
    other = DeviceKey(INSTANCE_ID, "0x00124b0000000002")
    observations = [_obs(at, i) for i, at in enumerate(times)]
    # Same slices, another device and another kind: must never leak into the results.
    observations += [_obs(at + 2, f"x{i}") for i, at in enumerate(times)]
    observations += [_obs(at, 100 + i, other) for i, at in enumerate(times)]
    ranges = [
        (base - 1, base + 1),
        (base, base + width),
        (base + 1, base + width + 1),
        (base - width, base + 4 * width),
        (base + 2 * width, base + 3 * width),
    ]

    async def points(storage: Any) -> list[list[tuple[Any, ...]]]:
        await storage.open()
        try:
            await storage.append_observations(observations)
            out: list[list[tuple[Any, ...]]] = []
            for start, end in ranges:
                query = StatsQuery(
                    INSTANCE_ID,
                    start,
                    end,
                    ieee=DEVICE.ieee,
                    kind=ObservationKind.LINK_QUALITY,
                    resolution=Resolution.RAW,
                )
                result = await storage.query_stats(query)
                out.append([(p["at"], p["value"]) for s in result["series"] for p in s["points"]])
                query = StatsQuery(
                    INSTANCE_ID, start, end, ieee=DEVICE.ieee, resolution=Resolution.RAW
                )
                result = await storage.query_stats(query)
                out.append(
                    sorted(
                        (s["kind"], p["at"], p["value"])
                        for s in result["series"]
                        for p in s["points"]
                    )
                )
            return out
        finally:
            await storage.close()

    sqlite = asyncio.run(points(_storage(tmp_path / "azd.db")))
    assert sqlite == asyncio.run(points(MemoryStorage()))
    # Even entries: one kind; odd entries: all kinds of the device.
    assert sqlite[0] == [(base - 1, 0), (base, 1)]
    assert sqlite[2] == [(base, 1), (base + 1, 2), (base + width - 1, 3)]
    assert len(sqlite[6]) == len(times)
    assert len(sqlite[7]) == 2 * len(times)
    assert {kind for kind, _, _ in sqlite[7]} == {"link_quality", "last_hop"}
    assert sqlite[8] == []


def test_hourly_queries_are_limited_to_400_days(tmp_path: Path) -> None:
    from azd_core.model import ModelError  # noqa: PLC0415

    async def work(s: SqliteStorage) -> None:
        await s.open()
        try:
            with pytest.raises(ModelError, match="max 400 days"):
                await s.query_stats(StatsQuery(INSTANCE_ID, T0 - 401 * DAY, T0))
            with pytest.raises(ModelError, match="invalid cursor"):
                await s.query_stats(StatsQuery(INSTANCE_ID, T0 - DAY, T0, cursor="x/y"))
        finally:
            await s.close()

    asyncio.run(work(_storage(tmp_path / "azd.db")))


# -- M1: write errors -------------------------------------------------------------------


def test_write_errors_back_off_and_are_logged_once(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    storage = _storage(tmp_path / "azd.db", buffer_limit=1_000)
    attempts: list[float] = []
    real_write = storage._db.write

    def failing(*args: Any) -> dict[str, Any]:
        attempts.append(time.monotonic())
        raise sqlite3.OperationalError("disk I/O error")

    async def work() -> tuple[dict[str, Any], list[DiagnosticEvent], dict[str, Any]]:
        await storage.open()
        storage._db.write = failing  # type: ignore[method-assign,assignment]
        published: list[DiagnosticEvent] = []
        task = asyncio.create_task(storage.run(published.append))
        loop = asyncio.get_running_loop()
        end = loop.time() + 1.5
        i = 0
        while loop.time() < end:
            await storage.append_observations([_obs(T0 + i, 1)])
            i += 1
            await asyncio.sleep(0.001)
        during = dict(storage.stats())
        storage._db.write = real_write  # type: ignore[method-assign]
        await asyncio.sleep(2.2)  # backoff of 2 s ends, the next flush succeeds
        task.cancel()
        after = dict(storage.stats())
        await storage.close()
        return during, published, after

    with caplog.at_level(logging.DEBUG, logger="azd_core.storage.sqlite"):
        during, published, after = asyncio.run(work())
    assert len(attempts) <= 3  # t = 0 s, after 1 s; never hundreds per second
    assert during["write_errors"] == len(attempts)
    assert during["write_backoff_s"] >= 1
    assert "OperationalError" in during["last_error"]
    tracebacks = [r for r in caplog.records if r.levelno >= logging.ERROR and r.exc_info]
    assert len(tracebacks) == 1
    assert after["write_backoff_s"] is None
    assert after["dropped_observations"] > 0  # buffer limit reached while writing failed
    assert after["rows"]["observations"] + after["dropped_observations"] >= 1_000
    assert [e.type for e in published] == [EventType.DATA_GAP]  # gap of the requeued batch


def test_status_failure_after_commit_writes_nothing_twice(tmp_path: Path) -> None:
    storage = _storage(tmp_path / "azd.db")
    real_info = storage._db.info
    calls = {"n": 0}

    def info_fails_once() -> dict[str, Any]:
        calls["n"] += 1
        if calls["n"] == 1:
            raise sqlite3.OperationalError("disk I/O error in info")
        return real_info()

    async def work() -> dict[str, Any]:
        await storage.open()
        storage._db.info = info_fails_once  # type: ignore[method-assign]
        await storage.append_observations([_obs(T0, 10), _obs(T0 + 1, 30)])
        await storage.flush()
        await storage.flush()
        query = StatsQuery(INSTANCE_ID, T0, T0 + HOUR, resolution=Resolution.FIVE_MINUTES)
        result = await storage.query_stats(query)
        assert storage.write_errors == 0
        await storage.close()
        return result

    result = asyncio.run(work())
    assert result["series"][0]["summary"]["count"] == 2
    with sqlite3.connect(tmp_path / "azd.db") as db:
        assert db.execute("SELECT count(*) FROM observations").fetchone()[0] == 2


# -- M2: values that cannot be stored -----------------------------------------------------


def test_unstorable_values_are_dropped_and_reported(tmp_path: Path) -> None:
    storage = _storage(tmp_path / "azd.db")
    bad_event = DiagnosticEvent(
        INSTANCE_ID,
        EventType.ADDRESS_CHANGED,
        T0,
        Certainty.OBSERVED,
        "x",
        details={"v": float("nan")},
    )

    async def work() -> tuple[dict[str, Any], list[DiagnosticEvent]]:
        await storage.open()
        await storage.append_observations(
            [_obs(T0, float("nan")), _obs(T0, 2**70), _obs(10**16, 5), _obs(T0 + 1, 7)]
        )
        await storage.append_events([bad_event])
        await storage.flush()
        events = await storage.recent_events(None, 10)
        stats = dict(storage.stats())
        await storage.close()
        return stats, events

    stats, events = asyncio.run(work())
    assert stats["rows"]["observations"] == 1
    assert stats["not_storable"] == 4
    assert stats["write_errors"] == 0
    (gap,) = events
    assert gap.type is EventType.DATA_GAP
    assert gap.details["not_storable"] == 4
    assert gap.details["dropped_observations"] == 3


def test_failing_entry_is_isolated_and_the_rest_is_written(tmp_path: Path) -> None:
    storage = _storage(tmp_path / "azd.db")
    real_write = storage._db.write

    def picky(observations: list[Observation], *rest: Any) -> dict[str, Any]:
        if any(o.value == 13 for o in observations):
            raise sqlite3.IntegrityError("simulated constraint failure")
        return real_write(observations, *rest)

    async def work() -> tuple[dict[str, Any], list[DiagnosticEvent]]:
        await storage.open()
        storage._db.write = picky  # type: ignore[method-assign,assignment]
        await storage.append_observations([_obs(T0 + i, i) for i in range(100)])
        await storage.flush()
        await storage.flush()  # the gap event of the dropped entry
        storage._db.write = real_write  # type: ignore[method-assign]
        events = await storage.recent_events(None, 10)
        stats = dict(storage.stats())
        await storage.close()
        return stats, events

    stats, events = asyncio.run(work())
    assert stats["rows"]["observations"] == 99
    assert stats["not_storable"] == 1
    assert stats["write_errors"] == 0
    assert [e.details["from"] for e in events] == [T0 + 13]


# -- M3/M4: pause and retention -----------------------------------------------------------


def test_pause_waits_for_running_retention_and_stops_it(tmp_path: Path) -> None:
    clock = ManualClock(T0)
    path = tmp_path / "azd.db"
    storage = _storage(path, clock, buffer_limit=1_000_000)

    async def work() -> tuple[tuple[str, int], tuple[str, int], bool]:
        await storage.open()
        await storage.append_observations([_obs(T0 + i, i % 200) for i in range(150_000)])
        await storage.flush()
        clock.advance(3 * DAY)
        maintenance = asyncio.create_task(storage.maintain())
        await asyncio.sleep(0.05)
        await storage.pause()
        at_pause = _file_state(path)
        finished = await maintenance
        await asyncio.sleep(0.2)
        after = _file_state(path)
        await storage.resume()
        assert await storage.maintain() is True
        await storage.close()
        return at_pause, after, finished

    at_pause, after, finished = asyncio.run(work())
    assert finished is False
    assert 0 < at_pause[1] < 150_000  # deletion was under way and stopped
    assert after == at_pause


def test_pause_waits_for_a_running_flush_and_blocks_later_ones(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    storage = _storage(path)
    real_write = storage._db.write

    def slow(*args: Any) -> dict[str, Any]:
        time.sleep(0.3)
        return real_write(*args)

    async def work() -> tuple[tuple[str, int], tuple[str, int], int]:
        await storage.open()
        storage._db.write = slow  # type: ignore[method-assign,assignment]
        await storage.append_observations([_obs(T0, 1)])
        running = asyncio.create_task(storage.flush())
        await asyncio.sleep(0.05)
        await storage.pause()
        at_pause = _file_state(path)
        await running
        await storage.append_observations([_obs(T0 + 1, 2)])
        await storage.flush()
        await storage.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + HOUR))
        after = _file_state(path)
        buffered = storage.stats()["buffered_observations"]
        await storage.resume()
        await storage.close()
        return at_pause, after, buffered

    at_pause, after, buffered = asyncio.run(work())
    assert at_pause[1] == 1  # the running flush finished before pause() returned
    assert after == at_pause
    assert buffered == 1


def test_retention_runs_in_budgeted_steps_and_flushes_in_between(tmp_path: Path) -> None:
    clock = ManualClock(T0)
    storage = _storage(tmp_path / "azd.db", clock, buffer_limit=100_000)

    async def work() -> tuple[bool, int, bool, int]:
        await storage.open()
        await storage.append_observations([_obs(T0 + i, 1) for i in range(20_000)])
        await storage.flush()
        clock.advance(3 * DAY)
        stopped = await storage.maintain(budget_s=0.0)
        left = storage.stats()["rows"]["observations"]
        await storage.append_observations([_obs(T0 + 3 * DAY, 1)])
        storage._last_write_loop = None  # the interval is over: due at the next step
        finished = await storage.maintain()
        written = storage.stats()["buffered_observations"]
        await storage.close()
        return stopped, left, finished, written

    stopped, left, finished, written = asyncio.run(work())
    assert stopped is False
    assert left == 20_000
    assert finished is True
    assert written == 0


# -- low-priority findings ----------------------------------------------------------------


def test_locked_file_is_reported_and_not_set_aside(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "azd.db"
    first = _storage(path)

    async def create() -> None:
        await first.open()
        await first.close()

    asyncio.run(create())
    monkeypatch.setattr(database, "BUSY_TIMEOUT_S", 0.1)
    other = sqlite3.connect(path, autocommit=True)
    other.execute("PRAGMA locking_mode = EXCLUSIVE")
    other.execute("BEGIN EXCLUSIVE")
    storage = _storage(path)
    with pytest.raises(StorageError, match="cannot be opened"):
        asyncio.run(storage.open())
    asyncio.run(storage.close())
    other.execute("ROLLBACK")
    other.close()
    assert not list(tmp_path.glob("*.corrupt-*"))
    again = _storage(path)

    async def reopen() -> str:
        await again.open()
        state = str(again.stats()["state"])
        await again.close()
        return state

    assert asyncio.run(reopen()) == "open"


def test_set_aside_is_all_or_nothing(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    path = tmp_path / "azd.db"
    garbage = b"not a database" * 400
    path.write_bytes(garbage)
    Path(f"{path}-wal").write_bytes(b"old wal")
    real_rename = Path.rename

    def rename(self: Path, target: Any) -> Path:
        if self.name.endswith("-wal"):
            raise PermissionError("simulated")
        return real_rename(self, target)

    monkeypatch.setattr(Path, "rename", rename)
    storage = _storage(path)
    with pytest.raises(StorageError, match=r"could not be set aside.*unchanged"):
        asyncio.run(storage.open())
    asyncio.run(storage.close())
    assert path.read_bytes() == garbage
    assert Path(f"{path}-wal").read_bytes() == b"old wal"
    assert not list(tmp_path.glob("*.corrupt-*"))


def test_gap_reaching_into_the_range_is_reported(tmp_path: Path) -> None:
    gap = DiagnosticEvent(
        INSTANCE_ID,
        EventType.DATA_GAP,
        T0 - HOUR,
        Certainty.OBSERVED,
        "dropped",
        details={"source": "storage_buffer", "from": T0 - HOUR, "to": T0 + 60_000},
    )
    earlier = DiagnosticEvent(
        INSTANCE_ID,
        EventType.DATA_GAP,
        T0 - 2 * HOUR,
        Certainty.OBSERVED,
        "old",
        details={"source": "storage_buffer", "from": T0 - 2 * HOUR, "to": T0 - HOUR},
    )

    async def work(storage: Any) -> dict[str, Any]:
        await storage.open()
        await storage.append_events([gap, earlier])
        result: dict[str, Any] = await storage.query_stats(StatsQuery(INSTANCE_ID, T0, T0 + HOUR))
        await storage.close()
        return result

    for backend in (MemoryStorage(), _storage(tmp_path / "azd.db")):
        result = asyncio.run(work(backend))
        assert [g.get("event_id") for g in result["gaps"]] == [gap.id]
        assert result["complete"] is False


def test_unchanged_name_is_not_reported_as_change() -> None:
    registry = IdentityRegistry()
    registry.set_name(DEVICE, "Kitchen")
    assert registry.take_changed() == [DEVICE]
    registry.set_name(DEVICE, "Kitchen")
    assert registry.take_changed() == []
    registry.set_name(DEVICE, "Hall")
    assert registry.take_changed() == [DEVICE]


# -- Nachprüfung: cancellation, log re-arming ----------------------------------------------


class _Gate:
    """Blocks the ``n``-th write call in the worker thread until released."""

    def __init__(self, n: int) -> None:
        self.n, self.calls = n, 0
        self.entered, self.release = threading.Event(), threading.Event()

    def wait_if_due(self) -> None:
        self.calls += 1
        if self.calls == self.n:
            self.entered.set()
            assert self.release.wait(10)


async def _cancel_flush_at(storage: SqliteStorage, gate: _Gate) -> None:
    task = asyncio.create_task(storage.flush())
    assert await asyncio.to_thread(gate.entered.wait, 10)
    task.cancel()
    await asyncio.sleep(0.05)
    assert not task.done()  # the cancelled flush waits for the running job
    gate.release.set()
    with pytest.raises(asyncio.CancelledError):
        await task


def _shield_messages(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [r.getMessage() for r in caplog.records if "shielded" in r.getMessage()]


def test_cancelled_failing_write_keeps_the_data_for_close(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    storage = _storage(tmp_path / "azd.db")
    real_write = storage._db.write
    gate = _Gate(1)

    def failing(*args: Any) -> dict[str, Any]:
        gate.wait_if_due()
        raise sqlite3.OperationalError("disk I/O error")

    async def work() -> dict[str, Any]:
        await storage.open()
        storage._db.write = failing  # type: ignore[method-assign,assignment]
        await storage.append_observations([_obs(T0 + i, i) for i in range(100)])
        await _cancel_flush_at(storage, gate)
        assert len(storage._observations) == 100  # put back, not lost
        storage._db.write = real_write  # type: ignore[method-assign]
        await storage.close()
        return dict(storage.stats())

    with caplog.at_level(logging.DEBUG):
        stats = asyncio.run(work())
    assert stats["write_errors"] == 0  # a cancellation is no write error
    assert stats["dropped_observations"] == 0
    with sqlite3.connect(tmp_path / "azd.db") as db:
        assert db.execute("SELECT count(*) FROM observations").fetchone()[0] == 100
    assert _shield_messages(caplog) == []


def test_cancelled_isolation_keeps_the_rest_and_writes_nothing_twice(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    storage = _storage(tmp_path / "azd.db")
    real_write = storage._db.write
    # Calls: 0..99 fails, 0..49 fails, 0..24 fails, 0..11 succeeds (blocked, cancelled).
    gate = _Gate(4)

    def picky(observations: list[Observation], *rest: Any) -> dict[str, Any]:
        gate.wait_if_due()
        if any(o.value == 13 for o in observations):
            raise sqlite3.IntegrityError("simulated constraint failure")
        return real_write(observations, *rest)

    async def work() -> dict[str, Any]:
        await storage.open()
        storage._db.write = picky  # type: ignore[method-assign,assignment]
        await storage.append_observations([_obs(T0 + i, i) for i in range(100)])
        await _cancel_flush_at(storage, gate)
        assert len(storage._observations) == 88  # 0..11 are written, the rest is back
        await storage.close()  # isolates value 13 again
        return dict(storage.stats())

    with caplog.at_level(logging.DEBUG):
        stats = asyncio.run(work())
    with sqlite3.connect(tmp_path / "azd.db") as db:
        values = [v for (v,) in db.execute("SELECT num FROM observations ORDER BY at")]
    assert [int(v) for v in values] == [i for i in range(100) if i != 13]
    assert stats["not_storable"] == 1
    assert stats["dropped_observations"] == 1
    assert _shield_messages(caplog) == []


def test_errors_are_logged_again_after_recovery(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = _storage(tmp_path / "azd.db")
    real_write = storage._db.write
    outcomes = iter([False, False, True, False])  # write: fail, fail, ok, fail
    steps = iter([False, False, True, False])  # retention: fail, fail, ok, fail

    def write(*args: Any) -> dict[str, Any]:
        if not next(outcomes):
            raise sqlite3.OperationalError("disk I/O error")
        return real_write(*args)

    async def maintain() -> bool:
        if not next(steps):
            raise sqlite3.OperationalError("disk I/O error in cleanup")
        return True

    async def work() -> None:
        await storage.open()
        storage._db.write = write  # type: ignore[method-assign,assignment]
        for i in range(4):
            await storage.append_observations([_obs(T0 + i, i)])
            storage._retry_at = None  # skip the backoff
            await storage.flush()
        monkeypatch.setattr(sqlite_module, "MAINTENANCE_INTERVAL_S", 0.0)
        storage.maintain = maintain  # type: ignore[method-assign,assignment]
        task = asyncio.create_task(storage.run(lambda _event: None))
        for _ in range(4):
            await asyncio.sleep(0.02)
            assert storage._wake is not None
            storage._wake.set()
        await asyncio.sleep(0.02)
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        storage._db.write = real_write  # type: ignore[method-assign]
        await storage.close()

    with caplog.at_level(logging.DEBUG, logger="azd_core.storage.sqlite"):
        asyncio.run(work())
    tracebacks = [r.getMessage() for r in caplog.records if r.exc_info]
    assert sum("writing to" in m for m in tracebacks) == 2
    assert sum("background step" in m for m in tracebacks) == 2
    assert storage.write_errors == 3
    assert storage.maintenance_errors == 3
