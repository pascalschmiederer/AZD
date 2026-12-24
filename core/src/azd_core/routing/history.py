"""Path history of one device: relay chains over time and last-hop agreement.

Pure functions over the raw observations of a period. A chain is "current" from its
route record until the next record with another chain. Its time share is the part of
the covered period it was current; its count is the number of route records, which is
no traffic measure. Frames are compared minute by minute with the current
chain: a minute "deviates" when a frame's last hop is not the chain's last relay
(stripe "Last Hop passt/weicht ab").
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from .chains import Chain

MINUTE_MS = 60_000
#: Chains below this time share are "rare paths" (fixed, user decision 2026-12-23).
RARE_SHARE_PCT = 2
#: The "last hop deviates" banner from this share of minutes (fixed, user decision).
DEVIATION_BANNER_PCT = 20
#: Time spans and route record times listed per chain, minute marks per last hop
#: (newest kept): enough for one row of the timeline, bounded for the answer size.
MAX_LISTED_SPANS = 200


@dataclass(frozen=True, slots=True)
class HistoryInput:
    start: int
    end: int
    #: Route records in the period, sorted: ``(at, chain)``.
    routes: Sequence[tuple[int, Chain]]
    #: Frames with a last hop in the period, sorted: ``(at, last_hop)``.
    frames: Sequence[tuple[int, str]]
    #: Chain known before the period (last route record before ``start``), if any.
    before: Chain | None = None


def chain_history(data: HistoryInput) -> dict[str, Any]:
    """Chains with period, share, count and hops; minute stripe; deviation share."""
    spans = _spans(data)
    covered = sum(b - a for a, b, _ in spans)
    by_key = _by_chain(spans, data.routes)
    minutes, unknown = _frame_minutes(spans, by_key, data.frames, data.start)
    chains = []
    for item in by_key.values():
        # Newest spans and records are kept; the counts above stay complete.
        item["spans"] = item["spans"][-MAX_LISTED_SPANS:]
        item["record_times"] = item["record_times"][-MAX_LISTED_SPANS:]
        share = item["duration_ms"] / covered if covered else None
        item["share"] = share
        item["rare"] = share is not None and 100 * share < RARE_SHARE_PCT
        chains.append(item)
    chains.sort(key=lambda c: (-(c["share"] or 0), -c["records"], c["first"]))
    deviating = sum(1 for bad in minutes.values() if bad)
    with_frames = len(minutes)
    pct = 100 * deviating / with_frames if with_frames else None
    return {
        "chains": chains,
        "rare_count": sum(1 for c in chains if c["rare"]),
        "covered_ms": covered,
        "stripe": _stripe(minutes, unknown, data.start, data.end),
        # Without route records only the last hops are known: one row per last hop.
        "last_hops": _last_hops(data.frames, data.start),
        "unknown_before": None if not spans else max(0, spans[0][0] - data.start),
        "minutes_with_frames": with_frames,
        "minutes_deviating": deviating,
        "deviating_pct": None if pct is None else round(pct, 1),
        "banner": pct is not None and pct > DEVIATION_BANNER_PCT,
    }


def _by_chain(
    spans: list[tuple[int, int, Chain]], routes: Sequence[tuple[int, Chain]]
) -> dict[str, dict[str, Any]]:
    """One entry per chain: periods, duration and route records; the last is current."""
    by_key: dict[str, dict[str, Any]] = {}
    for a, b, chain in spans:
        item = by_key.setdefault(
            chain.key,
            {
                "relays": list(chain.relays),
                "hops": chain.hops,
                "first": a,
                "last": b,
                "duration_ms": 0,
                "records": 0,
                "periods": 0,
                "frames": 0,
                "frames_matching": 0,
                "spans": [],
                "record_times": [],
                "current": False,
            },
        )
        item["first"] = min(item["first"], a)
        item["last"] = max(item["last"], b)
        item["duration_ms"] += b - a
        item["periods"] += 1
        item["spans"].append({"start": a, "end": b})
    if spans:
        by_key[spans[-1][2].key]["current"] = True
    for at, chain in routes:
        if chain.key in by_key:
            by_key[chain.key]["records"] += 1
            by_key[chain.key]["record_times"].append(at)
    return by_key


def _frame_minutes(
    spans: list[tuple[int, int, Chain]],
    by_key: dict[str, dict[str, Any]],
    frames: Sequence[tuple[int, str]],
    start: int,
) -> tuple[dict[int, bool], set[int]]:
    """Frames against the chain current at their time.

    Counts the frames per chain; returns per minute whether a frame deviated, and
    the minutes before any known route.
    """
    minutes: dict[int, bool] = {}
    unknown: set[int] = set()
    index = 0
    for at, last_hop in frames:
        while index < len(spans) and spans[index][1] <= at:
            index += 1
        span = spans[index] if index < len(spans) and spans[index][0] <= at else None
        minute = (at - start) // MINUTE_MS
        if span is None:
            unknown.add(minute)  # no route known yet: nothing to compare with
            continue
        item = by_key[span[2].key]
        item["frames"] += 1
        match = last_hop == span[2].last_relay
        if match:
            item["frames_matching"] += 1
        minutes[minute] = minutes.get(minute, False) or not match
    return minutes, unknown


def _spans(data: HistoryInput) -> list[tuple[int, int, Chain]]:
    """``(from, to, chain)``: a chain is current from its record until another one."""
    spans: list[tuple[int, int, Chain]] = []
    current = data.before
    since = data.start
    for at, chain in data.routes:
        if current is not None and chain.key != current.key:
            spans.append((since, at, current))
            since = at
        elif current is None:
            since = at
        current = chain
    if current is not None:
        spans.append((since, data.end, current))
    return spans


def _last_hops(frames: Sequence[tuple[int, str]], start: int) -> list[dict[str, Any]]:
    """Per last hop: frame count, first and last time, minutes with frames (newest)."""
    rows: dict[str, dict[str, Any]] = {}
    for at, value in frames:
        row = rows.setdefault(
            value, {"value": value, "count": 0, "first": at, "last": at, "minutes": []}
        )
        row["count"] += 1
        row["first"] = min(row["first"], at)
        row["last"] = max(row["last"], at)
        minute = start + (at - start) // MINUTE_MS * MINUTE_MS
        if not row["minutes"] or row["minutes"][-1] != minute:
            row["minutes"].append(minute)
    out = sorted(rows.values(), key=lambda r: (-r["count"], r["value"]))
    for row in out:
        row["minutes"] = row["minutes"][-MAX_LISTED_SPANS:]
    return out


def _stripe(
    minutes: dict[int, bool], unknown: set[int], start: int, end: int
) -> list[dict[str, Any]]:
    """Runs of minutes: ``match``, ``deviates``, ``no_route`` (frames, but no route
    known) or ``no_data`` (no frame), compact for the view."""
    total = max(1, -(-(end - start) // MINUTE_MS))
    runs: list[dict[str, Any]] = []
    for minute in range(total):
        state = "no_data"
        if minute in minutes:
            state = "deviates" if minutes[minute] else "match"
        elif minute in unknown:
            state = "no_route"
        if runs and runs[-1]["state"] == state:
            runs[-1]["end"] = min(end, start + (minute + 1) * MINUTE_MS)
        else:
            runs.append(
                {
                    "state": state,
                    "start": start + minute * MINUTE_MS,
                    "end": min(end, start + (minute + 1) * MINUTE_MS),
                }
            )
    return runs
