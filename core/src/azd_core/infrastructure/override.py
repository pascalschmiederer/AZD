"""Device ratings during an infrastructure problem.

While the capture is disturbed, Zigbee2MQTT is offline or the coordinator hangs, a
device cannot be rated: its rating becomes ``insufficient`` with the problem as reason,
instead of "failing" or "offline" (Z. 303: a failed capture is no proof of a failed
device). During a mass outage this applies to the devices of the outage. A host or
transport problem only takes away the request failures, a busy Zigbee2MQTT only
``held_back``. What is taken away is listed in ``suppressed``, never lost.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

from ..diagnosis.rules import Category, level_of

_ORDER = {"critical": 0, "warning": 1, "watch": 2, "info": 3}
_PROBLEMS = ("critical", "warning", "watch")


def applies(override: Mapping[str, Any], ieee: str) -> bool:
    """Whether an override concerns the device ``ieee``."""
    return override["scope"] == "all" or ieee in override.get("devices", ())


def _refresh(rating: dict[str, Any]) -> None:
    shown = rating["reasons"]
    rating["flags"] = [r["code"] for r in shown if r["severity"] in _PROBLEMS]
    rating["notes"] = [
        r["code"]
        for r in shown
        if r["severity"] == "info"
        and r["code"] not in ("settling", "insufficient_data")
        and not r.get("infrastructure")
    ]
    rating["certainty"] = {
        "observed": sorted(
            {
                r["code"]
                for r in shown
                if r["certainty"] == "observed" and r["severity"] in _PROBLEMS
            }
        ),
        "suspected": sorted({r["code"] for r in shown if r["certainty"] == "suspected"}),
    }


def _reason(override: Mapping[str, Any], rating: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "code": override["kind"],
        "exclusion": None,
        "severity": "info",
        "certainty": override.get("certainty", "observed"),
        "cause": "infrastructure",
        "values": {"since": override.get("since"), "event": override.get("event_type")},
        "reference": {"correlation_id": override.get("correlation_id")},
        "start": override.get("since") or rating.get("start"),
        "end": rating.get("end"),
        "persistent": None,
        "duration_ms": None,
        "infrastructure": True,
    }


def make_unrateable(rating: dict[str, Any], override: Mapping[str, Any]) -> None:
    """``insufficient`` with the infrastructure problem as the first reason."""
    taken = [r["code"] for r in rating["reasons"] if r["severity"] in _PROBLEMS]
    rating["suppressed"] = sorted({*rating.get("suppressed", ()), *taken})
    kept = [
        r
        for r in rating["reasons"]
        if r["severity"] not in _PROBLEMS and r["code"] not in ("insufficient_data", "settling")
    ]
    rating["reasons"] = [_reason(override, rating), *kept]
    rating["category"] = Category.INSUFFICIENT.value
    rating["level"] = level_of(Category.INSUFFICIENT).value
    # The infrastructure problem replaces a rating shown from before a restart as well.
    if rating.get("before_restart") is not None:
        rating["before_restart"] = None
    rating["infrastructure"] = {
        "kind": override["kind"],
        "since": override.get("since"),
        "correlation_id": override.get("correlation_id"),
    }
    _refresh(rating)


def suppress(rating: dict[str, Any], override: Mapping[str, Any], codes: Sequence[str]) -> None:
    """Take the reasons ``codes`` away; the category follows the remaining reasons."""
    taken = [r["code"] for r in rating["reasons"] if r["code"] in codes]
    if not taken:
        return
    rating["suppressed"] = sorted({*rating.get("suppressed", ()), *taken})
    rating["reasons"] = [r for r in rating["reasons"] if r["code"] not in codes]
    rating["reasons"].append(_reason(override, rating))
    rating["reasons"].sort(key=lambda r: (_ORDER.get(r["severity"], 9), r["code"]))
    severities = {r["severity"] for r in rating["reasons"]}
    if "critical" in severities:
        category = Category.CRITICAL
    elif "warning" in severities:
        category = Category.WARNING
    elif "watch" in severities:
        category = Category.WATCH
    else:
        evidence = rating.get("evidence") or {}
        enough = int(evidence.get("n") or 0) >= int(evidence.get("min_samples") or 0)
        fine = Category.OK if rating.get("answers_measurable", True) else Category.LIMITED
        category = fine if enough else Category.INSUFFICIENT
    rating["category"] = category.value
    rating["level"] = level_of(category).value
    rating.setdefault("infrastructure", {"kind": override["kind"], "since": override.get("since")})
    _refresh(rating)


def apply(ratings: Sequence[dict[str, Any]], overrides: Sequence[Mapping[str, Any]]) -> None:
    """Apply every override to the ratings it concerns (full ones first)."""
    if not overrides:
        return
    full = [o for o in overrides if not o.get("suppress")]
    partial = [o for o in overrides if o.get("suppress")]
    for rating in ratings:
        ieee = rating["ieee"]
        first = next((o for o in full if applies(o, ieee)), None)
        if first is not None:
            make_unrateable(rating, first)
            continue
        for override in partial:
            if applies(override, ieee):
                suppress(rating, override, override["suppress"])
