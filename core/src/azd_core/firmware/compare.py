"""Before/after comparison of two equally long periods: pure functions, no I/O.

Each figure is a rate or a level, never a sum, so a busier or a partly recorded period
compares fairly: shares per request or per sent frame, counts per recorded day,
response time percentiles. A side with too little data says so (``insufficient_data``)
and gets no rating; a figure the adapter or collector cannot deliver is
``not_available``. Definitions: docs/DATENMODELL.md, "Firmware-Vergleich".
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

DAY_MS = 86_400_000
#: A side needs at least this share of its period recorded to be rated.
MIN_COVERAGE_PCT = 50
#: Answered (or sent) requests a side needs for percentiles and shares.
MIN_REQUESTS = 30
#: Frames sent by the coordinator a side needs for the ZeroStack shares.
MIN_SENT = 100
#: Events of both sides together a count figure needs for a rating (both zero is
#: "unchanged").
MIN_EVENTS = 5
#: Changes smaller than this share of the "before" value count as unchanged.
THRESHOLD_PCT = 10.0


class SideState:
    OK = "ok"
    INSUFFICIENT = "insufficient_data"
    NO_DATA = "no_data"
    NOT_AVAILABLE = "not_available"


class Verdict:
    BETTER = "better"
    WORSE = "worse"
    UNCHANGED = "unchanged"
    INSUFFICIENT = "insufficient_data"
    NOT_AVAILABLE = "not_available"


@dataclass(frozen=True, slots=True)
class FigureSpec:
    """One compared figure: unit, whether it is a count per day, its noise floor."""

    key: str
    unit: str
    #: Rated on event counts (``MIN_EVENTS``) rather than on requests.
    counted: bool
    #: Differences up to this absolute amount count as unchanged.
    noise: float


#: In display order. Lower is better for every figure.
FIGURES: tuple[FigureSpec, ...] = (
    FigureSpec("response_median", "ms", counted=False, noise=5.0),
    FigureSpec("response_p95", "ms", counted=False, noise=10.0),
    FigureSpec("unanswered_share", "%", counted=False, noise=0.5),
    FigureSpec("retries_per_request", "per_request", counted=False, noise=0.02),
    FigureSpec("mac_retry_share", "%", counted=False, noise=1.0),
    FigureSpec("report_loss_share", "%", counted=False, noise=0.5),
    FigureSpec("noack_share", "%", counted=False, noise=0.5),
    FigureSpec("rejoins_per_day", "per_day", counted=True, noise=0.5),
    FigureSpec("route_changes_per_day", "per_day", counted=True, noise=1.0),
    FigureSpec("disturbances_per_day", "per_day", counted=True, noise=0.5),
)
SPECS = {spec.key: spec for spec in FIGURES}


def side(
    state: str,
    reason: str | None = None,
    value: float | None = None,
    *,
    n: int | None = None,
    count: int | None = None,
) -> dict[str, Any]:
    """One side of a figure; ``value`` only with state ``ok``."""
    return {
        "state": state,
        "reason": reason,
        "value": None if value is None else round(float(value), 3),
        "n": n,
        "count": count,
    }


def from_metric(metric: Mapping[str, Any] | None, field: str, n_field: str) -> dict[str, Any]:
    """A side from a ``stats/summary`` metric; at least ``MIN_REQUESTS`` values for a value."""
    if metric is None:
        return side(SideState.NO_DATA, "no value")
    state = metric.get("state")
    n = metric.get(n_field)
    n = n if isinstance(n, int) else None
    if state in ("not_supported", "unavailable", "not_countable"):
        return side(SideState.NOT_AVAILABLE, metric.get("reason"), n=n)
    if state == "no_data":
        return side(SideState.NO_DATA, metric.get("reason"), n=n)
    if state != "ok" or metric.get(field) is None:
        return side(SideState.INSUFFICIENT, metric.get("reason") or "too few values", n=n)
    if n is not None and n < MIN_REQUESTS:
        return side(SideState.INSUFFICIENT, f"too few values ({n} of {MIN_REQUESTS})", n=n)
    return side(SideState.OK, None, metric[field], n=n)


def share(part: int, whole: int, minimum: int, what: str) -> dict[str, Any]:
    """``part`` of ``whole`` in percent; ``whole`` below ``minimum`` is too little."""
    if whole <= 0:
        return side(SideState.NO_DATA, f"no {what}", n=0)
    if whole < minimum:
        return side(SideState.INSUFFICIENT, f"too few {what} ({whole} of {minimum})", n=whole)
    return side(SideState.OK, None, 100 * part / whole, n=whole, count=part)


def per_day(count: int, covered_ms: int) -> dict[str, Any]:
    """``count`` per recorded day."""
    if covered_ms <= 0:
        return side(SideState.NO_DATA, "nothing recorded", count=count)
    return side(SideState.OK, None, count * DAY_MS / covered_ms, count=count)


def limit_by_coverage(item: dict[str, Any], coverage_pct: float) -> dict[str, Any]:
    """A side whose period is recorded too little gets no value of its own."""
    if item["state"] in (SideState.NOT_AVAILABLE, SideState.NO_DATA):
        return item
    if coverage_pct < MIN_COVERAGE_PCT:
        reason = f"only {coverage_pct:.0f} % of the period recorded (at least {MIN_COVERAGE_PCT} %)"
        return {**item, "state": SideState.INSUFFICIENT, "reason": reason, "value": None}
    return item


def compare_figure(
    spec: FigureSpec, before: Mapping[str, Any], after: Mapping[str, Any]
) -> dict[str, Any]:
    """Both sides, absolute and relative difference and the rating of one figure."""
    out: dict[str, Any] = {
        "key": spec.key,
        "unit": spec.unit,
        "better": "lower",
        "before": dict(before),
        "after": dict(after),
        "diff": None,
        "diff_pct": None,
        "verdict": Verdict.INSUFFICIENT,
    }
    states = (before["state"], after["state"])
    if SideState.NOT_AVAILABLE in states:
        out["verdict"] = Verdict.NOT_AVAILABLE
        return out
    if states != (SideState.OK, SideState.OK):
        return out
    old, new = float(before["value"]), float(after["value"])
    diff = new - old
    out["diff"] = round(diff, 3)
    out["diff_pct"] = round(100 * diff / old, 1) if old else None
    if spec.counted:
        total = int(before.get("count") or 0) + int(after.get("count") or 0)
        if total == 0:
            out["verdict"] = Verdict.UNCHANGED
            return out
        if total < MIN_EVENTS:
            return out  # a handful of events says nothing
    small = abs(diff) <= spec.noise or (
        out["diff_pct"] is not None and abs(out["diff_pct"]) < THRESHOLD_PCT
    )
    if small:
        out["verdict"] = Verdict.UNCHANGED
    else:
        out["verdict"] = Verdict.BETTER if diff < 0 else Verdict.WORSE
    return out


def overall(figures: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    """How many figures got better, worse, stayed or could not be rated."""
    counts = {v: 0 for v in ("better", "worse", "unchanged", "insufficient_data", "not_available")}
    for figure in figures:
        counts[figure["verdict"]] += 1
    return counts


__all__ = [
    "FIGURES",
    "MIN_COVERAGE_PCT",
    "MIN_EVENTS",
    "MIN_REQUESTS",
    "MIN_SENT",
    "SPECS",
    "THRESHOLD_PCT",
    "FigureSpec",
    "SideState",
    "Verdict",
    "compare_figure",
    "from_metric",
    "limit_by_coverage",
    "overall",
    "per_day",
    "share",
    "side",
]
