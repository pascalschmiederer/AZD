"""History of the ZeroStack coordinator telemetry in the database.

5-minute buckets of the collector's windows survive a restart, answer 1 h, 24 h, 7 d and
14 d, never jump at a coordinator restart or at the limits of the counters, come from an
older database after its migration, and follow retention and the size limit.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import sqlite3
import threading
from pathlib import Path
from typing import Any

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest
from azd_core.config import StorageSettings
from azd_core.ports import InboundMessage, Storage
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage, StorageError
from azd_core.storage.schema import migrate
from azd_core.storage.sqlite import ZS_BUFFER_LIMIT
from azd_core.storage.zerostack_db import ZS_DEVICE_SQL
from azd_core.zerostack.history import (
    BUCKET_MS,
    CLOSE_DELAY_MS,
    ZsBucket,
    ZsHistory,
    ZsQuery,
    history_view,
)
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, make_config

BASE = "zigbee2mqtt"
#: A round 5-minute boundary.
NOW = 1_797_926_400_000
DAY = 24 * 3_600_000
A = "0x00124b0000000001"
B = "0x00124b0000000002"


def _core(storage: Storage, clock: ManualClock) -> Core:
    cfg = make_config()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


class Collector:
    def __init__(self, core: Core, clock: ManualClock, run: str = "run-1") -> None:
        self.core, self.clock, self.run, self.seq = core, clock, run, 0

    async def send(self, *events: dict[str, Any]) -> None:
        body = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": self.run, "version": "0.1.0"},
            "seq": self.seq,
            "sent_at": self.clock.now_ms(),
            "events": list(events),
        }
        self.seq += 1
        message = InboundMessage(
            f"{BASE}/bridge/azd/events", json.dumps(body).encode(), False, self.clock.now_ms()
        )
        await self.core.ingest(INSTANCE_ID, message)


def link(
    t: int, ieee: str, *, sent: int, mac: list[int], noack: int = 0, rssi: int = -70
) -> dict[str, Any]:
    acked = sent - noack
    return {
        "type": "zs_link",
        "t": t,
        "ieee": ieee,
        "n": sent,
        "sent": sent,
        "fail": noack,
        "noack": noack,
        "aps": mac[3],
        "mac": mac,
        "rssi_n": acked,
        "rssi_sum": rssi * acked,
        **({"rssi_min": rssi, "rssi_last": rssi} if acked else {}),
    }


def topology(t: int, generation: int, rows: list[tuple[str, str, int, int]]) -> dict[str, Any]:
    return {
        "type": "zs_topology",
        "t": t,
        "generation": generation,
        "pages": 1,
        "entries": [
            {"ieee": ieee, "last_hop": hop, "rssi": rssi, "lqi": lqi, "age_s": 10}
            for ieee, hop, rssi, lqi in rows
        ],
    }


def status(t: int, state: str) -> dict[str, Any]:
    return {
        "type": "zerostack",
        "t": t,
        "detected": "yes",
        "telemetry": True,
        "topo_interval": 300,
        "state": state,
    }


async def _history(core: Core, **params: Any) -> dict[str, Any]:
    params.setdefault("instance_id", INSTANCE_ID)
    response = await core.api.handle(ApiRequest("1", "zerostack/history", params), READER)
    assert response.error is None, response.error
    return dict(response.result)


def test_history_survives_a_restart_and_answers_every_period(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW - 10 * DAY)

    async def first_run() -> None:
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        z2m = Collector(core, clock)
        # Ten days, one window of each device every 30 minutes, the table every hour.
        while clock.now_ms() < NOW:
            t = clock.now_ms()
            await z2m.send(
                link(t, A, sent=10, mac=[7, 2, 1, 0], noack=1),
                link(t, B, sent=4, mac=[4, 0, 0, 0]),
                topology(t, 1, [(A, B, -80, 90), (B, "self", -60, 200)]),
                {
                    "type": "zs_duplicates",
                    "t": t,
                    "overflow": 1,
                    "entries": [{"ieee": A, "aps": 2, "nwk": 1}],
                },
            )
            clock.advance(30 * 60_000)
        await core.stop()  # open buckets go to the database

    async def second_run() -> dict[str, dict[str, Any]]:
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        out = {p: await _history(core, period=p) for p in ("1h", "24h", "7d", "14d")}
        out["device"] = await _history(core, period="24h", ieee=A)
        await core.stop()
        return out

    asyncio.run(first_run())
    clock.advance(60_000)
    result = asyncio.run(second_run())
    windows = {"1h": 2, "24h": 48, "7d": 7 * 48, "14d": 10 * 48}
    for period, n in windows.items():
        view = result[period]
        assert view["summary"]["sent"] == 14 * n, period
        assert view["summary"]["retried"] == 3 * n
        assert view["summary"]["noack"] == n
        assert view["summary"]["dup_aps"] == 2 * n
        assert view["instance"]["dup_overflow"] == n
        assert view["instance"]["topo_reads"] == n
    assert result["1h"]["resolution_ms"] == BUCKET_MS
    assert result["7d"]["resolution_ms"] == 3_600_000
    assert len(result["14d"]["buckets"]) == 10 * 24
    worst = result["24h"]["devices"][0]
    assert (worst["ieee"], worst["retried_pct"], worst["noack_pct"]) == (A, 30.0, 10.0)
    device = result["device"]
    assert device["ieee"] == A
    assert device["summary"]["sent"] == 10 * 48
    assert device["summary"]["topo_rssi_mean"] == -80.0
    assert device["summary"]["topo_direct_pct"] == 0.0
    assert {b["last_hop"] for b in device["buckets"]} == {B}
    assert "devices" not in device


def test_no_jump_at_a_coordinator_restart_or_at_the_counter_limits() -> None:
    async def run() -> dict[str, Any]:
        clock = ManualClock(NOW)
        core = _core(MemoryStorage(), clock)
        await core.start()
        z2m = Collector(core, clock)
        t = clock.now_ms()
        big = 2**31 - 1
        await z2m.send(
            status(t, "on"),
            link(t, A, sent=big, mac=[big, 0, 0, 0], noack=0),
            topology(t, 0xFFFF, [(A, "self", -128, 255)]),
            {
                "type": "zs_duplicates",
                "t": t,
                "overflow": 0xFFFF,
                "entries": [{"ieee": A, "aps": 255, "nwk": 255}],
            },
        )
        # The coordinator restarts: negotiated again, its table generation starts over
        # and its windows start empty. The collector sends window counts, never running
        # totals, so nothing is subtracted and nothing jumps.
        clock.advance(60_000)
        t = clock.now_ms()
        await z2m.send(status(t, "starting"))
        clock.advance(10_000)
        t = clock.now_ms()
        await z2m.send(
            status(t, "on"),
            link(t, A, sent=1, mac=[0, 0, 0, 1], noack=0),
            topology(t, 0, [(A, "self", -60, 200)]),
            {
                "type": "zs_duplicates",
                "t": t,
                "overflow": 0,
                "entries": [{"ieee": A, "aps": 1, "nwk": 0}],
            },
        )
        view = await _history(core, period="1h")
        await core.stop()
        return view

    view = asyncio.run(run())
    big = 2**31 - 1
    summary = view["summary"]
    assert summary["sent"] == big + 1
    assert summary["mac"] == [big, 0, 0, 1]
    assert summary["dup_aps"] == 256
    assert summary["topo_rssi_min"] == -128
    assert view["instance"]["dup_overflow"] == 0xFFFF
    assert all(v >= 0 for b in view["buckets"] for v in (b["sent"], b["retried"], b["dup_aps"]))


def test_buckets_wait_until_closed_and_are_written_once() -> None:
    history = ZsHistory()
    history.add_link(INSTANCE_ID, NOW + 1_000, link(NOW, A, sent=2, mac=[2, 0, 0, 0]))
    history.add_link(INSTANCE_ID, NOW + 61_000, link(NOW, A, sent=3, mac=[3, 0, 0, 0]))
    assert history.take_closed(NOW + BUCKET_MS + CLOSE_DELAY_MS - 1) == []
    [row] = history.take_closed(NOW + BUCKET_MS + CLOSE_DELAY_MS)
    assert (row.ieee, row.bucket, row.values["sent"]) == (A, NOW, 5)
    assert len(history) == 0


def _rows() -> list[ZsBucket]:
    rows = []
    for i in range(24):
        bucket = NOW - DAY + i * BUCKET_MS * 7
        for ieee, sent in ((A, 10 + i), (B, 3)):
            values = {"n": sent, "sent": sent, "mac1": i % 3, "noack": 1, "rssi_n": 2,
                      "rssi_sum": -150, "rssi_min": -80 - i, "topo_n": 1,
                      "topo_rssi_sum": -70, "topo_lqi_sum": 100, "topo_direct": 1,
                      "topo_rssi_min": -70, "topo_lqi_min": 100}  # fmt: skip
            rows.append(ZsBucket(INSTANCE_ID, ieee, bucket, values, "self", bucket))
        rows.append(
            ZsBucket(
                INSTANCE_ID, None, bucket, {"topo_reads": 1, "topo_entries": 2}, instance_level=True
            )
        )
    return rows


def test_database_and_memory_answer_alike(tmp_path: Path) -> None:
    async def run() -> list[dict[str, Any]]:
        clock = ManualClock(NOW)
        sqlite = SqliteStorage(tmp_path / "azd.db", clock)
        memory = MemoryStorage()
        await sqlite.open()
        out = []
        for storage in (sqlite, memory):
            storage.append_zerostack(_rows())
            storage.append_zerostack(_rows()[:3])  # added to the stored buckets
            for ieee in (None, A):
                rows = await storage.query_zerostack(ZsQuery(INSTANCE_ID, NOW - DAY, NOW, ieee))
                out.append(
                    history_view(
                        rows, period="24h", start=NOW - DAY, end=NOW, size=3_600_000, ieee=ieee
                    )
                )
        await sqlite.close()
        return out

    db_all, db_a, mem_all, mem_a = asyncio.run(run())
    assert db_all == mem_all
    assert db_a == mem_a
    assert db_all["summary"]["sent"] == sum(10 + i + 3 for i in range(24)) + 10 + 3
    assert db_a["summary"]["rssi_min"] == -103


def test_one_device_is_read_bucket_by_bucket(tmp_path: Path) -> None:
    db = sqlite3.connect(tmp_path / "plan.db", autocommit=True)
    migrate(db)
    plan = " ".join(
        str(row[-1])
        for row in db.execute(
            "EXPLAIN QUERY PLAN " + ZS_DEVICE_SQL, (0, BUCKET_MS, BUCKET_MS, DAY, 1)
        )
    )
    db.close()
    assert "SEARCH z USING PRIMARY KEY (bucket=? AND device_id=?)" in plan, plan


def test_an_older_database_gets_the_tables_and_keeps_its_data(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    db = sqlite3.connect(path, autocommit=True)
    assert migrate(db, target=5) == [1, 2, 3, 4, 5]
    db.execute(
        "INSERT INTO events (id, instance_id, type, at, certainty, summary, devices, details) "
        "VALUES ('ev-1', ?, 'stabilized', ?, 'observed', 'old', '[]', '{}')",
        (INSTANCE_ID, NOW - DAY),
    )
    db.close()

    async def run() -> tuple[list[int], int, int]:
        storage = SqliteStorage(path, ManualClock(NOW))
        await storage.open()
        storage.append_zerostack(_rows())
        await storage.flush()
        events = await storage.recent_events(INSTANCE_ID, 10)
        rows = await storage.query_zerostack(ZsQuery(INSTANCE_ID, NOW - DAY, NOW))
        await storage.close()
        return storage.migrated_to, len(events), len(rows.series)

    migrated, events, buckets = asyncio.run(run())
    assert migrated == [6, 7, 8]
    assert events == 1
    assert buckets == 24


def test_retention_and_size_limit_include_the_history(tmp_path: Path) -> None:
    async def run() -> tuple[int, int, int]:
        clock = ManualClock(NOW)
        storage = SqliteStorage(
            tmp_path / "azd.db", clock, StorageSettings(rollup_5m_retention_days=1)
        )
        await storage.open()
        old = [
            ZsBucket(INSTANCE_ID, A, NOW - 3 * DAY + i * BUCKET_MS, {"sent": 1}) for i in range(30)
        ]
        storage.append_zerostack(old + _rows())
        await storage.flush()
        assert await storage.maintain(None)
        kept = await storage.query_zerostack(ZsQuery(INSTANCE_ID, NOW - 4 * DAY, NOW + DAY, A))
        purged = storage.stats()["purged_before"]["zs"]
        await storage.close()
        return len(kept.series), purged, min(b.bucket for b in kept.series)

    kept, purged, oldest = asyncio.run(run())
    assert kept == 24, "older than the 5-minute retention are gone"
    assert NOW - 3 * DAY < purged <= NOW - DAY
    assert oldest >= NOW - DAY


def test_size_per_bucket(tmp_path: Path) -> None:
    """Rough storage need: one device for one day (288 buckets), measured in the file."""

    async def run() -> tuple[int, int]:
        storage = SqliteStorage(tmp_path / "azd.db", ManualClock(NOW))
        await storage.open()
        await storage.flush()
        before = storage.stats()["used_bytes"]
        rows = []
        for d in range(100):
            ieee = f"0x00124b00000{d:05x}"
            for i in range(288):
                values = {"n": 6, "sent": 6, "mac1": 1, "noack": 0, "aps": 0, "rssi_n": 6,
                          "rssi_sum": -420, "rssi_min": -75, "topo_n": 1, "topo_rssi_sum": -71,
                          "topo_lqi_sum": 150, "topo_direct": 1, "topo_rssi_min": -71,
                          "topo_lqi_min": 150}  # fmt: skip
                rows.append(
                    ZsBucket(INSTANCE_ID, ieee, NOW - DAY + i * BUCKET_MS, values, "self", 0)
                )
        for start in range(0, len(rows), 10_000):
            storage.append_zerostack(rows[start : start + 10_000])
            await storage.flush()
        after = storage.stats()["used_bytes"]
        await storage.close()
        return after - before, len(rows)

    grown, count = asyncio.run(run())
    per_row = grown / count
    # Measured 2026-12-24: about 60 bytes per device and 5 minutes (see DATENMODELL.md).
    assert per_row < 90, per_row


# -- hourly sums, gaps, limits and the fallback ------------------------------------------

HOUR = 3_600_000


def _set(clock: ManualClock, at: int) -> None:
    clock.advance(at - clock.now_ms())


def _device_rows(start: int, count: int, devices: int = 3) -> list[ZsBucket]:
    rows = []
    for i in range(count):
        bucket = start + i * BUCKET_MS
        for d in range(devices):
            values = {"n": 4 + d, "sent": 4 + d, "mac1": i % 2, "noack": 1, "rssi_n": 3,
                      "rssi_sum": -210, "rssi_min": -70 - i % 7 - d, "topo_n": 1,
                      "topo_rssi_sum": -60 - d, "topo_lqi_sum": 120, "topo_direct": d % 2,
                      "topo_rssi_min": -60 - d, "topo_lqi_min": 120}  # fmt: skip
            rows.append(ZsBucket(INSTANCE_ID, f"0x00124b00000000{d:02x}", bucket, values))
    return rows


def _view(rows: Any, start: int, end: int, size: int) -> dict[str, Any]:
    return history_view(rows, period="14d", start=start, end=end, size=size, ieee=None)


def test_closed_hours_are_summed_once_and_late_buckets_reach_both_tables(tmp_path: Path) -> None:
    """The 7- and 14-day views of all devices read hourly sums; they answer exactly
    like the 5-minute buckets, also with a late window for an hour already summed."""
    start = NOW - 2 * DAY

    async def run() -> tuple[list[dict[str, Any]], int, int]:
        clock = ManualClock(start)
        sqlite = SqliteStorage(tmp_path / "azd.db", clock)
        memory = MemoryStorage()
        await sqlite.open()
        # Every 5 minutes the closed bucket, written in the next flush as in operation;
        # the last half hour is not summed yet.
        for i in range(2 * 288 - 6):
            rows = _device_rows(start + i * BUCKET_MS, 1)
            _set(clock, start + (i + 1) * BUCKET_MS + CLOSE_DELAY_MS)
            sqlite.append_zerostack(rows)
            memory.append_zerostack(rows)
            await sqlite.flush()
        late = _device_rows(start + 3 * HOUR + BUCKET_MS, 1, devices=2)
        sqlite.append_zerostack(late)
        memory.append_zerostack(late)
        await sqlite.flush()
        out = []
        end = clock.now_ms()
        for size in (HOUR, BUCKET_MS):
            query = ZsQuery(INSTANCE_ID, start, end, None, size)
            for storage in (sqlite, memory):
                out.append(_view(await storage.query_zerostack(query), start, end, size))
        await sqlite.close()
        with sqlite3.connect(tmp_path / "azd.db") as db:
            hours = db.execute("SELECT count(DISTINCT hour) FROM zs_hours").fetchone()[0]
            until = db.execute("SELECT value FROM meta WHERE key = 'zs_hours_until'").fetchone()
        return out, hours, int(until[0])

    (db_h, mem_h, db_5, mem_5), hours, until = asyncio.run(run())
    assert db_h == mem_h
    assert db_5 == mem_5
    assert db_h["summary"] == db_5["summary"]
    assert db_h["summary"]["sent"] == (2 * 288 - 6) * (4 + 5 + 6) + 4 + 5
    assert len(db_h["buckets"]) == 48
    assert hours == 47, "the last hour is only in the bucket table"
    assert until == NOW - HOUR


def test_hourly_sums_follow_retention_hour_by_hour(tmp_path: Path) -> None:
    async def run() -> tuple[int, int, int]:
        clock = ManualClock(NOW - 2 * DAY)
        storage = SqliteStorage(
            tmp_path / "azd.db", clock, StorageSettings(rollup_5m_retention_days=1)
        )
        await storage.open()
        storage.append_zerostack(_device_rows(NOW - 2 * DAY, 2 * 288))
        _set(clock, NOW)
        await storage.flush()
        # The cutoff lies inside an hour: the hourly sum of that hour stays until all
        # of its buckets are gone, and the run ends (no endless loop on it).
        _set(clock, NOW + 30 * 60_000)
        assert await storage.maintain(None)
        await storage.close()
        with sqlite3.connect(tmp_path / "azd.db") as db:
            oldest_hour = db.execute("SELECT min(hour) FROM zs_hours").fetchone()[0]
            oldest_bucket = db.execute("SELECT min(bucket) FROM zs_buckets").fetchone()[0]
            purged = db.execute("SELECT value FROM meta WHERE key = 'purged_zs'").fetchone()[0]
        return oldest_hour, oldest_bucket, purged

    oldest_hour, oldest_bucket, purged = asyncio.run(run())
    cutoff = NOW + 30 * 60_000 - DAY
    assert purged == cutoff
    assert oldest_bucket == cutoff
    assert oldest_hour == cutoff - cutoff % HOUR


def test_size_limit_deletes_the_history_with_its_hourly_sums(tmp_path: Path) -> None:
    async def run() -> tuple[int, int, int]:
        clock = ManualClock(NOW - 3 * DAY)
        storage = SqliteStorage(tmp_path / "azd.db", clock, StorageSettings(max_size_mb=16))
        await storage.open()
        rows = _device_rows(NOW - 3 * DAY, 3 * 288, devices=120)
        for begin in range(0, len(rows), 15_000):
            storage.append_zerostack(rows[begin : begin + 15_000])
            await storage.flush()
        _set(clock, NOW)
        storage.append_zerostack(_device_rows(NOW - BUCKET_MS, 1, devices=120))
        await storage.flush()
        with sqlite3.connect(tmp_path / "azd.db") as db:
            before = db.execute("SELECT count(*) FROM zs_hours").fetchone()[0]
        storage._settings = StorageSettings(max_size_mb=16)
        # Shrink below the default limit as if it had been lowered: 4 MB.
        await storage._call(storage._db.shrink_step, 4 * 1024 * 1024, 20_000, NOW)
        await storage.close()
        with sqlite3.connect(tmp_path / "azd.db") as db:
            after = db.execute("SELECT count(*) FROM zs_hours").fetchone()[0]
            oldest = db.execute("SELECT min(bucket) FROM zs_buckets").fetchone()[0]
        return before, after, oldest

    before, after, oldest = asyncio.run(run())
    assert before > 0
    assert after == before - 120, "the oldest hour went with its buckets"
    assert oldest == NOW - 3 * DAY + HOUR


def test_a_version_6_file_gets_hourly_sums_of_its_history(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    rows = _device_rows(NOW - DAY, 288)

    async def fill() -> None:
        db = sqlite3.connect(path, autocommit=True)
        assert migrate(db, target=6) == [1, 2, 3, 4, 5, 6]
        db.close()

    asyncio.run(fill())
    # Rows written as by the version-6 code: only the 5-minute table.
    db = sqlite3.connect(path, autocommit=True)
    for d in range(3):
        db.execute(
            "INSERT INTO devices (id, instance_id, ieee) VALUES (?, ?, ?)",
            (d + 1, INSTANCE_ID, f"0x00124b00000000{d:02x}"),
        )
    for row in rows:
        v = row.values
        db.execute(
            "INSERT INTO zs_buckets (bucket, device_id, n, sent, fail, noack, aps, mac1, mac2, "
            "mac3, rssi_n, rssi_sum, rssi_min, dup_aps, dup_nwk, topo_n, topo_rssi_sum, "
            "topo_rssi_min, topo_lqi_sum, topo_lqi_min, topo_direct) "
            "VALUES (?, ?, ?, ?, 0, ?, 0, ?, 0, 0, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?)",
            (row.bucket, int(str(row.ieee)[-2:], 16) + 1, v["n"], v["sent"], v["noack"], v["mac1"],
             v["rssi_n"], v["rssi_sum"], v["rssi_min"], v["topo_n"], v["topo_rssi_sum"],
             v["topo_rssi_min"], v["topo_lqi_sum"], v["topo_lqi_min"], v["topo_direct"]),
        )  # fmt: skip
    db.execute("INSERT INTO zs_instance VALUES (?, ?, 1, 2, 3)", (NOW - DAY, INSTANCE_ID))
    db.close()

    async def run() -> tuple[list[int], dict[str, Any], dict[str, Any]]:
        storage = SqliteStorage(path, ManualClock(NOW + 2 * 60_000))
        await storage.open()
        query = ZsQuery(INSTANCE_ID, NOW - DAY, NOW + 2 * 60_000, None, HOUR)
        stored = _view(await storage.query_zerostack(query), NOW - DAY, NOW, HOUR)
        await storage.close()
        memory = MemoryStorage()
        memory.append_zerostack(rows)
        memory.append_zerostack(
            [ZsBucket(INSTANCE_ID, None, NOW - DAY, {"dup_overflow": 1, "topo_reads": 2,
                                                     "topo_entries": 3}, instance_level=True)]
        )  # fmt: skip
        expected = _view(await memory.query_zerostack(query), NOW - DAY, NOW, HOUR)
        return storage.migrated_to, stored, expected

    migrated, stored, expected = asyncio.run(run())
    assert migrated == [7, 8]
    assert stored == expected
    assert stored["instance"]["dropped"] == 0
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT count(*) FROM zs_hours").fetchone()[0] == 23 * 3


def test_a_full_buffer_is_counted_and_shown_as_a_gap(tmp_path: Path) -> None:
    async def run() -> tuple[dict[str, Any], dict[str, Any]]:
        clock = ManualClock(NOW)
        storage = SqliteStorage(tmp_path / "azd.db", clock)
        await storage.open()
        rows = _device_rows(NOW - DAY, 288, devices=25)  # 7 200 per call
        for _ in range(3):
            storage.append_zerostack(rows)
        assert storage.stats()["buffered_zerostack"] == ZS_BUFFER_LIMIT
        await storage.flush()
        query = ZsQuery(INSTANCE_ID, NOW - DAY, NOW, None, HOUR)
        view = _view(await storage.query_zerostack(query), NOW - DAY, NOW, HOUR)
        stats = dict(storage.stats())
        await storage.close()
        return view, stats

    view, stats = asyncio.run(run())
    lost = 3 * 7_200 - ZS_BUFFER_LIMIT
    assert stats["dropped_zerostack"] == lost
    assert view["instance"]["dropped"] == lost
    assert view["complete"] is False


def test_a_cancelled_write_keeps_the_buckets_and_writes_none_twice(tmp_path: Path) -> None:
    async def run() -> tuple[int, int, int]:
        storage = SqliteStorage(tmp_path / "azd.db", ManualClock(NOW))
        await storage.open()
        real_write = storage._db.write
        entered, release = threading.Event(), threading.Event()
        calls = {"n": 0, "fail": True}

        def blocked(*args: Any) -> dict[str, Any]:
            calls["n"] += 1
            entered.set()
            assert release.wait(10)
            if calls["fail"]:
                raise sqlite3.OperationalError("disk I/O error")
            return real_write(*args)

        storage._db.write = blocked  # type: ignore[method-assign,assignment]
        storage.append_zerostack(_device_rows(NOW - HOUR, 12))
        # First a failing write that is cancelled: everything goes back.
        task = asyncio.create_task(storage.flush())
        assert await asyncio.to_thread(entered.wait, 10)
        task.cancel()
        release.set()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        back = storage.stats()["buffered_zerostack"]
        # Then a write that finishes although cancelled: nothing goes back.
        entered.clear()
        release.clear()
        calls["fail"] = False
        task = asyncio.create_task(storage.flush())
        assert await asyncio.to_thread(entered.wait, 10)
        task.cancel()
        release.set()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        left = storage.stats()["buffered_zerostack"]
        storage._db.write = real_write  # type: ignore[method-assign]
        await storage.close()
        with sqlite3.connect(tmp_path / "azd.db") as db:
            sent = db.execute("SELECT sum(sent) FROM zs_buckets").fetchone()[0]
        return back, left, sent

    back, left, sent = asyncio.run(run())
    assert back == 36
    assert left == 0
    assert sent == 12 * (4 + 5 + 6), "written exactly once"


def test_a_bucket_the_database_refuses_is_dropped_alone(tmp_path: Path) -> None:
    async def run() -> tuple[dict[str, Any], int]:
        storage = SqliteStorage(tmp_path / "azd.db", ManualClock(NOW))
        await storage.open()
        rows = _device_rows(NOW - HOUR, 4)
        rows[5].values["sent"] = 2**70  # beyond SQLite's integers
        storage.append_zerostack(rows)
        await storage.flush()
        view = _view(
            await storage.query_zerostack(ZsQuery(INSTANCE_ID, NOW - HOUR, NOW)),
            NOW - HOUR,
            NOW,
            BUCKET_MS,
        )
        stats = dict(storage.stats())
        await storage.close()
        return view, stats["dropped_zerostack"]

    view, dropped = asyncio.run(run())
    assert dropped == 1
    assert view["instance"]["dropped"] == 1
    assert view["summary"]["topo_n"] == 11


def test_buffered_buckets_go_to_the_memory_fallback(tmp_path: Path) -> None:
    clock = ManualClock(NOW)
    failed = SqliteStorage(tmp_path / "azd.db", clock)
    core = _core(failed, clock)
    failed.append_zerostack(_device_rows(NOW - HOUR, 2))
    core._use_fallback_storage(failed, StorageError("cannot be opened"))
    fallback = core.services.storage
    assert isinstance(fallback, MemoryStorage)
    rows = asyncio.run(fallback.query_zerostack(ZsQuery(INSTANCE_ID, NOW - HOUR, NOW)))
    assert sum(b.values["sent"] for b in rows.series) == 2 * (4 + 5 + 6)
    assert failed.stats()["buffered_zerostack"] == 0


def test_memory_drops_the_oldest_buckets_at_its_limit() -> None:
    memory = MemoryStorage(max_observations=10)
    memory.append_zerostack(_device_rows(NOW, 6, devices=2))  # 12 rows
    assert len(memory.zerostack) == 10
    assert memory.zerostack_purged_before == NOW + 1
    assert min(k[2] for k in memory.zerostack) == NOW + BUCKET_MS


def test_period_must_be_a_known_text() -> None:
    async def run() -> list[Any]:
        clock = ManualClock(NOW)
        core = _core(MemoryStorage(), clock)
        await core.start()
        out = []
        for period in (["14d"], {"p": 1}, 14, "2d"):
            request = ApiRequest("1", "zerostack/history", {"instance_id": INSTANCE_ID,
                                                             "period": period})  # fmt: skip
            response = await core.api.handle(request, READER)
            out.append(response.error.code if response.error else None)
        await core.stop()
        return out

    assert asyncio.run(run()) == ["invalid_request"] * 4
