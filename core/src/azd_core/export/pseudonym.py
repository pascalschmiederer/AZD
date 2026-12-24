"""Consistent artificial identifiers for one export (docs/EXPORTFORMAT.md).

Every real identifier (IEEE and network address, group id, collector run, event id)
is first registered, then :meth:`Pseudonymizer.freeze` assigns artificial ones. The
order inside each kind follows a keyed hash with a random key per export, so neither
the join order nor the IEEE order of the network leaks through the numbering, and two
exports of the same network cannot be linked through their IDs. Anything that was not
registered cannot be mapped: lookups raise :class:`UnmappedError` and the caller drops
the value (positive list instead of filtering).
"""

from __future__ import annotations

import hashlib
import hmac
import os
from dataclasses import dataclass

#: Prefix of the artificial device ID per Zigbee2MQTT device type.
TYPE_PREFIX = {"Coordinator": "C", "Router": "R", "EndDevice": "E"}
UNKNOWN_PREFIX = "U"
#: First two bytes of every synthetic IEEE address ("a2d" for AZD), easy to recognize.
SYNTHETIC_IEEE_PREFIX = "0xa2d0"
#: Network addresses from here on are broadcast addresses and are kept as they are.
BROADCAST_NWK = 0xFFF8


class UnmappedError(KeyError):
    """A real identifier was not registered before :meth:`Pseudonymizer.freeze`."""


@dataclass(frozen=True, slots=True)
class DevicePseudonym:
    """Artificial identity of one device."""

    id: str
    ieee: str


def _label(prefix: str, number: int) -> str:
    return f"{prefix}-{number:03d}"


class Pseudonymizer:
    """Maps real identifiers of one export to artificial ones."""

    def __init__(self, seed: str | None = None) -> None:
        # The key is never written anywhere; with a seed the numbering is reproducible.
        self._key = hashlib.sha256(seed.encode()).digest() if seed is not None else os.urandom(32)
        self._device_types: dict[str, str | None] = {}
        self._nwks: set[int] = set()
        self._groups: set[int] = set()
        self._collectors: set[str] = set()
        self._events: set[str] = set()
        self._frozen = False
        self.devices: dict[str, DevicePseudonym] = {}
        self._nwk_map: dict[int, int] = {}
        self._group_map: dict[int, int] = {}
        self._collector_map: dict[str, str] = {}
        self._event_map: dict[str, str] = {}

    # -- registration ---------------------------------------------------------------------

    def _check_open(self) -> None:
        if self._frozen:
            raise RuntimeError("pseudonymizer is frozen")

    def add_device(self, ieee: str, device_type: str | None = None) -> None:
        """Register a device; a known type wins over ``None``."""
        self._check_open()
        if device_type not in TYPE_PREFIX:
            device_type = None
        if self._device_types.get(ieee) is None:
            self._device_types[ieee] = device_type

    def add_nwk(self, nwk: int) -> None:
        """Register a 16-bit network address."""
        self._check_open()
        self._nwks.add(nwk)

    def add_group(self, group_id: int) -> None:
        """Register a Zigbee group id."""
        self._check_open()
        self._groups.add(group_id)

    def add_collector(self, collector_id: str) -> None:
        """Register a collector run id."""
        self._check_open()
        self._collectors.add(collector_id)

    def add_event(self, event_id: str) -> None:
        """Register an event id (also used for correlation ids)."""
        self._check_open()
        self._events.add(event_id)

    # -- assignment -----------------------------------------------------------------------

    def _order(self, kind: str, value: str) -> bytes:
        return hmac.new(self._key, f"{kind}:{value}".encode(), hashlib.sha256).digest()

    def freeze(self) -> None:
        """Assign every artificial identifier; no registration afterwards."""
        self._check_open()
        self._frozen = True
        counters: dict[str, int] = {}
        prefixes = [*TYPE_PREFIX.values(), UNKNOWN_PREFIX]
        by_prefix: dict[str, list[str]] = {p: [] for p in prefixes}
        for ieee, device_type in self._device_types.items():
            prefix = TYPE_PREFIX[device_type] if device_type else UNKNOWN_PREFIX
            by_prefix[prefix].append(ieee)
        serial = 0
        for prefix in prefixes:
            for ieee in sorted(by_prefix[prefix], key=lambda i: self._order("ieee", i)):
                counters[prefix] = counters.get(prefix, 0) + 1
                serial += 1
                self.devices[ieee] = DevicePseudonym(
                    _label(prefix, counters[prefix]), f"{SYNTHETIC_IEEE_PREFIX}{serial:012x}"
                )
        # The coordinator keeps 0x0000 and broadcasts keep their meaning; the rest is
        # renumbered from 0x0001 on.
        number = 0
        for nwk in sorted(self._nwks, key=lambda n: self._order("nwk", str(n))):
            if nwk == 0 or nwk >= BROADCAST_NWK:
                self._nwk_map[nwk] = nwk
                continue
            number += 1
            self._nwk_map[nwk] = number
        for index, group in enumerate(
            sorted(self._groups, key=lambda g: self._order("group", str(g))), start=1
        ):
            self._group_map[group] = index
        for index, run in enumerate(
            sorted(self._collectors, key=lambda c: self._order("collector", c)), start=1
        ):
            self._collector_map[run] = _label("S", index)
        for index, event in enumerate(
            sorted(self._events, key=lambda e: self._order("event", e)), start=1
        ):
            self._event_map[event] = _label("EV", index)

    # -- lookups --------------------------------------------------------------------------

    def device(self, ieee: str) -> DevicePseudonym:
        """Artificial identity of a registered device."""
        try:
            return self.devices[ieee]
        except KeyError:
            raise UnmappedError(ieee) from None

    def device_id(self, ieee: str) -> str:
        """Artificial ID such as ``R-003``."""
        return self.device(ieee).id

    def nwk(self, nwk: int) -> int:
        """Synthetic network address."""
        try:
            return self._nwk_map[nwk]
        except KeyError:
            raise UnmappedError(nwk) from None

    def group(self, group_id: int) -> int:
        """Synthetic group number (1, 2, ...)."""
        try:
            return self._group_map[group_id]
        except KeyError:
            raise UnmappedError(group_id) from None

    @staticmethod
    def group_label(number: int) -> str:
        """Artificial group ID such as ``G-002`` for a synthetic group number."""
        return _label("G", number)

    def collector(self, collector_id: str) -> str:
        """Artificial collector run ID such as ``S-001``."""
        try:
            return self._collector_map[collector_id]
        except KeyError:
            raise UnmappedError(collector_id) from None

    def event(self, event_id: str) -> str:
        """Artificial event ID such as ``EV-014``."""
        try:
            return self._event_map[event_id]
        except KeyError:
            raise UnmappedError(event_id) from None


@dataclass(frozen=True, slots=True)
class TimeMap:
    """Absolute UTC milliseconds or milliseconds relative to ``origin``.

    Relative times keep every distance (``b - a`` is unchanged) and may be negative for
    facts older than the start of the export.
    """

    relative: bool
    origin: int

    def __call__(self, at: int | None) -> int | None:
        if at is None:
            return None
        return at - self.origin if self.relative else at

    def must(self, at: int) -> int:
        """Like calling the map, for values that are never ``None``."""
        return at - self.origin if self.relative else at
