"""Inventory of a ZHA network from plain data (docs/DATENMODELL.md, "ZHA").

The host adapter reads ZHA and hands over a :class:`ZhaSnapshot` with one mapping per
device in the format of ZHA's ``zha_device_info``. Only the fields of a positive list are
taken; a missing or unreadable field stays unknown and never becomes a default value:

* an LQI of 0 means "unknown" in ZHA and is dropped,
* ``last_seen`` of ``zha_device_info`` is local time without zone (and the current time
  for a device never heard): it is ignored, the adapter adds ``last_seen_ms``,
* "Battery or Unknown" is a battery only if the node descriptor is known (device type).

Neighbour and routing tables become :class:`~azd_core.networkmap.tables.Table`. An entry
of a routing table only says where a router would send, not that a packet went that way.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any, ClassVar

from ..inventory import BridgeChange, DeviceExtras, NetworkInventory
from ..model import ModelError, normalize_ieee
from ..networkmap.tables import (
    MAX_ENTRIES,
    MAX_TABLES,
    SOURCE_ZHA,
    STATUS_OK,
    Table,
)
from .clusters import cluster_name

#: ``base_topic`` of a ZHA instance: there is one ZHA network per Home Assistant and no
#: MQTT topic behind it. Never subscribed to.
ZHA_NETWORK_KEY = "zha:network"

MAX_DEVICES = 5_000
MAX_ENDPOINTS = 64
MAX_LIST = 256
MAX_TEXT = 200
MAX_TOKENS = 32
#: Relays kept of a route record (as in the collector contract).
MAX_RELAYS = 32

#: ``device_type`` of ZHA -> type of the inventory; anything else stays unknown.
_TYPES = {
    "Coordinator": "Coordinator",
    "Router": "Router",
    "EndDevice": "EndDevice",
    "GreenPower": "GreenPower",
}
_NEIGHBOR_TYPES = {"Coordinator": "coordinator", "Router": "router", "EndDevice": "end_device"}
_RELATIONSHIPS = {
    "Parent": "parent",
    "Child": "child",
    "Sibling": "sibling",
    "NoneOfTheAbove": "none",
}
_ROUTE_STATES = {
    "Active": "ACTIVE",
    "Discovery_Underway": "DISCOVERY_UNDERWAY",
    "Discovery_Failed": "DISCOVERY_FAILED",
    "Inactive": "INACTIVE",
    "Validation_Underway": "VALIDATION_UNDERWAY",
}
_MAINS = "Mains"
_NO_IEEE = frozenset({"0x0000000000000000", "0xffffffffffffffff"})


@dataclass(frozen=True, slots=True)
class ZhaSnapshot:
    """What the host read from ZHA at one time; every field may be missing."""

    #: Whether ZHA is running (``None``: not known).
    online: bool | None
    #: Whether the extended diagnosis delivered this snapshot.
    extended: bool = False
    #: Devices in the format of ``zha_device_info``; ``None``: the list could not be read.
    devices: list[Mapping[str, Any]] | None = None
    #: Version of the Python package ``zha``.
    version: str | None = None
    #: Whether AZD was checked with this version (``None``: version not known).
    version_tested: bool | None = None
    #: Radio library: ``znp``, ``ezsp``, ``deconz``, ``ziggurat``, ``xbee``, ``zigate``.
    radio: str | None = None
    #: ``{"ieee", "model", "manufacturer", "version"}`` of the coordinator.
    coordinator: Mapping[str, Any] = field(default_factory=dict)
    #: ``{"channel", "pan_id", "extended_pan_id"}``; never a key.
    network: Mapping[str, Any] = field(default_factory=dict)
    #: Parts of ZHA the adapter could not read (names of :data:`PARTS`).
    missing: tuple[str, ...] = ()


#: Parts of the extended diagnosis that can fail on their own.
PARTS = (
    "gateway",
    "devices",
    "last_seen",
    "neighbors",
    "routes",
    "network",
    "route_records",
    "joins",
    "last_hop",
)


@dataclass(slots=True)
class ZhaDevice:
    """One parsed device."""

    record: dict[str, Any]
    tokens: tuple[str, ...]
    available: bool | None
    #: Time since when the state is known to hold, if the host knows it.
    available_since: int | None
    last_seen: int | None
    lqi: int | None
    rssi: int | None
    neighbors: list[dict[str, Any]] | None
    routes: list[dict[str, Any]] | None
    #: ``True``: read by ZHA since the last snapshot; ``None``: not known.
    neighbors_fresh: bool | None
    routes_fresh: bool | None
    relays: tuple[int, ...] | None
    relays_fresh: bool | None


def text_of(value: object, limit: int = MAX_TEXT) -> str | None:
    if isinstance(value, str) and value.strip():
        return value[:limit]
    return None


def number(value: object) -> int | None:
    """A whole number, also from the texts ZHA uses (``"255"``, ``"0x1A2B"``)."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return int(value)  # ZHA's own integer classes become plain ones
    if isinstance(value, str) and 0 < len(value) <= 20:
        try:
            return int(value, 0)
        except ValueError:
            return None
    return None


def address(value: object) -> int | None:
    """A network address 0..0xFFFF, else ``None``."""
    found = number(value)
    return found if found is not None and 0 <= found <= 0xFFFF else None


def ieee_of(value: object) -> str | None:
    try:
        # zigpy writes colons between the octets.
        found = normalize_ieee(value.replace(":", "") if isinstance(value, str) else value)
    except ModelError:
        return None
    return None if found in _NO_IEEE else found


def lqi_of(value: object) -> int | None:
    """An LQI 1..255; ZHA's 0 means "unknown"."""
    found = number(value)
    return found if found is not None and 0 < found <= 255 else None


def rssi_of(value: object) -> int | None:
    """An RSSI in dBm; 0 and values out of range are unknown."""
    found = number(value)
    return found if found is not None and -128 <= found < 0 else None


def _flag(value: object) -> bool | None:
    return value if isinstance(value, bool) else None


def _entries(value: object) -> list[Mapping[str, Any]] | None:
    if not isinstance(value, list | tuple):
        return None
    return [item for item in value[:MAX_ENTRIES] if isinstance(item, Mapping)]


def _endpoints(signature: object) -> list[dict[str, Any]]:
    """Endpoints with input and output clusters; ZHA names no bindings or reportings."""
    raw = signature.get("endpoints") if isinstance(signature, Mapping) else None
    if not isinstance(raw, Mapping):
        return []
    out = []
    for key, value in list(raw.items())[:MAX_ENDPOINTS]:
        endpoint = number(key)
        if endpoint is None or not isinstance(value, Mapping):
            continue

        def names(side: str, source: Mapping[str, Any] = value) -> list[str]:
            found = source.get(side)
            if not isinstance(found, list | tuple):
                return []
            ids = [number(c) for c in found[:MAX_LIST]]
            return [cluster_name(c) for c in ids if c is not None]

        out.append(
            {
                "endpoint": endpoint,
                "input": names("input_clusters"),
                "output": names("output_clusters"),
                "bindings": [],
                "reportings": [],
                "scenes": [],
            }
        )
    return sorted(out, key=lambda e: number(e["endpoint"]) or 0)


def _neighbors(value: object) -> list[dict[str, Any]] | None:
    entries = _entries(value)
    if entries is None:
        return None
    out = []
    for item in entries:
        ieee = ieee_of(item.get("ieee"))
        relationship = _RELATIONSHIPS.get(str(item.get("relationship")))
        if ieee is None or relationship is None:
            continue
        depth = number(item.get("depth"))
        out.append(
            {
                "ieee": ieee,
                "nwk": address(item.get("nwk")),
                "type": _NEIGHBOR_TYPES.get(str(item.get("device_type"))),
                "relationship": relationship,
                "lqi": lqi_of(item.get("lqi")),
                "depth": depth if depth is not None and 0 <= depth <= 30 else None,
            }
        )
    return out


def _routes(value: object) -> list[dict[str, Any]] | None:
    entries = _entries(value)
    if entries is None:
        return None
    out = []
    for item in entries:
        destination, next_hop = address(item.get("dest_nwk")), address(item.get("next_hop"))
        status = _ROUTE_STATES.get(str(item.get("route_status")))
        if destination is None or next_hop is None or status is None:
            continue
        out.append(
            {
                "destination": destination,
                "destination_ieee": None,
                "status": status,
                "next_hop": next_hop,
                "next_hop_ieee": None,
            }
        )
    return out


def _relays(value: object) -> tuple[int, ...] | None:
    if not isinstance(value, list | tuple):
        return None
    found = [address(relay) for relay in value[:MAX_RELAYS]]
    if any(relay is None for relay in found):
        return None
    return tuple(relay for relay in found if relay is not None)


def _tokens(value: object) -> tuple[str, ...]:
    if not isinstance(value, list | tuple):
        return ()
    return tuple(t for t in value[:MAX_TOKENS] if isinstance(t, str) and len(t) <= 40)


def parse_device(item: Mapping[str, Any]) -> ZhaDevice | None:
    """One device of a snapshot, ``None`` without a usable address."""
    ieee = ieee_of(item.get("ieee"))
    if ieee is None:
        return None
    kind = _TYPES.get(str(item.get("device_type")))
    source = item.get("power_source")
    if source == _MAINS:
        power: str | None = "Mains (single phase)"
    elif isinstance(source, str) and kind is not None:
        # ZHA reads it from the node descriptor; with a known type the descriptor is there.
        power = "Battery"
    else:
        power = None
    manufacturer, model = text_of(item.get("manufacturer")), text_of(item.get("model"))
    record = {
        "ieee": ieee,
        "name": text_of(item.get("user_given_name")) or text_of(item.get("name")) or ieee,
        "nwk": address(item.get("nwk")),
        "type": kind,
        "power_source": power,
        "manufacturer": manufacturer,
        "model_id": model,
        "model": model,
        "vendor": manufacturer,
        "description": None,
        "supported": None,
        "disabled": None,
        "interview_state": None,
        "software_build_id": text_of(item.get("software_build_id"), 64),
        "date_code": None,
        "endpoints": _endpoints(item.get("signature")),
    }
    seen = number(item.get("last_seen_ms"))
    since = number(item.get("available_since"))
    return ZhaDevice(
        record=record,
        tokens=_tokens(item.get("tokens")),
        available=_flag(item.get("available")),
        available_since=since if since is not None and since > 0 else None,
        last_seen=seen if seen is not None and seen > 0 else None,
        lqi=lqi_of(item.get("lqi")),
        rssi=rssi_of(item.get("rssi")),
        neighbors=_neighbors(item.get("neighbors")),
        routes=_routes(item.get("routes")),
        neighbors_fresh=_flag(item.get("neighbors_fresh")),
        routes_fresh=_flag(item.get("routes_fresh")),
        relays=_relays(item.get("relays")),
        relays_fresh=_flag(item.get("relays_fresh")),
    )


def parse_devices(items: Iterable[Mapping[str, Any]]) -> tuple[dict[str, ZhaDevice], int]:
    """Devices by address and how many entries were not usable.

    A coordinator that is not the active one (an earlier stick ZHA still lists) is left out.
    """
    out: dict[str, ZhaDevice] = {}
    dropped = 0
    for item in items:
        device = parse_device(item) if isinstance(item, Mapping) else None
        if device is None or len(out) >= MAX_DEVICES:
            dropped += 1
            continue
        if device.record["type"] == "Coordinator" and item.get("active_coordinator") is False:
            continue
        out[device.record["ieee"]] = device
    return out, dropped


class ZhaInventory(NetworkInventory):
    """Inventory, availability and signal values of the ZHA network."""

    source: ClassVar[str] = "zha"
    state_source: ClassVar[str] = "zha_state"
    availability_source: ClassVar[str] = "zha_availability"
    offline_kind: ClassVar[str] = "zha_offline"

    def __init__(self, instance_id: str) -> None:
        super().__init__(instance_id)
        self._availability: dict[str, tuple[str, int]] = {}

    def set_availability(
        self, ieee: str, state: str | None, since: int | None, now: int
    ) -> list[BridgeChange]:
        """Take ``online``, ``offline`` or ``None`` (nothing known any more)."""
        before = self._availability.get(ieee)
        if state is None:
            if self._availability.pop(ieee, None) is None:
                return []
            return [BridgeChange(ieee=ieee)]
        if before is not None and before[0] == state:
            return []
        self._availability[ieee] = (state, min(since, now) if since is not None else now)
        return [BridgeChange(ieee=ieee)]

    def keep_only(self, devices: Iterable[str]) -> None:
        """Forget the availability of devices that are gone."""
        known = set(devices)
        for ieee in [i for i in self._availability if i not in known]:
            del self._availability[ieee]

    def availability(self, ieee: str) -> tuple[str, int] | None:
        """``(online|offline, since when known)`` of a device."""
        return self._availability.get(ieee) if ieee in self.devices else None

    def summary(self) -> dict[str, Any]:
        """Like the base; counts by type are unknown while a type is (basic level)."""
        out = super().summary()
        if any(d["type"] is None for d in self.devices.values()):
            out["routers"] = out["end_devices"] = None
        return out

    def details(self, ieee: str, extras: DeviceExtras) -> dict[str, Any]:
        """``device/get``; signal values come from ZHA, there is no collector."""
        out = super().details(ieee, extras)
        values = self.state_of(ieee)["values"]
        seen = values.get("last_seen")
        for key, name, unit in (
            ("link_quality", "linkquality", "lqi"),
            ("signal_strength", "rssi", "dBm"),
        ):
            if name in values and seen is not None:
                out["diagnostics"]["collector"][key] = {
                    "value": values[name],
                    "unit": unit,
                    "at": seen,
                    "source": self.source,
                }
        return out


def tables_of(
    devices: Mapping[str, ZhaDevice], known: Mapping[str, Table], now: int
) -> dict[str, Table]:
    """New or changed tables of the routers.

    ZHA gives no time with its tables. A table ZHA replaced since the last snapshot is
    from now; one with unknown or old reading time gets the time AZD first saw this
    content, marked as "at the latest" (``exact`` false). An unchanged table without a
    new reading keeps its time.
    """
    addresses = {d.record["nwk"]: i for i, d in devices.items() if d.record["nwk"] is not None}
    out: dict[str, Table] = {}
    for ieee, device in devices.items():
        if device.record["type"] not in ("Router", "Coordinator"):
            continue
        if not device.neighbors and not device.routes:
            continue  # never scanned, not supported or empty: nothing to show, nothing lost
        if len(known) + len(out) >= MAX_TABLES and ieee not in known:
            continue
        before = known.get(ieee)
        routes = [
            {
                **route,
                "destination_ieee": addresses.get(route["destination"]),
                "next_hop_ieee": addresses.get(route["next_hop"]),
            }
            for route in device.routes or ()
        ]
        neighbors = device.neighbors or []
        same_neighbors = before is not None and before.neighbors == neighbors
        same_routes = before is not None and before.routes == routes
        fresh = device.neighbors_fresh is True
        routes_fresh = device.routes_fresh is True
        if same_neighbors and same_routes and not fresh and not routes_fresh:
            continue
        table = Table(owner=ieee, at=now, source=SOURCE_ZHA, neighbors=neighbors, exact=fresh)
        if same_neighbors and not fresh and before is not None:
            table.at, table.exact = before.at, before.exact
        if device.routes is not None:
            table.routes, table.routes_status, table.routes_at = routes, STATUS_OK, now
            table.routes_exact = routes_fresh
            if same_routes and not routes_fresh and before is not None and before.routes_at:
                table.routes_at, table.routes_exact = before.routes_at, before.routes_exact
        out[ieee] = table
    return out
