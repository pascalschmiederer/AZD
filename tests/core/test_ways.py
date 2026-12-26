"""Response times per way back over more than two days (``storage/ways_db.py``).

How an answer gets its way (named by the collector, else by the frame before it), the
hourly counts in the database, and ``routing/performance`` for 7 and 14 days.
"""

from __future__ import annotations

import asyncio
import random
import sqlite3
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.metrics.histogram import fine_class, fine_quantile
from azd_core.model import DeviceKey, Observation, ObservationKind, Provenance, Quality, Unit
from azd_core.routing.performance import quantile
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage
from azd_core.storage.database import Database
from azd_core.storage.schema import migrate
from azd_core.storage.ways_db import HOUR_MS, WAY_TIMES_SQL, WayRow
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, CoreFactory, make_config
from .test_routing import E1, E2, E3, MINUTE, NWK, R1, R2, Net, _run

DAY = 24 * HOUR_MS
T0 = 1_797_926_400_000 - 1_797_926_400_000 % DAY
LATER = T0 + 30 * DAY


def _answer(at: int, rtt: float, way: tuple[str, int | None] | None, ieee: str = E1) -> Observation:
    return Observation(
        DeviceKey(INSTANCE_ID, ieee),
        ObservationKind.ROUND_TRIP_TIME,
        at,
        rtt,
        Unit.MILLISECONDS,
        Provenance.MEASURED,
        "collector_request_timer",
        Quality.GOOD,
        way=way,
    )


@pytest.fixture
def db(tmp_path: Path) -> Any:
    database = Database(tmp_path / "azd.db")
    database.open(T0)
    yield database
    database.close()


# -- fine classes ----------------------------------------------------------------------------


@pytest.mark.parametrize("spread", [0.05, 0.4, 1.0])
def test_quantiles_of_fine_classes_stay_within_five_percent(spread: float) -> None:
    rng = random.Random(7)
    for size in (10, 101, 3_000):
        values = sorted(rng.lognormvariate(4.5, spread) for _ in range(size))
        classes = Counter(fine_class(v) for v in values)
        for q in (0.5, 0.95):
            exact = quantile(values, q)
            assert exact / 1.05 <= fine_quantile(classes, q) <= exact * 1.05


def test_a_quantile_between_two_distant_values_lies_between_them() -> None:
    """From a real network: 21 answers around 100 ms, one of 13 s."""
    values = [*(100.0 + n for n in range(21)), 13_000.0]
    got = fine_quantile(Counter(fine_class(v) for v in values), 0.96)
    assert got == pytest.approx(quantile(values, 0.96), rel=0.05)
    assert got > 1_000


def test_fine_class_bounds() -> None:
    assert [fine_class(v) for v in (0, 0.5, 1, 1.01, 1.05, 1.06)] == [0, 0, 0, 1, 1, 2]
    with pytest.raises(ValueError, match="empty"):
        fine_quantile({}, 0.5)


# -- which way an answer came ----------------------------------------------------------------


def _ways(make_core: CoreFactory, scenario: Any) -> list[Any]:
    async def run(net: Net) -> Any:
        await net.hello()
        await scenario(net)
        storage = net.core.services.storage
        assert isinstance(storage, MemoryStorage)
        return [o.way for o in storage.observations if o.kind is ObservationKind.ROUND_TRIP_TIME]

    return _run(make_core, run)  # type: ignore[no-any-return]


def _done(device: str, rtt: float = 50.0, **extra: Any) -> dict[str, Any]:
    return {"type": "request_done", "ieee": device, "outcome": "ok", "rtt_ms": rtt, **extra}


def test_the_collector_names_the_way(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> None:
        t = net.start + 1_000
        # The frames around it say something else; the collector matched the right one.
        await net.send(t, [net.frame(E1, R2, relays=1)])
        await net.send(t + 1, [_done(E1, last_hop=NWK[R1], radius=28)])
        await net.send(t + 2, [_done(E1, last_hop=NWK[E1], radius=30)])
        await net.send(t + 3, [_done(E1, last_hop=0x9999, radius=29)])
        await net.send(t + 4, [_done(E1, last_hop=NWK[R1])])

    assert _ways(make_core, scenario) == [(R1, 3), ("self", 1), ("nwk:0x9999", 2), (R1, None)]


def test_an_older_collector_uses_the_frame_right_before_the_answer(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> None:
        t = net.start + 1_000
        await net.send(t, [net.frame(E1, R1, relays=1)])
        await net.send(t + 20, [_done(E1)])
        await net.send(t + 21, [_done(E1)])  # too late for that frame
        await net.send(t + 21, [_done(E2)])  # the frame of another device
        await net.send(t + 1_000, [net.frame(E1, R1, relays=1)])
        await net.send(t + 1_005, [net.frame(E1, R2, relays=1)])
        await net.send(t + 1_006, [_done(E1)])  # two last hops: never guessed
        await net.send(t + 1_010, [net.frame(E1, R2, relays=1)])
        await net.send(t + 1_011, [_done(E1)])  # still within the doubtful time
        await net.send(t + 2_000, [net.frame(E1, E1)])
        await net.send(t + 2_001, [_done(E1)])

    assert _ways(make_core, scenario) == [(R1, 2), None, None, None, None, ("self", 1)]


# -- database --------------------------------------------------------------------------------


def test_answers_are_counted_per_hour_device_way_and_class(db: Database) -> None:
    db.write(
        [
            _answer(T0 + 1, 50.0, ("0xa", 2)),
            _answer(T0 + 2, 50.0, ("0xa", 2)),
            _answer(T0 + 3, 50.0, ("self", 1)),
            _answer(T0 + 4, 50.0, None),
        ],
        [],
        [],
        LATER,
    )
    # A second batch of the same hour is added; the change is seen across batches.
    db.write([_answer(T0 + 5, 50.0, ("0xa", 2)), _answer(T0 + 6, 9.0, None, E2)], [], [], LATER)
    got = db.query_ways(INSTANCE_ID, T0, T0 + 10)
    cls = fine_class(50.0)
    assert sorted(got.rows, key=repr) == sorted(
        [
            WayRow(E1, "0xa", 2, cls, 3),
            WayRow(E1, "self", 1, cls, 1),
            WayRow(E1, None, None, cls, 1),
            WayRow(E2, None, None, fine_class(9.0), 1),
        ],
        key=repr,
    )
    assert got.changes == {E1: 2}
    assert got.purged_before == 0
    assert db.query_ways("00000000-0000-4000-8000-00000000ffff", T0, T0 + 10).rows == []
    assert db.query_ways(INSTANCE_ID, T0 + HOUR_MS, LATER).rows == []


def test_a_failed_write_counts_nothing(db: Database, monkeypatch: pytest.MonkeyPatch) -> None:
    """The retry after a failure must not count the answers or the change twice."""
    db.write([_answer(T0, 50.0, ("0xa", 2))], [], [], LATER)
    batch = [_answer(T0 + 1, 50.0, ("0xb", 2))]
    with monkeypatch.context() as patched:

        def fail(_events: Any) -> int:
            raise sqlite3.OperationalError("disk I/O error")

        patched.setattr(db, "_write_events", fail)
        with pytest.raises(sqlite3.OperationalError):
            db.write(batch, [], [], LATER)
    db.write(batch, [], [], LATER)
    got = db.query_ways(INSTANCE_ID, T0, T0 + 10)
    assert sum(r.count for r in got.rows) == 2
    assert got.changes == {E1: 1}


def test_old_hours_are_deleted_a_day_at_a_time(db: Database) -> None:
    batch = [_answer(T0 + n * HOUR_MS, 50.0, ("ab"[n % 2], 2)) for n in range(72)]
    db.write(batch, [], [], LATER)
    cutoff = T0 + 60 * HOUR_MS + 5
    steps = 0
    while db.delete_ways_before(cutoff):
        steps += 1
    assert steps == 3
    got = db.query_ways(INSTANCE_ID, T0, LATER)
    assert sum(r.count for r in got.rows) == 12
    assert got.changes == {E1: 12}
    assert got.purged_before == db.oldest_ways() == T0 + 60 * HOUR_MS


def test_reading_uses_the_primary_key(db: Database) -> None:
    plan = db._conn().execute(f"EXPLAIN QUERY PLAN {WAY_TIMES_SQL}", (T0, LATER, INSTANCE_ID))
    text = " ".join(str(row[3]) for row in plan)
    assert "SEARCH way_times USING PRIMARY KEY (hour>? AND hour<?)" in text


def test_migration_starts_the_ways_after_the_stored_answers(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    con = sqlite3.connect(path, autocommit=True)
    assert migrate(con, target=7) == [1, 2, 3, 4, 5, 6, 7]
    con.execute("INSERT INTO labels (id, text) VALUES (1, 'round_trip_time')")
    con.execute("INSERT INTO devices (id, instance_id, ieee) VALUES (1, ?, ?)", (INSTANCE_ID, E1))
    con.execute(
        "INSERT INTO observations (device_id, kind_id, at, num, unit_id, provenance_id, "
        "method_id, quality_id) VALUES (1, 1, ?, 50, 1, 1, 1, 1)",
        (T0,),
    )
    assert migrate(con) == [8]
    purged = con.execute("SELECT value FROM meta WHERE key = 'purged_ways'").fetchone()
    assert int(purged[0]) == T0 + 1
    con.close()


# -- the page over 7 and 14 days -------------------------------------------------------------


def _sqlite_core(path: Path) -> CoreFactory:
    def factory(mode: RuntimeMode = RuntimeMode.TEST, config: Any = None) -> Core:
        cfg = config or make_config()
        clock = ManualClock()
        return Core(
            mode,
            cfg,
            CoreServices(
                clock=clock,
                storage=SqliteStorage(path, clock),
                config_store=MemoryConfigStore(cfg.to_dict()),
                events=LocalEventBus(),
                authorizer=PermissionAuthorizer(),
                tasks=AsyncioTaskRunner(),
            ),
        )

    return factory


async def _days(net: Net) -> dict[str, Any]:
    """Six days: E1 slow over R1, then fast over R2; E2 one way; E3 without a last hop."""
    await net.hello()
    rng = random.Random(3)
    for day in range(6):
        t = net.clock.now_ms()
        hop, base = (R1, 100.0) if day < 3 else (R2, 60.0)
        for n in range(12):
            at = t + n * MINUTE
            way = {"last_hop": NWK[hop], "radius": 29}
            await net.send(at, [net.frame(E1, hop, relays=1)])
            await net.send(at + 1, [_done(E1, base + rng.random() * 20, **way)])
            await net.send(at + 2, [_done(E2, 70.0, last_hop=NWK[E2], radius=30)])
        await net.send(t + 20 * MINUTE, [_done(E3, 30.0)])
        await net.send(
            t + 21 * MINUTE,
            [
                {
                    "type": "request_done",
                    "ieee": E3,
                    "outcome": "no_route",
                    "confirms": [{"status": 0xCD, "ms": 2006}],
                }
            ],
        )
        net.clock.advance(DAY)
    return {p: await net.call("routing/performance", period=p) for p in ("24h", "7d", "14d")}


@pytest.mark.parametrize("sqlite", [False, True])
def test_seven_and_fourteen_days(make_core: CoreFactory, tmp_path: Path, sqlite: bool) -> None:
    got = _run(_sqlite_core(tmp_path / "azd.db") if sqlite else make_core, _days)
    assert got["24h"]["basis"] == "raw"
    for period, days in (("7d", 7), ("14d", 14)):
        page = got[period]
        assert (page["basis"], page["state"], page["period"]) == ("hourly", "ok", period)
        assert page["end"] - page["start"] == days * DAY
        assert page["answers"] == {"total": 150, "with_last_hop": 144, "devices": 3}
        (device,) = page["devices"]
        assert device["ieee"] == E1
        ways = {w["last_hop"]["ieee"]: w for w in device["ways"]}
        assert ways[R1]["n"] == ways[R2]["n"] == 36
        assert ways[R1]["p50"] == pytest.approx(110, rel=0.08)
        assert ways[R2]["p50"] == pytest.approx(70, rel=0.12)
        assert device["comparison"]["result"] == "other_is_faster"
        assert (page["devices_single_way"], page["devices_too_few"]) == (1, 1)
        assert [(h["hops"], h["n"]) for h in page["hops"]] == [(1, 72), (2, 72)]
        # Counted over all six days, compared only where single answers exist.
        assert page["changes"]["count"] == page["changes"]["devices"] == 1
        assert page["changes"]["timed"] == 0
        assert page["changes"]["timed_from"] == page["end"] - 2 * DAY
        assert page["route_searches"]["count"] == 6


def test_the_page_says_from_when_on_ways_are_stored(tmp_path: Path) -> None:
    async def scenario(net: Net) -> Any:
        page = await _days(net)
        storage = net.core.services.storage
        assert isinstance(storage, SqliteStorage)
        cutoff = net.clock.now_ms() - 3 * DAY
        while await storage._call(storage._db.delete_ways_before, cutoff):
            pass
        return page["7d"], await net.call("routing/performance", period="7d"), cutoff

    before, after, cutoff = _run(_sqlite_core(tmp_path / "azd.db"), scenario)
    assert before["complete"] is True
    assert after["complete"] is False
    (gap,) = after["gaps"]
    assert gap["from"] == after["start"]
    assert gap["to"] == cutoff - cutoff % HOUR_MS
    assert after["answers"]["total"] < before["answers"]["total"]


def test_maintenance_keeps_the_ways_as_long_as_the_five_minute_values(tmp_path: Path) -> None:
    clock = ManualClock(T0 + 20 * DAY)

    async def work() -> dict[str, Any]:
        storage = SqliteStorage(tmp_path / "azd.db", clock)
        await storage.open()
        try:
            for day in range(20):
                await storage.append_observations([_answer(T0 + day * DAY, 50.0, ("self", 1))])
            await storage.query_ways(INSTANCE_ID, T0, clock.now_ms())
            await storage.maintain()
            rows = await storage.query_ways(INSTANCE_ID, T0, clock.now_ms())
            return {"left": sum(r.count for r in rows.rows), "purged": rows.purged_before}
        finally:
            await storage.close()

    got = asyncio.run(work())
    assert got == {"left": 14, "purged": T0 + 6 * DAY}
