"""Response time series for charts and the compact ``stats/summary``."""

from __future__ import annotations

import asyncio
import itertools
import sqlite3
from pathlib import Path
from typing import Any

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest, ErrorCode
from azd_core.config import StorageSettings
from azd_core.metrics.histogram import class_index, percentile
from azd_core.metrics.series import MAX_POINTS
from azd_core.model import (
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage, database
from azd_core.storage.aggregate import choose_resolution, slice_ms
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, make_config

MINUTE = 60_000
HOUR = 60 * MINUTE
DAY = 24 * HOUR
#: Aligned to the hour (and to 5 minutes).
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
NOW = T0 + 2 * DAY
DEVICE = DeviceKey(INSTANCE_ID, "0x00124b0000000001")
OTHER = DeviceKey(INSTANCE_ID, "0x00124b0000000002")


def _rtt(at: int, ms: float, device: DeviceKey = DEVICE) -> Observation:
    return Observation(
        device, ObservationKind.ROUND_TRIP_TIME, at, ms, Unit.MILLISECONDS,
        Provenance.MEASURED, "collector_request_timer",
    )  # fmt: skip


def _outcome(at: int, value: str, device: DeviceKey = DEVICE) -> Observation:
    return Observation(
        device, ObservationKind.REQUEST_OUTCOME, at, value, Unit.RAW,
        Provenance.MEASURED, "collector_request",
    )  # fmt: skip


def _answered(at: int, ms: float, device: DeviceKey = DEVICE) -> list[Observation]:
    return [_outcome(at, "ok", device), _rtt(at, ms, device)]


def _core(storage: Any, clock: ManualClock) -> Core:
    cfg = make_config()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.REPLAY, cfg, services)


async def _handle(core: Core, command: str, params: dict[str, Any]) -> Any:
    return await core.api.handle(ApiRequest("1", command, params), READER)


def _run(
    observations: list[Observation],
    calls: list[tuple[str, dict[str, Any]]],
    storage: Any = None,
    events: list[DiagnosticEvent] | None = None,
) -> list[Any]:
    storage = storage if storage is not None else MemoryStorage()
    core = _core(storage, ManualClock(NOW))

    async def work() -> list[Any]:
        await core.start()
        await storage.append_observations(observations)
        if events:
            await storage.append_events(events)
        try:
            out = []
            for command, params in calls:
                response = await _handle(core, command, {"instance_id": INSTANCE_ID, **params})
                out.append(response.error.code if response.error else response.result)
            return out
        finally:
            await core.stop()

    return asyncio.run(work())


def _series(observations: list[Observation], **params: Any) -> dict[str, Any]:
    (result,) = _run(observations, [("stats/series", params)])
    assert isinstance(result, dict), result
    return result


def _point_at(result: dict[str, Any], at: int) -> dict[str, Any]:
    (point,) = [p for p in result["points"] if p["start"] <= at < p["end"]]
    assert isinstance(point, dict)
    return point


def test_slice_width_keeps_every_period_at_or_below_the_point_limit() -> None:
    for span, bucket in ((HOUR, 300_000), (DAY, 300_000), (7 * DAY, HOUR), (14 * DAY, HOUR)):
        for limit in (1, 150, MAX_POINTS):
            width = slice_ms(0, span, bucket, limit)
            assert width % bucket == 0
            assert span / width <= limit
    assert slice_ms(0, DAY, 300_000, 150) == 600_000  # 24 h: 144 slices of 10 min
    assert slice_ms(0, 14 * DAY, HOUR, 150) == 3 * HOUR  # 14 d: 112 slices


def test_points_cover_the_period_without_holes_and_name_their_resolution() -> None:
    for period, resolution, max_slices in (
        ("1h", "5m", 13),
        ("24h", "5m", 150),
        ("14d", "1h", 150),
    ):
        result = _series([], period=period)
        points = result["points"]
        assert result["resolution"] == resolution
        assert 1 <= len(points) <= max_slices
        assert points[0]["start"] == result["start"]
        assert points[-1]["end"] == result["end"]
        assert all(a["end"] == b["start"] for a, b in itertools.pairwise(points))
        # without data no value and no zero.
        assert result["state"] == "no_data"
        assert all(p["p50"] is None and p["p95"] is None for p in points)
    result = _series([], period="14d", max_points=MAX_POINTS)
    assert len(result["points"]) <= MAX_POINTS


def test_median_and_p95_per_slice_follow_the_summary_method() -> None:
    at = NOW - 30 * MINUTE
    values = [10.0] * 8 + [400.0, 900.0]
    observations = [o for i, ms in enumerate(values) for o in _answered(at + i * 1000, ms)]
    result = _series(observations, period="1h")
    point = _point_at(result, at)
    hist: dict[int, int] = {}
    for ms in values:
        hist[class_index(ms)] = hist.get(class_index(ms), 0) + 1
    assert point["state"] == "ok"
    assert point["n"] == 10
    assert point["p50"] == round(percentile(hist, 0.5, 900.0) or 0, 1)
    assert point["p95"] == round(percentile(hist, 0.95, 900.0) or 0, 1)
    assert point["max"] == 900.0
    assert (point["attempts"], point["unanswered"]) == (10, 0)
    assert result["state"] == "ok"
    assert result["unit"] == "ms"
    assert result["provenance"] == ["measured"]


def test_devices_add_up_in_the_instance_series() -> None:
    at = NOW - 20 * MINUTE
    observations = [o for i in range(5) for o in _answered(at + i, 10.0)]
    observations += [o for i in range(5) for o in _answered(at + i, 400.0, OTHER)]
    instance = _series(observations, period="1h")
    one = _series(observations, period="1h", ieee=DEVICE.ieee)
    assert _point_at(instance, at)["n"] == 10
    assert instance["devices"] == 2
    assert _point_at(one, at)["n"] == 5
    assert _point_at(one, at)["max"] == 10.0  # only the values of this device


def test_too_few_values_give_no_value_but_the_count() -> None:
    # min_samples 5 -> 4 values are too few, 5 are enough.
    at = NOW - 40 * MINUTE
    later = NOW - 10 * MINUTE
    observations = [o for i in range(4) for o in _answered(at + i, 20.0)]
    observations += [o for i in range(5) for o in _answered(later + i, 20.0)]
    result = _series(observations, period="1h")
    few = _point_at(result, at)
    enough = _point_at(result, later)
    assert few["state"] == "insufficient_data"
    assert (few["p50"], few["p95"], few["n"]) == (None, None, 4)
    assert few["reason"] == "too few values (4 of 5)"
    assert enough["state"] == "ok"
    assert enough["p50"] is not None


def test_a_slice_without_any_answer_is_an_outage() -> None:
    # min_samples 5 -> 5 unanswered requests are an outage, 4 are too few.
    at = NOW - 25 * MINUTE
    early = NOW - 45 * MINUTE
    observations = [_outcome(at + i, "timeout") for i in range(5)]
    few = [_outcome(early + i, "no_ack") for i in range(4)]
    result = _series(observations + few, period="1h")
    point = _point_at(result, at)
    assert point["state"] == "outage"
    assert (point["attempts"], point["unanswered"]) == (5, 5)
    assert point["p50"] is None
    below = _point_at(result, early)
    assert below["state"] == "insufficient_data"
    assert below["reason"] == "too few requests (4 of 5), none answered"
    assert result["state"] == "insufficient_data"
    # Partly answered: no outage, but the unanswered requests are named.
    mixed = _series(
        observations + [o for i in range(5) for o in _answered(at + 100 + i, 30.0)], period="1h"
    )
    point = _point_at(mixed, at)
    assert point["state"] == "ok"
    assert (point["attempts"], point["unanswered"]) == (10, 5)


def test_an_open_recording_gap_lasts_to_the_end_of_the_period() -> None:
    gap = DiagnosticEvent(
        instance_id=INSTANCE_ID,
        type=EventType.DATA_GAP,
        at=NOW - 20 * MINUTE,
        certainty=Certainty.OBSERVED,
        summary="collector silent",
        details={"source": "collector", "from": NOW - 20 * MINUTE},
    )
    (result,) = _run([], [("stats/series", {"period": "1h"})], events=[gap])
    assert _point_at(result, NOW - 5 * MINUTE)["state"] == "not_recorded"
    assert _point_at(result, NOW - 40 * MINUTE)["state"] == "no_data"


def test_a_recording_gap_is_not_recorded_and_no_outage() -> None:
    gap = DiagnosticEvent(
        instance_id=INSTANCE_ID,
        type=EventType.DATA_GAP,
        at=NOW - 40 * MINUTE,
        certainty=Certainty.OBSERVED,
        summary="dropped",
        details={"source": "storage_buffer", "from": NOW - 40 * MINUTE, "to": NOW - 30 * MINUTE},
    )
    (result,) = _run([], [("stats/series", {"period": "1h"})], events=[gap])
    inside = _point_at(result, NOW - 35 * MINUTE)
    outside = _point_at(result, NOW - 10 * MINUTE)
    assert inside["state"] == "not_recorded"
    assert "storage_buffer" in inside["reason"]
    assert outside["state"] == "no_data"
    assert result["complete"] is False
    assert [g["reason"] for g in result["gaps"]] == ["storage_buffer"]


def test_without_round_trip_capability_the_series_says_not_supported() -> None:
    storage = MemoryStorage()
    core = _core(storage, ManualClock(NOW))

    async def work() -> dict[str, Any]:
        await core.start()
        try:
            # Same mapping as stats/summary: the capability state of system/status.
            original = core.status

            def patched() -> dict[str, Any]:
                status = original()
                for instance in status["instances"]:
                    instance["capabilities"] = [
                        {"name": "round_trips", "state": "unsupported", "reason": "x"}
                    ]
                return status

            core.status = patched  # type: ignore[method-assign]
            response = await _handle(core, "stats/series", {"instance_id": INSTANCE_ID})
            assert response.error is None
            result: dict[str, Any] = response.result
            return result
        finally:
            await core.stop()

    result = asyncio.run(work())
    assert result["state"] == "not_supported"
    assert "round_trips" in result["reason"]


def test_registration_and_input_errors() -> None:
    calls: list[tuple[str, dict[str, Any]]] = [("system/info", {})]
    for bad in (
        {"max_points": 0},
        {"max_points": MAX_POINTS + 1},
        {"max_points": True},
        {"period": "2d"},
        {"ieee": "nope"},
        {"ieee": "0x00124b00000000ff"},
        {"include_devices": "no"},
    ):
        command = "stats/summary" if "include_devices" in bad else "stats/series"
        calls.append((command, bad))
    info, *codes = _run([], calls)
    (spec,) = [c for c in info["commands"] if c["name"] == "stats/series"]
    assert (spec["kind"], spec["permission"], spec["impact"]) == ("query", "read", "none")
    assert codes == [ErrorCode.INVALID_REQUEST] * 5 + [ErrorCode.NOT_FOUND] + [
        ErrorCode.INVALID_REQUEST
    ]


def test_compact_summary_leaves_out_devices_but_keeps_the_instance_values() -> None:
    at = NOW - 20 * MINUTE
    observations = [o for i in range(6) for o in _answered(at + i, 15.0)]
    full, compact = _run(
        observations,
        [
            ("stats/summary", {"period": "1h"}),
            ("stats/summary", {"period": "1h", "include_devices": False}),
        ],
    )
    assert compact["devices"] is None
    assert full["devices"]
    assert compact["network"] == full["network"]


def _mixed(devices: list[DeviceKey], days: int) -> list[Observation]:
    """Answers, timeouts and some values without histogram across ``days`` before NOW."""
    out: list[Observation] = []
    for index, device in enumerate(devices):
        for step in range(days * 24 * 12):  # every 5 minutes
            at = NOW - step * 5 * MINUTE - 7_000 * index
            if (step + index) % 9 == 0:
                out.append(_outcome(at, "timeout", device))
            else:
                out += _answered(at, 5.0 + (step * 37 + index * 101) % 900, device)
    return out


def _comparable(result: dict[str, Any]) -> dict[str, Any]:
    """``result`` with float sums rounded: SQL adds them in another order."""
    for item in result["series"]:
        for agg in [item["summary"], *item.get("buckets", ())]:
            for key in ("sum", "mean"):
                if agg[key] is not None:
                    agg[key] = round(agg[key], 6)
    return result


def test_slices_summed_in_sql_equal_the_memory_storage(tmp_path: Path) -> None:
    """Written, open and late-added intervals give the same slices as the reference."""
    devices = [DeviceKey(INSTANCE_ID, f"0x00124b{i:010x}") for i in range(5)]
    observations = _mixed(devices, 8)
    late = [o for o in observations if NOW - 3 * HOUR <= o.at < NOW - 2 * HOUR][::3]
    sqlite_storage = SqliteStorage(tmp_path / "a.db", ManualClock(NOW))
    memory = MemoryStorage()
    queries = [
        StatsQuery(INSTANCE_ID, NOW - span, NOW, ieee=ieee, kind=kind, max_slices=slices)
        for span in (HOUR, DAY, 2 * DAY, 7 * DAY)
        for ieee in (None, devices[2].ieee, "0x00124b00000000ff")
        for kind in (ObservationKind.ROUND_TRIP_TIME, ObservationKind.REQUEST_OUTCOME, None)
        for slices in (1, 7, 150)
    ]

    async def work() -> list[tuple[dict[str, Any], dict[str, Any]]]:
        await sqlite_storage.open()
        try:
            await sqlite_storage.append_observations(observations)
            await sqlite_storage.flush()  # older intervals written, the last ones open
            await sqlite_storage.append_observations(late)  # added to written rows
            await memory.append_observations(observations + late)
            return [
                (
                    _comparable(await sqlite_storage.query_stats(q)),
                    _comparable(await memory.query_stats(q)),
                )
                for q in queries
            ]
        finally:
            await sqlite_storage.close()

    results = asyncio.run(work())
    for query, (stored, in_memory) in zip(queries, results, strict=True):
        assert stored == in_memory, query
        assert stored["next_cursor"] is None
        assert all(item["ieee"] is None for item in stored["series"])
        assert all(len(item["buckets"]) <= (query.max_slices or 0) for item in stored["series"])
    some = [s for s, _ in results if s["series"] and s["series"][0]["kind"] == "round_trip_time"]
    assert {item["devices"] for s in some for item in s["series"]} >= {1, 5}


def test_series_is_equal_in_sqlite_and_memory(tmp_path: Path) -> None:
    devices = [DeviceKey(INSTANCE_ID, f"0x00124b{i:010x}") for i in range(4)]
    observations = _mixed(devices, 8)
    calls: list[tuple[str, dict[str, Any]]] = [
        ("stats/series", {"period": period, **extra})
        for period in ("1h", "24h", "7d", "14d")
        for extra in ({}, {"ieee": devices[1].ieee}, {"max_points": 7})
    ]
    stored = _run(observations, calls, storage=SqliteStorage(tmp_path / "a.db", ManualClock(NOW)))
    assert stored == _run(observations, calls)
    # Whole instance from 24 h on: enough values per slice (one device has too few).
    assert [r["state"] for r in stored[3::3]] == ["ok"] * 3
    assert [r["devices"] for r in stored[3:6]] == [4, 1, 4]


def test_slice_queries_use_the_primary_key(tmp_path: Path) -> None:
    storage = SqliteStorage(tmp_path / "azd.db", ManualClock(NOW))

    async def work() -> None:
        await storage.open()
        await storage.append_observations(_answered(NOW - HOUR, 1.0))
        await storage.close()

    asyncio.run(work())
    key = "PRIMARY KEY (resolution=? AND device_id=? AND bucket>? AND bucket<?)"
    with sqlite3.connect(tmp_path / "azd.db") as db:
        for devices, target in (("device_id = ?", 1), (database._INSTANCE_DEVICES, INSTANCE_ID)):
            for sql in (database.SLICE_SQL, database.SLICE_VALUES_SQL, database.SLICE_HIST_SQL):
                args = (0, 0, 600_000, 600_000, 300_000, target, 0, 1)
                rows = db.execute("EXPLAIN QUERY PLAN " + sql.format(devices=devices), args)
                assert key in " | ".join(str(r[3]) for r in rows), sql
            sql = database.SLICE_DEVICES_SQL.format(devices=devices)
            rows = db.execute("EXPLAIN QUERY PLAN " + sql, (300_000, target, 0, 1))
            assert key in " | ".join(str(r[3]) for r in rows)


def _prepared(path: Path, observations: list[Observation], settings: StorageSettings) -> None:
    """Store ``observations`` with ``settings`` and apply their retention."""
    storage = SqliteStorage(path, ManualClock(NOW), settings)

    async def work() -> None:
        await storage.open()
        try:
            await storage.append_observations(observations)
            await storage.write_open_intervals()
            await storage.maintain(None)
        finally:
            await storage.close()

    asyncio.run(work())


def test_series_takes_hourly_values_once_the_five_minute_ones_are_deleted(
    tmp_path: Path,
) -> None:
    """36 h would be 5-minute values; deleted after a day, the hourly ones cover it."""
    observations = _mixed([DEVICE], 3)
    path = tmp_path / "a.db"
    _prepared(path, observations, StorageSettings(rollup_5m_retention_days=1))
    params = {"from": NOW - 36 * HOUR, "to": NOW}
    recent = {"from": NOW - 20 * HOUR, "to": NOW}
    older, newer = _run(
        [],
        [("stats/series", params), ("stats/series", recent)],
        SqliteStorage(path, ManualClock(NOW)),
    )
    assert older["resolution"] == "1h"
    assert older["complete"] is True
    assert not [g for g in older["gaps"] if g["reason"] == "retention"]
    assert older["points"][0]["state"] == "ok"  # the first hours have values
    assert newer["resolution"] == "5m"  # still kept for the last 20 hours
    assert newer["complete"] is True


def test_series_keeps_five_minute_values_if_both_are_deleted_equally(tmp_path: Path) -> None:
    observations = _mixed([DEVICE], 3)
    path = tmp_path / "a.db"
    _prepared(
        path,
        observations,
        StorageSettings(rollup_5m_retention_days=1, rollup_1h_retention_days=1),
    )
    (result,) = _run(
        [], [("stats/series", {"from": NOW - 36 * HOUR, "to": NOW})],
        SqliteStorage(path, ManualClock(NOW)),
    )  # fmt: skip
    # Both reach back about one day: no coarser values to gain, the gap is named.
    assert result["resolution"] == "5m"
    (gap,) = [g for g in result["gaps"] if g["reason"] == "retention"]
    assert gap["from"] == result["start"]
    assert NOW - 25 * HOUR <= gap["to"] <= NOW - 23 * HOUR
    assert _point_at(result, NOW - 30 * HOUR)["state"] in {"not_recorded", "no_data"}
    assert _point_at(result, NOW - 2 * HOUR)["n"] > 0


def test_resolution_with_both_deleted_inside_the_period() -> None:
    """The finer resolution wins unless the coarser one reaches further back."""
    start = NOW - 36 * HOUR
    query = StatsQuery(INSTANCE_ID, start, NOW, max_slices=150)
    five, hour = Resolution.FIVE_MINUTES, Resolution.HOUR
    assert choose_resolution(query, {five: start + 3 * HOUR, hour: start + 2 * HOUR}) is hour
    assert choose_resolution(query, {five: start + 2 * HOUR, hour: start + 3 * HOUR}) is five
    assert choose_resolution(query, {five: start + HOUR}) is hour  # hourly values complete
    # Never raw for slices, even for one device and a short span.
    one = StatsQuery(INSTANCE_ID, NOW - HOUR, NOW, ieee=DEVICE.ieee, max_slices=12)
    assert choose_resolution(one, {}) is five
