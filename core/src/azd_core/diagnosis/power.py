"""Devices that are cut from power regularly, such as a lamp behind a wall switch.

The profile field ``regularly_unpowered`` says so; AZD never guesses it. For such a
device the time without any sign of life counts as unpowered: requests that failed then
say nothing about the network and are taken out of its rating (never out of the stored
values). What happens while the device is heard is rated as usual.

A device without power and a broken one look alike. Hence :data:`LONG_SILENT_MS`: silent
for that long, the device is worth a look in spite of the option.

Pure functions; the engine reads the stored intervals.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from ..storage.aggregate import ANSWER_KIND, LIFE_SIGN_KINDS

#: Profile field of the option.
FIELD = "regularly_unpowered"
#: Shortest time without a sign of life that counts as unpowered.
SILENT_MIN_MS = 15 * 60_000
#: From this silence on the device gets a hint although the option is set.
LONG_SILENT_MS = 7 * 86_400_000

type Ranges = list[tuple[int, int]]


def life_starts(series: Iterable[Mapping[str, Any]]) -> list[int]:
    """Starts of the stored intervals in which the device was heard, in order."""
    return sorted(
        {
            int(bucket["start"])
            for item in series
            if item["kind"] in LIFE_SIGN_KINDS or item["kind"] == ANSWER_KIND
            for bucket in item.get("buckets") or ()
            if item["kind"] != ANSWER_KIND or bucket.get("numeric_count")
        }
    )


def silent_ranges(alive: Sequence[int], start: int, end: int, width: int) -> Ranges:
    """Times ``[from, to)`` without a sign of life, from intervals of ``width`` ms.

    The heard interval on either side belongs to the range: the power went off or on
    somewhere inside it, so a failure there cannot be told apart.
    """
    out: Ranges = []
    start -= start % width
    begin, empty_from = start, start
    for at in alive:
        if at - empty_from >= SILENT_MIN_MS:
            out.append((begin, at + width))
        begin, empty_from = at, at + width
    if end - empty_from >= SILENT_MIN_MS:
        out.append((begin, end))
    return out


def within(at: int, ranges: Ranges) -> bool:
    return any(start <= at < end for start, end in ranges)


def failures_within(series: Iterable[Mapping[str, Any]], ranges: Ranges) -> dict[str, Any]:
    """What the intervals inside ``ranges`` hold: failed requests per outcome, retries
    and the duration classes of the confirms without a route."""
    failed: dict[str, int] = {}
    confirms: dict[str, int] = {}
    requests = retries = 0
    for item in series:
        for bucket in item.get("buckets") or ():
            if not within(int(bucket["start"]), ranges):
                continue
            if item["kind"] == "request_outcome":
                for outcome, count in (bucket.get("values") or {}).items():
                    if outcome != "ok":
                        failed[outcome] = failed.get(outcome, 0) + int(count)
            elif item["kind"] == "retries":
                requests += int(bucket.get("numeric_count") or 0)
                retries += int(bucket.get("sum") or 0)
            elif item["kind"] == "no_route_confirm_time":
                for index, count in (bucket.get("histogram") or {}).items():
                    confirms[index] = confirms.get(index, 0) + int(count)
    return {"failed": failed, "requests": requests, "retries": retries, "confirms": confirms}


def powered_metrics(
    metrics: Mapping[str, Mapping[str, Any]], silent: Mapping[str, Any], min_samples: int
) -> dict[str, Mapping[str, Any]]:
    """The metrics of a device without the failures of its unpowered time."""
    out = dict(metrics)
    count = sum(silent["failed"].values())
    requests = dict(metrics.get("requests") or {})
    if count and requests.get("attempts"):
        requests["attempts"] = max(0, int(requests["attempts"]) - count)
        if requests["attempts"] < min_samples and requests.get("state") == "ok":
            requests["state"] = "insufficient_data"
        out["requests"] = requests
        classes = dict(metrics.get("error_classes") or {})
        counts = dict(classes.get("counts") or {})
        for outcome, number in silent["failed"].items():
            if outcome in counts:
                counts[outcome] = max(0, int(counts[outcome]) - number)
        classes["counts"] = {k: v for k, v in counts.items() if v}
        out["error_classes"] = classes
    kept = dict(metrics.get("retries") or {})
    if silent["requests"] and kept.get("requests"):
        kept["requests"] = max(0, int(kept["requests"]) - silent["requests"])
        kept["total"] = max(0, int(kept.get("total") or 0) - silent["retries"])
        enough = kept["requests"] >= min_samples
        kept["rate"] = round(kept["total"] / kept["requests"], 3) if enough else None
        if not enough and kept.get("state") == "ok":
            kept["state"] = "insufficient_data"
        out["retries"] = kept
    return out
