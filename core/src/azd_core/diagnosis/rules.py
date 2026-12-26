"""Rating rules of the diagnosis engine: pure functions without I/O.

A device is rated in two steps. :func:`assess` turns its key metrics, its
effective profile and its context (availability, health counters, restarts)
into reasons. The engine then measures for the reasons that need it how long the
disturbance lasted (:data:`PERSISTENCE_KINDS`), and :func:`rate` picks the one category.
Rules and thresholds follow the former project (``latency.py``, ``diagnostic_policy.py``,
panel); deviations are listed in docs/DATENMODELL.md, "Diagnose-Engine".

Categories: ``ok`` (fehlerfrei), ``watch`` (beobachtenswert), ``warning``,
``critical`` and ``insufficient`` (nicht ausreichend bewertbar). Reasons keep facts
(``observed``) apart from suspected causes (``suspected``).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

from ..metrics.histogram import OVERFLOW, class_index, percentile
from .power import FIELD as UNPOWERED_FIELD
from .power import LONG_SILENT_MS
from .settings import EngineSettings


class Category(StrEnum):
    """Exactly one per device."""

    OK = "ok"
    WATCH = "watch"
    WARNING = "warning"
    CRITICAL = "critical"
    INSUFFICIENT = "insufficient"
    #: Nothing conspicuous, but the backend cannot measure answers at all.
    LIMITED = "limited"


class Level(StrEnum):
    """What a rating change event is about."""

    NORMAL = "normal"
    WARNING = "warning"
    CRITICAL = "critical"


#: Order of categories from worst to best, for sorting and counting.
CATEGORY_ORDER = (
    Category.CRITICAL,
    Category.WARNING,
    Category.WATCH,
    Category.INSUFFICIENT,
    Category.LIMITED,
    Category.OK,
)


def level_of(category: Category) -> Level:
    """Event level of a category."""
    if category is Category.CRITICAL:
        return Level.CRITICAL
    if category is Category.WARNING:
        return Level.WARNING
    return Level.NORMAL


#: Reason code -> warning key that excludes it (profile ``excluded_warnings``).
EXCLUSION_KEY: dict[str, str | None] = {
    "slow": "slow",
    "watch": "watch",
    "failing": "failing",
    "unreliable": "unreliable",
    "losing_reports": "losing_reports",
    "held_back": "held_back",
    "route_unstable": "route_unstable",
    "far": "far",
    "weak_signal": "weak_signal",
    "dup_repeats": "dup_repeats",
    "rejoins": "rejoins",
    "address_changes": "address_changes",
    "missing_reports": "silent",
    "silent_router": "silent",
    "offline": "offline",
    "was_offline": "offline",
    "low_availability": "offline",
    "pairing_failed": None,
    "route_search": None,
    # Routing.
    "route_flapping": "route_unstable",
    "path_varies": "path_varies",
    "slow_route": "slow_route",
    "behind_weak_relay": "behind_weak_relay",
    # Devices that are cut from power regularly.
    "unpowered": None,
    "long_silent": "silent",
    "unpowered_router": None,
}

#: Reasons that become ``critical`` / ``warning`` only when they last.
CRITICAL_IF_PERSISTENT = frozenset({"failing", "offline"})
WARNING_IF_PERSISTENT = frozenset({"slow", "unreliable", "losing_reports"})
#: Request outcomes that are no failure of the device (``expired`` only for end devices).
NOT_DEVICE_FAILURES = ("coordinator_timeout", "expired")
#: Reasons that are a warning by themselves: the expected interval already passed.
WARNING_ALWAYS = frozenset({"missing_reports"})
#: Reasons that make a device ``watch``.
WATCH_REASONS = frozenset(
    {
        "watch",
        "held_back",
        "route_unstable",
        "far",
        "weak_signal",
        "dup_repeats",
        "rejoins",
        "address_changes",
        "silent_router",
        "was_offline",
        "low_availability",
        "pairing_failed",
        "slow_route",
        "long_silent",
    }
)
#: Hints: shown, never counted as a problem.
INFO_REASONS = frozenset(
    {
        "route_search",
        "route_flapping",
        "path_varies",
        "behind_weak_relay",
        "unpowered",
        "unpowered_router",
    }
)
#: Reasons based on measurements: suppressed below the minimum amount and while settling.
MEASURED_REASONS = frozenset(
    {
        "slow",
        "watch",
        "failing",
        "unreliable",
        "losing_reports",
        "held_back",
        "route_unstable",
        "far",
        "weak_signal",
        "dup_repeats",
        "route_search",
        "route_flapping",
        "path_varies",
    }
)
#: Observation kinds that show a disturbance in a 5-minute interval, per reason.
PERSISTENCE_KINDS: dict[str, tuple[str, ...]] = {
    "failing": ("request_outcome",),
    "unreliable": ("request_outcome", "retries"),
    "slow": ("round_trip_time",),
    "losing_reports": ("reports_missed",),
}


@dataclass(slots=True)
class DeviceInput:
    """Everything the rules know about one device in one period."""

    ieee: str
    name: str | None
    #: ``router``, ``end_device`` or ``None`` (unknown).
    role: str | None
    #: Device metrics of ``stats/summary``.
    metrics: Mapping[str, Mapping[str, Any]]
    #: Summaries per observation kind of the period.
    series: Mapping[str, Mapping[str, Any]]
    #: Effective profile values (``profiles.model.flat``).
    settings: Mapping[str, Any]
    #: Whether ``min_samples`` is set on some layer (replaces rule minima).
    custom_min_samples: bool
    profile: Mapping[str, Any]
    #: Zigbee2MQTT availability ``(state, at)`` or ``None``.
    availability: tuple[str, int | None] | None = None
    #: Outages of the period that are over (``outages.summary``), or ``None``.
    outages: Mapping[str, Any] | None = None
    #: Last sign of life (collector or Zigbee2MQTT ``last_seen``) or ``None``.
    last_seen: int | None = None
    #: Who says so (``reference`` of the reason ``offline``).
    availability_source: str = "z2m_availability"
    #: Time without a sign of life of a device with ``regularly_unpowered`` (its failures
    #: are already gone from ``metrics``): ``failed`` requests per outcome, ``open`` when
    #: they reach the end of the period, ``since`` the earliest known silence.
    silent: Mapping[str, Any] | None = None
    #: Confirms with a route search (NWK_NO_ROUTE over ``route_search_ms``).
    route_searches: int = 0
    #: Route changes from the route records (``RoutingService.route_changes``): total,
    #: most in a sliding hour, most in the flapping window; or ``None``.
    route_changes: Mapping[str, Any] | None = None
    #: Routing input: ``last_hops`` (value -> frames), ``hop_basis`` and
    #: ``hop_mode`` when the hop estimates were checked; or ``None``.
    routing: Mapping[str, Any] | None = None
    #: Counters of ``bridge/health`` (``health.py``), or ``None``.
    health: Mapping[str, Any] | None = None
    #: Failed pairings in the period (``pairing_failed`` events).
    pairing: Sequence[Mapping[str, Any]] = ()
    #: Zigbee2MQTT debounces the device (``bridge/info``): its processing time contains
    #: the debounce, so ``held_back`` cannot be judged.
    debounced: bool = False
    #: ``{"since", "remaining_ms", "samples"}`` while settling after a restart.
    settling: Mapping[str, Any] | None = None
    #: Whether the period ends now (availability and missing reports need that).
    live: bool = True
    #: Whether the backend can measure answers (``Feature.RESPONSE_TIMES``). Without
    #: them a device is never ``ok``, at best ``limited``.
    answers_measurable: bool = True


@dataclass(slots=True)
class Assessment:
    """Result of :func:`assess` before the persistence check."""

    device: DeviceInput
    start: int
    end: int
    evidence: int
    min_samples: int
    reasons: list[dict[str, Any]] = field(default_factory=list)
    excluded: list[dict[str, Any]] = field(default_factory=list)
    unrated: list[dict[str, Any]] = field(default_factory=list)
    recommendations: list[dict[str, Any]] = field(default_factory=list)
    suppressed: list[str] = field(default_factory=list)

    def needs_persistence(self) -> dict[str, tuple[str, ...]]:
        """Reasons whose duration the engine measures, with the kinds to read."""
        return {
            r["code"]: PERSISTENCE_KINDS[r["code"]]
            for r in self.reasons
            if r["code"] in PERSISTENCE_KINDS
        }


# -- helpers ------------------------------------------------------------------------------


def _metric(device: DeviceInput, key: str) -> Mapping[str, Any]:
    return device.metrics.get(key) or {}


def _ok(metric: Mapping[str, Any]) -> bool:
    return metric.get("state") == "ok"


def _r1(value: float | None) -> float | None:
    return None if value is None else round(value, 1)


def _minimum(device: DeviceInput, legacy: int) -> int:
    """Rule minimum: an own ``min_samples`` replaces the former constant."""
    return int(device.settings["min_samples"]) if device.custom_min_samples else legacy


def evidence_of(metrics: Mapping[str, Mapping[str, Any]]) -> int:
    """Measurements of a device: the largest count among its inputs (former project)."""
    counts = [
        (metrics.get("requests") or {}).get("attempts"),
        (metrics.get("link_quality") or {}).get("n"),
        (metrics.get("signal_strength") or {}).get("n"),
        (metrics.get("hop_count") or {}).get("n"),
        (metrics.get("report_gaps") or {}).get("counted"),
        (metrics.get("response_time") or {}).get("n"),
    ]
    return max((int(c) for c in counts if isinstance(c, int)), default=0)


def without_top(hist: Mapping[Any, Any], drop: int) -> dict[int, int]:
    """A duration histogram without its ``drop`` slowest values (route searches)."""
    counts = {int(k): int(v) for k, v in hist.items() if int(v) > 0}
    for index in sorted(counts, reverse=True):
        if drop <= 0:
            break
        take = min(drop, counts[index])
        counts[index] -= take
        drop -= take
    return {k: v for k, v in counts.items() if v > 0}


def _reason(
    code: str,
    *,
    certainty: str,
    cause: str,
    values: Mapping[str, Any],
    reference: Mapping[str, Any],
    start: int,
    end: int,
    severity: str | None = None,
) -> dict[str, Any]:
    return {
        "code": code,
        "exclusion": EXCLUSION_KEY.get(code),
        "severity": severity,
        "certainty": certainty,
        "cause": cause,
        "values": dict(values),
        "reference": dict(reference),
        "start": start,
        "end": end,
        "persistent": None,
        "duration_ms": None,
    }


# -- assessment ---------------------------------------------------------------------------


def _speed_level(s: Mapping[str, Any], p50: float, p95: float) -> str | None:
    """``slow`` or ``watch`` from p50/p95 of the answers against the profile limits."""
    if p50 >= s["response_ms"] or p95 >= s["response_p95_ms"]:
        return "slow"
    if p50 >= s["watch_ms"] or p95 >= s["watch_p95_ms"]:
        return "watch"
    return None


def _response(a: Assessment, eng: EngineSettings) -> None:
    """``slow`` / ``watch`` from p50/p95 of the answers, route searches removed."""
    d, s = a.device, a.device.settings
    rtt = d.series.get("round_trip_time") or {}
    hist = rtt.get("histogram") or {}
    n_all = int(rtt.get("numeric_count") or 0)
    searches = min(d.route_searches, n_all)
    n = n_all - searches
    if n < int(s["min_samples"]) or not hist:
        return
    corrected = (
        without_top(hist, searches) if searches else {int(k): int(v) for k, v in hist.items()}
    )
    if sum(corrected.values()) < int(s["min_samples"]):
        return
    maximum = rtt.get("max") if not searches else None
    if searches and corrected and max(corrected) == OVERFLOW:
        maximum = None
    p50 = percentile(corrected, 0.5, maximum)
    p95 = percentile(corrected, 0.95, maximum)
    if p50 is None or p95 is None:
        return
    values = {"p50": _r1(p50), "p95": _r1(p95), "n": n, "route_searches_removed": searches}
    common: dict[str, Any] = {
        "certainty": "observed",
        "cause": "device_response",
        "values": values,
    }
    level = _speed_level(s, p50, p95)
    if level == "slow":
        ref = {"response_ms": s["response_ms"], "response_p95_ms": s["response_p95_ms"]}
        a.reasons.append(_reason("slow", reference=ref, start=a.start, end=a.end, **common))
    elif level == "watch":
        ref = {"watch_ms": s["watch_ms"], "watch_p95_ms": s["watch_p95_ms"]}
        a.reasons.append(
            _reason("watch", reference=ref, start=a.start, end=a.end, severity="watch", **common)
        )


def _error_help(classes: Mapping[str, int] | None) -> list[str]:
    """Most common error class, plus a second one with at least a third."""
    counts = sorted(
        ((v, k) for k, v in (classes or {}).items() if isinstance(v, int) and v > 0),
        reverse=True,
    )
    if not counts:
        return []
    total = sum(v for v, _ in counts)
    out = [counts[0][1]]
    if len(counts) > 1 and counts[1][0] * 3 >= total:
        out.append(counts[1][1])
    return out


def _not_device_failures(d: DeviceInput, classes: Mapping[str, Any]) -> dict[str, int]:
    """Failures that are not the device's fault, per error class."""
    not_device = {k: int(classes.get(k) or 0) for k in NOT_DEVICE_FAILURES}
    if d.role != "end_device":
        not_device.pop("expired", None)
    return not_device


def _flag_answers(
    a: Assessment,
    eng: EngineSettings,
    attempts: int,
    fail_pct: float,
    retry_pct: float | None,
    common: dict[str, Any],
) -> None:
    """``failing`` or else ``unreliable`` from the counted answers."""
    d, s = a.device, a.device.settings
    excluded = set(s.get("excluded_warnings") or ())
    failures_rated = "not_answering" not in excluded
    failing = (
        failures_rated
        and attempts >= _minimum(d, eng.failing_min_attempts)
        and fail_pct >= s["failing_pct"]
    )
    if failing:
        ref = {
            "failing_pct": s["failing_pct"],
            "min_attempts": _minimum(d, eng.failing_min_attempts),
        }
        a.reasons.append(_reason("failing", reference=ref, start=a.start, end=a.end, **common))
        return
    if attempts < _minimum(d, eng.unreliable_min_attempts):
        return
    by_fail = failures_rated and fail_pct >= s["failed_pct"]
    by_retry = retry_pct is not None and retry_pct >= s["retry_pct"]
    if by_fail or by_retry:
        ref = {
            "failed_pct": s["failed_pct"],
            "retry_pct": s["retry_pct"],
            "min_attempts": _minimum(d, eng.unreliable_min_attempts),
        }
        reason = _reason("unreliable", reference=ref, start=a.start, end=a.end, **common)
        reason["values"]["by"] = [
            x for x, on in (("failures", by_fail), ("retries", by_retry)) if on
        ]
        a.reasons.append(reason)


def _requests(a: Assessment, eng: EngineSettings) -> None:
    """``failing`` and ``unreliable``."""
    d = a.device
    requests = _metric(d, "requests")
    attempts = int(requests.get("attempts") or 0)
    if not attempts:
        # No request observed: answers are "not measured", never "fine".
        why = "not_supported" if requests.get("state") == "not_supported" else "not_measured"
        a.unrated.append({"aspect": "answers", "reason": why})
        return
    ok = int(requests.get("ok") or 0)
    classes = _metric(d, "error_classes").get("counts") or {}
    # Not the device's fault: the coordinator did not acknowledge the data request,
    # or a sleeping end device did not poll its parent in time (``expired``,
    # REQUIREMENTS Z. 268). Both are shown, neither counts as a failed answer.
    not_device = _not_device_failures(d, classes)
    not_counted = sum(not_device.values())
    attempts -= not_counted
    if attempts <= 0:
        a.unrated.append({"aspect": "answers", "reason": "only_not_device_failures"})
        return
    failed = attempts - ok
    retries = _metric(d, "retries")
    retry_n = int(retries.get("requests") or 0)
    retry_total = int(retries.get("total") or 0)
    retry_pct = 100 * retry_total / retry_n if retry_n else None
    fail_pct = 100 * failed / attempts
    values = {
        "attempts": attempts,
        "failed": failed,
        "failed_pct": round(fail_pct, 1),
        "retries": retry_total if retry_n else None,
        "retry_pct": _r1(retry_pct),
        "error_classes": _error_help({k: v for k, v in classes.items() if k not in not_device}),
        "not_counted": {k: v for k, v in not_device.items() if v},
    }
    common: dict[str, Any] = {
        "certainty": "observed",
        "cause": "device_answers",
        "values": values,
    }
    _flag_answers(a, eng, attempts, fail_pct, retry_pct, common)


def _reports(a: Assessment, eng: EngineSettings) -> None:
    """``losing_reports`` and ``held_back``: only with their data."""
    d, s = a.device, a.device.settings
    gaps = _metric(d, "report_gaps")
    if gaps.get("state") == "ok" and gaps.get("reliable"):
        missed = int(gaps.get("missed") or 0)
        pct = gaps.get("missed_pct")
        if missed >= eng.losing_min_missed and pct is not None and pct >= s["lost_pct"]:
            a.reasons.append(
                _reason(
                    "losing_reports",
                    certainty="observed",
                    cause="reports_lost",
                    values={"missed": missed, "missed_pct": pct, "counted": gaps.get("counted")},
                    reference={"lost_pct": s["lost_pct"], "min_missed": eng.losing_min_missed},
                    start=a.start,
                    end=a.end,
                )
            )
    if gaps.get("state") == "not_supported":
        a.unrated.append({"aspect": "losing_reports", "reason": "not_supported"})
    proc = d.series.get("z2m_processing_time") or {}
    n = int(proc.get("numeric_count") or 0)
    if d.debounced and n:
        a.unrated.append({"aspect": "held_back", "reason": "debounced"})
    elif n >= eng.held_back_min_reports and proc.get("histogram"):
        p50 = percentile(
            {int(k): int(v) for k, v in proc["histogram"].items()}, 0.5, proc.get("max")
        )
        if p50 is not None and p50 >= eng.held_back_ms:
            a.reasons.append(
                _reason(
                    "held_back",
                    certainty="observed",
                    cause="z2m_side",
                    values={"p50": _r1(p50), "n": n},
                    reference={
                        "held_back_ms": eng.held_back_ms,
                        "min_reports": eng.held_back_min_reports,
                    },
                    start=a.start,
                    end=a.end,
                    severity="watch",
                )
            )


def _far(a: Assessment, eng: EngineSettings, hops: Mapping[str, Any]) -> None:
    """``far`` only from measured hops.

    Frames heard directly, or estimates whose assumed initial radius route records
    confirmed; never from unconfirmed estimates or a coordinator table.
    """
    d, s = a.device, a.device.settings
    hop_mean = hops.get("mean") if _ok(hops) else None
    routing = d.routing or {}
    enough_hops = _ok(hops) and int(hops.get("n") or 0) >= _minimum(d, eng.far_min_samples)
    measured = not hops.get("estimated") or routing.get("hop_basis") in ("direct", "route")
    typical = routing.get("hop_mode") if routing.get("hop_mode") is not None else hop_mean
    if not (enough_hops and typical is not None and typical >= s["max_hops"]):
        return
    if not measured:
        a.unrated.append({"aspect": "far", "reason": "hops_estimated"})
        return
    a.reasons.append(
        _reason(
            "far",
            certainty="observed",
            cause="path_length",
            values={
                "typical": typical,
                "mean": hop_mean,
                "n": hops.get("n"),
                "estimated": hops.get("estimated"),
                "basis": routing.get("hop_basis") or "direct",
            },
            reference={"max_hops": s["max_hops"]},
            start=a.start,
            end=a.end,
            severity="watch",
        )
    )


def _transmits_reliably(d: DeviceInput) -> bool:
    """Every request answered without many retries: a weak link is then no problem."""
    s = d.settings
    requests = _metric(d, "requests")
    retries = _metric(d, "retries")
    attempts = int(requests.get("attempts") or 0)
    return (
        _ok(requests)
        and attempts >= int(s["min_samples"])
        and int(requests.get("ok") or 0) == attempts
        and (retries.get("rate") is None or 100 * float(retries["rate"]) < s["retry_pct"] / 2)
    )


def _weak_signal(
    a: Assessment,
    hop_mean: Any,
    lqi_mean: Any,
    rssi_mean: Any,
    n: int,
) -> None:
    """``weak_signal`` when the coordinator hears the device itself."""
    d, s = a.device, a.device.settings
    # The coordinator measures the link of the last hop: it is the device's own link
    # only when the device is heard directly (former project, ``_path_kind``). With
    # last hops only a device whose every frame came directly counts as heard
    # directly; never the coordinator's view of a relay.
    last_hops = (d.routing or {}).get("last_hops") or {}
    if last_hops:
        behind_relay = set(last_hops) != {"self"}
    else:
        behind_relay = hop_mean is not None and hop_mean >= 1.5
    weak = (lqi_mean is not None and lqi_mean < s["min_lqi"]) or (
        rssi_mean is not None and rssi_mean <= s["min_rssi"]
    )
    if not weak or behind_relay:
        return
    reliable = _transmits_reliably(d)
    # Without hop counts it is unknown whether the coordinator heard the device
    # itself or a relay: then only a suspicion. Last hops that are all
    # the device itself show the direct link as well.
    observed = hop_mean is not None or bool(last_hops)
    reason = _reason(
        "weak_signal",
        certainty="observed" if observed else "suspected",
        cause="radio_link",
        values={"lqi_mean": lqi_mean, "rssi_mean": rssi_mean, "n": n},
        reference={"min_lqi": s["min_lqi"], "min_rssi": s["min_rssi"]},
        start=a.start,
        end=a.end,
        # A weak link that carries every request without retries is no problem (Z. 178).
        # Without hop data (adapter without last hop) the weak link may be a relay's:
        # missing data must not make the device a problem, so only a note.
        severity="watch" if observed and not reliable else "info",
    )
    reason["values"]["transmits_reliably"] = reliable
    reason["values"]["heard_directly"] = True if hop_mean is not None else None
    a.reasons.append(reason)


def _interference(a: Assessment, lqi_mean: Any, rssi_mean: Any, lqi_n: int) -> None:
    """A good signal with many retries points to interference or distance."""
    d, s = a.device, a.device.settings
    good = (lqi_mean is not None and lqi_mean >= s["min_lqi"]) and (
        rssi_mean is None or rssi_mean > s["min_rssi"]
    )
    retries = _metric(d, "retries")
    if not (
        good
        and _ok(retries)
        and int(retries.get("requests") or 0) >= int(s["min_samples"])
        and 100 * float(retries.get("rate") or 0) >= s["retry_pct"]
        and lqi_n >= int(s["min_samples"])
    ):
        return
    a.recommendations.append(
        {
            "code": "interference_or_distance",
            "basis": {
                "lqi_mean": lqi_mean,
                "rssi_mean": rssi_mean,
                "retry_pct": round(100 * float(retries["rate"]), 1),
                "requests": retries.get("requests"),
                "min_samples": s["min_samples"],
            },
            "start": a.start,
            "end": a.end,
        }
    )


def _signal(a: Assessment, eng: EngineSettings) -> None:
    """``weak_signal`` and ``far``; signal is judged together with the answers."""
    d = a.device
    lqi, rssi, hops = (_metric(d, k) for k in ("link_quality", "signal_strength", "hop_count"))
    lqi_n, rssi_n = int(lqi.get("n") or 0), int(rssi.get("n") or 0)
    if not lqi_n and not rssi_n:
        a.unrated.append({"aspect": "signal", "reason": "signal_unrated"})
    _far(a, eng, hops)
    hop_mean = hops.get("mean") if _ok(hops) else None
    lqi_mean = lqi.get("mean") if _ok(lqi) else None
    rssi_mean = rssi.get("mean") if _ok(rssi) else None
    _weak_signal(a, hop_mean, lqi_mean, rssi_mean, max(lqi_n, rssi_n))
    _interference(a, lqi_mean, rssi_mean, lqi_n)


def _routes(a: Assessment, eng: EngineSettings) -> None:
    """Route changes, route searches and path hints."""
    d, s = a.device, a.device.settings
    rc = d.route_changes
    if rc is not None:
        changes = int(rc.get("changes") or 0)
        per_hour = int(rc.get("max_per_hour") or 0)
        # Profile limit per sliding hour, so a peak counts (user decision 2026-12-23);
        # route_changes 0 switches the check off.
        if (
            s["route_changes"] > 0
            and changes >= _minimum(d, eng.route_events_min)
            and per_hour >= s["route_changes"]
        ):
            a.reasons.append(
                _reason(
                    "route_unstable",
                    certainty="observed",
                    cause="routing",
                    values={
                        "changes": changes,
                        "max_per_hour": per_hour,
                        "hour_start": rc.get("hour_start"),
                        "hour_end": rc.get("hour_end"),
                        "complete": rc.get("complete"),
                    },
                    reference={
                        "route_changes": s["route_changes"],
                        "window": "sliding_hour",
                        "min_changes": _minimum(d, eng.route_events_min),
                    },
                    start=int(rc.get("start") or a.start),
                    end=a.end,
                    severity="watch",
                )
            )
        flapping = int(rc.get("flapping") or 0)
        if flapping >= eng.flapping_changes:
            # Flapping is a hint and never a problem.
            a.reasons.append(
                _reason(
                    "route_flapping",
                    certainty="observed",
                    cause="routing",
                    values={
                        "changes": flapping,
                        "window_start": rc.get("flapping_start"),
                        "window_end": rc.get("flapping_end"),
                    },
                    reference={
                        "flapping_changes": eng.flapping_changes,
                        "flapping_window_min": eng.flapping_window_min,
                    },
                    start=int(rc.get("start") or a.start),
                    end=a.end,
                    severity="info",
                )
            )
    last_hops = (d.routing or {}).get("last_hops") or {}
    frames = sum(int(v) for v in last_hops.values())
    if frames >= eng.path_varies_min_frames:
        top_value, top = max(last_hops.items(), key=lambda kv: (int(kv[1]), kv[0]))
        share = 100 * int(top) / frames
        if share < eng.path_varies_share_pct:
            # No last hop carries most frames: the path varies; a hint.
            a.reasons.append(
                _reason(
                    "path_varies",
                    certainty="observed",
                    cause="routing",
                    values={
                        "frames": frames,
                        "top": top_value,
                        "top_share_pct": round(share, 1),
                        "last_hops": len(last_hops),
                    },
                    reference={
                        "path_varies_min_frames": eng.path_varies_min_frames,
                        "path_varies_share_pct": eng.path_varies_share_pct,
                    },
                    start=a.start,
                    end=a.end,
                    severity="info",
                )
            )
    if d.route_searches:
        a.reasons.append(
            _reason(
                "route_search",
                certainty="suspected",
                cause="route_search",
                values={"confirms": d.route_searches},
                reference={"route_search_ms": eng.route_search_ms},
                start=a.start,
                end=a.end,
                severity="info",
            )
        )
    gaps = _metric(d, "report_gaps")
    repeats = int(gaps.get("repeat") or 0)
    if repeats >= eng.dup_min:
        a.reasons.append(
            _reason(
                "dup_repeats",
                certainty="observed",
                cause="repeated_frames",
                values={"repeats": repeats, "counted": gaps.get("counted")},
                reference={"min_repeats": eng.dup_min},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )


def _unpowered(a: Assessment, now: int) -> None:
    """``unpowered`` and ``long_silent`` instead of the availability reasons.

    Being out of reach is expected here and only a note; the silence of a week is not.
    """
    d = a.device
    silent = d.silent or {}
    failed = dict(silent.get("failed") or {})
    offline = d.availability is not None and d.availability[0] == "offline"
    off_now = d.live and (offline or bool(silent.get("open")))
    # The later of both: the storage only knows the interval of the last sign of life.
    known = [t for t in (d.last_seen, silent.get("since")) if t is not None]
    silent_ms = now - max(known) if known else None
    if off_now or failed:
        a.reasons.append(
            _reason(
                "unpowered",
                certainty="suspected",
                cause="no_power",
                values={
                    "now": off_now,
                    "last_seen": d.last_seen,
                    "failed": sum(failed.values()),
                    "no_route": failed.get("no_route", 0),
                },
                reference={"source": UNPOWERED_FIELD},
                start=a.start,
                end=a.end,
                severity="info",
            )
        )
    if d.live and silent_ms is not None and silent_ms >= LONG_SILENT_MS:
        a.reasons.append(
            _reason(
                "long_silent",
                certainty="observed",
                cause="no_sign_of_life",
                values={"last_seen": d.last_seen, "silent_ms": silent_ms},
                reference={"long_silent_ms": LONG_SILENT_MS},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )


def _availability(a: Assessment, eng: EngineSettings, now: int) -> None:
    """``offline`` and ``was_offline`` (backend), ``missing_reports``, low share."""
    d, s = a.device, a.device.settings
    if s.get(UNPOWERED_FIELD):
        _unpowered(a, now)
        return
    if d.live and s.get("availability_check", True) and d.availability is not None:
        state, at = d.availability
        if state == "offline":
            last = d.last_seen
            # Offline at least since the later of "went offline" and the last sign of
            # life; without either the duration is unknown and counts as short.
            known = [t for t in (at, last) if t is not None]
            silent_ms = now - max(known) if known else None
            reason = _reason(
                "offline",
                certainty="observed",
                cause="availability",
                values={"state": "offline", "since": at, "last_seen": last},
                reference={"source": d.availability_source},
                start=a.start,
                end=a.end,
            )
            # How long it is offline is bounded by the last sign of life.
            reason["duration_ms"] = silent_ms
            reason["persistent"] = silent_ms is not None and silent_ms >= eng.persist_min * 60_000
            a.reasons.append(reason)
    if s.get("availability_check", True) and d.outages is not None:
        a.reasons.append(
            _reason(
                "was_offline",
                certainty="observed",
                cause="availability",
                values=d.outages,
                reference={"source": d.availability_source},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )
    interval = s.get("report_interval_min")
    if d.live and interval:
        limit = int(interval) * 60_000
        last = d.last_seen
        if last is None:
            a.unrated.append({"aspect": "missing_reports", "reason": "no_sign_of_life"})
        elif now - last >= limit:
            a.reasons.append(
                _reason(
                    "missing_reports",
                    certainty="observed",
                    cause="no_sign_of_life",
                    values={"last_seen": last, "silent_ms": now - last},
                    reference={"report_interval_min": int(interval)},
                    start=a.start,
                    end=a.end,
                    severity="warning",
                )
            )
    share_limit = s.get("min_availability_pct")
    avail = _metric(d, "availability")
    share = avail.get("share") if _ok(avail) else None
    if share_limit is not None and share is not None and float(share) < float(share_limit):
        a.reasons.append(
            _reason(
                "low_availability",
                certainty="observed",
                cause="availability",
                values={
                    "share": avail["share"],
                    "intervals_with_data": avail.get("intervals_with_data"),
                    "intervals_recorded": avail.get("intervals_recorded"),
                },
                reference={"min_availability_pct": share_limit},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )


def _health(a: Assessment) -> None:
    """Hints from ``bridge/health`` and failed pairings."""
    d, s = a.device, a.device.settings
    health = d.health or {}
    rejoins = health.get("rejoins")
    # Limit per sliding hour inside the period (like route_changes): a peak counts.
    per_hour = int((rejoins or {}).get("max_per_hour", (rejoins or {}).get("count")) or 0)
    if rejoins and per_hour > 0 and per_hour >= int(s["rejoins"]):
        a.reasons.append(
            _reason(
                "rejoins",
                certainty="observed",
                cause="network_join",
                values={
                    "count": per_hour,
                    "total": rejoins["count"],
                    "hour_start": rejoins.get("hour_start"),
                },
                reference={
                    "rejoins": s["rejoins"],
                    "window": "sliding_hour",
                    "counted": rejoins.get("reference"),
                    "since": rejoins.get("since"),
                },
                start=int(rejoins.get("since") or a.start),
                end=a.end,
                severity="watch",
            )
        )
    changes = health.get("address_changes")
    if changes and int(changes.get("count") or 0) > 0:
        a.reasons.append(
            _reason(
                "address_changes",
                certainty="observed",
                cause="network_join",
                values={"count": changes["count"]},
                reference={"counted": changes.get("reference"), "since": changes.get("since")},
                start=int(changes.get("since") or a.start),
                end=a.end,
                severity="watch",
            )
        )
    silent = health.get("silent")
    if silent and d.role == "router" and not s.get(UNPOWERED_FIELD):
        a.reasons.append(
            _reason(
                "silent_router",
                certainty="observed",
                cause="no_messages",
                values={"messages": 0, "health_at": silent.get("at")},
                reference={"counted": "latest_health"},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )
    for finding in d.pairing:
        a.reasons.append(
            _reason(
                "pairing_failed",
                certainty="suspected",
                cause="key_exchange",
                values={
                    "joined_at": finding.get("joined_at"),
                    "left_after_s": finding.get("left_after_s"),
                },
                reference=finding.get("reference") or {},
                start=a.start,
                end=a.end,
                severity="watch",
            )
        )


def _apply_exclusions(a: Assessment) -> None:
    """Excluded warnings drop the reason, never the measurement."""
    excluded = set(a.device.settings.get("excluded_warnings") or ())
    kept = []
    for reason in a.reasons:
        key = reason["exclusion"]
        if key is not None and key in excluded:
            a.excluded.append({**reason, "excluded_by": key})
        elif reason["code"] == "silent_router" and "not_answering" in excluded:
            a.excluded.append({**reason, "excluded_by": "not_answering"})
        else:
            kept.append(reason)
    a.reasons = kept


def assess(
    device: DeviceInput, eng: EngineSettings, *, start: int, end: int, now: int
) -> Assessment:
    """Reasons of one device before the persistence check."""
    min_samples = int(device.settings["min_samples"])
    a = Assessment(device, start, end, evidence_of(device.metrics), min_samples)
    _response(a, eng)
    _requests(a, eng)
    _reports(a, eng)
    _signal(a, eng)
    _routes(a, eng)
    _availability(a, eng, now)
    _health(a)
    # An own min_samples above the measurements, or settling after a restart: no
    # measurement-based reason ("signal_unrated"); facts of Zigbee2MQTT
    # (offline, health, pairing) stay. With the default minimum the rule minima apply
    # (failing from 4 attempts) and a device without any reason is "insufficient".
    if (device.custom_min_samples and a.evidence < min_samples) or device.settling is not None:
        a.suppressed = [r["code"] for r in a.reasons if r["code"] in MEASURED_REASONS]
        a.reasons = [r for r in a.reasons if r["code"] not in MEASURED_REASONS]
        a.recommendations = []
    _apply_exclusions(a)
    return a


# -- rating -------------------------------------------------------------------------------


def _set_severity(reason: dict[str, Any], spans: Mapping[str, int | None], persist_ms: int) -> None:
    """Measured duration, persistence and severity of one reason."""
    code = reason["code"]
    if code in PERSISTENCE_KINDS:
        span = spans.get(code)
        reason["duration_ms"] = span
        # Without a measurable duration the disturbance counts as short.
        reason["persistent"] = span is not None and span >= persist_ms
    if reason["severity"] is not None:
        return
    if code in CRITICAL_IF_PERSISTENT:
        reason["severity"] = "critical" if reason["persistent"] else "watch"
    elif code in WARNING_IF_PERSISTENT:
        reason["severity"] = "warning" if reason["persistent"] else "watch"
    elif code in WARNING_ALWAYS:
        reason["severity"] = "warning"
    else:
        reason["severity"] = "watch" if code in WATCH_REASONS else "info"


#: Severity of a reason -> category of the device, most severe first.
_CATEGORY_BY_SEVERITY = (
    ("critical", Category.CRITICAL),
    ("warning", Category.WARNING),
    ("watch", Category.WATCH),
)


def _category(a: Assessment) -> Category:
    """Worst severity of the reasons, else too few data (or settling), else ok."""
    severities = {r["severity"] for r in a.reasons}
    for severity, category in _CATEGORY_BY_SEVERITY:
        if severity in severities:
            return category
    d = a.device
    if d.settling is not None:
        return Category.INSUFFICIENT
    enough = a.evidence >= a.min_samples
    if not d.answers_measurable:
        known = enough or (d.availability is not None and d.availability[0] == "online")
        return Category.LIMITED if known else Category.INSUFFICIENT
    return Category.OK if enough else Category.INSUFFICIENT


def _insufficient_reason(a: Assessment) -> dict[str, Any]:
    """``settling`` after a restart or ``insufficient_data`` (too few measurements)."""
    settling = a.device.settling
    code = "settling" if settling is not None else "insufficient_data"
    values: dict[str, Any] = {"n": a.evidence, "min_samples": a.min_samples}
    if settling is not None:
        values.update(
            since=settling.get("since"),
            remaining_ms=settling.get("remaining_ms"),
            samples_since=settling.get("samples"),
        )
    return {
        "code": code,
        "exclusion": None,
        "severity": "info",
        "certainty": "observed",
        "cause": "restart" if settling is not None else "too_few_measurements",
        "values": values,
        "reference": {"min_samples": a.min_samples},
        "start": int(settling["since"]) if settling is not None else a.start,
        "end": a.end,
        "persistent": None,
        "duration_ms": None,
    }


def _shown_codes(reasons: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """``flags``, ``notes`` and ``certainty`` of the reasons shown for a device."""
    problems = ("critical", "warning", "watch")
    return {
        "flags": [r["code"] for r in reasons if r["severity"] in problems],
        "notes": [
            r["code"]
            for r in reasons
            if r["severity"] == "info" and r["code"] not in ("settling", "insufficient_data")
        ],
        "certainty": {
            "observed": sorted(
                {
                    r["code"]
                    for r in reasons
                    if r["certainty"] == "observed" and r["severity"] in problems
                }
            ),
            "suspected": sorted({r["code"] for r in reasons if r["certainty"] == "suspected"}),
        },
    }


def rate(a: Assessment, eng: EngineSettings, spans: Mapping[str, int | None]) -> dict[str, Any]:
    """Category and output of one device; ``spans`` = measured disturbance duration (ms)."""
    persist_ms = eng.persist_min * 60_000
    for reason in a.reasons:
        _set_severity(reason, spans, persist_ms)
    settling = a.device.settling
    category = _category(a)
    order = {"critical": 0, "warning": 1, "watch": 2, "info": 3}
    reasons = sorted(a.reasons, key=lambda r: (order.get(r["severity"], 9), r["code"]))
    if category is Category.INSUFFICIENT:
        # A device without power explains itself; the missing measurements follow from it.
        first = next((i + 1 for i, r in enumerate(reasons) if r["code"] == "unpowered"), 0)
        reasons.insert(first, _insufficient_reason(a))
    shown = _shown_codes(reasons)
    d = a.device
    rating = {
        "ieee": d.ieee,
        "name": d.name,
        "role": d.role,
        "category": category.value,
        "level": level_of(category).value,
        "profile": dict(d.profile),
        "flags": shown["flags"],
        "notes": shown["notes"],
        "reasons": reasons,
        "excluded": a.excluded,
        "suppressed": a.suppressed,
        "unrated": a.unrated,
        "recommendations": a.recommendations,
        "evidence": {"n": a.evidence, "min_samples": a.min_samples},
        "settling": dict(settling) if settling is not None else None,
        # Set by the engine while the rating before a restart is shown.
        "before_restart": None,
        "certainty": shown["certainty"],
        "start": a.start,
        "end": a.end,
    }
    if not d.answers_measurable:
        rating["answers_measurable"] = False
    return rating


def unpowered_router_reason(devices: int, start: int, end: int) -> dict[str, Any]:
    """Other devices send through a device that is cut from power regularly."""
    return _reason(
        "unpowered_router",
        certainty="observed",
        cause="routing",
        values={"devices": devices},
        reference={"source": UNPOWERED_FIELD},
        start=start,
        end=end,
        severity="info",
    )


# -- reasons from relays ---------------------------------------

#: Relay findings that make the path of a device behind it slow.
SLOW_RELAY_FLAGS = ("slow", "failing", "unreliable")


def relay_reasons(
    relay: Mapping[str, Any],
    via: str,
    start: int,
    end: int,
    *,
    slow: bool = True,
    weak: bool = True,
) -> list[dict[str, Any]]:
    """``slow_route`` and ``behind_weak_relay`` of a device from its relay's rating.

    ``via`` says how the relay was found: ``route_record`` (a relay of the device's
    latest route record, preferred) or ``last_hop`` (the relay with at least half of
    its frames). The relay is named by IEEE and name, never only by address.
    """
    out: list[dict[str, Any]] = []
    flags = [f for f in relay.get("flags") or () if f in SLOW_RELAY_FLAGS]
    values = {
        "relay": relay.get("ieee"),
        "relay_name": relay.get("name"),
        "relay_category": relay.get("category"),
        "via": via,
    }
    if slow and flags:
        out.append(
            _reason(
                "slow_route",
                certainty="suspected",
                cause="relay",
                values={**values, "relay_flags": flags},
                reference={"relay_flags": list(SLOW_RELAY_FLAGS)},
                start=start,
                end=end,
                severity="watch",
            )
        )
    weak_links = [
        r
        for r in relay.get("reasons") or ()
        if r.get("code") == "weak_signal" and r.get("certainty") == "observed"
    ]
    if weak and weak_links:
        out.append(
            _reason(
                "behind_weak_relay",
                certainty="observed",
                cause="relay_link",
                values={**values, "lqi_mean": weak_links[0]["values"].get("lqi_mean")},
                reference=dict(weak_links[0].get("reference") or {}),
                start=start,
                end=end,
                severity="info",
            )
        )
    return out


def add_reasons(
    rating: dict[str, Any], reasons: Sequence[dict[str, Any]], excluded: Sequence[str]
) -> None:
    """Add reasons after rating (relay pass): exclusions, flags, notes, category."""
    if not reasons:
        return
    order = {"critical": 0, "warning": 1, "watch": 2, "info": 3}
    for reason in reasons:
        if reason["exclusion"] is not None and reason["exclusion"] in excluded:
            rating["excluded"].append({**reason, "excluded_by": reason["exclusion"]})
            continue
        if rating.get("settling") is not None:
            rating["suppressed"].append(reason["code"])
            continue
        rating["reasons"].append(reason)
    rating["reasons"].sort(key=lambda r: (order.get(r["severity"], 9), r["code"]))
    severities = {r["severity"] for r in rating["reasons"]}
    current = Category(rating["category"])
    worse = None
    if "watch" in severities and current in (Category.OK, Category.INSUFFICIENT):
        worse = Category.WATCH
    if worse is not None:
        rating["category"] = worse.value
        rating["level"] = level_of(worse).value
        rating["reasons"] = [
            r for r in rating["reasons"] if r["code"] not in ("insufficient_data", "settling")
        ]
    rating.update(_shown_codes(rating["reasons"]))


# -- active tests -----------------------------------------------------------------


def _test_answer_flag(
    settings: Mapping[str, Any],
    *,
    custom_min_samples: bool,
    attempts: int,
    failures: int,
    retries: int | None,
    rated: bool,
    eng: EngineSettings,
) -> str | None:
    """``failing`` or ``unreliable`` of a manual test, like the period rules."""
    min_samples = int(settings["min_samples"])
    fail_pct = 100 * failures / attempts if attempts else 0.0
    retry_pct = 100 * retries / attempts if attempts and retries is not None else None
    fail_min = min_samples if custom_min_samples else eng.failing_min_attempts
    unrel_min = min_samples if custom_min_samples else eng.unreliable_min_attempts
    if rated and attempts >= fail_min and fail_pct >= settings["failing_pct"]:
        return "failing"
    if attempts >= unrel_min and (
        (rated and fail_pct >= settings["failed_pct"])
        or (retry_pct is not None and retry_pct >= settings["retry_pct"])
    ):
        return "unreliable"
    return None


def rate_test(
    settings: Mapping[str, Any],
    *,
    custom_min_samples: bool,
    answers_ms: Sequence[float],
    failures: int,
    retries: int | None,
    eng: EngineSettings,
) -> dict[str, Any]:
    """Rate a manual test result with the device's limits.

    The answer counts are returned unchanged; with ``not_answering`` excluded failures
    are shown but do not make the test fail.
    """
    hist: dict[int, int] = {}
    for value in answers_ms:
        hist[class_index(float(value))] = hist.get(class_index(float(value)), 0) + 1
    n = len(answers_ms)
    attempts = n + failures
    p50 = percentile(hist, 0.5, max(answers_ms)) if answers_ms else None
    p95 = percentile(hist, 0.95, max(answers_ms)) if answers_ms else None
    excluded = set(settings.get("excluded_warnings") or ())
    flags: list[str] = []
    min_samples = int(settings["min_samples"])
    if n >= min_samples and p50 is not None and p95 is not None:
        level = _speed_level(settings, p50, p95)
        if level is not None:
            flags.append(level)
    rated = "not_answering" not in excluded
    answer_flag = _test_answer_flag(
        settings,
        custom_min_samples=custom_min_samples,
        attempts=attempts,
        failures=failures,
        retries=retries,
        rated=rated,
        eng=eng,
    )
    if answer_flag is not None:
        flags.append(answer_flag)
    kept = [f for f in flags if f not in excluded]
    return {
        "answers": n,
        "failures": failures,
        "attempts": attempts,
        "retries": retries,
        "p50": _r1(p50),
        "p95": _r1(p95),
        "flags": kept,
        "excluded": [f for f in flags if f in excluded],
        "failures_rated": rated,
        # No answer and no failure is no result, never "passed".
        "passed": None if attempts == 0 else not ({"slow", "failing", "unreliable"} & set(kept)),
        "insufficient": n < min_samples,
        "limits": {
            key: settings[key]
            for key in (
                "response_ms",
                "response_p95_ms",
                "watch_ms",
                "watch_p95_ms",
                "failing_pct",
                "failed_pct",
                "retry_pct",
                "min_samples",
            )
        },
    }
