"""Key metrics and statistics: histograms, percentiles, ``stats/summary``."""

from __future__ import annotations

import asyncio
import json
import math
import re
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.adapters.replay import RecordedMessage, ReplayTransport
from azd_core.api import ApiRequest, ErrorCode
from azd_core.config import (
    CONFIG_SCHEMA_VERSION,
    ConfigError,
    CoreConfig,
    MetricsSettings,
    StorageSettings,
    parse_config,
)
from azd_core.metrics.catalog import CATALOG
from azd_core.metrics.compute import Disturbance, stable_since, summarize
from azd_core.metrics.histogram import BOUNDS, class_index, class_range, percentile
from azd_core.model import (
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    ModelError,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.ports import InboundMessage
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage, database
from azd_core.storage.schema import migrate
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, CoreFactory, make_config

ROOT = Path(__file__).resolve().parents[2]
HOUR = 3_600_000
DAY = 24 * HOUR
#: Aligned to the hour (and to 5 minutes).
T0 = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
DEVICE = DeviceKey(INSTANCE_ID, "0x00124b0000000001")
OTHER = DeviceKey(INSTANCE_ID, "0x00124b0000000002")
TOPIC = "zigbee2mqtt/bridge/azd/events"


def _rtt(at: int, ms: float, device: DeviceKey = DEVICE) -> Observation:
    return Observation(
        device,
        ObservationKind.ROUND_TRIP_TIME,
        at,
        ms,
        Unit.MILLISECONDS,
        Provenance.MEASURED,
        "collector_request_timer",
    )


def _outcome(at: int, value: str, device: DeviceKey = DEVICE) -> Observation:
    return Observation(
        device,
        ObservationKind.REQUEST_OUTCOME,
        at,
        value,
        Unit.RAW,
        Provenance.MEASURED,
        "collector_request",
    )


def _summary_query(start: int, end: int, **kw: Any) -> StatsQuery:
    return StatsQuery(INSTANCE_ID, start, end, summary_only=True, **kw)


def _settings(**kw: int) -> MetricsSettings:
    return MetricsSettings(**kw)


def _metrics(result: dict[str, Any], ieee: str = DEVICE.ieee, **kw: Any) -> dict[str, Any]:
    out = summarize(
        result,
        settings=kw.pop("settings", MetricsSettings()),
        capabilities=kw.pop("capabilities", {}),
        ingest=kw.pop("ingest", None),
        devices=kw.pop("devices", [ieee]),
    )
    (device,) = [d for d in out["devices"] if d["ieee"] == ieee]
    metrics: dict[str, Any] = device["metrics"]
    return metrics


def _memory_result(observations: list[Observation], start: int, end: int) -> dict[str, Any]:
    storage = MemoryStorage()

    async def work() -> dict[str, Any]:
        await storage.append_observations(observations)
        return await storage.query_stats(_summary_query(start, end))

    return asyncio.run(work())


# -- histogram and percentiles -----------------------------------------


def test_classes_match_the_former_project() -> None:
    former = (5, 10, 20, 35, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000)
    assert (*former, 5000, 10000) == BOUNDS
    # (BOUNDS[i-1], BOUNDS[i]]: the bound itself belongs to the lower class.
    assert class_index(0) == 0
    assert class_index(5) == 0
    assert class_index(5.01) == 1
    assert class_index(10_000) == 17
    assert class_index(10_000.5) == 18
    assert class_range(18) == (10_000.0, None)


def test_percentile_of_a_reference_histogram_equals_the_former_project() -> None:
    # Former project: latency.percentile({"2": 3, "4": 5, "7": 2}, q, 130.0).
    hist = {2: 3, 4: 5, 7: 2}
    assert percentile(hist, 0.5, 130.0) == pytest.approx(41.0)
    assert percentile(hist, 0.95, 130.0) == pytest.approx(122.5)
    assert percentile(hist, 1.0, 130.0) == 130.0
    assert percentile({3: 1}, 0.5, 27.0) == 27.0  # one value is exact
    assert percentile({18: 4}, 0.5, 20_000.0) == pytest.approx(15_000.0)  # overflow class
    assert percentile({}, 0.5, None) is None  # empty: null, never 0


@pytest.mark.parametrize(
    "values",
    [
        [float(v) for v in range(1, 1001)],  # uniform 1..1000 ms
        [float(10 + (v % 7) * 3 + (400 if v % 20 == 0 else 0)) for v in range(500)],  # skewed
    ],
    ids=["uniform", "skewed"],
)
def test_percentiles_of_known_distributions_stay_within_one_class(values: list[float]) -> None:
    observations = [_rtt(T0 + i, v) for i, v in enumerate(values)]
    result = _memory_result(observations, T0, T0 + HOUR)
    metric = _metrics(result)["response_time"]
    ordered = sorted(values)
    for key, q in (("p50", 0.5), ("p95", 0.95)):
        exact = ordered[max(0, math.ceil(q * len(ordered)) - 1)]  # nearest rank
        low, high = class_range(class_index(exact))
        width = (high or max(values)) - low
        assert abs(metric[key] - exact) <= width, (key, metric[key], exact)
        assert metric[f"{key}_class"][0] <= metric[key]
    assert metric["max"] == max(values)
    assert metric["state"] == "ok"


# -- SQLite and memory give the same numbers for every period --------------------


def _two_weeks() -> list[Observation]:
    """Four requests an hour over 14 days for two devices, every eighth one failing."""
    out: list[Observation] = []
    for hour in range(14 * 24):
        for i in range(4):
            at = T0 + hour * HOUR + i * 15 * 60_000
            for device, base in ((DEVICE, 20.0), (OTHER, 300.0)):
                failed = (hour * 4 + i) % 8 == 0
                out.append(_outcome(at, "timeout" if failed else "ok", device))
                if not failed:
                    out.append(_rtt(at, base + (hour % 24) * 3 + i, device))
    return out


def test_summary_for_every_period_is_equal_in_sqlite_and_memory_with_short_raw_retention(
    tmp_path: Path,
) -> None:
    observations = _two_weeks()
    now = T0 + 14 * DAY
    clock = ManualClock(now)
    sqlite_storage = SqliteStorage(
        tmp_path / "azd.db", clock, StorageSettings(raw_retention_hours=6)
    )
    memory = MemoryStorage()

    async def work() -> dict[str, tuple[dict[str, Any], dict[str, Any]]]:
        await sqlite_storage.open()
        try:
            await sqlite_storage.append_observations(observations)
            await sqlite_storage.flush()
            await sqlite_storage.write_open_intervals()
            await sqlite_storage.maintain(None)  # raw values older than 6 h are deleted
            await memory.append_observations(observations)
            out = {}
            for label, span in (("1h", HOUR), ("24h", DAY), ("7d", 7 * DAY), ("14d", 14 * DAY)):
                query = _summary_query(now - span, now)
                out[label] = (
                    await sqlite_storage.query_stats(query),
                    await memory.query_stats(query),
                )
            return out
        finally:
            await sqlite_storage.close()

    results = asyncio.run(work())
    assert sqlite_storage.stats()["purged_before"]["raw"] > T0
    for label, (stored, in_memory) in results.items():
        assert stored["resolution"] == ("5m" if label in ("1h", "24h") else "1h")
        assert stored["series"] == in_memory["series"], label
        assert stored["device_intervals"] == in_memory["device_intervals"], label
        metrics = _metrics(stored)
        if label == "1h":  # four requests: below the minimum amount
            assert metrics["response_time"]["state"] == "insufficient_data"
            continue
        assert metrics["response_time"]["state"] == "ok", label
        assert metrics["response_time"]["p50"] is not None
        assert metrics["requests"]["success_rate"] == pytest.approx(87.5, abs=5), label
        assert metrics["availability"]["share"] is not None


def test_stats_query_aggregates_carry_the_histogram_of_durations() -> None:
    result = _memory_result([_rtt(T0, 12.0), _rtt(T0 + 1, 40.0), _outcome(T0, "ok")], T0, T0 + HOUR)
    by_kind = {s["kind"]: s["summary"] for s in result["series"]}
    assert by_kind["round_trip_time"]["histogram"] == {"2": 1, "4": 1}
    assert "histogram" not in by_kind["request_outcome"]  # other aggregates keep their layout


# -- minimum amount, missing values -----------------------------------------


def test_below_the_minimum_amount_there_is_no_percentile_but_n_of_m() -> None:
    four = _memory_result([_rtt(T0 + i, 30.0 + i) for i in range(4)], T0, T0 + HOUR)
    metric = _metrics(four)["response_time"]
    assert metric["state"] == "insufficient_data"
    assert metric["p50"] is None
    assert metric["p95"] is None
    assert (metric["n"], metric["min_samples"]) == (4, 5)
    assert "4 of 5" in metric["reason"]
    five = _memory_result([_rtt(T0 + i, 30.0 + i) for i in range(5)], T0, T0 + HOUR)
    assert _metrics(five)["response_time"]["state"] == "ok"
    # Configurable: with a minimum of 4 the four values are enough.
    assert _metrics(four, settings=_settings(min_samples=4))["response_time"]["state"] == "ok"


def test_rates_need_the_minimum_amount_of_requests() -> None:
    obs = [_outcome(T0 + i, "ok") for i in range(3)] + [_outcome(T0 + 9, "timeout")]
    metrics = _metrics(_memory_result(obs, T0, T0 + HOUR))
    assert metrics["requests"]["state"] == "insufficient_data"
    assert metrics["requests"]["success_rate"] is None
    assert metrics["requests"]["attempts"] == 4
    assert metrics["unanswered_requests"]["count"] == 1
    assert metrics["unanswered_requests"]["share"] is None
    obs.append(_outcome(T0 + 10, "ok"))
    metrics = _metrics(_memory_result(obs, T0, T0 + HOUR))
    assert metrics["requests"]["success_rate"] == 80.0
    assert metrics["unanswered_requests"]["share"] == 20.0


def test_without_any_data_no_metric_is_zero_healthy_or_successful() -> None:
    empty = _memory_result([], T0, T0 + HOUR)
    metrics = _metrics(empty)
    assert set(metrics) == {k for k, d in CATALOG.items() if "device" in d.scopes}
    for key, metric in metrics.items():
        assert metric["state"] != "ok", key
        assert metric["reason"], key
        for field in ("p50", "p95", "success_rate", "share", "rate", "mean", "missed_pct"):
            assert metric.get(field) is None, (key, field)


# -- loss kinds kept apart, gaps, provenance ------------------


def _batch(seq: int, t: int, events: list[dict[str, Any]], run: str = "run-a") -> RecordedMessage:
    payload = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": run, "version": "0.0.52"},
        "seq": seq,
        "sent_at": t,
        "dropped": 0,
        "events": events,
    }
    return RecordedMessage(TOPIC, json.dumps(payload).encode(), False, t + 100)


def _request(t: int, outcome: str, **extra: Any) -> dict[str, Any]:
    return {"type": "request_done", "t": t, "ieee": DEVICE.ieee, "outcome": outcome, **extra}


def _loss_replay(now: int) -> list[RecordedMessage]:
    """One case of every loss kind, a lost batch and an invalid event."""
    t = now - 30 * 60_000
    caps = {"round_trips": "available", "retries": "available", "sequence": "available"}
    first = [
        {"type": "capabilities", "t": t, "caps": caps},
        {"type": "address_seen", "t": t, "ieee": DEVICE.ieee, "nwk": 0x1A2B},
    ]
    first += [_request(t + i, "ok", rtt_ms=40 + i, retries=0) for i in range(5)]
    first += [
        _request(t + 10, "timeout"),
        _request(t + 11, "no_route"),
        _request(t + 12, "no_ack", retries=2),
        _request(t + 13, "expired"),
        _request(t + 14, "busy"),
        _request(t + 15, "other"),
        _request(t + 16, "other", confirms=[{"ms": 3000, "failure": "srsp_timeout"}]),
    ]
    # Report numbering: 0, 1, 2, then 5 (two missed reports).
    first += [
        {"type": "frame_rx", "t": t + 30 + i, "nwk": 0x1A2B, "ieee": DEVICE.ieee, "lqi": 120,
         "src_ep": 1, "zcl_tsn": tsn}
        for i, tsn in enumerate((0, 1, 2, 5))
    ]  # fmt: skip
    second = [{"type": "request_done", "t": t + 20}]  # invalid: not evaluable
    # seq 1 is missing: a data gap of the collector.
    return [_batch(0, t, first), _batch(2, t + 60_000, second)]


def _core_with(storage: Any, clock: ManualClock, config: CoreConfig | None = None) -> Core:
    cfg = config or make_config()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.REPLAY, cfg, services)


async def _call(core: Core, command: str, **params: Any) -> Any:
    response = await core.api.handle(ApiRequest("1", command, params), READER)
    assert response.error is None, response.error
    return response.result


def _replay_summary(storage: Any, period: str = "1h") -> dict[str, Any]:
    now = T0 + 2 * HOUR
    clock = ManualClock(now)
    core = _core_with(storage, clock)
    transport = ReplayTransport(_loss_replay(now))

    async def work() -> dict[str, Any]:
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await transport.run()
        try:
            result: dict[str, Any] = await _call(
                core, "stats/summary", instance_id=INSTANCE_ID, period=period
            )
            return result
        finally:
            await core.stop()

    return asyncio.run(work())


@pytest.mark.parametrize("backend", ["memory", "sqlite"])
def test_every_loss_kind_is_its_own_metric(tmp_path: Path, backend: str) -> None:
    storage = (
        MemoryStorage()
        if backend == "memory"
        else SqliteStorage(tmp_path / "azd.db", ManualClock(T0 + 2 * HOUR))
    )
    summary = _replay_summary(storage)
    (device,) = [d for d in summary["devices"] if d["ieee"] == DEVICE.ieee]
    m = device["metrics"]
    assert m["requests"]["attempts"] == 12
    assert m["requests"]["ok"] == 5
    assert m["requests"]["success_rate"] == pytest.approx(41.7)
    assert m["unanswered_requests"]["count"] == 7
    assert m["timeouts"]["count"] == 1
    assert m["error_classes"]["counts"] == {
        "no_route": 1,
        "no_ack": 1,
        "expired": 1,
        "busy": 1,
        "other": 1,
        "coordinator_timeout": 1,
    }
    assert m["retries"]["total"] == 2
    assert m["retries"]["requests"] == 6
    # requests without an expected answer are not reported by contract v1.
    assert m["unconfirmed_requests"]["state"] == "not_supported"
    # Missing reports follow the profile: without inventory the fallback battery
    # profile expects a report every 1500 min, and the device was just heard.
    assert m["missing_reports"]["state"] == "ok"
    assert (m["missing_reports"]["interval_min"], m["missing_reports"]["count"]) == (1500, 0)
    # Lost reports are their own figure (here below the 50 counted frames needed).
    assert (m["report_gaps"]["counted"], m["report_gaps"]["gap"]) == (3, 1)
    assert m["report_gaps"]["state"] == "insufficient_data"
    network = summary["network"]
    # The same kinds for the instance (per instance).
    assert network["unanswered_requests"]["count"] == 7
    assert network["response_time"]["n"] == 5
    assert network["response_time"]["p50"] == m["response_time"]["p50"]
    assert network["data_gaps"]["count"] == 1
    assert network["data_gaps"]["reasons"] == {"collector": 1}
    assert network["not_evaluable_messages"]["counts"]["events_invalid"] == 1
    assert network["not_evaluable_messages"]["scope"] == "since_core_start"
    # the gap makes the period incomplete, but it is no loss and no outage.
    assert summary["complete"] is False
    assert m["response_time"]["complete"] is False
    assert m["response_time"]["incomplete_reason"] == "collector"
    # no sum is called packet loss.
    assert "loss" not in json.dumps(summary)


def test_a_data_gap_is_no_loss_and_no_outage() -> None:
    now = T0 + DAY
    slots = [T0 + i * 5 * 60_000 for i in range(12)]  # first hour
    slots += [T0 + 3 * HOUR + i * 5 * 60_000 for i in range(12)]  # fourth hour
    observations = [_outcome(at, "ok") for at in slots] + [_rtt(at, 20.0) for at in slots]
    storage = MemoryStorage()
    gap = DiagnosticEvent(
        instance_id=INSTANCE_ID,
        type=EventType.DATA_GAP,
        at=T0 + HOUR,
        certainty=Certainty.OBSERVED,
        summary="dropped",
        details={"source": "storage_buffer", "from": T0 + HOUR, "to": T0 + 3 * HOUR},
    )

    async def work() -> dict[str, Any]:
        await storage.append_observations(observations)
        await storage.append_events([gap])
        return await storage.query_stats(_summary_query(T0, T0 + 4 * HOUR))

    result = asyncio.run(work())
    del now
    m = _metrics(result)
    assert m["unanswered_requests"]["count"] == 0
    assert m["requests"]["success_rate"] == 100.0
    # 48 intervals, 24 inside the gap are not recorded: all 24 recorded have data.
    assert m["availability"]["intervals_recorded"] == 24
    assert m["availability"]["share"] == 100.0
    assert m["availability"]["complete"] is False
    assert m["availability"]["incomplete_reason"] == "storage_buffer"


def test_estimated_hops_are_never_reported_as_measured() -> None:
    def hop(at: int, value: int, provenance: Provenance, quality: Quality) -> Observation:
        return Observation(
            DEVICE, ObservationKind.HOP_COUNT, at, value, Unit.HOPS, provenance, "m", quality
        )

    direct = [hop(T0 + i, 1, Provenance.DERIVED, Quality.GOOD) for i in range(5)]
    estimated = [hop(T0 + 10 + i, 3, Provenance.ESTIMATED, Quality.LIMITED) for i in range(2)]
    m = _metrics(_memory_result(direct, T0, T0 + HOUR))["hop_count"]
    assert m["provenance"] == ["derived"]
    m = _metrics(_memory_result(direct + estimated, T0, T0 + HOUR))["hop_count"]
    assert (m["direct"], m["estimated"]) == (5, 2)
    assert m["provenance"] == ["derived", "estimated"]
    assert "measured" not in m["provenance"]


def test_every_metric_has_a_provenance() -> None:
    m = _metrics(_memory_result([_rtt(T0, 10.0)], T0, T0 + HOUR))
    for key, metric in m.items():
        assert metric["provenance"], key
        assert set(metric["provenance"]) <= {"measured", "coordinator", "derived", "estimated"}


# -- report numbering -----------------------------------------------------


def _reports(ok: int, gap: int, missed_each: int = 1, other: int = 0) -> list[Observation]:
    def obs(i: int, kind: ObservationKind, value: Any, unit: Unit) -> Observation:
        return Observation(DEVICE, kind, T0 + i, value, unit, Provenance.DERIVED, "zcl_tsn")

    out = [obs(i, ObservationKind.REPORT_SEQUENCE, "ok", Unit.RAW) for i in range(ok)]
    out += [obs(ok + i, ObservationKind.REPORT_SEQUENCE, "gap", Unit.RAW) for i in range(gap)]
    out += [obs(500 + i, ObservationKind.REPORT_SEQUENCE, "other", Unit.RAW) for i in range(other)]
    out += [
        obs(ok + i, ObservationKind.REPORTS_MISSED, missed_each, Unit.COUNT) for i in range(gap)
    ]
    return out


def test_lost_reports_need_enough_counted_frames_and_a_regular_counter() -> None:
    def metric(observations: list[Observation]) -> dict[str, Any]:
        metric: dict[str, Any] = _metrics(_memory_result(observations, T0, T0 + HOUR))[
            "report_gaps"
        ]
        return metric

    below = metric(_reports(45, 4))  # 49 counted
    assert below["state"] == "insufficient_data"
    assert below["missed"] is None
    trusted = metric(_reports(45, 5))  # 50 counted, 90 % ok
    assert trusted["state"] == "ok"
    assert trusted["missed"] == 5
    assert trusted["missed_pct"] == pytest.approx(round(5 / 55 * 100, 1))
    irregular = metric(_reports(44, 6))  # 88 % ok
    assert irregular["state"] == "not_countable"
    assert irregular["missed"] is None
    assert irregular["missed_pct"] is None


def test_without_collector_support_the_metric_says_not_supported() -> None:
    # a replay without the extended telemetry; the other metrics still work.
    result = _memory_result([_rtt(T0 + i, 20.0) for i in range(6)], T0, T0 + HOUR)
    caps = {"sequence": "unsupported", "retries": "unsupported", "rssi": "unsupported"}
    m = _metrics(result, capabilities=caps)
    assert m["report_gaps"]["state"] == "not_supported"
    assert m["retries"]["state"] == "not_supported"
    assert m["signal_strength"]["state"] == "not_supported"
    assert "sequence" in m["report_gaps"]["reason"]
    assert m["response_time"]["state"] == "ok"


# -- stable since -----------------------------------------------------------


def test_stable_since() -> None:
    now = T0 + 10 * HOUR
    common = {"now": now, "min_history_ms": HOUR}
    # No history long enough: too little data (59 min below, 60 min enough).
    short = stable_since(history_start=now - 59 * 60_000, disturbances=[], gaps=[], **common)
    assert short["state"] == "insufficient_data"
    enough = stable_since(history_start=now - HOUR, disturbances=[], gaps=[], **common)
    assert (enough["since"], enough["qualifier"]) == (now - HOUR, "at_least")
    # The end of the last disturbance.
    end = T0 + 4 * HOUR
    calm = stable_since(history_start=T0, disturbances=[(T0 + HOUR, end)], gaps=[], **common)
    assert (calm["since"], calm["qualifier"], calm["stable"]) == (end, "exact", True)
    # A recording gap after it: only "at least since the end of the gap".
    gap = (T0 + 6 * HOUR, T0 + 7 * HOUR)
    after_gap = stable_since(
        history_start=T0, disturbances=[(T0 + HOUR, end)], gaps=[gap], **common
    )
    assert (after_gap["since"], after_gap["qualifier"]) == (T0 + 7 * HOUR, "at_least")
    # A gap without end: unknown.
    open_gap = stable_since(
        history_start=T0, disturbances=[(T0 + HOUR, end)], gaps=[(T0 + 8 * HOUR, None)], **common
    )
    assert open_gap["state"] == "no_data"
    assert open_gap["since"] is None
    # Still disturbed: not stable.
    ongoing = stable_since(history_start=T0, disturbances=[(T0 + HOUR, None)], gaps=[], **common)
    assert ongoing["stable"] is False
    assert ongoing["since"] is None
    # Without a known source it is still disturbed, but nothing can be named.
    assert (ongoing["open"], ongoing["disturbed_since"]) == ([], T0 + HOUR)


def test_stable_since_names_the_open_disturbances() -> None:
    now = T0 + 10 * HOUR
    out = stable_since(
        now=now,
        min_history_ms=HOUR,
        history_start=T0,
        disturbances=[
            Disturbance(T0 + HOUR, T0 + 2 * HOUR, "0xb"),  # closed: not listed
            Disturbance(T0 + 5 * HOUR, None, "0xb", "warning"),
            Disturbance(T0 + 3 * HOUR, None, "0xa", "warning"),
            Disturbance(T0 + 4 * HOUR, None, "0xc", "critical"),
            Disturbance(T0 + 6 * HOUR, None, kind="z2m_offline"),
            Disturbance(T0 + 2 * HOUR, None, kind="coordinator_unresponsive"),
            Disturbance(T0 + 7 * HOUR, None, kind="coordinator_unresponsive"),
        ],
        gaps=[(T0 + 8 * HOUR, None)],  # an open disturbance outweighs an open gap
    )
    assert (out["state"], out["stable"], out["since"]) == ("ok", False, None)
    assert out["disturbed_since"] == T0 + 2 * HOUR
    assert out["open"] == [
        {
            "type": "device_rating",
            "since": T0 + 3 * HOUR,
            "counts": {"warning": 2, "critical": 1},
            "devices": {"warning": ["0xa", "0xb"], "critical": ["0xc"]},
        },
        {"type": "infrastructure", "kind": "coordinator_unresponsive", "since": T0 + 2 * HOUR},
        {"type": "infrastructure", "kind": "z2m_offline", "since": T0 + 6 * HOUR},
    ]
    # Stable again: nothing open.
    calm = stable_since(
        now=now,
        min_history_ms=HOUR,
        history_start=T0,
        disturbances=[Disturbance(T0 + HOUR, T0 + 2 * HOUR, kind="z2m_offline")],
        gaps=[],
    )
    assert (calm["stable"], calm["open"], calm["disturbed_since"]) == (True, [], None)


def test_network_stable_since_waits_for_the_diagnosis_engine() -> None:
    out = summarize(
        _memory_result([], T0, T0 + HOUR), settings=MetricsSettings(), capabilities={}, ingest=None
    )
    metric = out["network"]["stable_since"]
    assert metric["state"] == "unavailable"
    assert metric["since"] is None


# -- API: same period for every metric, registration, errors ---------------------


def test_all_metrics_of_a_summary_name_the_same_period() -> None:
    storage = MemoryStorage()
    for period in ("1h", "24h"):
        summary = _replay_summary(storage, period)
        assert summary["period"] == period
        start, end = summary["start"], summary["end"]
        assert end - start >= (HOUR if period == "1h" else 24 * HOUR)
        for device in summary["devices"]:
            for key, metric in device["metrics"].items():
                assert (metric["start"], metric["end"]) == (start, end), (period, key)
        for key in ("data_gaps", "stable_since"):
            metric = summary["network"][key]
            assert (metric["start"], metric["end"]) == (start, end)


def test_stats_summary_is_a_read_only_query(make_core: CoreFactory) -> None:
    core = make_core()

    async def work() -> tuple[dict[str, Any], list[ErrorCode | None]]:
        info = await _call(core, "system/info")
        codes = []
        for params in (
            {},
            {"instance_id": INSTANCE_ID, "period": "2d"},
            {"instance_id": INSTANCE_ID, "period": "1h", "from": 1},
            {"instance_id": INSTANCE_ID, "from": 10, "to": 5},
            {"instance_id": INSTANCE_ID, "ieee": "nope"},
            {"instance_id": "00000000-0000-4000-8000-000000000009"},
        ):
            response = await core.api.handle(ApiRequest("1", "stats/summary", params), READER)
            codes.append(response.error.code if response.error else None)
        return info, codes

    info, codes = asyncio.run(work())
    (spec,) = [c for c in info["commands"] if c["name"] == "stats/summary"]
    assert (spec["kind"], spec["permission"], spec["impact"]) == ("query", "read", "none")
    assert codes == [ErrorCode.INVALID_REQUEST] * 5 + [ErrorCode.NOT_FOUND]


def test_known_devices_without_data_are_listed_with_no_data(make_core: CoreFactory) -> None:
    core = make_core()

    async def work() -> dict[str, Any]:
        await core.start()
        message = InboundMessage(
            "zigbee2mqtt/bridge/devices",
            json.dumps(
                [{"ieee_address": OTHER.ieee, "friendly_name": "Lampe", "type": "Router"}]
            ).encode(),
            True,
            T0,
        )
        core.ingest_bridge(INSTANCE_ID, message)
        try:
            result: dict[str, Any] = await _call(core, "stats/summary", instance_id=INSTANCE_ID)
            return result
        finally:
            await core.stop()

    summary = asyncio.run(work())
    (device,) = summary["devices"]
    assert device["ieee"] == OTHER.ieee
    assert device["metrics"]["response_time"]["state"] == "no_data"


# -- catalog and documentation -----------------------------------------------------


#: The metric catalog in English and German: file, section, table, first column and the
#: other required columns.
CATALOG_DOCS = (
    (
        "DATENMODELL.md",
        "Metrics",
        "Catalog",
        "Metric",
        ("Source", "Method", "Reference", "Period", "Unit", "Minimum", "Meaning"),
    ),
    (
        "DATENMODELL.de.md",
        "Kennzahlen",
        "Katalog",
        "Kennzahl",
        (
            "Quelle",
            "Methode",
            "Bezugsgröße",
            "Zeitraum",
            "Einheit",
            "Mindestmenge",
            "Aussagekraft",
        ),
    ),
)


def _catalog_table(file: str, title: str, table: str) -> str:
    text = (ROOT / "docs" / file).read_text(encoding="utf-8")
    section = text.split(f"\n## {title}", 1)[1].split("\n## ", 1)[0]
    return section.split(f"### {table}", 1)[1].split("\n### ", 1)[0]


def _documented_metrics(file: str, title: str, table: str) -> set[str]:
    text = _catalog_table(file, title, table)
    return set(re.findall(r"^\| `([a-z_]+)` \|", text, flags=re.MULTILINE))


def test_catalog_equals_the_documented_metrics_and_covers_the_output() -> None:
    for file, title, table, *_ in CATALOG_DOCS:
        assert _documented_metrics(file, title, table) == set(CATALOG), file
    summary = summarize(
        _memory_result([_rtt(T0, 1.0)], T0, T0 + HOUR),
        settings=MetricsSettings(),
        capabilities={},
        ingest={},
    )
    returned = set(summary["network"]) | {
        key for device in summary["devices"] for key in device["metrics"]
    }
    assert returned == set(CATALOG)


@pytest.mark.parametrize(("file", "title", "name", "first", "columns"), CATALOG_DOCS)
def test_documented_entries_have_every_required_column(
    file: str, title: str, name: str, first: str, columns: tuple[str, ...]
) -> None:
    table = _catalog_table(file, title, name)
    header = next(line for line in table.splitlines() if line.startswith(f"| {first}"))
    for column in columns:
        assert column in header
    for line in table.splitlines():
        if line.startswith("| `"):
            cells = [c.strip() for c in line.strip("|").split("|")]
            assert all(cells), line


# -- configuration ----------------------------------------------------------------------


def test_minimum_amounts_are_validated_configuration() -> None:
    base = {"schema_version": CONFIG_SCHEMA_VERSION, "instances": []}
    config = parse_config({**base, "metrics": {"min_samples": 10}})
    assert config.metrics.min_samples == 10
    assert config.to_dict()["metrics"]["reports_min_counted"] == 50
    assert parse_config(config.to_dict()).metrics == config.metrics
    for bad in ({"min_samples": 0}, {"reports_min_ok_pct": 101}, {"min_samples": True}):
        with pytest.raises(ConfigError):
            parse_config({**base, "metrics": bad})


# -- schema migration and query plans --------------------------------------------------------


def test_older_rollups_without_histogram_are_marked_incomplete(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    db = sqlite3.connect(path, autocommit=True)
    assert migrate(db, target=3) == [1, 2, 3]
    db.execute("INSERT INTO labels (id, text) VALUES (1, 'round_trip_time'), (2, 'ms')")
    db.execute(
        "INSERT INTO devices (id, instance_id, ieee) VALUES (7, ?, ?)", (INSTANCE_ID, DEVICE.ieee)
    )
    db.execute(
        "INSERT INTO rollups (resolution, device_id, bucket, kind_id, unit_id, count, missing, "
        "degraded, numeric, total, low, high) VALUES (300000, 7, ?, 1, 2, 20, 0, 0, 20, 800.0, "
        "10, 90)",
        (T0,),
    )
    db.close()
    storage = SqliteStorage(path, ManualClock(T0 + HOUR))

    async def work() -> dict[str, Any]:
        await storage.open()
        try:
            await storage.append_observations([_rtt(T0 + 1000 + i, 30.0) for i in range(6)])
            return await storage.query_stats(_summary_query(T0, T0 + HOUR))
        finally:
            await storage.close()

    result = asyncio.run(work())
    assert storage.migrated_to == [4, 5, 6, 7, 8]
    metric = _metrics(result)["response_time"]
    assert metric["n"] == 26
    assert metric["histogram_count"] == 6
    assert metric["state"] == "ok"
    assert metric["complete"] is False
    assert "6 of 26" in metric["incomplete_reason"]
    with sqlite3.connect(path) as check:
        rows = check.execute(
            "SELECT class, count FROM rollup_hist WHERE resolution = 300000"
        ).fetchall()
    assert rows == [(class_index(30.0), 6)]  # close() wrote the open interval


def test_summary_queries_use_the_primary_key(tmp_path: Path) -> None:
    storage = SqliteStorage(tmp_path / "azd.db", ManualClock(T0 + HOUR))

    async def work() -> None:
        await storage.open()
        await storage.append_observations([_rtt(T0, 1.0)])
        await storage.close()

    asyncio.run(work())
    with sqlite3.connect(tmp_path / "azd.db") as db:
        for sql in (
            database.ROLLUP_HIST_SQL,
            database.ROLLUP_SUM_SQL,
            database.ROLLUP_VALUES_SUM_SQL,
            database.ROLLUP_HIST_SUM_SQL,
            database.ROLLUP_BUCKETS_SQL,
        ):
            rows = db.execute("EXPLAIN QUERY PLAN " + sql, (300_000, 1, 0, 1)).fetchall()
            detail = " | ".join(str(r[3]) for r in rows)
            assert "PRIMARY KEY (resolution=? AND device_id=? AND bucket>? AND bucket<?)" in detail
        rows = db.execute(
            "EXPLAIN QUERY PLAN " + database.ROLLUP_HIST_DELETE_SQL, (300_000, 1, 0)
        ).fetchall()
        assert "PRIMARY KEY (resolution=? AND device_id=? AND bucket<?)" in str(rows)


def test_retention_deletes_histograms_with_their_rollups(tmp_path: Path) -> None:
    clock = ManualClock(T0 + 3 * DAY)
    storage = SqliteStorage(tmp_path / "azd.db", clock, StorageSettings(rollup_5m_retention_days=1))

    async def work() -> None:
        await storage.open()
        try:
            await storage.append_observations([_rtt(T0, 12.0), _rtt(T0 + 2 * DAY, 12.0)])
            await storage.flush()
            await storage.maintain(None)
        finally:
            await storage.close()

    asyncio.run(work())
    with sqlite3.connect(tmp_path / "azd.db") as db:
        buckets = {
            row[0] for row in db.execute("SELECT bucket FROM rollup_hist WHERE resolution = 300000")
        }
    assert buckets == {T0 + 2 * DAY}


def test_raw_resolution_is_refused_for_summaries() -> None:
    storage = MemoryStorage()
    with pytest.raises(ModelError):
        asyncio.run(storage.query_stats(_summary_query(T0, T0 + HOUR, resolution=Resolution.RAW)))


# -- review findings: availability, instance metrics, recovery, periods ---------------------


def test_failed_requests_are_no_sign_of_life() -> None:
    timeouts = [_outcome(T0 + i * 5 * 60_000, "timeout") for i in range(12)]
    lqi = Observation(
        OTHER, ObservationKind.LINK_QUALITY, T0, 100, Unit.LQI, Provenance.COORDINATOR, "m"
    )
    m = _metrics(_memory_result([*timeouts, lqi], T0, T0 + HOUR))
    assert m["requests"]["success_rate"] == 0.0
    assert m["availability"]["state"] == "no_data"
    assert m["availability"]["share"] is None
    answered = [*timeouts, _rtt(T0 + 1, 30.0), lqi]
    m = _metrics(_memory_result(answered, T0, T0 + HOUR))
    assert m["availability"]["intervals_with_data"] == 1


def test_availability_does_not_depend_on_the_device_filter(tmp_path: Path) -> None:
    def frame(device: DeviceKey, at: int) -> Observation:
        return Observation(
            device, ObservationKind.LINK_QUALITY, at, 90, Unit.LQI, Provenance.COORDINATOR, "m"
        )

    observations = [frame(OTHER, T0 + i * 5 * 60_000) for i in range(24)]  # two hours
    observations += [frame(DEVICE, T0 + HOUR + i * 5 * 60_000) for i in range(12)]  # 2nd hour
    storage = SqliteStorage(tmp_path / "azd.db", ManualClock(T0 + 3 * HOUR))
    memory = MemoryStorage()

    async def work() -> list[dict[str, Any]]:
        await storage.open()
        try:
            await storage.append_observations(observations)
            await memory.append_observations(observations)
            out = []
            for backend in (storage, memory):
                for ieee in (None, DEVICE.ieee):
                    query = _summary_query(T0, T0 + 2 * HOUR, ieee=ieee)
                    out.append(await backend.query_stats(query))
            return out
        finally:
            await storage.close()

    for result in asyncio.run(work()):
        assert result["recorded_intervals"] == 24
        availability = _metrics(result)["availability"]
        assert (availability["intervals_with_data"], availability["share"]) == (12, 50.0)


def test_a_restart_without_data_is_not_counted_against_devices() -> None:
    # AZD did not run in the second hour: those intervals are not recorded.
    observations = [_rtt(T0 + i * 5 * 60_000, 20.0) for i in range(12)]
    observations += [_rtt(T0 + 2 * HOUR + i * 5 * 60_000, 20.0) for i in range(12)]
    m = _metrics(_memory_result(observations, T0, T0 + 3 * HOUR))
    assert m["availability"]["intervals_recorded"] == 24
    assert m["availability"]["share"] == 100.0


def test_network_metrics_without_data_are_not_ok() -> None:
    out = summarize(
        _memory_result([], T0, T0 + HOUR), settings=MetricsSettings(), capabilities={}, ingest=None
    )
    network = out["network"]
    for key in ("response_time", "requests", "unanswered_requests", "data_gaps"):
        assert network[key]["state"] == "no_data", key
    assert network["not_evaluable_messages"]["state"] == "no_data"
    assert network["not_evaluable_messages"]["total"] is None
    assert network["data_gaps"]["count"] is None


def test_instance_percentiles_merge_the_device_histograms() -> None:
    fast = [_rtt(T0 + i, 10.0, DEVICE) for i in range(10)]
    slow = [_rtt(T0 + 100 + i, 400.0, OTHER) for i in range(10)]
    out = summarize(
        _memory_result(fast + slow, T0, T0 + HOUR),
        settings=MetricsSettings(),
        capabilities={},
        ingest={},
    )
    metric = out["network"]["response_time"]
    assert metric["n"] == 20
    assert metric["devices"] == 2
    assert metric["max"] == 400.0
    expected = percentile({class_index(10.0): 10, class_index(400.0): 10}, 0.95, 400.0)
    assert metric["p95"] == pytest.approx(expected, abs=0.05)


def test_numbers_follow_the_chosen_period() -> None:
    # One timeout 3 hours ago, all else ok: 24 h counts it, 1 h does not.
    storage = MemoryStorage()
    now = T0 + 5 * HOUR
    observations = [_outcome(now - 3 * HOUR, "timeout")]
    observations += [_outcome(now - 50 * 60_000 + i * 60_000, "ok") for i in range(10)]
    clock = ManualClock(now)
    core = _core_with(storage, clock)

    async def work() -> dict[str, dict[str, Any]]:
        await core.start()
        await storage.append_observations(observations)
        try:
            return {
                p: await _call(core, "stats/summary", instance_id=INSTANCE_ID, period=p)
                for p in ("1h", "24h")
            }
        finally:
            await core.stop()

    results = asyncio.run(work())
    short = results["1h"]["network"]["unanswered_requests"]
    long = results["24h"]["network"]["unanswered_requests"]
    assert (short["count"], short["attempts"]) == (0, 10)
    assert (long["count"], long["attempts"]) == (1, 11)
    assert short["end"] - short["start"] < long["end"] - long["start"]


def test_replay_without_extended_telemetry_says_not_supported() -> None:
    now = T0 + 2 * HOUR
    t = now - 30 * 60_000
    caps = {"round_trips": "available", "retries": "unsupported", "sequence": "unsupported"}
    events: list[dict[str, Any]] = [{"type": "capabilities", "t": t, "caps": caps}]
    events += [_request(t + i, "ok", rtt_ms=25 + i) for i in range(6)]
    storage = MemoryStorage()
    core = _core_with(storage, ManualClock(now))
    transport = ReplayTransport([_batch(0, t, events)])

    async def work() -> dict[str, Any]:
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await transport.run()
        try:
            result: dict[str, Any] = await _call(
                core, "stats/summary", instance_id=INSTANCE_ID, ieee=DEVICE.ieee
            )
            return result
        finally:
            await core.stop()

    (device,) = asyncio.run(work())["devices"]
    m = device["metrics"]
    assert m["retries"]["state"] == "not_supported"
    assert m["report_gaps"]["state"] == "not_supported"
    assert m["response_time"]["state"] == "ok"
    assert m["requests"]["success_rate"] == 100.0


def test_unknown_device_is_not_found(make_core: CoreFactory) -> None:
    core = make_core()

    async def work() -> ErrorCode | None:
        await core.start()
        params = {"instance_id": INSTANCE_ID, "ieee": "0x00124b00000000ff"}
        response = await core.api.handle(ApiRequest("1", "stats/summary", params), READER)
        await core.stop()
        return response.error.code if response.error else None

    assert asyncio.run(work()) is ErrorCode.NOT_FOUND


def test_crash_recovery_rebuilds_the_histograms(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(T0 + 2 * 60_000)
    values = [_rtt(T0 + i * 1000, 10.0 + i * 37) for i in range(40)]

    async def work() -> tuple[dict[str, Any], dict[str, Any]]:
        storage = SqliteStorage(path, clock)
        await storage.open()
        await storage.append_observations(values)
        await storage.flush()  # raw rows written, the interval is still open
        await storage._call(storage._db.close)  # crash: open intervals are lost
        assert storage._executor is not None
        storage._executor.shutdown(wait=True)
        again = SqliteStorage(path, clock)
        await again.open()
        try:
            stored = await again.query_stats(_summary_query(T0, T0 + HOUR))
        finally:
            await again.close()
        memory = MemoryStorage()
        await memory.append_observations(values)
        return stored, await memory.query_stats(_summary_query(T0, T0 + HOUR))

    stored, reference = asyncio.run(work())
    assert (
        stored["series"][0]["summary"]["histogram"]
        == reference["series"][0]["summary"]["histogram"]
    )
    assert _metrics(stored)["response_time"]["p95"] == _metrics(reference)["response_time"]["p95"]


def test_migration_fills_histograms_from_the_raw_values(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    db = sqlite3.connect(path, autocommit=True)
    assert migrate(db, target=3) == [1, 2, 3]
    db.execute(
        "INSERT INTO labels (id, text) VALUES (1, 'round_trip_time'), (2, 'ms'), "
        "(3, 'measured'), (4, 'm'), (5, 'good')"
    )
    db.execute(
        "INSERT INTO devices (id, instance_id, ieee) VALUES (7, ?, ?)", (INSTANCE_ID, DEVICE.ieee)
    )
    for i, value in enumerate((12.0, 40.0, 40.0)):
        db.execute(
            "INSERT INTO observations (device_id, kind_id, at, num, unit_id, provenance_id, "
            "method_id, quality_id) VALUES (7, 1, ?, ?, 2, 3, 4, 5)",
            (T0 + i, value),
        )
    for resolution in (300_000, 3_600_000):
        db.execute(
            "INSERT INTO rollups (resolution, device_id, bucket, kind_id, unit_id, count, "
            "missing, degraded, numeric, total, low, high) VALUES (?, 7, ?, 1, 2, 3, 0, 0, 3, "
            "92.0, 12, 40)",
            (resolution, T0),
        )
    assert migrate(db) == [4, 5, 6, 7, 8]
    rows = sorted(db.execute("SELECT resolution, class, count FROM rollup_hist").fetchall())
    db.close()
    assert rows == [(300_000, 2, 1), (300_000, 4, 2), (3_600_000, 2, 1), (3_600_000, 4, 2)]
