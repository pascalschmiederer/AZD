"""Relay chains, last hops and hop counts as stored by the normalizer (pure functions).

A ``route_record`` observation holds the relays as text: IEEE addresses or
``nwk:0x....`` for addresses AZD could not resolve, comma separated, nearest to the
source first (docs/SAMMLER_VERTRAG.md); an empty list is stored as ``"direct"``. A
``last_hop`` observation holds ``"self"`` (the device was heard directly), an IEEE or
``nwk:0x....``. Unresolved addresses stay unresolved: they are never matched to a
device later.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

#: Label of the coordinator in paths and parents.
COORDINATOR = "coordinator"
#: ``last_hop`` value of a frame the device handed to the coordinator itself.
SELF = "self"
#: ``route_record`` value without relays.
DIRECT = "direct"
#: Label prefix of an address AZD could not resolve to a device.
UNRESOLVED_PREFIX = "nwk:"
#: The coordinator's network address as the normalizer writes it when unresolved.
COORDINATOR_NWK = "nwk:0x0000"


def is_unresolved(label: str | None) -> bool:
    """Whether a label is a network address without known device."""
    return isinstance(label, str) and label.startswith(UNRESOLVED_PREFIX)


@dataclass(frozen=True, slots=True)
class Chain:
    """A cleaned relay chain (nearest to the source first) and what was removed."""

    relays: tuple[str, ...]
    #: ``0x0000`` (or the coordinator's IEEE) entries removed.
    removed_coordinator: int = 0
    #: Repeated relays removed, first occurrence kept.
    removed_duplicates: int = 0

    @property
    def key(self) -> str:
        """Comparable text of the chain (same layout as the stored value)."""
        return ",".join(self.relays) or DIRECT

    @property
    def hops(self) -> int:
        """Hops from the device to the coordinator: relays + 1."""
        return len(self.relays) + 1

    @property
    def last_relay(self) -> str:
        """The relay next to the coordinator, or ``self`` for a direct route."""
        return self.relays[-1] if self.relays else SELF

    @property
    def cleaned(self) -> bool:
        return bool(self.removed_coordinator or self.removed_duplicates)


def parse_chain(value: Any, coordinator_ieee: str | None = None) -> Chain | None:
    """Clean a stored ``route_record`` value; ``None`` if it is no chain.

    Like zigpy (``filter_relays``), ``0x0000`` and repeated relays are removed; both
    point to a firmware bug and are counted. The coordinator's IEEE counts as
    ``0x0000``.
    """
    if not isinstance(value, str) or not value:
        return None
    if value == DIRECT:
        return Chain(())
    relays: list[str] = []
    coordinator = duplicates = 0
    for raw in value.split(","):
        label = raw.strip()
        if not label:
            continue
        if label == COORDINATOR_NWK or (coordinator_ieee is not None and label == coordinator_ieee):
            coordinator += 1
            continue
        if label in relays:
            duplicates += 1
            continue
        relays.append(label)
    return Chain(tuple(relays), coordinator, duplicates)


def changes_of(points: Sequence[tuple[int, str]]) -> list[tuple[int, str, str]]:
    """``(at, from, to)`` for consecutive chain keys that differ (sorted by time)."""
    out: list[tuple[int, str, str]] = []
    previous: str | None = None
    for at, key in points:
        if previous is not None and key != previous:
            out.append((at, previous, key))
        previous = key
    return out


def max_in_window(times: Sequence[int], window_ms: int) -> tuple[int, int | None, int | None]:
    """Most events in any sliding window of ``window_ms``: ``(count, first, last)``.

    ``times`` must be sorted. The window is closed at its start and open at its end, so
    events exactly ``window_ms`` apart are not in one window.
    """
    best, first, last = 0, None, None
    left = 0
    for right, at in enumerate(times):
        while at - times[left] >= window_ms:
            left += 1
        count = right - left + 1
        if count > best:
            best, first, last = count, times[left], at
    return best, first, last


def lqi_level(lqi: float | None) -> str | None:
    """Fixed LQI levels for route, map and device list (user decision).

    Below 50 ``weak``, 50-99 ``medium``, 100-149 ``good``, from 150 ``strong``; not
    configurable. ``None`` without a value.
    """
    if lqi is None:
        return None
    if lqi < 50:
        return "weak"
    if lqi < 100:
        return "medium"
    if lqi < 150:
        return "good"
    return "strong"


def hop_witnesses(
    routes: Iterable[tuple[int, Chain]],
    frames: Iterable[tuple[int, str, int | None, bool]],
    pair_ms: int = 2_000,
) -> tuple[int, int]:
    """Votes for the assumed initial radius: ``(agree, differ)``.

    A device sends its route record just ahead of the frame that needs it, along the
    same path. A relayed frame with an estimated hop count that arrives within
    ``pair_ms`` after a route record and was handed over by that record's last relay
    travelled the recorded relays: it agrees when its estimate equals the record's hop
    count. Each record is used once (former project, ``#radiusWitness``). ``frames``
    are ``(at, last_hop, hops, estimated)``.
    """
    ordered = sorted(routes, key=lambda r: r[0])
    used: set[int] = set()
    agree = differ = 0
    for at, last_hop, hops, estimated in sorted(frames, key=lambda f: f[0]):
        if not estimated or hops is None or last_hop == SELF:
            continue
        candidate = None
        for index, (route_at, chain) in enumerate(ordered):
            if route_at > at:
                break
            if at - route_at <= pair_ms and chain.relays and chain.last_relay == last_hop:
                candidate = index
        if candidate is None or candidate in used:
            continue
        used.add(candidate)
        if ordered[candidate][1].hops == hops:
            agree += 1
        else:
            differ += 1
    return agree, differ


def radius_confirmed(agree: int, differ: int) -> bool:
    """At least 3 witnesses agree and three times as many as differ (former project)."""
    return agree >= 3 and agree >= 3 * differ


def shares(values: Mapping[str, int]) -> list[dict[str, Any]]:
    """Counted last hops as ``{value, count, share}`` sorted by share (share 0..1)."""
    total = sum(int(v) for v in values.values() if int(v) > 0)
    rows: list[dict[str, Any]] = [
        {"value": k, "count": int(v), "share": int(v) / total if total else None}
        for k, v in values.items()
        if int(v) > 0
    ]
    rows.sort(key=lambda r: (-int(r["count"]), str(r["value"])))
    return rows
