"""Response time series for charts: median and p95 per time slice.

Pure functions without I/O. Input are the time slices (``buckets``) of
``round_trip_time`` and ``request_outcome`` from :meth:`Storage.query_stats` with
``max_slices``: the storage already sums all devices per slice (in SQL for SQLite),
so this module sees one row per kind and slice. Output is the ``stats/series`` layout
(docs/API.md). The frontend draws the points and computes nothing.

Rules (docs/DATENMODELL.md, "Antwortzeitverlauf"):

* The period is cut into at most ``max_points`` equal slices of whole stored intervals
  (5 minutes or 1 hour, :func:`~azd_core.storage.aggregate.slice_ms`). Duration
  classes of all devices and intervals of a slice add up exactly, so a slice gets its
  median and p95 by the same method as ``stats/summary``.
* A slice with fewer answered requests than ``min_samples`` has no value
  (``insufficient_data``), never 0.
* A slice with at least ``min_samples`` requests of which none was answered is an
  ``outage``; with fewer unanswered requests it is ``insufficient_data``.
* A slice without data that overlaps a recording gap is ``not_recorded``; other slices
  without data are ``no_data``. Neither is a loss or an outage.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from .histogram import percentile

#: Upper bound of points per series and the default.
MAX_POINTS = 500
DEFAULT_POINTS = 150

_OK = "ok"


class SeriesBuilder:
    """Collects interval values into slices; one instance per ``stats/series`` answer."""

    def __init__(self, start: int, end: int, width: int) -> None:
        self.start = start
        self.end = end
        self.width = width
        count = max(1, math.ceil((end - start) / width))
        self.hist: list[dict[int, int]] = [{} for _ in range(count)]
        self.n = [0] * count
        self.maximum: list[float | None] = [None] * count
        self.attempts = [0] * count
        self.ok = [0] * count
        #: Devices with at least one answered request in the period.
        self.devices = 0
        #: Some percentiles come from fewer values than ``n`` (intervals before schema 4).
        self.partial = False

    def _index(self, at: int) -> int | None:
        index = (at - self.start) // self.width
        return index if 0 <= index < len(self.n) else None

    def add_series(self, series: Iterable[Mapping[str, Any]]) -> None:
        """Add the sliced series of a query (kinds other than the two are ignored)."""
        for item in series:
            kind = item.get("kind")
            if kind == "round_trip_time":
                self.devices += int(item.get("devices") or 0)
            for bucket in item.get("buckets") or ():
                index = self._index(int(bucket["start"]))
                if index is None:
                    continue
                if kind == "round_trip_time":
                    n = int(bucket.get("numeric_count") or 0)
                    if not n:
                        continue
                    self.n[index] += n
                    hist = self.hist[index]
                    for key, count in (bucket.get("histogram") or {}).items():
                        hist[int(key)] = hist.get(int(key), 0) + int(count)
                    high = bucket.get("max")
                    if high is not None:
                        current = self.maximum[index]
                        self.maximum[index] = high if current is None else max(current, high)
                elif kind == "request_outcome":
                    values: Mapping[str, int] = bucket.get("values") or {}
                    self.attempts[index] += sum(int(v) for v in values.values())
                    self.ok[index] += int(values.get(_OK, 0))

    def points(
        self, min_samples: int, gaps: Sequence[tuple[int, int, str]]
    ) -> list[dict[str, Any]]:
        """One entry per slice, in time order; missing values are ``None``, never 0."""
        out = []
        for index, n in enumerate(self.n):
            low = self.start + index * self.width
            high = min(low + self.width, self.end)
            attempts, ok = self.attempts[index], self.ok[index]
            point: dict[str, Any] = {
                "start": low,
                "end": high,
                "state": "ok",
                "reason": None,
                "n": n,
                "p50": None,
                "p95": None,
                "max": None,
                "attempts": attempts,
                "unanswered": max(0, attempts - ok),
            }
            hist = self.hist[index]
            hist_n = sum(hist.values())
            if n:
                if n < min_samples or hist_n < min_samples:
                    point["state"] = "insufficient_data"
                    point["reason"] = f"too few values ({min(n, hist_n)} of {min_samples})"
                else:
                    maximum = self.maximum[index]
                    p50 = percentile(hist, 0.5, maximum)
                    p95 = percentile(hist, 0.95, maximum)
                    point["p50"] = None if p50 is None else round(p50, 1)
                    point["p95"] = None if p95 is None else round(p95, 1)
                    point["max"] = None if maximum is None else round(maximum, 1)
                    if hist_n < n:
                        self.partial = True
                        point["reason"] = f"percentiles from {hist_n} of {n} values"
            elif attempts and not ok:
                if attempts >= min_samples:
                    point["state"] = "outage"
                    point["reason"] = f"no answer to {attempts} requests"
                else:
                    point["state"] = "insufficient_data"
                    point["reason"] = (
                        f"too few requests ({attempts} of {min_samples}), none answered"
                    )
            else:
                reasons = sorted({r for g_low, g_high, r in gaps if g_low < high and g_high > low})
                if reasons and not attempts:
                    point["state"] = "not_recorded"
                    point["reason"] = "recording gap: " + ", ".join(reasons)
                else:
                    point["state"] = "no_data"
                    point["reason"] = (
                        "no response time measured" if attempts else "no request observed"
                    )
            out.append(point)
        return out


def gap_list(result: Mapping[str, Any]) -> list[tuple[int, int, str]]:
    """``(from, to, reason)`` of every recording gap with a known start in the result.

    A gap with a start but no end is still open and lasts to the end of the period; a
    gap event with neither (lost batches, only ``at`` known) covers no slice.
    """
    start, end = int(result["start"]), int(result["end"])
    out = []
    for gap in result.get("gaps") or ():
        low, high = gap.get("from"), gap.get("to")
        if not isinstance(low, int):
            continue
        if not isinstance(high, int):
            high = end
        low, high = max(low, start), min(high, end)
        if high > low:
            out.append((low, high, str(gap.get("reason"))))
    return out


def overall_state(
    points: Sequence[Mapping[str, Any]], capability: str | None
) -> tuple[str, str | None]:
    """State of the whole series: ``ok`` once any slice has a value."""
    if any(p["state"] == "ok" for p in points):
        return "ok", None
    if any(p["state"] == "insufficient_data" for p in points):
        return "insufficient_data", "too few values in every time slice"
    if capability == "unsupported":
        return (
            "not_supported",
            "capability round_trips is not supported by this collector or adapter",
        )
    if any(p["state"] == "outage" for p in points):
        return "no_data", "no request answered in the period"
    return "no_data", "no response time measured in the period"
