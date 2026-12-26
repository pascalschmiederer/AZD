"""Response times by the way the answer came back (``routing/performance``).

Joins two stored raw observations of a device: the answer to a request
(``round_trip_time``) and the frame that carried it (``last_hop``). The collector stamps
the answer 1 to 2 ms after its frame, so the frame right at the answer names the last hop
of that answer: observed, not assumed. An answer without such a frame, or with frames of
different last hops, belongs to no way and is only counted.

The time covers the way there, the device and the way back; only the last hop of the way
back is known. Raw values reach back two days at most, longer periods are refused. Nothing
is sent. Pure functions first, the reading of the storage below.
"""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError, ApiUnavailableError
from ..diagnosis.power import within
from ..metrics.commands import _capabilities, _target
from ..model import ModelError, ObservationKind, Resolution, StatsQuery
from ..params import period_range
from ..storage import StorageError
from .chains import SELF

if TYPE_CHECKING:
    from ..runtime import Core
    from .service import RoutingService

#: Raw values are kept and read for two days at most.
MAX_RANGE_MS = 2 * 86_400_000
#: Longest period, only offered here.
LONG_PERIOD = "48h"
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


def timing(values: Iterable[float]) -> dict[str, Any]:
    """``n``, ``p50`` and ``p95``; both ``None`` below :data:`MIN_ANSWERS`."""
    ordered = sorted(values)
    enough = len(ordered) >= MIN_ANSWERS
    return {
        "n": len(ordered),
        "p50": round(quantile(ordered, 0.5), 1) if enough else None,
        "p95": round(quantile(ordered, 0.95), 1) if enough else None,
    }


def ways_of(answers: Iterable[Answer]) -> list[dict[str, Any]]:
    """Answers per last hop, most used first."""
    by_hop: dict[str, list[float]] = {}
    for a in answers:
        if a.last_hop is not None:
            by_hop.setdefault(a.last_hop, []).append(a.rtt)
    total = sum(map(len, by_hop.values()))
    ways = [
        {"last_hop": hop, "share": len(values) / total, **timing(values)}
        for hop, values in by_hop.items()
    ]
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


def by_hops(answers: Iterable[Answer]) -> list[dict[str, Any]]:
    """Response time per hop count; more than one hop is estimated from the radius."""
    found: dict[int, list[float]] = {}
    for a in answers:
        if a.hops is not None:
            found.setdefault(a.hops, []).append(a.rtt)
    return [{"hops": h, "estimated": h > 1, **timing(v)} for h, v in sorted(found.items())]


def by_last_hop(devices: Mapping[str, Sequence[Answer]]) -> list[dict[str, Any]]:
    """Response time per last hop over all devices, most answers first."""
    values: dict[str, list[float]] = {}
    users: dict[str, set[str]] = {}
    for ieee, answers in devices.items():
        for a in answers:
            if a.last_hop is not None:
                values.setdefault(a.last_hop, []).append(a.rtt)
                users.setdefault(a.last_hop, set()).add(ieee)
    rows = [{"last_hop": h, "devices": len(users[h]), **timing(v)} for h, v in values.items()]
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


async def performance(
    service: RoutingService, instance_id: str, start: int, end: int
) -> dict[str, Any]:
    core = service.core
    hidden = core.hidden_devices(instance_id)
    capabilities, _ingest = _capabilities(core, instance_id)
    reader = _Reader(core, instance_id, start, end)

    def node(label: str) -> dict[str, Any]:
        if label == SELF:
            return {"id": SELF, "ieee": None, "name": None, "kind": "direct"}
        return service.node(instance_id, label, "")

    def named(row: Mapping[str, Any]) -> dict[str, Any]:
        return {**row, "last_hop": node(row["last_hop"])}

    found: dict[str, list[Answer]] = {}
    for ieee in await reader.counts(ObservationKind.ROUND_TRIP_TIME):
        if ieee not in hidden and (answers := await reader.answers(ieee)):
            found[ieee] = answers
    everything = [a for answers in found.values() for a in answers]
    known = sum(a.last_hop is not None for a in everything)

    devices: list[dict[str, Any]] = []
    changes: list[dict[str, Any]] = []
    change_count = changed_devices = single = few = 0
    for ieee, answers in found.items():
        head = {"ieee": ieee, "name": service.name_of(instance_id, ieee)}
        ways = ways_of(answers)
        compared = comparison(ways)
        if compared is not None:
            devices.append(
                {
                    **head,
                    "ways": [named(w) for w in ways],
                    "comparison": named(compared),
                }
            )
        elif len(ways) == 1 and ways[0]["p50"] is not None:
            single += 1
        else:
            few += 1
        timed, count = changes_of_way(answers)
        change_count += count
        changed_devices += count > 0
        changes += [{**head, **c, "from": node(c["from"]), "to": node(c["to"])} for c in timed]
    # Largest gain of another way first: that is what the page is for.
    devices.sort(
        key=lambda d: (
            d["comparison"]["result"] != "other_is_faster",
            -d["comparison"]["gain_ms"],
            d["ieee"],
        )
    )
    changes.sort(key=lambda c: -c["at"])

    unpowered = core.diagnosis.unpowered_devices(instance_id)
    searches: list[dict[str, Any]] = []
    for ieee in await reader.counts(ObservationKind.NO_ROUTE_CONFIRM_TIME):
        if ieee in hidden:
            continue
        times = await reader.points(ieee, ObservationKind.NO_ROUTE_CONFIRM_TIME)
        if times:
            silent = await core.diagnosis.silent_times(instance_id, ieee, start, end)
            searches.append(
                {
                    "ieee": ieee,
                    "name": service.name_of(instance_id, ieee),
                    "count": len(times),
                    # Asked while nothing was heard from the device; only the option in its
                    # profile says whether that is expected.
                    "silent": sum(within(at, silent) for at, _ms in times),
                    "regularly_unpowered": ieee in unpowered,
                    "last": times[-1][0],
                }
            )
    searches.sort(key=lambda s: (-s["count"], s["ieee"]))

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
        "complete": not reader.gaps,
        "gaps": reader.gaps,
        "state": state,
        "reason": reason,
        "settings": {"min_answers": MIN_ANSWERS},
        "response_time": timing(a.rtt for a in everything),
        "answers": {"total": len(everything), "with_last_hop": known, "devices": len(found)},
        "devices": devices,
        "devices_single_way": single,
        "devices_too_few": few,
        "hops": by_hops(everything),
        "last_hops": [named(r) for r in by_last_hop(found)],
        "changes": {
            "count": change_count,
            "devices": changed_devices,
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
    """Like the stats periods, but ``48h`` instead of the days raw values do not reach."""
    if params.get("period") == LONG_PERIOD:
        if "from" in params or "to" in params:
            raise ApiInputError("give either period or from/to")
        return now - MAX_RANGE_MS, now, LONG_PERIOD
    start, end, label = period_range(params, now, MAX_RANGE_MS)
    if end - start > MAX_RANGE_MS:
        raise ApiInputError(f"period must be one of: 1h, 24h, {LONG_PERIOD}")
    return start, end, label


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
