"""Threshold suggestions from the history of a device.

A suggestion needs at least ``MIN_HISTORY_DAYS`` of history and ``MIN_SAMPLES`` answered
requests. It is computed from the ``stats/summary`` metrics over the
last ``WINDOW_DAYS`` days and only read: nothing changes until the user applies it
(``diagnostics/suggestion/apply``), so a manual profile is never changed unasked
(REQUIREMENTS Z. 166-168).

Method (new, documented in docs/DATENMODELL.md): the suggested response limits are the
upper bounds of the duration classes holding the observed median and p95 (decided class
bounds); this is the precision of the measurement and adds no invented margin. Only
limits the device exceeds today are suggested, and only for a device whose unanswered
share stays within its effective ``failed_pct`` ("reliably", Z. 166).
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

#: Minimum history and amount for a suggestion.
MIN_HISTORY_DAYS = 7
MIN_SAMPLES = 100
#: Period the suggestion is computed from.
WINDOW_DAYS = 14
DAY_MS = 86_400_000
#: Response field -> ``response_time`` metric field holding its class.
SUGGESTED_FIELDS = {"response_ms": "p50_class", "response_p95_ms": "p95_class"}


def _basis(rt: Mapping[str, Any], unanswered: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "start": rt.get("start"),
        "end": rt.get("end"),
        "complete": rt.get("complete"),
        "n": rt.get("n"),
        "min_samples": MIN_SAMPLES,
        "min_history_days": MIN_HISTORY_DAYS,
        "p50": rt.get("p50"),
        "p95": rt.get("p95"),
        "p50_class": rt.get("p50_class"),
        "p95_class": rt.get("p95_class"),
        "unanswered_share": unanswered.get("share"),
        "unanswered_attempts": unanswered.get("attempts"),
    }


def suggest_device(
    metrics: Mapping[str, Any] | None,
    effective: Mapping[str, Any],
    *,
    has_history: bool,
) -> dict[str, Any]:
    """Suggestion for one device from its ``stats/summary`` metrics.

    ``effective`` is the result of :func:`..model.resolve` for the device.
    ``state``: ``suggested``, ``within_limits``, ``out_of_range``,
    ``insufficient_history``, ``insufficient_data`` or ``unreliable``; everything but
    ``suggested`` has no values. ``out_of_range`` lists fields whose observed value lies
    above the largest duration class; the other field may still be suggested.
    """
    rt = (metrics or {}).get("response_time") or {}
    unanswered = (metrics or {}).get("unanswered_requests") or {}
    current = {key: dict(effective[key]) for key in SUGGESTED_FIELDS}
    out: dict[str, Any] = {
        "state": "insufficient_data",
        "reason": None,
        "basis": _basis(rt, unanswered),
        "current": current,
        "suggested": None,
        "out_of_range": [],
    }
    n = rt.get("n") or 0
    if not has_history:
        out.update(
            state="insufficient_history",
            reason=f"less than {MIN_HISTORY_DAYS} days of history",
        )
        return out
    if n < MIN_SAMPLES or rt.get("state") != "ok":
        out["reason"] = f"too few answered requests ({n} of {MIN_SAMPLES})"
        return out
    share = unanswered.get("share")
    limit = effective["failed_pct"]["value"]
    if share is None:
        out["reason"] = "share of unanswered requests unknown"
        return out
    if limit is not None and share > limit:
        out.update(
            state="unreliable",
            reason=f"{share} % unanswered requests exceed failed_pct ({limit} %)",
        )
        return out
    suggested: dict[str, float] = {}
    beyond: list[str] = []
    for key, class_key in SUGGESTED_FIELDS.items():
        bounds = rt.get(class_key)
        upper = bounds[1] if isinstance(bounds, list) and len(bounds) == 2 else None
        if upper is None:
            # Above the largest class (10 s) there is no upper bound to suggest.
            beyond.append(key)
            continue
        value = current[key]["value"]
        if value is None or upper > value:
            suggested[key] = upper
    out["out_of_range"] = beyond
    if not suggested:
        if beyond:
            out.update(
                state="out_of_range",
                reason=f"{', '.join(beyond)}: observed value above the largest duration class",
            )
        else:
            out.update(state="within_limits", reason="observed values are within the limits")
        return out
    out.update(state="suggested", suggested=suggested)
    return out


def suggest_profile(
    device_results: list[dict[str, Any]], effective: Mapping[str, Any]
) -> dict[str, Any]:
    """Suggestion for a profile from the suggestions of its devices.

    Only devices with enough reliable data count (``suggested`` or ``within_limits``);
    the suggested limit is the largest class bound among them.
    """
    usable = [
        r for r in device_results if r["state"] in ("suggested", "within_limits", "out_of_range")
    ]
    current = {key: dict(effective[key]) for key in SUGGESTED_FIELDS}
    out: dict[str, Any] = {
        "state": "insufficient_data",
        "reason": None,
        "basis": {
            "devices": len(usable),
            "devices_total": len(device_results),
            "n": sum(int(r["basis"]["n"] or 0) for r in usable),
            "max_p95": max((r["basis"]["p95"] for r in usable), default=None),
            "min_samples": MIN_SAMPLES,
            "min_history_days": MIN_HISTORY_DAYS,
        },
        "current": current,
        "suggested": None,
        "out_of_range": [],
    }
    if not usable:
        out["reason"] = "no device of the profile has enough reliable history"
        return out
    suggested: dict[str, float] = {}
    beyond: list[str] = []
    for key, class_key in SUGGESTED_FIELDS.items():
        if any(key in r.get("out_of_range", ()) for r in usable):
            beyond.append(key)  # one device above the largest class: no upper bound
            continue
        upper = max(r["basis"][class_key][1] for r in usable)
        value = current[key]["value"]
        if value is None or upper > value:
            suggested[key] = upper
    out["out_of_range"] = beyond
    if not suggested:
        if beyond:
            out.update(
                state="out_of_range",
                reason=f"{', '.join(beyond)}: observed value above the largest duration class",
            )
        else:
            out.update(state="within_limits", reason="observed values are within the limits")
        return out
    out.update(state="suggested", suggested=suggested)
    return out


def has_history(metrics: Mapping[str, Any] | None) -> bool:
    """Whether a device has data in the older half (``stats/summary`` of that range)."""
    if not metrics:
        return False
    rt = metrics.get("response_time") or {}
    availability = metrics.get("availability") or {}
    return bool(rt.get("n")) or bool(availability.get("intervals_with_data"))
