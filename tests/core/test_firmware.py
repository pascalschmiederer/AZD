"""Coordinator firmware: change detection across restarts and the before/after comparison.

A change of revision or release in ``bridge/info`` gives exactly one event, also when
AZD restarts in between; the comparison rates two equally long periods with rates
instead of sums, says "too little data" for small amounts and "not available" for
values the adapter does not deliver, and reads only stored data.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest
from azd_core.bridge import coordinator_release
from azd_core.firmware.compare import (
    SPECS,
    Verdict,
    compare_figure,
    limit_by_coverage,
    per_day,
    share,
)
from azd_core.firmware.tracker import STATE_FILE, FirmwareTracker
from azd_core.model import (
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Unit,
)
from azd_core.ports import InboundMessage, Storage
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, make_config

HOUR = 3_600_000
DAY = 24 * HOUR
#: Aligned to the hour.
NOW = 1_797_926_400_000 - 1_797_926_400_000 % HOUR
COORD = "0x00124b0000000000"
A = DeviceKey(INSTANCE_ID, "0x00124b0000000001")
B = DeviceKey(INSTANCE_ID, "0x00124b0000000002")
R1 = "0x00124b0000000101"
R2 = "0x00124b0000000102"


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


def _info(revision: int, release: tuple[int, int, int] | None = (1, 0, 4), **extra: Any) -> bytes:
    meta: dict[str, Any] = {"revision": revision, "product": 1, "transportrev": 2}
    if release is not None:
        meta.update(majorrel=release[0], minorrel=release[1], maintrel=release[2])
    return json.dumps(
        {
            "version": "2.6.0",
            "coordinator": {"type": "zStack3x0", "ieee_address": COORD, "meta": meta},
            "network": {"channel": 15, "pan_id": 6754},
            **extra,
        }
    ).encode()


async def _send_info(core: Core, clock: ManualClock, payload: bytes) -> None:
    message = InboundMessage("zigbee2mqtt/bridge/info", payload, True, clock.now_ms())
    core.ingest_bridge(INSTANCE_ID, message)
    await core.firmware.settle()


async def _call(core: Core, name: str, **params: Any) -> Any:
    params.setdefault("instance_id", INSTANCE_ID)
    response = await core.api.handle(ApiRequest("1", name, params), READER)
    assert response.error is None, response.error
    return response.result


async def _firmware_events(core: Core) -> list[dict[str, Any]]:
    page = await _call(core, "event/list", type="firmware_changed")
    return list(page["events"])


# -- detection ----------------------------------------------------------------------------


def test_one_event_per_change_also_across_restarts(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)

    async def run(*infos: bytes) -> list[dict[str, Any]]:
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        for payload in infos:
            await _send_info(core, clock, payload)
            clock.advance(60_000)
        await core.stop()
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        events = await _firmware_events(core)
        await core.stop()
        return events

    # First version ever seen: remembered, no event; other fields changing: no event.
    assert asyncio.run(run(_info(20250101), _info(20250101, permit_join=True))) == []
    # The same version after a restart: still no event.
    assert asyncio.run(run(_info(20250101))) == []
    # Updated: exactly one event with both versions, not repeated after a restart.
    events = asyncio.run(run(_info(20261218, (1, 0, 5)), _info(20261218, (1, 0, 5))))
    assert len(events) == 1
    details = events[0]["details"]
    assert (details["from_revision"], details["from_release"]) == ("20250101", "1.0.4")
    assert (details["to_revision"], details["to_release"]) == ("20261218", "1.0.5")
    assert events[0]["summary"] == (
        "Coordinator firmware changed from 1.0.4 (20250101) to 1.0.5 (20261218)."
    )
    assert asyncio.run(run(_info(20261218, (1, 0, 5)))) == events
    # Flashed while AZD was stopped: found at the first bridge/info after the start.
    events = asyncio.run(run(_info(20270101, (1, 0, 6))))
    assert [e["details"]["to_revision"] for e in events] == ["20270101", "20261218"]
    state = json.loads((tmp_path / STATE_FILE).read_text())
    entry = state["instances"][INSTANCE_ID]
    assert entry["current"]["revision"] == "20270101"
    assert [c["published"] for c in entry["changes"]] == [True, True]


def test_history_lists_changes_newest_first() -> None:
    clock = ManualClock(NOW)

    async def run() -> dict[str, Any]:
        core = _core(MemoryStorage(), clock)
        await core.start()
        await _send_info(core, clock, _info(1))
        clock.advance(HOUR)
        await _send_info(core, clock, _info(2))
        clock.advance(HOUR)
        await _send_info(core, clock, _info(3))
        result = await _call(core, "firmware/history")
        await core.stop()
        return dict(result)

    history = asyncio.run(run())
    assert history["current"]["revision"] == "3"
    assert [c["to"]["revision"] for c in history["changes"]] == ["3", "2"]
    assert history["changes"][0]["at"] == NOW + 2 * HOUR


def test_a_missing_field_is_no_change_and_a_lost_event_is_stored_at_the_next_start() -> None:
    tracker = FirmwareTracker()
    coordinator = {"type": "zStack3x0", "revision": "20250101", "release": None}
    assert tracker.observe(INSTANCE_ID, coordinator, 1) == (True, None)
    # Release now known (newer Zigbee2MQTT): same firmware, more detail.
    dirty, change = tracker.observe(INSTANCE_ID, {**coordinator, "release": "1.0.4"}, 2)
    assert (dirty, change) == (True, None)
    # Incomplete bridge/info during a start: ignored.
    assert tracker.observe(INSTANCE_ID, {"type": "zStack3x0"}, 3) == (False, None)
    dirty, change = tracker.observe(INSTANCE_ID, {**coordinator, "revision": "20261218"}, 4)
    assert change is not None
    assert change.before["release"] == "1.0.4"
    # AZD stopped before the event was stored: the state file still has it to store.
    restored = FirmwareTracker()
    restored.apply(json.loads(json.dumps(tracker.to_dict())))
    assert [c.event_id for c in restored.unpublished()] == [change.event_id]
    with pytest.raises(ValueError, match="current version is invalid"):
        restored.apply({"instances": {INSTANCE_ID: {"current": "x"}}})


def test_unstored_event_is_written_once_at_the_next_start(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)
    tracker = FirmwareTracker()
    tracker.observe(INSTANCE_ID, {"type": "z", "revision": "1", "release": None}, NOW - DAY)
    _dirty, change = tracker.observe(INSTANCE_ID, {"type": "z", "revision": "2"}, NOW - HOUR)
    assert change is not None
    (tmp_path / STATE_FILE).write_text(json.dumps(tracker.to_dict()))

    async def run() -> list[dict[str, Any]]:
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        await core.firmware.settle()
        await core.stop()
        core = _core(SqliteStorage(path, clock), clock)
        await core.start()
        await core.firmware.settle()
        events = await _firmware_events(core)
        await core.stop()
        return events

    events = asyncio.run(run())
    assert [(e["id"], e["at"]) for e in events] == [(change.event_id, NOW - HOUR)]


def test_release_comes_from_the_meta_of_each_stack() -> None:
    assert coordinator_release({"majorrel": 1, "minorrel": 0, "maintrel": 4}) == "1.0.4"
    assert coordinator_release({"major": 8, "minor": 0, "patch": 2, "revision": "8.0.2"}) == (
        "8.0.2"
    )
    assert coordinator_release({"revision": 20250101}) is None
    assert coordinator_release({"majorrel": 2, "minorrel": 7}) == "2.7"
    assert coordinator_release({"majorrel": "1", "minorrel": 0, "maintrel": 4}) is None


# -- comparison: pure rules ---------------------------------------------------------------


def test_rates_not_sums_and_small_amounts_get_no_rating() -> None:
    spec = SPECS["unanswered_share"]
    # Ten times the traffic after the update, the same share: unchanged.
    quiet, busy = share(5, 100, 30, "requests"), share(50, 1000, 30, "requests")
    assert compare_figure(spec, quiet, busy)["verdict"] == Verdict.UNCHANGED
    # Too few requests on one side: no rating.
    few = share(1, 10, 30, "requests")
    assert few["state"] == "insufficient_data"
    assert compare_figure(spec, quiet, few)["verdict"] == Verdict.INSUFFICIENT
    # Counts per recorded day: 4 in half a day equals 8 in a whole day.
    rejoins = SPECS["rejoins_per_day"]
    half, whole = per_day(4, DAY // 2), per_day(8, DAY)
    result = compare_figure(rejoins, half, whole)
    assert (result["diff"], result["verdict"]) == (0.0, Verdict.UNCHANGED)
    # Two events against none: too few to rate; none on both sides: unchanged.
    assert compare_figure(rejoins, per_day(0, DAY), per_day(2, DAY))["verdict"] == (
        Verdict.INSUFFICIENT
    )
    assert compare_figure(rejoins, per_day(0, DAY), per_day(0, DAY))["verdict"] == (
        Verdict.UNCHANGED
    )
    # A side recorded for less than half its period is not rated.
    limited = limit_by_coverage(per_day(10, DAY), 30.0)
    assert (limited["state"], limited["value"]) == ("insufficient_data", None)
    worse = compare_figure(rejoins, per_day(2, DAY), per_day(20, DAY))
    assert (worse["diff"], worse["diff_pct"], worse["verdict"]) == (18.0, 900.0, Verdict.WORSE)


# -- comparison: command ------------------------------------------------------------------


def _obs(device: DeviceKey, kind: ObservationKind, at: int, value: Any, unit: Unit) -> Observation:
    return Observation(device, kind, at, value, unit, Provenance.MEASURED, "test")


def _period(start: int, *, rtt: float, timeouts: int, routes: list[str]) -> list[Observation]:
    """One answered request a minute for 24 h, ``timeouts`` failed ones, route records."""
    out = []
    for i in range(24 * 60):
        at = start + i * 60_000
        device = A if i % 2 else B
        out.append(_obs(device, ObservationKind.ROUND_TRIP_TIME, at, rtt, Unit.MILLISECONDS))
        out.append(_obs(device, ObservationKind.REQUEST_OUTCOME, at, "ok", Unit.RAW))
    for i in range(timeouts):
        at = start + i * 600_000 + 30_000
        out.append(_obs(A, ObservationKind.REQUEST_OUTCOME, at, "timeout", Unit.RAW))
    for i, chain in enumerate(routes):
        out.append(_obs(A, ObservationKind.ROUTE_RECORD, start + i * HOUR, chain, Unit.RAW))
    return out


def test_compare_rates_both_periods_from_stored_data_only() -> None:
    clock = ManualClock(NOW)
    update = NOW - 2 * DAY

    async def run() -> dict[str, Any]:
        storage = MemoryStorage()
        core = _core(storage, clock)
        await core.start()
        before = _period(update - DAY, rtt=80.0, timeouts=40, routes=[R1, R2, R1, R2, R1, R2])
        after = _period(update + HOUR, rtt=40.0, timeouts=4, routes=[R1, R1, R1])
        await storage.append_observations(before + after)
        outage = DiagnosticEvent(
            INSTANCE_ID,
            EventType.MASS_OUTAGE,
            update - 3 * HOUR,
            Certainty.OBSERVED,
            "Many devices offline.",
        )
        await storage.append_events([outage])
        result = await _call(
            core,
            "firmware/compare",
            before_from=update - DAY,
            after_from=update + HOUR,
            span_ms=DAY,
        )
        await core.stop()
        return dict(result)

    result = asyncio.run(run())
    figures = {f["key"]: f for f in result["figures"]}
    median = figures["response_median"]
    assert median["verdict"] == "better"
    assert median["before"]["value"] > median["after"]["value"]
    assert median["diff_pct"] is not None
    assert median["diff_pct"] < 0
    assert figures["unanswered_share"]["verdict"] == "better"
    assert figures["route_changes_per_day"]["before"]["count"] == 5
    assert figures["route_changes_per_day"]["after"]["count"] == 0
    assert figures["route_changes_per_day"]["verdict"] == "better"
    assert figures["disturbances_per_day"]["before"]["count"] == 1
    # One outage against none: too few events to rate.
    assert figures["disturbances_per_day"]["verdict"] == "insufficient_data"
    # Without ZeroStack telemetry and without retry counts these are not delivered.
    assert figures["mac_retry_share"]["verdict"] == "not_available"
    assert figures["noack_share"]["verdict"] == "not_available"
    assert figures["retries_per_request"]["after"]["state"] == "no_data"
    assert result["before"]["coverage_pct"] == 100.0
    assert result["after"]["coverage_pct"] == 100.0
    assert sum(result["counts"].values()) == len(result["figures"])


def test_compare_without_data_says_too_little_and_checks_the_periods() -> None:
    clock = ManualClock(NOW)

    async def run() -> tuple[dict[str, Any], list[str]]:
        core = _core(MemoryStorage(), clock)
        await core.start()
        empty = await _call(
            core, "firmware/compare", before_from=NOW - 3 * DAY, after_from=NOW - DAY, span_ms=DAY
        )
        errors = []
        for params in (
            {"before_from": NOW - DAY, "after_from": NOW - DAY + HOUR, "span_ms": DAY},
            {"before_from": NOW - DAY, "after_from": NOW + HOUR, "span_ms": HOUR},
            {"before_from": NOW - DAY, "after_from": NOW - HOUR, "span_ms": 60_000},
        ):
            request = ApiRequest("1", "firmware/compare", {"instance_id": INSTANCE_ID, **params})
            response = await core.api.handle(request, READER)
            assert response.error is not None
            errors.append(str(response.error.code))
        await core.stop()
        return dict(empty), errors

    empty, errors = asyncio.run(run())
    assert errors == ["invalid_request"] * 3
    verdicts = {f["key"]: f["verdict"] for f in empty["figures"]}
    assert verdicts["response_median"] == "insufficient_data"
    assert verdicts["mac_retry_share"] == "not_available"
    assert empty["before"]["coverage_pct"] == 0.0
    assert empty["change"] is None
