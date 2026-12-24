"""Aggregates, resolution choice and result layout shared by every storage backend.

Pure functions without I/O: the SQLite storage and the in-memory storage produce
identical results for identical data (docs/DATENMODELL.md, "Statistik-Abfragen").
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from types import MappingProxyType
from typing import Any

from ..metrics.histogram import class_index
from ..model import (
    DiagnosticEvent,
    EpochMs,
    ModelError,
    ObservationKind,
    ObservationValue,
    Quality,
    Resolution,
    StatsQuery,
    StatsResult,
    normalize_ieee,
)

HOUR_MS = 3_600_000
DAY_MS = 24 * HOUR_MS
#: Automatic choice: raw values up to this span (only for one device).
AUTO_RAW_MAX_SPAN_MS = 2 * HOUR_MS
#: Automatic choice: 5-minute values up to this span, hourly values beyond.
AUTO_5M_MAX_SPAN_MS = 2 * DAY_MS
#: Hard limits per explicitly requested resolution.
MAX_SPAN_MS = {
    Resolution.RAW: 2 * DAY_MS,
    Resolution.FIVE_MINUTES: 35 * DAY_MS,
    Resolution.HOUR: 400 * DAY_MS,
}
#: At most this many raw points are returned; summaries always cover the whole range.
RAW_POINT_LIMIT = 10_000
#: At most this many 5-minute or hourly values per result page (whole series per page).
BUCKET_LIMIT = 20_000
#: At most this many data gap events are listed per result.
GAP_LIMIT = 1_000
#: Most time slices of a query with ``max_slices`` (``stats/series`` allows 500).
SLICE_LIMIT = 1_000

#: Kinds whose observations show that the device itself was heard (a received frame,
#: a route record, a join, a published state). Answers count through
#: ``round_trip_time`` values (only answered requests have one); failed requests,
#: send status and confirmation times do not (``availability``).
LIFE_SIGN_KINDS = frozenset(
    {
        "link_quality",
        "signal_strength",
        "last_hop",
        "hop_count",
        "route_record",
        "report_sequence",
        "reports_missed",
        "join_parent",
        "z2m_processing_time",
    }
)
#: Kind whose numeric values (answers) are a sign of life as well.
ANSWER_KIND = "round_trip_time"

type Number = int | float
type SeriesKey = tuple[str, str]

#: Shared, read-only "no counts" of an aggregate without text values or durations. An
#: aggregate gets its own dict only when it counts the first one: most aggregates are
#: numeric, and two empty dicts each for tens of thousands of open intervals and write
#: contributions made the garbage collector of the host process run far more often.
NO_COUNTS: Mapping[Any, int] = MappingProxyType({})


@dataclass(slots=True)
class Aggregate:
    """Composable summary of observations of one series.

    ``count`` counts every observation, ``missing`` those without a value
    (never counted as zero). Numeric values feed ``numeric``/``total``/``low``/``high``;
    text values (``last_hop``, ``route_record``, ``request_outcome``) are counted per
    value in ``values``. ``degraded`` counts observations of limited or unreliable quality.
    Durations (unit ``ms``, ``histogram=True`` in :meth:`add`) are also counted per
    duration class in ``hist`` (:mod:`azd_core.metrics.histogram`).
    """

    count: int = 0
    missing: int = 0
    degraded: int = 0
    numeric: int = 0
    total: float = 0.0
    low: Number | None = None
    high: Number | None = None
    values: Mapping[str, int] = NO_COUNTS
    hist: Mapping[int, int] = NO_COUNTS

    def count_value(self, value: str, number: int = 1) -> None:
        """Count ``number`` observations of the text ``value``."""
        counts = self.values if isinstance(self.values, dict) else dict(self.values)
        counts[value] = counts.get(value, 0) + number
        self.values = counts

    def count_class(self, index: int, number: int = 1) -> None:
        """Count ``number`` durations in the duration class ``index``."""
        counts = self.hist if isinstance(self.hist, dict) else dict(self.hist)
        counts[index] = counts.get(index, 0) + number
        self.hist = counts

    def add(self, value: ObservationValue, quality: str, histogram: bool = False) -> None:
        """Add one observation; ``histogram`` also counts a number in its duration class."""
        self.count += 1
        if quality != Quality.GOOD.value:
            self.degraded += 1
        if value is None:
            self.missing += 1
        elif isinstance(value, str):
            self.count_value(value)
        else:
            self.numeric += 1
            self.total += value
            self.low = value if self.low is None else min(self.low, value)
            self.high = value if self.high is None else max(self.high, value)
            if histogram:
                self.count_class(class_index(value))

    def merge(self, other: Aggregate) -> None:
        """Add another aggregate of the same series."""
        self.count += other.count
        self.missing += other.missing
        self.degraded += other.degraded
        self.numeric += other.numeric
        self.total += other.total
        if other.low is not None:
            self.low = other.low if self.low is None else min(self.low, other.low)
        if other.high is not None:
            self.high = other.high if self.high is None else max(self.high, other.high)
        for value, number in other.values.items():
            self.count_value(value, number)
        for index, number in other.hist.items():
            self.count_class(index, number)

    def copy(self) -> Aggregate:
        """An independent copy (``values`` and ``hist`` are not shared)."""
        return Aggregate(
            self.count,
            self.missing,
            self.degraded,
            self.numeric,
            self.total,
            self.low,
            self.high,
            dict(self.values) if self.values else NO_COUNTS,
            dict(self.hist) if self.hist else NO_COUNTS,
        )

    def to_dict(self) -> dict[str, Any]:
        """Plain data; ``mean`` is ``None`` without numeric values.

        ``histogram`` (class index as text -> count) is only present for durations
        with at least one value, so other aggregates keep their former layout.
        """
        out: dict[str, Any] = {
            "count": self.count,
            "missing": self.missing,
            "degraded": self.degraded,
            "numeric_count": self.numeric,
            "sum": self.total if self.numeric else None,
            "min": self.low,
            "max": self.high,
            "mean": self.total / self.numeric if self.numeric else None,
            "values": dict(sorted(self.values.items())),
        }
        if self.hist:
            out["histogram"] = {str(k): v for k, v in sorted(self.hist.items())}
        return out


@dataclass(slots=True)
class SeriesData:
    """Collected data of one ``(ieee, kind)`` series while a result is built."""

    unit: str | None = None
    summary: Aggregate = field(default_factory=Aggregate)
    buckets: dict[EpochMs, Aggregate] = field(default_factory=dict)
    points: list[dict[str, Any]] = field(default_factory=list)

    def add_point(
        self, at: EpochMs, value: ObservationValue, quality: str, reason: str | None
    ) -> None:
        """Keep a raw point, at most one beyond the limit (see :func:`build_result`)."""
        if len(self.points) <= RAW_POINT_LIMIT:
            self.points.append(
                {"at": at, "value": value, "quality": quality, "unavailable_reason": reason}
            )


def bucket_start(at: EpochMs, bucket_ms: int) -> EpochMs:
    """Start of the UTC-aligned bucket containing ``at``."""
    return at - at % bucket_ms


def slice_ms(start: EpochMs, end: EpochMs, bucket_ms: int, max_slices: int) -> int:
    """Width of one slice: the smallest multiple of ``bucket_ms`` giving <= ``max_slices``."""
    buckets = max(1, math.ceil((end - start) / bucket_ms))
    return bucket_ms * max(1, math.ceil(buckets / max(1, max_slices)))


def group_slices(
    series: Mapping[SeriesKey, SeriesData], start: EpochMs, width: int
) -> tuple[dict[SeriesKey, SeriesData], dict[str, int]]:
    """Sum the intervals of all devices into slices of ``width`` from ``start``.

    The reference for the grouping the SQLite storage does in SQL: one series per kind
    (key ``("", kind)``) and per kind the number of devices with a numeric value.
    """
    out: dict[SeriesKey, SeriesData] = {}
    devices: dict[str, set[str]] = {}
    for (ieee, kind), data in series.items():
        grouped = out.setdefault(("", kind), SeriesData())
        grouped.unit = data.unit
        for at, agg in data.buckets.items():
            low = start + (at - start) // width * width
            known = grouped.buckets.get(low)
            if known is None:
                grouped.buckets[low] = agg.copy()
            else:
                known.merge(agg)
            if agg.numeric:
                devices.setdefault(kind, set()).add(ieee)
    for data in out.values():
        for agg in data.buckets.values():
            data.summary.merge(agg)
    return out, {kind: len(found) for kind, found in devices.items()}


def series_cursor(key: SeriesKey) -> str:
    """Cursor of the first series of the next page: ``<ieee>/<kind>``."""
    return f"{key[0]}/{key[1]}"


def parse_series_cursor(cursor: str) -> SeriesKey:
    """Split a cursor made by :func:`series_cursor`."""
    ieee, sep, kind = cursor.partition("/")
    if not sep or kind not in {k.value for k in ObservationKind}:
        raise ModelError("invalid cursor")
    return normalize_ieee(ieee), kind


def page_series(
    series: Mapping[SeriesKey, SeriesData], cursor: str | None, resolution: Resolution
) -> tuple[dict[SeriesKey, SeriesData], str | None]:
    """Cut sorted series into a page of at most :data:`BUCKET_LIMIT` intervals.

    A page holds whole series only (a single series never exceeds the limit thanks to
    :data:`MAX_SPAN_MS`). Raw results are not paged; their points are capped instead.
    """
    after = parse_series_cursor(cursor) if cursor is not None else None
    page: dict[SeriesKey, SeriesData] = {}
    used = 0
    for key in sorted(series):
        if after is not None and key < after:
            continue
        data = series[key]
        if resolution is not Resolution.RAW:
            if page and used + len(data.buckets) > BUCKET_LIMIT:
                return page, series_cursor(key)
            used += len(data.buckets)
        page[key] = data
    return page, None


def check_query(query: StatsQuery) -> None:
    """Reject queries that would be too large or are not meaningful."""
    if query.resolution is Resolution.RAW and query.ieee is None:
        raise ModelError("raw resolution needs one device (ieee)")
    if query.summary_only and query.resolution is Resolution.RAW:
        raise ModelError("summaries need the 5m or 1h resolution")
    if query.summary_only and query.cursor is not None:
        raise ModelError("summaries are not paged")
    if query.max_slices is not None:
        if not 1 <= query.max_slices <= SLICE_LIMIT:
            raise ModelError(f"max_slices must be from 1 to {SLICE_LIMIT}")
        if query.resolution is Resolution.RAW or query.summary_only:
            raise ModelError("slices need the 5m or 1h resolution and no summaries")
        if query.cursor is not None:
            raise ModelError("slices are not paged")
    limit = MAX_SPAN_MS[query.resolution or Resolution.HOUR]
    if query.end - query.start > limit:
        raise ModelError(f"time range too long for this resolution (max {limit // DAY_MS} days)")
    if query.cursor is not None:
        parse_series_cursor(query.cursor)


def choose_resolution(query: StatsQuery, purged: Mapping[Resolution, EpochMs]) -> Resolution:
    """Pick the resolution: given one, else by span and by what is still stored.

    ``purged[r]`` is the time before which data of resolution ``r`` was deleted
    (retention or size limit). A finer resolution whose data no longer reaches
    back to ``start`` is replaced by the coarser one covering the most.
    """
    if query.resolution is not None:
        return query.resolution
    span = query.end - query.start
    rolled_up = query.summary_only or query.max_slices is not None
    if query.ieee is not None and span <= AUTO_RAW_MAX_SPAN_MS and not rolled_up:
        candidates = [Resolution.RAW, Resolution.FIVE_MINUTES, Resolution.HOUR]
    elif span <= AUTO_5M_MAX_SPAN_MS:
        candidates = [Resolution.FIVE_MINUTES, Resolution.HOUR]
    else:
        candidates = [Resolution.HOUR]
    for resolution in candidates:
        if purged.get(resolution, 0) <= query.start:
            return resolution
    return min(candidates, key=lambda r: purged.get(r, 0))


def aligned_range(query: StatsQuery, resolution: Resolution) -> tuple[EpochMs, EpochMs]:
    """Range actually evaluated: whole buckets for rolled-up resolutions."""
    size = resolution.bucket_ms
    if not size:
        return query.start, query.end
    start = bucket_start(query.start, size)
    end = bucket_start(query.end - 1, size) + size
    return start, end


def build_result(
    query: StatsQuery,
    resolution: Resolution,
    start: EpochMs,
    end: EpochMs,
    series: Mapping[SeriesKey, SeriesData],
    purged: EpochMs,
    gap_events: Iterable[DiagnosticEvent],
    next_cursor: str | None = None,
    device_intervals: Mapping[str, int] | None = None,
    recorded_intervals: int | None = None,
    slice_devices: Mapping[str, int] | None = None,
) -> StatsResult:
    """Assemble the documented result layout (docs/API.md, ``stats/query``).

    Raw points are cut to :data:`RAW_POINT_LIMIT` in the order of the sorted series;
    backends collect at most one point more per series so that cutting is detected.
    With ``query.summary_only`` the series carry no points or intervals; instead
    ``device_intervals`` gives per device the number of intervals with a sign of life
    (:data:`LIFE_SIGN_KINDS`, answers) and ``recorded_intervals`` the number of intervals
    in which any device of the instance has any observation (AZD was recording).
    With ``query.max_slices`` the series are already summed per slice (key
    ``("", kind)``); each gets ``ieee`` ``None`` and ``devices`` from ``slice_devices``,
    and the result names the slice width in ``slice_ms``.
    """
    truncated = False
    budget = RAW_POINT_LIMIT
    gaps: list[dict[str, Any]] = []
    if purged > start:
        gaps.append(
            {
                "reason": "retention",
                "from": start,
                "to": min(purged, end),
                "summary": "Data of this resolution was deleted by retention or the size limit.",
            }
        )
    for event in list(gap_events)[:GAP_LIMIT]:
        details = event.details
        gap_from = details.get("from")
        gap_to = details.get("to")
        gaps.append(
            {
                "reason": str(details.get("source") or "collector"),
                "at": event.at,
                "from": gap_from if isinstance(gap_from, int) else None,
                "to": gap_to if isinstance(gap_to, int) else None,
                "summary": event.summary,
                "event_id": event.id,
            }
        )
    items = []
    for (ieee, kind), data in sorted(series.items()):
        item: dict[str, Any] = {
            "ieee": ieee or None,
            "kind": kind,
            "unit": data.unit,
            "summary": data.summary.to_dict(),
        }
        if query.summary_only:
            items.append(item)  # summaries only: no points, no intervals
            continue
        if query.max_slices is not None:
            item["devices"] = (slice_devices or {}).get(kind, 0)
        if resolution is Resolution.RAW:
            points = sorted(data.points, key=lambda p: int(p["at"]))
            item["points"] = points[:budget]
            truncated = truncated or len(points) > budget
            budget -= len(item["points"])
        else:
            item["buckets"] = [
                {"start": at, **agg.to_dict()} for at, agg in sorted(data.buckets.items())
            ]
        items.append(item)
    result: StatsResult = {
        "instance_id": query.instance_id,
        "ieee": query.ieee,
        "kind": query.kind.value if query.kind else None,
        "requested_start": query.start,
        "requested_end": query.end,
        "start": start,
        "end": end,
        "resolution": resolution.value,
        "bucket_ms": resolution.bucket_ms or None,
        "series": items,
        "truncated": truncated or next_cursor is not None,
        "next_cursor": next_cursor,
        "gaps": gaps,
        "complete": not gaps,
    }
    if query.max_slices is not None and resolution.bucket_ms:
        result["slice_ms"] = slice_ms(start, end, resolution.bucket_ms, query.max_slices)
    if query.summary_only:
        result["device_intervals"] = dict(sorted((device_intervals or {}).items()))
        result["recorded_intervals"] = recorded_intervals or 0
    return result
