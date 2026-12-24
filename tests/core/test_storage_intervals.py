"""Open 5-minute and hourly intervals kept in memory.

Checks: an interval is written once after it closed, late values are added, queries see
the open intervals, closing and the backup pause write them, a crash loses nothing that
reached the raw table (the intervals are rebuilt from it), and the memory is bounded.
Reference for every result is :class:`MemoryStorage`, which computes the statistics
directly from the raw observations.
"""

from __future__ import annotations

import asyncio
import os
import random
import signal
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.memory import MemoryStorage
from azd_core.config import StorageSettings
from azd_core.model import (
    DeviceKey,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.storage import SqliteStorage
from azd_core.storage import database as database_module
from azd_core.storage.database import ROLLUP_CLOSE_BATCH_MS, ROLLUP_CLOSE_DELAY_MS
from azd_testing import ManualClock

from .conftest import INSTANCE_ID

HOUR = 3_600_000
FIVE = 300_000
#: An hour boundary.
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
DEVICES = [DeviceKey(INSTANCE_ID, f"0x00124b00000000{i:02x}") for i in range(1, 5)]


def _obs(key: DeviceKey, at: int, value: int | str | None) -> Observation:
    kind = ObservationKind.LAST_HOP if isinstance(value, str) else ObservationKind.LINK_QUALITY
    return Observation(
        key,
        kind,
        at,
        value,
        Unit.RAW if isinstance(value, str) else Unit.LQI,
        Provenance.COORDINATOR,
        "test",
        Quality.LIMITED if isinstance(value, int) and value % 7 == 0 else Quality.GOOD,
        None if value is not None else "no frame trailer",
    )


def _set(clock: ManualClock, at: int) -> None:
    """Move the clock forward to ``at``."""
    assert at >= clock.now_ms()
    clock.advance(at - clock.now_ms())


def _rollup_rows(path: Path) -> set[tuple[int, int]]:
    with sqlite3.connect(path) as db:
        return set(db.execute("SELECT resolution, bucket FROM rollups"))


def _meta(path: Path) -> dict[str, int]:
    with sqlite3.connect(path) as db:
        return dict(db.execute("SELECT key, value FROM meta WHERE key LIKE 'open_%'"))


def _queries(start: int, end: int) -> list[StatsQuery]:
    return [
        StatsQuery(INSTANCE_ID, start, end, resolution=Resolution.FIVE_MINUTES),
        StatsQuery(INSTANCE_ID, start, end, resolution=Resolution.HOUR),
        StatsQuery(INSTANCE_ID, start, end, ieee=DEVICES[0].ieee),
    ]


async def _answers(storage: Any, start: int, end: int) -> list[Any]:
    return [await storage.query_stats(q) for q in _queries(start, end)]


async def _reference(observations: list[Observation], start: int, end: int) -> list[Any]:
    memory = MemoryStorage()
    await memory.open()
    await memory.append_observations(observations)
    return await _answers(memory, start, end)


def _scenario(seed: int, hours: float) -> list[tuple[int, list[Observation]]]:
    """Writes as ``(clock at write, observations)``: every 60 s with jittered arrival,
    some late values (up to 2 h old), some from the future, text and missing values."""
    rng = random.Random(seed)
    writes = []
    now = T0 + 1_000
    end = T0 + int(hours * HOUR)
    while now < end:
        batch = []
        for _ in range(rng.randint(0, 30)):
            key = rng.choice(DEVICES)
            roll = rng.random()
            if roll < 0.05:
                at = now - rng.randint(0, 2 * HOUR)  # late value
            elif roll < 0.07:
                at = now + rng.randint(1, 20 * 60_000)  # clock of the source ahead
            else:
                at = now - rng.randint(0, 65_000)  # normal delay of the collector
            value: int | str | None = rng.choice(
                [rng.randint(0, 255), rng.randint(0, 255), None, "self", "0x1234"]
            )
            batch.append(_obs(key, at, value))
        writes.append((now, batch))
        now += 60_000 + rng.randint(-5_000, 5_000)
    return writes


async def _feed(
    storage: SqliteStorage, clock: ManualClock, writes: list[tuple[int, list[Observation]]]
) -> None:
    for at, batch in writes:
        _set(clock, at)
        await storage.append_observations(batch)
        await storage.flush()


def _all(writes: list[tuple[int, list[Observation]]]) -> list[Observation]:
    return [o for _, batch in writes for o in batch]


def test_interval_stays_in_memory_and_is_written_once_after_it_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert ROLLUP_CLOSE_DELAY_MS == 60_000  # documented in docs/DATENMODELL.md
    monkeypatch.setattr(database_module, "ROLLUP_CLOSE_BATCH_MS", 0)  # one at a time here
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)
    storage = SqliteStorage(path, clock)
    merges: list[tuple[int, int]] = []

    async def work() -> dict[str, Any]:
        await storage.open()
        real = storage._db._merge_rollup

        def counting(size: int, device_id: int, kind_id: int, bucket: int, *rest: Any) -> bool:
            merges.append((size, bucket))
            return real(size, device_id, kind_id, bucket, *rest)

        storage._db._merge_rollup = counting  # type: ignore[method-assign,assignment]
        result: dict[str, Any] = {}
        # Five writes inside the first 5-minute interval: nothing of it is written.
        for minute in range(5):
            _set(clock, T0 + minute * 60_000 + 1_000)
            await storage.append_observations([_obs(DEVICES[0], clock.now_ms() - 500, 100)])
            await storage.flush()
        result["rows_open"] = _rollup_rows(path)
        result["entries_open"] = storage.stats()["open_rollups"]["entries"]
        result["query_open"] = await storage.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + HOUR, resolution=Resolution.FIVE_MINUTES)
        )
        # The interval closes ROLLUP_CLOSE_DELAY_MS after its end, on a write without data.
        _set(clock, T0 + FIVE + ROLLUP_CLOSE_DELAY_MS - 1)
        await storage.flush()
        result["rows_before_delay"] = _rollup_rows(path)
        _set(clock, T0 + FIVE + ROLLUP_CLOSE_DELAY_MS)
        await storage.flush()
        result["rows_closed"] = _rollup_rows(path)
        result["entries_closed"] = storage.stats()["open_rollups"]["entries"]
        result["merges_closed"] = list(merges)
        result["marker"] = _meta(path)
        await storage.close()
        result["rows_after_close"] = _rollup_rows(path)
        result["marker_after_close"] = _meta(path)
        return result

    result = asyncio.run(work())
    assert result["rows_open"] == set()
    assert result["entries_open"] == 2  # one series, one 5-minute and one hourly interval
    series = result["query_open"]["series"][0]
    assert [(b["start"], b["count"]) for b in series["buckets"]] == [(T0, 5)]
    assert result["rows_before_delay"] == set()
    assert result["rows_closed"] == {(FIVE, T0)}
    assert result["entries_closed"] == 1  # only the hour is still open
    assert result["merges_closed"] == [(FIVE, T0)]  # written exactly once
    assert result["marker"] == {"open_1h": T0}  # the hour is still open
    assert result["rows_after_close"] == {(FIVE, T0), (HOUR, T0)}
    assert result["marker_after_close"] == {}


def test_due_intervals_wait_and_are_written_together(tmp_path: Path) -> None:
    """A due interval waits ``ROLLUP_CLOSE_BATCH_MS`` for the next ones; all due ones are
    then written in one write, each exactly once, and queries see them meanwhile."""
    assert ROLLUP_CLOSE_BATCH_MS == 15 * 60_000  # documented in docs/DATENMODELL.md
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)
    storage = SqliteStorage(path, clock)
    merges: list[tuple[int, int]] = []
    sent: list[Observation] = []

    async def work() -> dict[str, Any]:
        await storage.open()
        real = storage._db._merge_rollup

        def counting(size: int, device_id: int, kind_id: int, bucket: int, *rest: Any) -> bool:
            merges.append((size, bucket))
            return real(size, device_id, kind_id, bucket, *rest)

        storage._db._merge_rollup = counting  # type: ignore[method-assign,assignment]
        result: dict[str, Any] = {}
        first_due = T0 + FIVE + ROLLUP_CLOSE_DELAY_MS
        # One value per minute; the first interval is due at first_due but waits.
        minute = 0
        while T0 + minute * 60_000 + 1_000 < first_due + ROLLUP_CLOSE_BATCH_MS:
            _set(clock, T0 + minute * 60_000 + 1_000)
            batch = [_obs(DEVICES[0], clock.now_ms() - 500, 100 + minute)]
            sent.extend(batch)
            await storage.append_observations(batch)
            await storage.flush()
            minute += 1
        result["rows_waiting"] = _rollup_rows(path)
        result["entries_waiting"] = storage.stats()["open_rollups"]["entries"]
        result["next_close_at"] = storage.stats()["open_rollups"]["next_close_at"]
        result["answers_waiting"] = await _answers(storage, T0, T0 + HOUR)
        _set(clock, first_due + ROLLUP_CLOSE_BATCH_MS)
        await storage.flush()
        result["rows_written"] = _rollup_rows(path)
        result["merges"] = list(merges)
        result["answers_written"] = await _answers(storage, T0, T0 + HOUR)
        await storage.close()
        result["reference"] = await _reference(sent, T0, T0 + HOUR)
        return result

    result = asyncio.run(work())
    assert result["rows_waiting"] == set()
    assert result["next_close_at"] == T0 + FIVE + ROLLUP_CLOSE_DELAY_MS + ROLLUP_CLOSE_BATCH_MS
    # Four 5-minute intervals (0, 5, 10, 15 min) are due at that time, the fifth is open.
    due = {(FIVE, T0 + n * FIVE) for n in range(4)}
    assert result["rows_written"] == due
    assert sorted(result["merges"]) == sorted(due)  # each written exactly once
    assert result["entries_waiting"] == 5 + 1  # five 5-minute intervals and the hour
    assert result["answers_waiting"] == result["reference"]
    assert result["answers_written"] == result["reference"]


def test_late_values_are_added_to_a_written_interval(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)
    storage = SqliteStorage(path, clock)
    observations = [_obs(DEVICES[0], T0 + 10_000, 10), _obs(DEVICES[0], T0 + 20_000, 30)]
    late = [_obs(DEVICES[0], T0 + 30_000, 50), _obs(DEVICES[0], T0 + 40_000, "self")]

    async def work() -> tuple[list[Any], list[Any]]:
        await storage.open()
        await storage.append_observations(observations)
        await storage.flush()
        _set(clock, T0 + 2 * HOUR)
        await storage.flush()  # both intervals closed and written
        written = _rollup_rows(path)
        await storage.append_observations(late)
        await storage.flush()
        assert _rollup_rows(path) == written
        answers = await _answers(storage, T0, T0 + 2 * HOUR)
        await storage.close()
        return answers, await _reference(observations + late, T0, T0 + 2 * HOUR)

    answers, reference = asyncio.run(work())
    assert answers == reference
    five = next(s for s in answers[0]["series"] if s["kind"] == "link_quality")
    assert (five["buckets"][0]["count"], five["buckets"][0]["mean"]) == (3, 30)


@pytest.mark.parametrize("batch_ms", [0, ROLLUP_CLOSE_BATCH_MS])
@pytest.mark.parametrize("seed", [1, 2, 3])
def test_queries_match_the_raw_data_at_every_step(
    tmp_path: Path, seed: int, batch_ms: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Open, closed, late and future intervals together give the same statistics as a
    computation from all raw values; also after closing and reopening, with and without
    waiting for the next due intervals."""
    monkeypatch.setattr(database_module, "ROLLUP_CLOSE_BATCH_MS", batch_ms)
    path = tmp_path / "azd.db"
    clock = ManualClock(T0)
    writes = _scenario(seed, 2.5)
    start, end = T0 - 3 * HOUR, T0 + 4 * HOUR

    async def work() -> None:
        storage = SqliteStorage(path, clock)
        await storage.open()
        seen: list[Observation] = []
        for number, (at, batch) in enumerate(writes):
            _set(clock, at)
            await storage.append_observations(batch)
            seen += batch
            await storage.flush()
            if number % 37 == 0:
                assert await _answers(storage, start, end) == await _reference(seen, start, end)
        assert storage.stats()["open_rollups"]["entries"] > 0
        await storage.close()
        assert _meta(path) == {}
        again = SqliteStorage(path, clock)
        await again.open()
        assert await _answers(again, start, end) == await _reference(seen, start, end)
        assert again.stats()["open_rollups"]["recovered"] == 0
        await again.close()

    asyncio.run(work())


def test_crash_loses_nothing_that_reached_the_raw_table(tmp_path: Path) -> None:
    """Without closing, the open intervals are rebuilt from the raw rows at the next start."""
    path = tmp_path / "azd.db"
    clock = ManualClock(T0)
    writes = _scenario(7, 1.6)
    start, end = T0 - 3 * HOUR, T0 + 4 * HOUR

    async def work() -> tuple[list[Any], list[Any], dict[str, Any], dict[str, int]]:
        storage = SqliteStorage(path, clock)
        await storage.open()
        await _feed(storage, clock, writes)
        markers = _meta(path)
        # Crash: the connection ends without writing the open intervals.
        await storage._call(storage._db.close)
        assert storage._executor is not None
        storage._executor.shutdown(wait=True)
        again = SqliteStorage(path, clock)
        await again.open()
        answers = await _answers(again, start, end)
        status = again.stats()
        await again.close()
        return answers, await _reference(_all(writes), start, end), status, markers

    answers, reference, status, markers = asyncio.run(work())
    assert set(markers) == {"open_5m", "open_1h"}
    assert answers == reference
    assert status["open_rollups"]["recovered"] > 0
    assert _meta(path) == {}


def test_pause_writes_open_intervals_before_the_backup(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)
    storage = SqliteStorage(path, clock)
    copy = tmp_path / "copy.db"

    async def work() -> tuple[set[tuple[int, int]], dict[str, int], list[Any]]:
        await storage.open()
        await storage.append_observations([_obs(DEVICES[0], T0 + 500, 42)])
        await storage.flush()
        assert _rollup_rows(path) == set()
        await storage.pause()
        try:
            copy.write_bytes(path.read_bytes())  # what a backup copies (WAL checkpointed)
        finally:
            await storage.resume()
        await storage.close()
        before_open = (_rollup_rows(copy), _meta(copy))
        restored = SqliteStorage(copy, clock)
        await restored.open()
        answers = await _answers(restored, T0, T0 + HOUR)
        await restored.close()
        return *before_open, answers

    rows, markers, answers = asyncio.run(work())
    assert rows == {(FIVE, T0), (HOUR, T0)}
    assert markers == {}
    assert answers[1]["series"][0]["summary"]["count"] == 1


def test_open_intervals_are_bounded(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Above the limit every open entry is written at once; results stay correct."""
    monkeypatch.setattr(database_module, "OPEN_ROLLUP_LIMIT", 5)
    path = tmp_path / "azd.db"
    clock = ManualClock(T0)
    writes = _scenario(11, 1.2)
    start, end = T0 - 3 * HOUR, T0 + 3 * HOUR

    async def work() -> tuple[list[Any], list[Any], dict[str, Any], int]:
        storage = SqliteStorage(path, clock)
        await storage.open()
        most = 0
        for at, batch in writes:
            _set(clock, at)
            await storage.append_observations(batch)
            await storage.flush()
            most = max(most, storage.stats()["open_rollups"]["entries"])
        answers = await _answers(storage, start, end)
        status = storage.stats()
        await storage.close()
        return answers, await _reference(_all(writes), start, end), status, most

    answers, reference, status, most = asyncio.run(work())
    assert answers == reference
    assert status["open_rollups"]["spills"] > 0
    assert most <= 5


def test_recovery_keeps_rollups_whose_raw_data_was_deleted(tmp_path: Path) -> None:
    """An interval whose raw rows are already gone is not rebuilt (and not emptied)."""
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)

    async def work() -> list[Any]:
        storage = SqliteStorage(path, clock, StorageSettings(raw_retention_hours=1))
        await storage.open()
        await storage.append_observations([_obs(DEVICES[0], T0 + 500, 10)])
        await storage.flush()
        await storage._call(storage._db.write_open_rollups)  # hour row with count 1
        await storage.append_observations([_obs(DEVICES[0], T0 + 50 * 60_000, 20)])
        _set(clock, T0 + 50 * 60_000 + 1_000)
        await storage.flush()  # second value only in memory (hour still open)
        # The raw rows before T0 + 30 min are deleted, then the process crashes.
        await storage._call(storage._db.delete_raw_before, T0 + 30 * 60_000, 1_000)
        await storage._call(storage._db.close)
        assert storage._executor is not None
        storage._executor.shutdown(wait=True)
        again = SqliteStorage(path, clock)
        await again.open()
        answer = await again.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + HOUR, resolution=Resolution.HOUR)
        )
        await again.close()
        return list(answer["series"][0]["buckets"])

    buckets = asyncio.run(work())
    # The hour keeps its written part; only the value held in memory is lost.
    assert [(b["start"], b["count"], b["mean"]) for b in buckets] == [(T0, 1, 10)]


def test_hard_kill_rebuilds_the_open_intervals(tmp_path: Path) -> None:
    """A SIGKILL during writes: after the restart the rollups match the raw rows."""
    path = tmp_path / "azd.db"
    script = f"""
import asyncio, sys
from azd_core.storage import SqliteStorage
from azd_core.model import DeviceKey, Observation, ObservationKind, Provenance, Unit
sys.path.insert(0, {str(Path(__file__).resolve().parents[1])!r})  # azd_testing
from azd_testing import ManualClock
key = DeviceKey({INSTANCE_ID!r}, {DEVICES[0].ieee!r})
async def main():
    clock = ManualClock({T0})
    s = SqliteStorage(sys.argv[1], clock)
    await s.open()
    batch = 0
    while True:
        clock.advance(20_000)
        now = clock.now_ms()
        await s.append_observations([
            Observation(key, ObservationKind.LINK_QUALITY, now - i * 10, i % 255,
                        Unit.LQI, Provenance.COORDINATOR, "m") for i in range(500)])
        await s.flush()
        batch += 1
        print(batch, flush=True)
asyncio.run(main())
"""
    proc = subprocess.Popen(
        [sys.executable, "-c", script, str(path)], stdout=subprocess.PIPE, text=True
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        if int(line) >= 40:  # 800 s: several closed 5-minute intervals, the hour open
            break
    os.kill(proc.pid, signal.SIGKILL)
    proc.wait()
    with sqlite3.connect(path) as db:
        assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        raw = db.execute("SELECT count(*) FROM observations").fetchone()[0]
    assert set(_meta(path)) == {"open_5m", "open_1h"}

    async def reopen() -> dict[str, Any]:
        storage = SqliteStorage(path, ManualClock(T0 + 2 * HOUR))
        await storage.open()
        answer = await storage.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + 2 * HOUR, resolution=Resolution.HOUR)
        )
        five = await storage.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + 2 * HOUR, resolution=Resolution.FIVE_MINUTES)
        )
        await storage.close()
        return {"hour": answer, "five": five}

    result = asyncio.run(reopen())
    assert result["hour"]["series"][0]["summary"]["count"] == raw
    assert result["five"]["series"][0]["summary"]["count"] == raw
    assert raw >= 40 * 500
    assert raw % 500 == 0


def test_future_values_and_query_ends_at_an_open_interval(tmp_path: Path) -> None:
    """A value from the future is written at once; a query ending where an open
    interval starts does not include that interval."""
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + FIVE + 1_000)
    storage = SqliteStorage(path, clock)

    async def work() -> tuple[set[tuple[int, int]], dict[str, Any], int]:
        await storage.open()
        await storage.append_observations(
            [_obs(DEVICES[0], T0 + FIVE + 500, 1), _obs(DEVICES[0], T0 + 3 * HOUR, 2)]
        )
        await storage.flush()
        rows = _rollup_rows(path)
        answer = await storage.query_stats(
            StatsQuery(INSTANCE_ID, T0, T0 + FIVE, resolution=Resolution.FIVE_MINUTES)
        )
        entries = storage.stats()["open_rollups"]["entries"]
        await storage.close()
        return rows, answer, entries

    rows, answer, entries = asyncio.run(work())
    assert rows == {(FIVE, T0 + 3 * HOUR), (HOUR, T0 + 3 * HOUR)}
    assert entries == 2  # only the current 5-minute interval and hour
    assert answer["series"] == []


def test_failed_recovery_keeps_the_database_usable(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A failing rebuild (e.g. disk full) opens the file anyway and retries next start."""
    path = tmp_path / "azd.db"
    clock = ManualClock(T0)
    writes = _scenario(5, 1.3)
    start, end = T0 - 3 * HOUR, T0 + 6 * HOUR
    added: list[Observation] = []

    async def crash() -> None:
        storage = SqliteStorage(path, clock)
        await storage.open()
        await _feed(storage, clock, writes)
        await storage._call(storage._db.close)
        assert storage._executor is not None
        storage._executor.shutdown(wait=True)

    async def start_once(*, fail: bool) -> tuple[str, dict[str, int]]:
        storage = SqliteStorage(path, clock)
        real = database_module.Database._recover_open_rollups

        def failing(self: Any) -> None:
            raise sqlite3.OperationalError("database or disk is full")

        if fail:
            monkeypatch.setattr(database_module.Database, "_recover_open_rollups", failing)
        try:
            await storage.open()
        finally:
            monkeypatch.setattr(database_module.Database, "_recover_open_rollups", real)
        # More data and a closing interval while the rebuild is pending.
        _set(clock, clock.now_ms() + 2 * HOUR)
        added.append(_obs(DEVICES[1], clock.now_ms() - 1_000, 9))
        await storage.append_observations(added[-1:])
        await storage.flush()
        state = storage.state.value
        await storage.close()
        return state, _meta(path)

    asyncio.run(crash())
    markers = _meta(path)
    state, after_fail = asyncio.run(start_once(fail=True))
    assert state == "open"
    assert after_fail == markers  # kept for the next start, not moved forward
    asyncio.run(start_once(fail=False))
    assert _meta(path) == {}

    async def check() -> tuple[list[Any], list[Any]]:
        storage = SqliteStorage(path, clock)
        await storage.open()
        answers = await _answers(storage, start, end)
        await storage.close()
        return answers, await _reference(_all(writes) + added, start, end)

    answers, reference = asyncio.run(check())
    assert answers == reference


def test_failed_closing_write_leaves_the_open_intervals_unchanged(tmp_path: Path) -> None:
    """Closing writes the open entries without copying them. A write that fails after a
    late value was added to a closing interval must leave that interval as it was, so the
    repeated write counts every value exactly once."""
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 1_000)
    storage = SqliteStorage(path, clock)
    first = [_obs(DEVICES[0], T0 + 10_000, 10), _obs(DEVICES[0], T0 + 20_000, "self")]
    late = [_obs(DEVICES[0], T0 + 30_000, 50), _obs(DEVICES[0], T0 + 40_000, "0x1234")]

    async def work() -> tuple[list[Any], list[Any], int]:
        await storage.open()
        await storage.append_observations(first)
        await storage.flush()
        db = storage._db
        assert db is not None
        before = {
            key: (entry.count, dict(entry.values))
            for by_device in db._open[FIVE].values()
            for kinds in by_device.values()
            for key, entry in kinds.items()
        }
        real = db._write_events

        def failing(events: Any) -> int:
            raise sqlite3.OperationalError("disk I/O error")

        db._write_events = failing  # type: ignore[method-assign]
        _set(clock, T0 + 2 * HOUR)  # every interval is due, the late values join them
        await storage.append_observations(late)
        await storage.flush()
        errors = storage.stats()["write_errors"]
        after = {
            key: (entry.count, dict(entry.values))
            for by_device in db._open[FIVE].values()
            for kinds in by_device.values()
            for key, entry in kinds.items()
        }
        assert after == before
        db._write_events = real  # type: ignore[method-assign]
        storage._retry_at = None
        await storage.flush()
        answers = await _answers(storage, T0, T0 + 2 * HOUR)
        await storage.close()
        return answers, await _reference(first + late, T0, T0 + 2 * HOUR), errors

    answers, reference, errors = asyncio.run(work())
    assert errors == 1
    assert answers == reference
