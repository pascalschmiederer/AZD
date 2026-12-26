"""Diagnosis engine - categories, flags, reasons, events.

Rules are checked directly with prepared metrics; behaviour over time with replay
cases (``azd_testing.diagnosis_cases``, JSON lines written to tmp) and the test
data sets. Everything runs in memory; nothing is sent anywhere.
"""

from __future__ import annotations

import asyncio
import copy
from collections.abc import Awaitable, Callable, Mapping
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.replay import RecordedMessage
from azd_core.api import ApiRequest, CommandKind, Impact
from azd_core.backend import Backend, Feature
from azd_core.diagnosis import rules
from azd_core.diagnosis.engine import DiagnosisEngine, longest_run
from azd_core.diagnosis.health import NetworkHealth
from azd_core.diagnosis.rules import Category, DeviceInput, assess, rate, rate_test
from azd_core.diagnosis.settings import EngineSettings
from azd_core.metrics.histogram import class_index
from azd_core.model import EventQuery, EventType, StatsQuery
from azd_core.ports import Permission, Principal
from azd_core.profiles.model import empty, flat, resolve
from azd_core.replay_runner import REPLAY_INSTANCE_ID, build_replay, default_config
from azd_testing.diagnosis_cases import CASES, START, write_jsonl

from .conftest import INSTANCE_ID, READER, CoreFactory

REPO = Path(__file__).resolve().parents[2]
DATASETS = REPO / "tests" / "testdaten"
MINUTE = 60_000
ENG = EngineSettings()
T0, T1 = 1_000_000, 1_000_000 + 24 * 3_600_000
WRITER = Principal("w", "writer", frozenset({Permission.READ, Permission.WRITE}))


# -- helpers --------------------------------------------------------------------------------


def _settings(profile: str | None = None, **own: Any) -> tuple[dict[str, Any], bool]:
    eff = resolve(empty(), INSTANCE_ID, profile_id=profile, device=own)
    return flat(eff), eff["min_samples"]["source"] != "default"


def _hist(values: list[float]) -> dict[str, int]:
    out: dict[str, int] = {}
    for v in values:
        out[str(class_index(v))] = out.get(str(class_index(v)), 0) + 1
    return out


def _device(
    *,
    answers: list[float] = (),  # type: ignore[assignment]
    failed: int = 0,
    retries: int | None = None,
    lqi: float | None = None,
    lqi_n: int = 0,
    gaps: Mapping[str, Any] | None = None,
    proc: list[float] = (),  # type: ignore[assignment]
    profile: str | None = None,
    own: Mapping[str, Any] | None = None,
    classes: Mapping[str, int] | None = None,
    **extra: Any,
) -> DeviceInput:
    values, custom = _settings(profile, **(own or {}))
    n = len(answers)
    attempts = n + failed
    metrics: dict[str, Any] = {
        "requests": {
            "state": "ok" if attempts >= 5 else "insufficient_data",
            "attempts": attempts,
            "ok": n,
        },
        "retries": {
            "state": "ok" if retries is not None and attempts >= 5 else "no_data",
            "requests": attempts if retries is not None else 0,
            "total": retries,
            "rate": retries / attempts if retries is not None and attempts else None,
        },
        "error_classes": {"counts": dict(classes) if classes else {"no_ack": failed}},
        "link_quality": {"state": "ok" if lqi_n >= 5 else "no_data", "n": lqi_n, "mean": lqi},
        "signal_strength": {"state": "no_data", "n": 0},
        "hop_count": {"state": "no_data", "n": 0},
        "report_gaps": dict(gaps or {"state": "no_data", "counted": 0}),
        "availability": {"state": "no_data"},
    }
    series: dict[str, Any] = {}
    if answers:
        series["round_trip_time"] = {
            "numeric_count": n,
            "histogram": _hist(list(answers)),
            "max": max(answers),
        }
    if proc:
        series["z2m_processing_time"] = {
            "numeric_count": len(proc),
            "histogram": _hist(list(proc)),
            "max": max(proc),
        }
    return DeviceInput(
        ieee="0x00124b0000000001",
        name="dev",
        role="router",
        metrics=metrics,
        series=series,
        settings=values,
        custom_min_samples=custom,
        profile={"id": profile},
        **extra,
    )


def _rate(
    device: DeviceInput,
    spans: Mapping[str, int | None] | None = None,
    eng: EngineSettings = ENG,
) -> dict[str, Any]:
    a = assess(device, eng, start=T0, end=T1, now=T1)
    persistent = {code: 60 * MINUTE for code in a.needs_persistence()}
    return rate(a, eng, persistent if spans is None else spans)


def _codes(rating: Mapping[str, Any]) -> set[str]:
    return set(rating["flags"])


# -- categories, insufficient data, signal_unrated --------------------------------------


def test_every_device_gets_exactly_one_category() -> None:
    ok = _rate(_device(answers=[30.0] * 10, lqi=200, lqi_n=10))
    assert ok["category"] == "ok"
    assert ok["flags"] == []
    known = {"ok", "watch", "warning", "critical", "insufficient"}
    # "limited" only exists for a backend that cannot measure answers.
    assert {c.value for c in Category} == known | {"limited"}


def test_without_measurable_answers_a_device_is_never_ok() -> None:
    online = ("online", T1)
    heard = _device(lqi=200, lqi_n=10, answers_measurable=False)
    assert _rate(heard)["category"] == "limited"
    # Known to be there is enough: a passive backend may have nothing else.
    silent = _rate(_device(availability=online, answers_measurable=False))
    assert (silent["category"], silent["level"], silent["answers_measurable"]) == (
        "limited",
        "normal",
        False,
    )
    # Nothing known at all, or an unknown availability, is still too little data.
    assert _rate(_device(answers_measurable=False))["category"] == "insufficient"
    unknown = _device(availability=("unknown", None), answers_measurable=False)
    assert _rate(unknown)["category"] == "insufficient"
    offline = _device(availability=("offline", T0), answers_measurable=False)
    assert _rate(offline)["category"] in ("warning", "critical")
    settling = {"since": T0, "cause": "z2m_online", "remaining_ms": 1, "samples": 0}
    waiting = _device(availability=online, settling=settling, answers_measurable=False)
    assert _rate(waiting)["category"] == "insufficient"


def test_with_measurable_answers_nothing_changes() -> None:
    rating = _rate(_device(availability=("online", T1)))
    assert rating["category"] == "insufficient"
    assert "answers_measurable" not in rating


def test_below_min_samples_is_insufficient_never_fine() -> None:
    # own min_samples 50 with 20 measurements, all of them bad.
    rating = _rate(_device(answers=[3000.0] * 20, lqi=200, lqi_n=20, own={"min_samples": 50}))
    assert rating["category"] == "insufficient"
    assert rating["reasons"][0]["code"] == "insufficient_data"
    assert rating["reasons"][0]["values"] == {"n": 20, "min_samples": 50}
    weak = _rate(_device(lqi=40, lqi_n=20, own={"min_samples": 50}))
    assert weak["category"] == "insufficient"
    assert "weak_signal" in weak["suppressed"]


def test_without_signal_values_signal_is_unrated() -> None:
    rating = _rate(_device(answers=[30.0] * 10))
    assert {"aspect": "signal", "reason": "signal_unrated"} in rating["unrated"]
    none = _rate(_device(lqi=200, lqi_n=10))
    # No request seen: answers are "not measured", not "fine".
    assert {"aspect": "answers", "reason": "not_measured"} in none["unrated"]


# -- flags --------------------------------------------------------------------------------


def test_thermostat_profile_is_neither_slow_nor_watch_at_1200_ms() -> None:
    thermostat = _rate(_device(answers=[1200.0] * 10, profile="thermostat"))
    assert not _codes(thermostat) & {"slow", "watch"}
    plain = _rate(_device(answers=[1200.0] * 10, profile="router"))
    assert "slow" in _codes(plain)


def test_no_flag_below_five_answers() -> None:
    four = _rate(_device(answers=[5000.0] * 4, lqi=200, lqi_n=10))
    assert not _codes(four) & {"slow", "watch"}
    five = _rate(_device(answers=[5000.0] * 5, lqi=200, lqi_n=10))
    assert "slow" in _codes(five)


def test_slow_and_watch_limits_just_below_and_above() -> None:
    # p50 of ten answers of 450 ms is 375 ms (class 300..500 ms, capped at the
    # maximum, docs/DATENMODELL.md); the limits sit on and just above it.
    answers = [450.0] * 10
    limits = {"response_p95_ms": 60_000, "watch_p95_ms": 60_000}
    assert "slow" in _codes(_rate(_device(answers=answers, own={**limits, "response_ms": 375})))
    below = _codes(
        _rate(_device(answers=answers, own={**limits, "response_ms": 375.1, "watch_ms": 200}))
    )
    assert "slow" not in below
    assert "watch" in below
    calm = _rate(_device(answers=answers, own={**limits, "response_ms": 400, "watch_ms": 375.1}))
    assert not _codes(calm)


def test_failing_two_of_four_not_one_of_four() -> None:
    assert "failing" in _codes(_rate(_device(answers=[30.0] * 2, failed=2)))
    one = _codes(_rate(_device(answers=[30.0] * 3, failed=1)))
    assert not one & {"failing", "unreliable"}


def test_failing_threshold_just_below_and_above() -> None:
    # failing_pct 50: 50 of 100 fail -> failing, 49 of 100 -> only unreliable.
    assert "failing" in _codes(_rate(_device(answers=[30.0] * 50, failed=50)))
    below = _codes(_rate(_device(answers=[30.0] * 51, failed=49)))
    assert "failing" not in below
    assert "unreliable" in below


def test_unreliable_from_retries_but_never_together_with_failing() -> None:
    retries = _rate(_device(answers=[30.0] * 20, retries=5))
    assert "unreliable" in _codes(retries)
    assert next(r for r in retries["reasons"] if r["code"] == "unreliable")["values"]["by"] == [
        "retries"
    ]
    assert "unreliable" not in _codes(_rate(_device(answers=[30.0] * 20, retries=3)))
    both = _codes(_rate(_device(answers=[30.0] * 4, failed=6, retries=10)))
    assert "failing" in both
    assert "unreliable" not in both


def test_losing_reports_only_with_trusted_numbering() -> None:
    def gaps(missed: int, counted: int = 1000, state: str = "ok") -> dict[str, Any]:
        pct = round(100 * missed / (counted + missed), 1)
        return {
            "state": state,
            "reliable": state == "ok",
            "missed": missed,
            "missed_pct": pct,
            "counted": counted,
        }

    assert "losing_reports" not in _codes(_rate(_device(lqi=200, lqi_n=10, gaps=gaps(2))))
    assert "losing_reports" in _codes(_rate(_device(lqi=200, lqi_n=10, gaps=gaps(30))))
    unsupported = _rate(_device(lqi=200, lqi_n=10, gaps={"state": "not_supported", "counted": 0}))
    assert "losing_reports" not in _codes(unsupported)
    assert {"aspect": "losing_reports", "reason": "not_supported"} in unsupported["unrated"]
    countless = _rate(_device(lqi=200, lqi_n=10, gaps=gaps(300, state="not_countable")))
    assert "losing_reports" not in _codes(countless)


def test_held_back_names_zigbee2mqtt_as_cause() -> None:
    rating = _rate(_device(lqi=200, lqi_n=10, proc=[150.0] * 10))
    reason = next(r for r in rating["reasons"] if r["code"] == "held_back")
    assert reason["cause"] == "z2m_side"
    assert reason["values"]["n"] == 10
    # the median of ten values of 150 ms is 125 ms (class 100..150 ms).
    device = _device(lqi=200, lqi_n=10, proc=[150.0] * 10)
    assert "held_back" in _codes(_rate(device, eng=EngineSettings(held_back_ms=125)))
    assert "held_back" not in _codes(_rate(device, eng=EngineSettings(held_back_ms=126)))
    few = _device(lqi=200, lqi_n=10, proc=[150.0] * 4)
    assert "held_back" not in _codes(_rate(few))


def test_held_back_is_not_judged_for_a_debounced_device() -> None:
    """The processing time of a debounced device contains the debounce."""
    rating = _rate(_device(lqi=200, lqi_n=10, proc=[900.0] * 10, debounced=True))
    assert "held_back" not in _codes(rating)
    assert {"aspect": "held_back", "reason": "debounced"} in rating["unrated"]


# -- exclusions ----------------------------------------------------------


def test_exclusion_removes_only_the_flag_and_keeps_the_values() -> None:
    gaps = {"state": "ok", "reliable": True, "missed": 30, "missed_pct": 2.9, "counted": 1000}
    rating = _rate(
        _device(lqi=200, lqi_n=10, gaps=gaps, own={"excluded_warnings": ["losing_reports"]})
    )
    assert "losing_reports" not in rating["flags"]
    excluded = rating["excluded"][0]
    assert excluded["code"] == "losing_reports"
    assert excluded["values"]["missed_pct"] == 2.9
    assert rating["category"] == "ok"


def test_not_answering_drops_failures_but_keeps_retries() -> None:
    own = {"excluded_warnings": ["not_answering"]}
    failures = _rate(_device(answers=[30.0] * 2, failed=8, own=own))
    assert not _codes(failures) & {"failing", "unreliable"}
    retries = _rate(_device(answers=[30.0] * 20, failed=2, retries=5, own=own))
    assert "unreliable" in _codes(retries)


# -- joint rating ------------------------------------------------------------------


def test_good_signal_with_many_retries_gives_advice_only_with_enough_data() -> None:
    advice = _rate(_device(answers=[30.0] * 20, retries=10, lqi=200, lqi_n=20))
    assert advice["recommendations"][0]["code"] == "interference_or_distance"
    assert advice["recommendations"][0]["basis"]["requests"] == 20
    few = _rate(_device(answers=[30.0] * 4, retries=4, lqi=200, lqi_n=4))
    assert few["recommendations"] == []


def test_weak_signal_that_transmits_reliably_stays_fine() -> None:
    rating = _rate(_device(answers=[30.0] * 20, retries=0, lqi=40, lqi_n=20))
    assert rating["category"] == "ok"
    assert rating["notes"] == ["weak_signal"]
    # Heard directly (hop count 1) and nothing shows reliable transmission: a problem.
    direct = _device(lqi=40, lqi_n=20)
    direct.metrics["hop_count"] = {"state": "ok", "n": 20, "mean": 1.0}  # type: ignore[index]
    assert _rate(direct)["category"] == "watch"
    # Without hop data the weak link may be a relay's: only a note.
    alone = _rate(_device(lqi=40, lqi_n=20))
    assert alone["category"] == "ok"
    assert alone["notes"] == ["weak_signal"]


# -- short and lasting disturbances -------------------------------------------------------


def test_a_disturbance_becomes_a_warning_only_when_it_lasts() -> None:
    device = _device(answers=[30.0] * 20, retries=10)
    short = _rate(device, {"unreliable": 25 * MINUTE})
    assert short["category"] == "watch"
    assert short["reasons"][0]["persistent"] is False
    lasting = _rate(device, {"unreliable": 30 * MINUTE})
    assert lasting["category"] == "warning"
    failing = _device(answers=[30.0] * 2, failed=8)
    assert _rate(failing, {"failing": 30 * MINUTE})["category"] == "critical"
    assert _rate(failing, {"failing": None})["category"] == "watch"


def test_offline_is_critical_only_after_the_persistence_time() -> None:
    def offline(silent_ms: int) -> dict[str, Any]:
        return _rate(
            _device(
                lqi=200,
                lqi_n=10,
                availability=("offline", T1 - silent_ms),
                last_seen=T1 - silent_ms,
            )
        )

    assert offline(30 * MINUTE)["category"] == "critical"
    assert offline(29 * MINUTE)["category"] == "watch"
    # availability_check off: no offline rating at all (profile switch, Z. 162).
    off = _rate(
        _device(
            lqi=200,
            lqi_n=10,
            availability=("offline", T0),
            last_seen=T0,
            own={"availability_check": False},
        )
    )
    assert "offline" not in off["flags"]


def test_offline_without_any_time_is_not_critical_at_once() -> None:
    # Z2M "last_seen" is off by default: without a known time the duration is unknown.
    rating = _rate(_device(lqi=200, lqi_n=10, availability=("offline", None), last_seen=None))
    assert rating["category"] == "watch"
    offline = next(r for r in rating["reasons"] if r["code"] == "offline")
    assert offline["persistent"] is False
    # Offline for 40 min although heard 10 min before the end: the later time counts.
    recent = _rate(
        _device(
            lqi=200,
            lqi_n=10,
            availability=("offline", T1 - 40 * MINUTE),
            last_seen=T1 - 10 * MINUTE,
        )
    )
    assert recent["category"] == "watch"


def test_coordinator_timeouts_and_sleeping_devices_are_no_device_failures() -> None:
    def device(role: str, cls: str) -> DeviceInput:
        d = _device(answers=[30.0] * 2, failed=8, classes={cls: 8})
        d.role = role
        return d

    assert "failing" not in _codes(_rate(device("router", "coordinator_timeout")))
    # "expired": the parent kept the message, the sleeping end device did not poll.
    sleeping = _rate(device("end_device", "expired"))
    assert "failing" not in _codes(sleeping)
    assert {"aspect": "answers", "reason": "only_not_device_failures"} not in sleeping["unrated"]
    # A router does not sleep: "expired" counts.
    assert "failing" in _codes(_rate(device("router", "expired")))
    only = _device(failed=8, classes={"coordinator_timeout": 8})
    assert {"aspect": "answers", "reason": "only_not_device_failures"} in _rate(only)["unrated"]


def test_duration_is_the_longest_run_of_disturbed_intervals() -> None:
    five = 5 * MINUTE
    assert longest_run([], five) is None
    # Two short disturbances 40 min apart are not one lasting disturbance.
    assert longest_run([0, five, 9 * five, 10 * five], five) == 2 * five
    assert longest_run([0, five, 2 * five, 3 * five, 4 * five, 5 * five], five) == 30 * MINUTE


def test_missing_reports_from_the_report_interval_on() -> None:
    def silent(ms: int) -> dict[str, Any]:
        return _rate(
            _device(
                lqi=200,
                lqi_n=10,
                live=True,
                last_seen=T1 - ms,
                own={"report_interval_min": 60},
            )
        )

    assert "missing_reports" not in _codes(silent(60 * MINUTE - 1))
    assert "missing_reports" in _codes(silent(60 * MINUTE))
    unknown = _rate(_device(lqi=200, lqi_n=10, live=True, own={"report_interval_min": 60}))
    assert {"aspect": "missing_reports", "reason": "no_sign_of_life"} in unknown["unrated"]


def test_route_changes_zero_switches_the_check_off() -> None:
    changes = {"changes": 500, "max_per_hour": 500, "start": T0, "complete": True}
    assert "route_unstable" in _codes(_rate(_device(lqi=200, lqi_n=10, route_changes=changes)))
    off = _rate(_device(lqi=200, lqi_n=10, route_changes=changes, own={"route_changes": 0}))
    assert "route_unstable" not in _codes(off)


def test_weak_signal_without_hops_is_only_a_suspicion() -> None:
    rating = _rate(_device(answers=[30.0] * 10, failed=5, lqi=20, lqi_n=10))
    weak = next(r for r in rating["reasons"] if r["code"] == "weak_signal")
    assert weak["certainty"] == "suspected"
    assert "weak_signal" in rating["certainty"]["suspected"]
    # Failed answers aside, the suspected weak link alone makes the device no problem.
    assert weak["severity"] == "info"
    assert "weak_signal" not in rating["flags"]


# -- reasons ---------------------------------------------------------------------------


def test_every_reason_names_values_reference_and_period() -> None:
    rating = _rate(_device(answers=[3000.0] * 2, failed=8, retries=10, lqi=40, lqi_n=10))
    assert rating["category"] != "ok"
    for reason in rating["reasons"]:
        assert reason["values"], reason["code"]
        assert reason["reference"], reason["code"]
        assert (reason["start"], reason["end"]) == (T0, T1)
        assert reason["certainty"] in ("observed", "suspected")
    failing = next(r for r in rating["reasons"] if r["code"] == "failing")
    assert failing["values"]["error_classes"] == ["no_ack"]


# -- active tests ------------------------------------------------------------------------


def test_test_result_is_rated_with_the_device_limits() -> None:
    values, custom = _settings("router", response_ms=2000, response_p95_ms=5000)
    result = rate_test(
        values, custom_min_samples=custom, answers_ms=[1500.0] * 5, failures=0, retries=0, eng=ENG
    )
    assert result["flags"] == []
    assert result["passed"]
    assert (result["answers"], result["attempts"]) == (5, 5)
    plain, _ = _settings("router")
    slow = rate_test(
        plain, custom_min_samples=False, answers_ms=[1500.0] * 5, failures=0, retries=0, eng=ENG
    )
    assert "slow" in slow["flags"]
    excluded, _ = _settings("router", excluded_warnings=["not_answering"])
    quiet = rate_test(
        excluded, custom_min_samples=False, answers_ms=[30.0], failures=4, retries=0, eng=ENG
    )
    assert quiet["failures"] == 4
    assert "failing" not in quiet["flags"]
    assert quiet["failures_rated"] is False
    # No answer and no failure: no result, never "passed".
    nothing = rate_test(
        plain, custom_min_samples=False, answers_ms=[], failures=0, retries=None, eng=ENG
    )
    assert nothing["passed"] is None
    assert nothing["insufficient"] is True


# -- pairing, health (units) ---------------------------------------------------------


def test_pairing_window_limits() -> None:
    def leave_after(ms: int) -> Any:
        health = NetworkHealth()
        join = b'{"type":"device_joined","data":{"ieee_address":"0x00124b00000000aa"}}'
        leave = b'{"type":"device_leave","data":{"ieee_address":"0x00124b00000000aa"}}'
        health.on_event(join, 0, (12, 20))
        return health.on_event(leave, ms, (12, 20))

    assert leave_after(11_999) is None
    assert leave_after(12_000)["left_after_s"] == 12.0
    assert leave_after(20_000) is not None
    assert leave_after(20_001) is None
    assert leave_after(60_000) is None


def test_health_counts_increments_in_the_period() -> None:
    health = NetworkHealth()
    ieee = "0x00124b00000000aa"

    def snap(at: int, leaves: int) -> None:
        body = f'{{"devices":{{"{ieee}":{{"leave_count":{leaves},"messages":5}}}}}}'
        health.on_health(body.encode(), at)

    snap(0, 3)
    snap(100, 4)
    snap(200, 1)  # Zigbee2MQTT reset its counters
    device = health.device(ieee, 50, 300)
    assert device is not None
    assert device["rejoins"] == {
        "count": 2,
        "reference": "period",
        "since": 50,
        "max_per_hour": 2,
        "hour_start": 100,
    }
    # The first value ever seen is only the base: 3 leaves before AZD saw the device
    # (e.g. before an AZD restart) are no rejoins in the period.
    first = health.device(ieee, 0, 300)
    assert first == {
        "rejoins": {
            "count": 2,
            "reference": "since_first_seen",
            "since": 0,
            "max_per_hour": 2,
            "hour_start": 100,
        },
        "address_changes": None,
        "silent": None,
    }
    only_first = health.device(ieee, 0, 50)
    assert only_first is not None
    assert only_first["rejoins"]["count"] == 0


def test_rejoins_are_counted_per_sliding_hour() -> None:
    """The limit applies to the most rejoins inside one sliding hour."""
    health = NetworkHealth()
    ieee = "0x00124b00000000ab"
    hour = 3_600_000

    def snap(at: int, leaves: int) -> None:
        body = f'{{"devices":{{"{ieee}":{{"leave_count":{leaves}}}}}}}'
        health.on_health(body.encode(), at)

    snap(0, 0)
    snap(10 * 60_000, 1)
    snap(10 * 60_000 + hour - 1, 2)  # just inside the hour of the first one
    snap(3 * hour, 3)
    snap(4 * hour, 4)  # exactly one hour later: a new window
    found = health.device(ieee, 0, 5 * hour)
    assert found is not None
    rejoins = found["rejoins"]
    assert rejoins["count"] == 4
    assert rejoins["max_per_hour"] == 2
    assert rejoins["hour_start"] == 10 * 60_000
    # Limit 2 per hour: flagged; limit 3: four rejoins spread over the day are not.
    assert "rejoins" in _codes(_rate(_device(lqi=200, lqi_n=10, health=found, own={"rejoins": 2})))
    assert "rejoins" not in _codes(
        _rate(_device(lqi=200, lqi_n=10, health=found, own={"rejoins": 3}))
    )


def test_rejoin_threshold_from_the_profile() -> None:
    health = {"rejoins": {"count": 2, "reference": "period", "since": T0}}
    assert "rejoins" in _codes(_rate(_device(lqi=200, lqi_n=10, health=health)))
    high = _rate(_device(lqi=200, lqi_n=10, health=health, own={"rejoins": 3}))
    assert "rejoins" not in _codes(high)


# -- replays -------------------------------------------------------------------------------------


type Step = Callable[[Any, int], Awaitable[None]]


async def _replay(
    path: Path,
    *,
    at: Mapping[int, Step] | None = None,
    config: Mapping[str, Any] | None = None,
) -> Any:
    """Replay ``path``; ``at`` runs checks the first time the replay reaches an offset."""
    pending = dict(sorted((at or {}).items()))
    holder: dict[str, Any] = {}

    async def step(_index: int, message: RecordedMessage) -> bool:
        base = holder.setdefault("base", message.received_at)
        while pending and message.received_at - base >= next(iter(pending)):
            offset = next(iter(pending))
            check = pending.pop(offset)
            await check(holder["session"], offset)
        return True

    session = build_replay(path, step=step, config_data=config)
    holder["session"] = session
    await session.core.start()
    await session.transport.run()
    return session


def _case(name: str, tmp_path: Path) -> tuple[Path, dict[str, str]]:
    messages, ids = CASES[name]()
    return write_jsonl(messages, tmp_path / f"{name}.jsonl"), ids


async def _call(session: Any, command: str, user: Principal = READER, **params: Any) -> Any:
    response = await session.core.api.handle(ApiRequest("t", command, params), user)
    assert response.error is None, response.error
    return response.result


async def _ratings(session: Any, **params: Any) -> dict[str, dict[str, Any]]:
    result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID, **params)
    return {d["ieee"]: d for d in result["devices"]}


async def _rating_events(session: Any) -> list[Any]:
    page = await session.core.services.storage.list_events(
        EventQuery(instance_id=REPLAY_INSTANCE_ID, types=(EventType.RATING_CHANGED,))
    )
    events: list[Any] = page.events
    return events


def test_short_disturbance_rejoin_and_route_change_give_no_warning(tmp_path: Path) -> None:
    path, ids = _case("kurze_stoerung", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        ratings = await _ratings(session)
        target = ratings[ids["target"]]
        assert target["category"] == "watch"
        reason = next(r for r in target["reasons"] if r["code"] == "unreliable")
        assert reason["persistent"] is False
        assert reason["duration_ms"] < 30 * MINUTE
        assert all(r["category"] not in ("warning", "critical") for r in ratings.values())
        assert await _rating_events(session) == []
        await session.core.stop()

    asyncio.run(run())


def test_lasting_disturbance_becomes_critical_with_one_event(tmp_path: Path) -> None:
    path, ids = _case("lange_stoerung", tmp_path)
    seen: dict[int, str] = {}

    async def check(session: Any, offset: int) -> None:
        seen[offset] = (await _ratings(session, ieee=ids["target"]))[ids["target"]]["category"]

    async def run() -> None:
        config = default_config("zigbee2mqtt")
        config["metrics"] = {"stable_min_history_min": 30}
        session = await _replay(path, at={20 * MINUTE: check}, config=config)
        target = (await _ratings(session))[ids["target"]]
        assert target["category"] == "critical"
        assert seen[20 * MINUTE] == "watch"  # 15 min of disturbance: not yet lasting
        events = await _rating_events(session)
        assert len(events) == 1
        event = events[0]
        assert (event.details["from_level"], event.details["to_level"]) == ("normal", "critical")
        assert event.certainty.value == "observed"
        assert event.devices == (ids["target"],)
        assert "failing" in event.details["facts"]
        # "Stable since": a device is still critical.
        summary = await _call(session, "stats/summary", instance_id=REPLAY_INSTANCE_ID)
        stable = summary["network"]["stable_since"]
        assert stable["stable"] is False
        # It names what is open: the one critical device, since the opening event.
        assert stable["open"] == [
            {
                "type": "device_rating",
                "since": event.at,
                "counts": {"warning": 0, "critical": 1},
                "devices": {"warning": [], "critical": [ids["target"]]},
            }
        ]
        assert stable["disturbed_since"] == event.at
        await session.core.stop()

    asyncio.run(run())


def test_weak_router_is_not_rated_worse_than_a_strong_one_with_retries(tmp_path: Path) -> None:
    path, ids = _case("schwach_und_wiederholend", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        ratings = await _ratings(session)
        order = ["ok", "watch", "warning", "critical"]
        weak, strong = ratings[ids["weak"]], ratings[ids["strong"]]
        assert order.index(weak["category"]) < order.index(strong["category"])
        assert next(r for r in weak["reasons"] if r["code"] == "weak_signal")["severity"] == "info"
        assert strong["recommendations"][0]["code"] == "interference_or_distance"
        await session.core.stop()

    asyncio.run(run())


def test_route_search_is_named_and_does_not_lower_the_rating(tmp_path: Path) -> None:
    path, ids = _case("routensuche", tmp_path)

    async def run(limit: int) -> dict[str, Any]:
        config = default_config("zigbee2mqtt")
        config["diagnostics"] = {"engine": {"route_search_ms": limit}}
        session = await _replay(path, config=config)
        rating = (await _ratings(session))[ids["router"]]
        await session.core.stop()
        return rating

    rating = asyncio.run(run(6500))
    assert rating["category"] == "ok"
    reason = next(r for r in rating["reasons"] if r["code"] == "route_search")
    assert reason["certainty"] == "suspected"
    assert reason["values"]["confirms"] > 0
    # just above the confirm time it is no route search, and the answers are slow.
    above = asyncio.run(run(6501))
    assert "route_search" not in above["notes"]
    assert "slow" in above["flags"]


@pytest.mark.parametrize("measurable", [True, False])
def test_backend_without_response_times_is_rated_as_limited(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, measurable: bool
) -> None:
    """The feature list of the backend decides; Zigbee2MQTT never shows ``limited``."""
    if not measurable:
        reduced = {Backend.ZIGBEE2MQTT: frozenset(Feature) - {Feature.RESPONSE_TIMES}}
        monkeypatch.setattr("azd_core.runtime.FEATURES", reduced)
    path, _ids = _case("netzzustand", tmp_path)

    async def run() -> dict[str, Any]:
        session = await _replay(path)
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        await session.core.stop()
        return dict(result)

    result = asyncio.run(run())
    assert ("limited" in result["counts"]) is not measurable
    if not measurable:
        assert result["counts"]["ok"] == 0
        assert result["counts"]["limited"] > 0
    assert sum(result["counts"].values()) == len(result["devices"])


def test_pairing_failure_from_bridge_events(tmp_path: Path) -> None:
    path, ids = _case("pairing", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        findings = result["findings"]
        assert [f["ieee"] for f in findings] == [ids["failed"]]
        assert findings[0]["left_after_s"] == 15.0
        assert findings[0]["certainty"] == "suspected"
        await session.core.stop()

    asyncio.run(run())


def test_health_hints_and_their_exclusion(tmp_path: Path) -> None:
    path, ids = _case("netzzustand", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        ratings = await _ratings(session)
        assert ratings[ids["rejoiner"]]["flags"] == ["rejoins"]
        assert ratings[ids["mover"]]["flags"] == ["address_changes"]
        assert ratings[ids["silent"]]["flags"] == ["silent_router"]
        assert ratings[ids["calm"]]["flags"] == []
        for key in ("rejoiner", "mover", "silent"):
            assert ratings[ids[key]]["category"] == "watch"
        for key, warning in (
            ("rejoiner", "rejoins"),
            ("mover", "address_changes"),
            ("silent", "silent"),
        ):
            await _call(
                session,
                "diagnostics/device/save",
                WRITER,
                instance_id=REPLAY_INSTANCE_ID,
                ieee=ids[key],
                settings={"excluded_warnings": [warning]},
            )
        after = await _ratings(session)
        for key in ("rejoiner", "mover", "silent"):
            assert after[ids[key]]["flags"] == [], key
            assert after[ids[key]]["excluded"], key
        await session.core.stop()

    asyncio.run(run())


def test_quiet_sensor_is_not_offline_within_its_report_interval(tmp_path: Path) -> None:
    path, ids = _case("ruhiger_sensor", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        sensor = ids["sensor"]
        await _call(
            session,
            "diagnostics/device/save",
            WRITER,
            instance_id=REPLAY_INSTANCE_ID,
            ieee=sensor,
            profile="door_window",
        )
        rating = (await _ratings(session))[sensor]
        assert rating["category"] in ("ok", "insufficient")
        assert not set(rating["flags"]) & {"offline", "missing_reports"}
        summary = await _call(session, "stats/summary", instance_id=REPLAY_INSTANCE_ID, ieee=sensor)
        missing = summary["devices"][0]["metrics"]["missing_reports"]
        assert (missing["state"], missing["count"], missing["interval_min"]) == ("ok", 0, 1500)
        # The same silence beyond an interval of 60 min is rated.
        await _call(
            session,
            "diagnostics/device/save",
            WRITER,
            instance_id=REPLAY_INSTANCE_ID,
            ieee=sensor,
            settings={"report_interval_min": 60},
        )
        rating = (await _ratings(session))[sensor]
        assert rating["flags"] == ["missing_reports"]
        assert rating["category"] == "warning"
        await session.core.stop()

    asyncio.run(run())


def test_settling_after_a_restart(tmp_path: Path) -> None:
    # coordinator_ausfall: unexpected reset at 10:40, back and new collector run at 13:00.
    seen: dict[int, Any] = {}

    async def check(session: Any, offset: int) -> None:
        seen[offset] = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)

    async def run() -> None:
        session = await _replay(DATASETS / "coordinator_ausfall.json", at={18 * MINUTE: check})
        early = seen[18 * MINUTE]
        assert early["restart"] is not None
        settling = [d for d in early["devices"] if d["settling"] is not None]
        assert settling, "devices settle after the restart"
        for device in settling:
            assert device["category"] in ("insufficient", "critical", "warning", "watch")
            assert device["settling"]["remaining_ms"] > 0
            assert not set(device["flags"]) & {"slow", "watch", "weak_signal", "unreliable"}
        late = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        rated = [d for d in late["devices"] if d["settling"] is None]
        assert rated, "devices with enough measurements are rated normally again"
        for device in late["devices"]:
            if device["settling"] is not None:
                assert device["settling"]["remaining_ms"] == 0
                assert device["settling"]["samples"] < device["settling"]["min_samples"]
        await session.core.stop()

    asyncio.run(run())


async def _events(session: Any, kind: EventType) -> list[Any]:
    page = await session.core.services.storage.list_events(
        EventQuery(instance_id=REPLAY_INSTANCE_ID, types=(kind,))
    )
    events: list[Any] = page.events
    return events


def test_collector_restart_alone_needs_no_settling(tmp_path: Path) -> None:
    # Reinstalled collector, Zigbee2MQTT stays online: the radio network is unchanged.
    path, ids = _case("sammler_neustart", tmp_path)
    seen: dict[int, Any] = {}

    async def check(session: Any, offset: int) -> None:
        seen[offset] = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)

    async def run() -> None:
        session = await _replay(path, at={19 * MINUTE: check, 23 * MINUTE: check})
        before, after = seen[19 * MINUTE], seen[23 * MINUTE]
        assert after["restart"] is None
        assert after["before_restart"] == 0
        assert all(d["settling"] is None for d in after["devices"])
        assert all(d["before_restart"] is None for d in after["devices"])
        categories = {d["ieee"]: d["category"] for d in before["devices"]}
        assert categories[ids["router"]] == "ok"
        assert {d["ieee"]: d["category"] for d in after["devices"]} == categories
        assert len(await _events(session, EventType.COLLECTOR_RESTARTED)) == 1
        gaps = await _events(session, EventType.DATA_GAP)
        assert [g.details["source"] for g in gaps] == ["collector_restart"]
        assert await _rating_events(session) == []
        await session.core.stop()

    asyncio.run(run())


def test_settling_shows_the_rating_before_the_restart(tmp_path: Path) -> None:
    # Zigbee2MQTT restarts after 20 min: while settling, the earlier rating stays visible.
    path, ids = _case("z2m_neustart", tmp_path)
    seen: dict[int, Any] = {}

    async def check(session: Any, offset: int) -> None:
        seen[offset] = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        seen[-offset] = await _call(
            session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID, ieee=ids["router"]
        )

    async def run() -> None:
        session = await _replay(path, at={23 * MINUTE: check})
        early = seen[23 * MINUTE]
        assert early["restart"]["cause"] == "z2m_online"
        router = next(d for d in early["devices"] if d["ieee"] == ids["router"])
        assert router["settling"] is not None
        assert router["category"] == "ok"
        marker = router["before_restart"]
        assert marker["restart_at"] == early["restart"]["at"]
        assert marker["cause"] == "z2m_online"
        assert marker["end"] == router["end"] <= marker["restart_at"]
        assert router["reasons"][-1]["code"] == "settling"
        assert early["before_restart"] == sum(
            1 for d in early["devices"] if d["before_restart"] is not None
        )
        assert early["counts"]["ok"] >= 3  # not every device "too few data"
        single = seen[-23 * MINUTE]["devices"][0]
        assert single["before_restart"] == marker
        # Later the devices with enough new measurements are rated anew.
        late = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        router = next(d for d in late["devices"] if d["ieee"] == ids["router"])
        assert router["settling"] is None
        assert router["before_restart"] is None
        assert router["category"] == "ok"
        for device in late["devices"]:
            if device["before_restart"] is not None:
                assert device["settling"] is not None
        assert await _rating_events(session) == []
        await session.core.stop()

    asyncio.run(run())


def test_settling_time_is_configurable(tmp_path: Path) -> None:
    async def run() -> None:
        config = default_config("zigbee2mqtt")
        config["diagnostics"] = {"engine": {"settle_min": 0}}
        session = await _replay(DATASETS / "coordinator_ausfall.json", config=config)
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        assert all((d["settling"] or {}).get("remaining_ms", 0) == 0 for d in result["devices"])
        await session.core.stop()

    asyncio.run(run())


def test_changed_profile_rerates_at_once_and_leaves_stored_values_alone(tmp_path: Path) -> None:
    path, ids = _case("schwach_und_wiederholend", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        storage = session.core.services.storage
        query = StatsQuery(REPLAY_INSTANCE_ID, START, START + 3_600_000, summary_only=True)
        before_raw = copy.deepcopy(list(storage.observations))
        before = await storage.query_stats(query)
        strong = ids["strong"]
        assert (await _ratings(session))[strong]["category"] == "warning"
        await _call(
            session,
            "diagnostics/device/save",
            WRITER,
            instance_id=REPLAY_INSTANCE_ID,
            ieee=strong,
            settings={
                "response_ms": 5000,
                "response_p95_ms": 10000,
                "retry_pct": 100,
                "watch_ms": 5000,
                "watch_p95_ms": 10000,
            },
        )
        after = (await _ratings(session))[strong]
        assert after["category"] == "warning"  # still 206 % retries > 100 %
        assert "slow" not in after["flags"]
        await _call(
            session,
            "diagnostics/device/save",
            WRITER,
            instance_id=REPLAY_INSTANCE_ID,
            ieee=strong,
            settings={"excluded_warnings": ["unreliable", "slow"]},
        )
        assert (await _ratings(session))[strong]["category"] == "ok"
        assert list(storage.observations) == before_raw
        assert await storage.query_stats(query) == before
        await session.core.stop()

    asyncio.run(run())


def test_without_extended_telemetry_the_other_rules_still_rate() -> None:
    # no report numbering, no Z2M processing time, no requests: those aspects are
    # "not supported" or "not measured", signal and availability are still rated.
    device = _device(lqi=40, lqi_n=20, gaps={"state": "not_supported", "counted": 0})
    device.metrics["requests"]["state"] = "not_supported"  # type: ignore[index]
    rating = _rate(device)
    assert {"aspect": "losing_reports", "reason": "not_supported"} in rating["unrated"]
    assert {"aspect": "answers", "reason": "not_supported"} in rating["unrated"]
    # Rated, but without hop data the weak link may be a relay's: only a note.
    assert rating["notes"] == ["weak_signal"]
    assert rating["flags"] == []


def test_every_data_set_device_gets_a_rating() -> None:
    async def run() -> dict[str, Any]:
        session = await _replay(DATASETS / "stabil_klein.json")
        result: dict[str, Any] = await _call(
            session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID
        )
        await session.core.stop()
        return result

    result = asyncio.run(run())
    assert sum(result["counts"].values()) == len(result["devices"]) > 0


# -- hysteresis -------------------------------------------------------------------------


def test_rating_change_event_needs_two_evaluations(make_core: CoreFactory) -> None:
    core = make_core()
    engine: DiagnosisEngine = core.diagnosis
    ieee = "0x00124b0000000001"
    script: list[tuple[str, str]] = []

    async def fake(instance_id: str, start: int, end: int, *, ieee: str | None = None) -> Any:
        category, level = script.pop(0)
        reasons = (
            [{"code": "failing", "severity": level, "certainty": "observed"}]
            if level != "normal"
            else []
        )
        return {
            "counts": {},
            "devices": [
                {
                    "ieee": "0x00124b0000000001",
                    "name": "x",
                    "category": category,
                    "level": level,
                    "flags": ["failing"] if reasons else [],
                    "reasons": reasons,
                    "certainty": {"observed": ["failing"] if reasons else [], "suspected": []},
                    "start": start,
                    "end": end,
                }
            ],
        }

    engine.evaluate = fake  # type: ignore[method-assign,assignment]

    async def run() -> list[Any]:
        await core.start()
        steps = [
            ("critical", "critical"),
            ("ok", "normal"),  # flapping: back after one evaluation, no event
            ("critical", "critical"),
            ("critical", "critical"),  # held two evaluations: one event
            ("critical", "critical"),
            ("watch", "normal"),
            ("ok", "normal"),  # back to normal after two evaluations: second event
        ]
        script.extend(steps)
        for _ in steps:
            core.services.clock.advance(5 * MINUTE)  # type: ignore[attr-defined]
            await engine.tick(INSTANCE_ID)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RATING_CHANGED,))
        )
        await core.stop()
        return list(reversed(page.events))

    events = asyncio.run(run())
    assert [(e.details["from_level"], e.details["to_level"]) for e in events] == [
        ("normal", "critical"),
        ("critical", "normal"),
    ]
    assert events[0].devices == (ieee,)
    assert events[0].certainty.value == "observed"
    assert events[0].details["hysteresis_evaluations"] == 2


def test_rating_before_a_restart_reports_no_change(make_core: CoreFactory) -> None:
    # A device critical before a restart is shown as such while settling: that neither
    # opens a new disturbance nor closes the open one.
    core = make_core()
    engine: DiagnosisEngine = core.diagnosis
    script: list[tuple[str, str, bool]] = []

    async def fake(instance_id: str, start: int, end: int, *, ieee: str | None = None) -> Any:
        category, level, before = script.pop(0)
        return {
            "counts": {},
            "devices": [
                {
                    "ieee": "0x00124b0000000001",
                    "name": "x",
                    "category": category,
                    "level": level,
                    "flags": [],
                    "reasons": [],
                    "certainty": {"observed": [], "suspected": []},
                    "before_restart": {"restart_at": start} if before else None,
                    "start": start,
                    "end": end,
                }
            ],
        }

    engine.evaluate = fake  # type: ignore[method-assign,assignment]

    async def run() -> list[Any]:
        await core.start()
        steps = [
            ("critical", "critical", True),  # shown from before an AZD-observed restart
            ("critical", "critical", True),
            ("critical", "critical", True),
            ("critical", "critical", False),  # rated anew: now reported
            ("critical", "critical", False),
            ("ok", "normal", True),  # stale "ok" while settling: no recovery
            ("ok", "normal", True),
        ]
        script.extend(steps)
        for _ in steps:
            core.services.clock.advance(5 * MINUTE)  # type: ignore[attr-defined]
            await engine.tick(INSTANCE_ID)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RATING_CHANGED,))
        )
        await core.stop()
        return list(page.events)

    events = asyncio.run(run())
    assert [(e.details["from_level"], e.details["to_level"]) for e in events] == [
        ("normal", "critical")
    ]


def test_removed_device_closes_its_disturbance_and_old_ones_block_stable(
    make_core: CoreFactory,
) -> None:
    core = make_core()
    engine: DiagnosisEngine = core.diagnosis
    ieee = "0x00124b0000000001"
    present: list[bool] = []

    async def fake(instance_id: str, start: int, end: int, *, ieee: str | None = None) -> Any:
        devices = []
        if present.pop(0):
            devices.append(
                {
                    "ieee": "0x00124b0000000001",
                    "name": "x",
                    "category": "critical",
                    "level": "critical",
                    "flags": ["failing"],
                    "reasons": [
                        {"code": "failing", "severity": "critical", "certainty": "observed"}
                    ],
                    "certainty": {"observed": ["failing"], "suspected": []},
                    "start": start,
                    "end": end,
                }
            )
        return {"counts": {}, "devices": devices}

    engine.evaluate = fake  # type: ignore[method-assign,assignment]

    async def run() -> tuple[Any, Any, list[Any]]:
        await core.start()
        present.extend([True, True])
        for _ in range(2):
            core.services.clock.advance(5 * MINUTE)  # type: ignore[attr-defined]
            await engine.tick(INSTANCE_ID)
        now = core.services.clock.now_ms()
        # 15 days later the opening event is out of reach; the device is still critical.
        later = now + 15 * 24 * 60 * MINUTE
        disturbed = await engine.stable_since(INSTANCE_ID, later, [], 0)
        present.append(False)
        core.services.clock.advance(5 * MINUTE)  # type: ignore[attr-defined]
        await engine.tick(INSTANCE_ID)
        after = await engine.stable_since(INSTANCE_ID, core.services.clock.now_ms(), [], 0)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RATING_CHANGED,))
        )
        await core.stop()
        return disturbed, after, list(reversed(page.events))

    disturbed, after, events = asyncio.run(run())
    assert disturbed["stable"] is False
    # Beyond the reach of the events the device and its level still come from the track.
    assert disturbed["open"][0]["devices"] == {"warning": [], "critical": [ieee]}
    # Whatever period a page shows, these ratings use the period of the engine.
    assert disturbed["rating_period"] == "24h"
    assert [(e.details["from_level"], e.details["to_level"]) for e in events] == [
        ("normal", "critical"),
        ("critical", "normal"),
    ]
    assert events[1].details["category"] == "removed"
    assert events[1].devices == (ieee,)
    assert after["stable"] is True


# -- commands, settings --------------------------------------------------------------------


def test_commands_are_registered_and_checked(make_core: CoreFactory) -> None:
    core = make_core()
    specs = {s["name"]: s for s in core.api.commands()}
    expected = {
        "diagnostics/evaluate": (CommandKind.QUERY, Permission.READ),
        "diagnostics/rate_test": (CommandKind.QUERY, Permission.READ),
        "diagnostics/engine": (CommandKind.QUERY, Permission.READ),
        "diagnostics/engine/update": (CommandKind.ACTION, Permission.WRITE),
    }
    for name, (kind, perm) in expected.items():
        assert (specs[name]["kind"], specs[name]["permission"], specs[name]["impact"]) == (
            kind.value,
            perm.value,
            Impact.NONE.value,
        )

    async def run() -> None:
        denied = await core.api.handle(
            ApiRequest("1", "diagnostics/engine/update", {"settings": {"persist_min": 60}}), READER
        )
        assert denied.error is not None
        assert denied.error.code.value == "forbidden"
        bad = await core.api.handle(
            ApiRequest("2", "diagnostics/engine/update", {"settings": {"persist_min": 2}}), WRITER
        )
        assert bad.error is not None
        assert "persist_min" in bad.error.message
        good = await core.api.handle(
            ApiRequest("3", "diagnostics/engine/update", {"settings": {"persist_min": 60}}), WRITER
        )
        assert good.error is None
        assert good.result["effective"]["persist_min"] == {"value": 60, "source": "configured"}
        assert core.diagnosis.settings.persist_min == 60
        reset = await core.api.handle(
            ApiRequest("4", "diagnostics/engine/update", {"settings": {"persist_min": None}}),
            WRITER,
        )
        assert reset.result["effective"]["persist_min"]["source"] == "default"
        described = await core.api.handle(ApiRequest("5", "diagnostics/engine", {}), READER)
        for field in described.result["fields"].values():
            assert field["origin"] in ("former", "decision", "new")
            assert field["origin_note"]

    asyncio.run(run())


@pytest.mark.parametrize("name", ["kurze_stoerung", "pairing"])
def test_replay_cases_are_deterministic(name: str) -> None:
    first, _ = CASES[name]()
    second, _ = CASES[name]()
    assert first == second


def test_rule_tables_cover_every_reason() -> None:
    for code in rules.PERSISTENCE_KINDS:
        assert code in rules.CRITICAL_IF_PERSISTENT | rules.WARNING_IF_PERSISTENT
    for code in rules.EXCLUSION_KEY:
        assert code in (
            rules.CRITICAL_IF_PERSISTENT
            | rules.WARNING_IF_PERSISTENT
            | rules.WARNING_ALWAYS
            | rules.WATCH_REASONS
            | rules.INFO_REASONS
        ), code


def test_past_outage_follows_the_switches_of_offline() -> None:
    values = {"count": 2, "total_ms": 90 * MINUTE, "last_end": T1 - MINUTE}
    rating = _rate(_device(lqi=200, lqi_n=10, availability=("online", T1), outages=values))
    assert [(r["code"], r["severity"]) for r in rating["reasons"]] == [("was_offline", "watch")]
    for own in (
        {"availability_check": False},
        {"excluded_warnings": ["offline"]},
        {"regularly_unpowered": True},
    ):
        rating = _rate(_device(lqi=200, lqi_n=10, outages=values, own=own))
        assert "was_offline" not in {r["code"] for r in rating["reasons"]}, own
