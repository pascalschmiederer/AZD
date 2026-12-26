"""Response times by the way the answer came back (``routing/performance``).

Joins two stored raw observations of a device: the answer to a request
(``round_trip_time``) and the frame that carried it (``last_hop``). The collector stamps
the answer 1 to 2 ms after its frame, so the frame right at the answer names the last hop
of that answer: observed, not assumed. An answer without such a frame, or with frames of
different last hops, belongs to no way and is only counted.

The time covers the way there, the device and the way back; only the last hop of the way
back is known. Up to two days come from these raw values. Longer periods come from the
hourly counts per way (``storage/ways_db.py``), whose fine duration classes put a median or
p95 at most 5 % off; the comparison before and after a change needs single answers and then
covers the last two days. Nothing is sent. Pure functions first, the reading of the storage
below.
"""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import Counter
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from itertools import pairwise
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError, ApiUnavailableError
from ..diagnosis.power import within
from ..metrics.commands import _capabilities, _target
from ..metrics.histogram import fine_quantile
from ..model import ModelError, ObservationKind, Resolution, StatsQuery
from ..params import period_range
from ..storage import StorageError
from ..storage.ways_db import WayRow
from .chains import SELF

if TYPE_CHECKING:
    from ..runtime import Core
    from .service import RoutingService

#: Raw values are read for two days at most; longer periods use the hourly counts.
RAW_RANGE_MS = 2 * 86_400_000
#: Longest period from raw values, only offered here.
RAW_PERIOD = "48h"
#: Longest period at all.
MAX_RANGE_MS = 14 * 86_400_000
#: A frame belongs to an answer when it arrived at most this long before it ...
FRAME_BEFORE_MS = 20
#: ... or after it (clock steps, rounding).
FRAME_AFTER_MS = 5
#: Answers needed before a median or p95 is given.
MIN_ANSWERS = 10
#: A way counts as faster when its median is at least this share below the usual way's.
FASTER_MIN_SHARE = 0.1
#: Route changes listed, newest first.
MAX_CHANGES = 20


@dataclass(frozen=True, slots=True)
class Answer:
    """One answered request; ``last_hop`` is ``None`` when no single frame names it."""

    at: int
    rtt: float
    last_hop: str | None = None
    hops: int | None = None


def attribute(
    answers: Iterable[tuple[int, float]],
    frames: Iterable[tuple[int, str]],
    hops: Mapping[int, int],
) -> list[Answer]:
    """Give every answer the last hop of the frame that arrived with it."""
    ordered = sorted(frames)
    times = [at for at, _hop in ordered]
    out = []
    for at, rtt in sorted(answers):
        low = bisect_left(times, at - FRAME_BEFORE_MS)
        near = ordered[low : bisect_right(times, at + FRAME_AFTER_MS)]
        if len({hop for _at, hop in near}) != 1:
            out.append(Answer(at, rtt))
            continue
        # The nearest frame gives the hop count; the last hop is the same for all.
        frame_at, hop = min(near, key=lambda f: abs(f[0] - at))
        out.append(Answer(at, rtt, hop, hops.get(frame_at)))
    return out


def quantile(values: Sequence[float], q: float) -> float:
    """Exact quantile of sorted ``values``, linear between two neighbours."""
    pos = (len(values) - 1) * q
    low = int(pos)
    high = min(low + 1, len(values) - 1)
    return values[low] + (values[high] - values[low]) * (pos - low)


class Durations(list[float]):
    """Single response times."""

    def timing(self) -> dict[str, Any]:
        """``n``, ``p50`` and ``p95``; both ``None`` below :data:`MIN_ANSWERS`."""
        ordered = sorted(self)
        return _timing(len(ordered), lambda q: quantile(ordered, q))

    def merge(self, other: Durations) -> None:
        self.extend(other)


class Classes(Counter[int]):
    """Response times counted per fine duration class."""

    def timing(self) -> dict[str, Any]:
        return _timing(self.total(), lambda q: fine_quantile(self, q))

    def merge(self, other: Classes) -> None:
        self.update(other)


def _timing(n: int, value: Callable[[float], float]) -> dict[str, Any]:
    enough = n >= MIN_ANSWERS
    return {
        "n": n,
        "p50": round(value(0.5), 1) if enough else None,
        "p95": round(value(0.95), 1) if enough else None,
    }


def timing(values: Iterable[float]) -> dict[str, Any]:
    """Timing of single response times."""
    return Durations(values).timing()


@dataclass(slots=True)
class Times[T: (Durations, Classes)]:
    """Response times of one device (or of all): in all, per last hop, per hop count."""

    every: T
    last_hops: dict[str, T] = field(default_factory=dict)
    hops: dict[int, T] = field(default_factory=dict)

    def add(self, last_hop: str | None, hops: int | None, values: T) -> None:
        self.every.merge(values)
        if last_hop is not None:
            self.last_hops.setdefault(last_hop, type(values)()).merge(values)
        if hops is not None:
            self.hops.setdefault(hops, type(values)()).merge(values)

    def absorb(self, other: Times[T]) -> None:
        """Add the response times of another device."""
        self.every.merge(other.every)
        for hop, values in other.last_hops.items():
            self.last_hops.setdefault(hop, type(values)()).merge(values)
        for count, values in other.hops.items():
            self.hops.setdefault(count, type(values)()).merge(values)


def times_of(answers: Iterable[Answer]) -> Times[Durations]:
    """Group single answers."""
    out = Times(Durations())
    for a in answers:
        out.add(a.last_hop, a.hops, Durations([a.rtt]))
    return out


def times_of_rows(rows: Iterable[WayRow]) -> dict[str, Times[Classes]]:
    """Group stored counts per device."""
    out: dict[str, Times[Classes]] = {}
    for row in rows:
        times = out.setdefault(row.ieee, Times(Classes()))
        times.add(row.last_hop, row.hops, Classes({row.fine_class: row.count}))
    return out


def ways_of(times: Times[Any]) -> list[dict[str, Any]]:
    """Answers per last hop, most used first."""
    timings = {hop: values.timing() for hop, values in times.last_hops.items()}
    total = sum(t["n"] for t in timings.values())
    ways = [{"last_hop": hop, "share": t["n"] / total, **t} for hop, t in timings.items()]
    return sorted(ways, key=lambda w: (-w["n"], w["last_hop"]))


def comparison(ways: Sequence[Mapping[str, Any]]) -> dict[str, Any] | None:
    """The fastest way against the most used one; ``None`` without two ways to compare."""
    known = [w for w in ways if w["p50"] is not None]
    if len(known) < 2:
        return None
    usual, best = known[0], min(known, key=lambda w: w["p50"])
    gain = round(usual["p50"] - best["p50"], 1)
    if best is usual:
        result = "usual_is_fastest"
    elif gain < usual["p50"] * FASTER_MIN_SHARE:
        result = "about_equal"
    else:
        result = "other_is_faster"
    return {"result": result, "last_hop": best["last_hop"], "gain_ms": gain}


def changes_of_way(answers: Iterable[Answer]) -> tuple[list[dict[str, Any]], int]:
    """Changes of the last hop between answers: those with a timing, and how many in all.

    The answers right before and right after a change are compared, each only as long as
    the way stayed the same; a side with fewer than :data:`MIN_ANSWERS` gives no timing.
    """
    runs: list[list[Answer]] = []
    for a in answers:
        if a.last_hop is None:
            continue
        if runs and runs[-1][0].last_hop == a.last_hop:
            runs[-1].append(a)
        else:
            runs.append([a])
    timed = []
    for old, new in pairwise(runs):
        before = timing(a.rtt for a in old[-MIN_ANSWERS:])["p50"]
        after = timing(a.rtt for a in new[:MIN_ANSWERS])["p50"]
        if before is not None and after is not None:
            timed.append(
                {
                    "at": new[0].at,
                    "from": old[0].last_hop,
                    "to": new[0].last_hop,
                    "before_ms": before,
                    "after_ms": after,
                }
            )
    return timed, max(0, len(runs) - 1)


def by_hops(times: Times[Any]) -> list[dict[str, Any]]:
    """Response time per hop count; more than one hop is estimated from the radius."""
    return [
        {"hops": h, "estimated": h > 1, **values.timing()}
        for h, values in sorted(times.hops.items())
    ]


def by_last_hop(everything: Times[Any], devices: Iterable[Times[Any]]) -> list[dict[str, Any]]:
    """Response time per last hop over all devices, most answers first."""
    users = Counter(hop for times in devices for hop in times.last_hops)
    rows = [
        {"last_hop": h, "devices": users[h], **values.timing()}
        for h, values in everything.last_hops.items()
    ]
    return sorted(rows, key=lambda r: (-r["n"], r["last_hop"]))


class _Reader:
    """Raw values of single devices; remembers what the storage no longer has."""

    def __init__(self, core: Core, instance_id: str, start: int, end: int) -> None:
        self.storage = core.services.storage
        self.instance_id, self.start, self.end = instance_id, start, end
        self.gaps: list[dict[str, Any]] = []

    async def counts(self, kind: ObservationKind) -> list[str]:
        """Devices with at least one numeric value of ``kind`` in the period."""
        result = await self.storage.query_stats(
            StatsQuery(self.instance_id, self.start, self.end, kind=kind, summary_only=True)
        )
        return [s["ieee"] for s in result["series"] if s["summary"]["numeric_count"]]

    async def points(self, ieee: str, kind: ObservationKind) -> list[tuple[int, Any]]:
        """All values of one series. An answer of the storage holds a limited number of
        points, so a range that does not fit is read in halves."""
        out: list[tuple[int, Any]] = []
        ranges = [(self.start, self.end)]
        while ranges:
            start, end = ranges.pop()
            result = await self.storage.query_stats(
                StatsQuery(
                    self.instance_id, start, end, ieee=ieee, kind=kind, resolution=Resolution.RAW
                )
            )
            if start == self.start and end == self.end:
                self.gaps = result["gaps"]
            if result["truncated"] and end - start > 1:
                middle = (start + end) // 2
                ranges += [(start, middle), (middle, end)]
                continue
            out.extend(
                (int(p["at"]), p["value"])
                for series in result["series"]
                for p in series.get("points") or ()
                if p["value"] is not None
            )
        return sorted(out, key=lambda p: p[0])

    async def five_minutes(self, ieee: str, kind: ObservationKind) -> list[tuple[int, int]]:
        """Number of values per stored 5-minute interval that has any."""
        result = await self.storage.query_stats(
            StatsQuery(
                self.instance_id,
                self.start,
                self.end,
                ieee=ieee,
                kind=kind,
                resolution=Resolution.FIVE_MINUTES,
            )
        )
        return [
            (int(b["start"]), int(b["numeric_count"]))
            for series in result["series"]
            for b in series.get("buckets") or ()
            if b["numeric_count"]
        ]

    async def answers(self, ieee: str) -> list[Answer]:
        rtts = await self.points(ieee, ObservationKind.ROUND_TRIP_TIME)
        if not rtts:
            return []
        frames = await self.points(ieee, ObservationKind.LAST_HOP)
        hops = await self.points(ieee, ObservationKind.HOP_COUNT)
        return attribute(
            [(at, float(v)) for at, v in rtts],
            [(at, str(v)) for at, v in frames],
            {at: int(v) for at, v in hops},
        )


async def _searches(service: RoutingService, reader: _Reader, *, raw: bool) -> list[dict[str, Any]]:
    """Route discoveries per device: single confirmations, or per 5 minutes when longer."""
    core, instance_id = service.core, reader.instance_id
    hidden = core.hidden_devices(instance_id)
    unpowered = core.diagnosis.unpowered_devices(instance_id)
    kind = ObservationKind.NO_ROUTE_CONFIRM_TIME
    searches: list[dict[str, Any]] = []
    for ieee in await reader.counts(kind):
        if ieee in hidden:
            continue
        if raw:
            times = [(at, 1) for at, _ms in await reader.points(ieee, kind)]
        else:
            times = await reader.five_minutes(ieee, kind)
        if not times:
            continue
        silent = await core.diagnosis.silent_times(instance_id, ieee, reader.start, reader.end)
        searches.append(
            {
                "ieee": ieee,
                "name": service.name_of(instance_id, ieee),
                "count": sum(n for _at, n in times),
                # Asked while nothing was heard from the device; only the option in its
                # profile says whether that is expected.
                "silent": sum(n for at, n in times if within(at, silent)),
                "regularly_unpowered": ieee in unpowered,
                "last": times[-1][0],
            }
        )
    return sorted(searches, key=lambda s: (-s["count"], s["ieee"]))


def _compared(
    service: RoutingService,
    instance_id: str,
    found: Mapping[str, Times[Any]],
    named: Callable[[Mapping[str, Any]], dict[str, Any]],
) -> tuple[list[dict[str, Any]], int, int]:
    """Devices with at least two ways to compare; how many have one way, how many too few."""
    devices: list[dict[str, Any]] = []
    single = few = 0
    for ieee, times in found.items():
        ways = ways_of(times)
        compared = comparison(ways)
        if compared is not None:
            devices.append(
                {
                    "ieee": ieee,
                    "name": service.name_of(instance_id, ieee),
                    "ways": [named(w) for w in ways],
                    "comparison": named(compared),
                }
            )
        elif len(ways) == 1 and ways[0]["p50"] is not None:
            single += 1
        else:
            few += 1
    # Largest gain of another way first: that is what the page is for.
    devices.sort(
        key=lambda d: (
            d["comparison"]["result"] != "other_is_faster",
            -d["comparison"]["gain_ms"],
            d["ieee"],
        )
    )
    return devices, single, few


async def performance(
    service: RoutingService, instance_id: str, start: int, end: int
) -> dict[str, Any]:
    core = service.core
    hidden = core.hidden_devices(instance_id)
    capabilities, _ingest = _capabilities(core, instance_id)
    raw = end - start <= RAW_RANGE_MS
    # Changes with a timing need single answers: the last two days of a longer period.
    raw_start = max(start, end - RAW_RANGE_MS)
    reader = _Reader(core, instance_id, raw_start, end)

    def node(label: str) -> dict[str, Any]:
        if label == SELF:
            return {"id": SELF, "ieee": None, "name": None, "kind": "direct"}
        return service.node(instance_id, label, "")

    def named(row: Mapping[str, Any]) -> dict[str, Any]:
        return {**row, "last_hop": node(row["last_hop"])}

    single_answers: dict[str, list[Answer]] = {}
    for ieee in await reader.counts(ObservationKind.ROUND_TRIP_TIME):
        if ieee not in hidden and (answers := await reader.answers(ieee)):
            single_answers[ieee] = answers
    changes: list[dict[str, Any]] = []
    change_counts: dict[str, int] = {}
    for ieee, answers in single_answers.items():
        timed, count = changes_of_way(answers)
        change_counts[ieee] = count
        head = {"ieee": ieee, "name": service.name_of(instance_id, ieee)}
        changes += [{**head, **c, "from": node(c["from"]), "to": node(c["to"])} for c in timed]

    found: dict[str, Times[Any]]
    everything: Times[Any]
    if raw:
        found = {ieee: times_of(answers) for ieee, answers in single_answers.items()}
        everything = Times(Durations())
        gaps = reader.gaps
    else:
        stored = await core.services.storage.query_ways(instance_id, start, end)
        found = times_of_rows(row for row in stored.rows if row.ieee not in hidden)
        everything = Times(Classes())
        change_counts = {i: n for i, n in stored.changes.items() if i not in hidden}
        gaps = []
        if stored.purged_before > start:
            gaps = [{"reason": "retention", "from": start, "to": min(stored.purged_before, end)}]
    for times in found.values():
        everything.absorb(times)
    known = sum(values.timing()["n"] for values in everything.last_hops.values())

    devices, single, few = _compared(service, instance_id, found, named)
    changes.sort(key=lambda c: -c["at"])

    searches = await _searches(
        service, reader if raw else _Reader(core, instance_id, start, end), raw=raw
    )

    state, reason = "ok", None
    if capabilities.get("hops") == "unsupported":
        state = "not_supported"
        reason = "capability hops is not supported by this collector or adapter"
    elif not known:
        state, reason = "no_data", "no answer with a last hop in the period"
    return {
        "instance_id": instance_id,
        "start": start,
        "end": end,
        "generated_at": core.services.clock.now_ms(),
        "complete": not gaps,
        "gaps": gaps,
        # Hourly counts: periods beyond the raw values.
        "basis": "raw" if raw else "hourly",
        "state": state,
        "reason": reason,
        "settings": {"min_answers": MIN_ANSWERS},
        "response_time": everything.every.timing(),
        "answers": {
            "total": everything.every.timing()["n"],
            "with_last_hop": known,
            "devices": len(found),
        },
        "devices": devices,
        "devices_single_way": single,
        "devices_too_few": few,
        "hops": by_hops(everything),
        "last_hops": [named(r) for r in by_last_hop(everything, found.values())],
        "changes": {
            "count": sum(change_counts.values()),
            "devices": sum(n > 0 for n in change_counts.values()),
            "timed_from": raw_start,
            "timed": len(changes),
            "items": changes[:MAX_CHANGES],
        },
        "route_searches": {
            "count": sum(s["count"] for s in searches),
            "unpowered": sum(s["silent"] for s in searches if s["regularly_unpowered"]),
            "devices": searches,
        },
        "provenance": ["measured", "coordinator"],
    }


def _range(params: Mapping[str, Any], now: int) -> tuple[int, int, str | None]:
    """Like the stats periods, and ``48h``: the longest one from single answers."""
    if params.get("period") == RAW_PERIOD:
        if "from" in params or "to" in params:
            raise ApiInputError("give either period or from/to")
        return now - RAW_RANGE_MS, now, RAW_PERIOD
    return period_range(params, now, MAX_RANGE_MS)


async def performance_command(
    core: Core, service: RoutingService, params: Mapping[str, Any]
) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    if ieee is not None:
        raise ApiInputError("routing/performance takes no ieee")
    start, end, period = _range(params, core.services.clock.now_ms())
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    try:
        result = await performance(service, instance_id, start, end)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    result["period"] = period
    return result
