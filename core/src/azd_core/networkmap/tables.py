"""Neighbour and routing tables of the network map (docs/DATENMODELL.md).

A table is a snapshot of one router (or the coordinator) at the time it was read:
the neighbour table (``Mgmt_Lqi``) with LQI, relationship and depth per neighbour and,
when asked, the routing table (``Mgmt_Rtg``). Tables come from four ways:

* ``azd_scan``: a scan of AZD, router by router (streamed; needs a query channel),
* ``z2m_request``: AZD asked Zigbee2MQTT for its network map (fallback, not streamed),
* ``z2m_observed``: someone else asked Zigbee2MQTT (its frontend) and AZD read along,
* ``zha_topology``: ZHA scanned by itself (every few hours) and AZD read the result.

:func:`parse_z2m_map` turns a ``bridge/response/networkmap`` answer (type ``raw``) into
tables and counts every row it drops. Only addresses, LQI, relationship, depth
and route entries are kept; nothing about sensor values.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from ..model import normalize_ieee
from ..routing.precedence import NEIGHBOR_TYPES, RELATIONSHIPS, ROLES

#: Ways a table was read.
SOURCE_SCAN = "azd_scan"
SOURCE_Z2M_REQUEST = "z2m_request"
SOURCE_Z2M_OBSERVED = "z2m_observed"
SOURCE_ZHA = "zha_topology"
SOURCES = (SOURCE_SCAN, SOURCE_Z2M_REQUEST, SOURCE_Z2M_OBSERVED, SOURCE_ZHA)

#: State of one table query (neighbour or routing table of one router).
STATUS_OK = "ok"
STATUS_FAILED = "failed"
STATUS_NOT_SUPPORTED = "not_supported"
STATUS_OFFLINE_SKIPPED = "offline_skipped"
STATUS_NOT_ASKED = "not_asked"
STATUSES = (
    STATUS_OK,
    STATUS_FAILED,
    STATUS_NOT_SUPPORTED,
    STATUS_OFFLINE_SKIPPED,
    STATUS_NOT_ASKED,
)
#: Routing table entry states (R23 table 2-104; 4 as named by zigbee-herdsman).
ROUTE_STATES = {
    0: "ACTIVE",
    1: "DISCOVERY_UNDERWAY",
    2: "DISCOVERY_FAILED",
    3: "INACTIVE",
    4: "VALIDATION_UNDERWAY",
}
#: Most neighbours / routes kept per table (a Zigbee table is far smaller).
MAX_ENTRIES = 512
#: Most tables kept per instance (one per router).
MAX_TABLES = 2000
#: Most neighbours / routes named in one change of a table.
MAX_CHANGED = 64
#: Audit counters of :func:`parse_z2m_map`.
AUDIT_KEYS = (
    "links",
    "links_used",
    "dropped_invalid",
    "dropped_unknown_owner",
    "dropped_self",
    "dropped_relationship",
    "dropped_over_limit",
    "lqi_missing",
    "routes",
    "routes_dropped",
)


def empty_audit() -> dict[str, int]:
    return dict.fromkeys(AUDIT_KEYS, 0)


@dataclass(slots=True)
class Table:
    """Neighbour (and routing) table of one router at the time it was read."""

    owner: str
    at: int
    source: str
    status: str = STATUS_OK
    #: ``{"ieee", "nwk", "type", "relationship", "lqi", "depth"}``; ``lqi`` ``None`` =
    #: not measured (never 0).
    neighbors: list[dict[str, Any]] = field(default_factory=list)
    routes_status: str = STATUS_NOT_ASKED
    routes_at: int | None = None
    #: ``{"destination", "destination_ieee", "status", "next_hop", "next_hop_ieee"}``.
    routes: list[dict[str, Any]] = field(default_factory=list)
    #: Short reason of a failure (``timeout``, ``not_supported``, ``end_device`` ...).
    reason: str | None = None
    #: ``False``: read at ``at`` at the latest, the real time is not known (ZHA).
    exact: bool = True
    routes_exact: bool = True

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "owner": self.owner,
            "at": self.at,
            "source": self.source,
            "status": self.status,
            "reason": self.reason,
            "neighbors": [dict(n) for n in self.neighbors],
            "routes_status": self.routes_status,
            "routes_at": self.routes_at,
            "routes": [dict(r) for r in self.routes],
        }
        # Only where it applies, so that tables of Zigbee2MQTT are written as before.
        if not self.exact:
            data["exact"] = False
        if not self.routes_exact:
            data["routes_exact"] = False
        return data

    @classmethod
    def from_dict(cls, data: Any) -> Table:
        if not isinstance(data, Mapping):
            raise ValueError("table must be an object")
        owner = normalize_ieee(str(data.get("owner")))
        at = data.get("at")
        if not isinstance(at, int) or isinstance(at, bool):
            raise ValueError("table time missing")
        source = data.get("source")
        status = data.get("status")
        routes_status = data.get("routes_status", STATUS_NOT_ASKED)
        if source not in SOURCES or status not in STATUSES or routes_status not in STATUSES:
            raise ValueError("unknown table source or status")
        # Entries of a damaged file are checked one by one; a bad entry is dropped, the
        # rest of the table stays.
        neighbors = _clean(data.get("neighbors"), _stored_neighbor)
        routes = _clean(data.get("routes"), _stored_route)
        routes_at = data.get("routes_at")
        reason = data.get("reason")
        return cls(
            owner=owner,
            at=at,
            source=str(source),
            status=str(status),
            neighbors=neighbors,
            routes_status=str(routes_status),
            routes_at=_int_or_none(routes_at),
            routes=routes,
            reason=reason[:200] if isinstance(reason, str) else None,
            exact=data.get("exact") is not False,
            routes_exact=data.get("routes_exact") is not False,
        )

    def neighbor(self, ieee: str) -> dict[str, Any] | None:
        return next((n for n in self.neighbors if n["ieee"] == ieee), None)


def table_change(before: Table, after: Table) -> dict[str, Any] | None:
    """What a newer table of the same router changed, or ``None``.

    ``{"at", "added", "removed", "routes"}``: neighbours that appeared or are gone and
    active routes to a known device whose next hop is another one. Routes that only
    appear or end are normal and left out; an empty side (never read, not supported)
    says nothing about a change.
    """
    added: list[str] = []
    removed: list[str] = []
    if before.neighbors and after.neighbors and before.status == after.status == STATUS_OK:
        old, new = ({n["ieee"] for n in t.neighbors} for t in (before, after))
        added, removed = sorted(new - old), sorted(old - new)
    routes = []
    if before.routes_status == after.routes_status == STATUS_OK:
        hops, now = (_next_hops(t) for t in (before, after))
        routes = [
            {"destination": d, "from": hops[d], "to": hop}
            for d, hop in sorted(now.items())
            if d in hops and hops[d] != hop
        ]
    if not added and not removed and not routes:
        return None
    # The later of the two times: before it the new state was not known.
    at = after.at if added or removed else after.routes_at or after.at
    return {
        "at": at,
        "added": added[:MAX_CHANGED],
        "removed": removed[:MAX_CHANGED],
        "routes": routes[:MAX_CHANGED],
    }


def _next_hops(table: Table) -> dict[str, str]:
    return {
        r["destination_ieee"]: r["next_hop_ieee"]
        for r in table.routes
        if r["status"] == "ACTIVE" and r["destination_ieee"] and r["next_hop_ieee"]
    }


def stored_change(value: Any) -> dict[str, Any] | None:
    """A kept change as :func:`table_change` writes it, or ``None`` when damaged."""
    if not isinstance(value, Mapping) or _int_or_none(value.get("at")) is None:
        return None
    lists = [_list(value.get(k))[:MAX_CHANGED] for k in ("added", "removed", "routes")]
    added, removed = ([i for v in values if (i := _ieee(v))] for values in lists[:2])
    routes = []
    for route in lists[2]:
        if isinstance(route, Mapping):
            found = {k: _ieee(route.get(k)) for k in ("destination", "from", "to")}
            if all(found.values()):
                routes.append(found)
    if not added and not removed and not routes:
        return None
    return {"at": value["at"], "added": added, "removed": removed, "routes": routes}


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _int_or_none(value: Any) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _clean(value: Any, check: Callable[[Any], dict[str, Any] | None]) -> list[dict[str, Any]]:
    """Checked entries of a kept table, at most :data:`MAX_ENTRIES`."""
    out: list[dict[str, Any]] = []
    for entry in _list(value):
        cleaned = check(entry)
        if cleaned is not None:
            out.append(cleaned)
            if len(out) >= MAX_ENTRIES:
                break
    return out


def _stored_neighbor(entry: Any) -> dict[str, Any] | None:
    """A neighbour entry as :func:`_add_link` writes it, or ``None`` when damaged."""
    if not isinstance(entry, Mapping):
        return None
    ieee = _ieee(entry.get("ieee"))
    kind = entry.get("type")
    relationship = entry.get("relationship")
    lqi = entry.get("lqi")
    if (
        ieee is None
        or (kind is not None and kind not in NEIGHBOR_TYPES.values())
        or relationship not in RELATIONSHIPS.values()
        or (lqi is not None and lqi_value(lqi) is None)
    ):
        return None
    return {
        "ieee": ieee,
        "nwk": _nwk(entry.get("nwk")),
        "type": kind,
        "relationship": relationship,
        "lqi": lqi,
        "depth": _int_or_none(entry.get("depth")),
    }


def _stored_route(entry: Any) -> dict[str, Any] | None:
    """A routing entry as :func:`_route` writes it, or ``None`` when damaged."""
    if not isinstance(entry, Mapping):
        return None
    destination = _nwk(entry.get("destination"))
    next_hop = _nwk(entry.get("next_hop"))
    status = entry.get("status")
    if (
        destination is None
        or next_hop is None
        or not isinstance(status, str)
        or not 0 < len(status) <= 40
    ):
        return None
    return {
        "destination": destination,
        "destination_ieee": _ieee(entry.get("destination_ieee")),
        "status": status,
        "next_hop": next_hop,
        "next_hop_ieee": _ieee(entry.get("next_hop_ieee")),
    }


def lqi_value(value: Any) -> int | None:
    """An LQI 0..255, or ``None`` when missing or invalid (never 0 for "unknown")."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    number = int(value)
    return number if 0 <= number <= 255 and number == value else None


def last_seen_ms(value: Any) -> int | None:
    """``lastSeen`` of Zigbee2MQTT as epoch ms (number in ms or ISO text); else ``None``."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float) and value > 0:
        return int(value)
    if isinstance(value, str) and value:
        try:
            parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.UTC)
        return int(parsed.timestamp() * 1000)
    return None


def _ieee(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        return normalize_ieee(value)
    except ValueError:
        return None


def _nwk(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 0xFFFF:
        return None
    return value


@dataclass(slots=True)
class ParsedMap:
    """Result of :func:`parse_z2m_map`."""

    tables: dict[str, Table]
    #: Node facts of the map: ``{ieee: {"type", "nwk", "last_seen"}}``.
    nodes: dict[str, dict[str, Any]]
    routes_asked: bool
    audit: dict[str, int]


def parse_z2m_map(data: Mapping[str, Any], at: int, source: str) -> ParsedMap | None:
    """Tables from the ``data`` of a ``bridge/response/networkmap`` (``type: raw``).

    In the raw map each link is one neighbour table entry: ``target`` is the router
    that was asked, ``source`` the neighbour it reported. Routers listed in ``failed``
    with ``lqi`` did not answer; with ``routingTable`` their routing table is missing.
    ``None`` if the answer is no raw map.
    """
    if data.get("type") != "raw":
        return None
    value = data.get("value")
    if not isinstance(value, Mapping):
        return None
    parsed = ParsedMap({}, {}, data.get("routes") is True, empty_audit())
    nwk_to_ieee: dict[int, str] = {}
    for node in _list(value.get("nodes")):
        _add_node(parsed, node, at, source, nwk_to_ieee)
    for link in _list(value.get("links")):
        parsed.audit["links"] += 1
        drop = _add_link(parsed, link, nwk_to_ieee)
        if drop is not None:
            parsed.audit[drop] += 1
    return parsed


def _add_node(
    parsed: ParsedMap, node: Any, at: int, source: str, nwk_to_ieee: dict[int, str]
) -> None:
    if not isinstance(node, Mapping):
        return
    ieee = _ieee(node.get("ieeeAddr"))
    if ieee is None:
        return
    kind = node.get("type")
    nwk = _nwk(node.get("networkAddress"))
    if nwk is not None:
        nwk_to_ieee[nwk] = ieee
    parsed.nodes[ieee] = {
        "type": kind if isinstance(kind, str) else None,
        "nwk": nwk,
        "last_seen": last_seen_ms(node.get("lastSeen")),
    }
    if kind not in ("Router", "Coordinator") or len(parsed.tables) >= MAX_TABLES:
        return
    failed = node.get("failed")
    failed = failed if isinstance(failed, list) else []
    table = Table(owner=ieee, at=at, source=source)
    if "lqi" in failed:
        table.status, table.reason = STATUS_FAILED, "no_answer"
    if parsed.routes_asked:
        if "routingTable" in failed:
            table.routes_status = STATUS_FAILED
            table.reason = table.reason or "routing_table_no_answer"
        else:
            table.routes_status, table.routes_at = STATUS_OK, at
    parsed.tables[ieee] = table


def _add_link(parsed: ParsedMap, link: Any, nwk_to_ieee: Mapping[int, str]) -> str | None:
    """Add one link as a neighbour entry; returns the audit key when it is dropped."""
    if not isinstance(link, Mapping):
        return "dropped_invalid"
    source_ref: Mapping[str, Any] = (
        link["source"] if isinstance(link.get("source"), Mapping) else {}
    )
    target_ref: Mapping[str, Any] = (
        link["target"] if isinstance(link.get("target"), Mapping) else {}
    )
    owner = _ieee(target_ref.get("ieeeAddr", link.get("targetIeeeAddr")))
    neighbor = _ieee(source_ref.get("ieeeAddr", link.get("sourceIeeeAddr")))
    neighbor_nwk = _nwk(source_ref.get("networkAddress", link.get("sourceNwkAddr")))
    if neighbor in (None, "0x0000000000000000") and neighbor_nwk is not None:
        neighbor = nwk_to_ieee.get(neighbor_nwk)  # some devices report no EUI64
    relationship = link.get("relationship")
    if owner is None or neighbor is None:
        return "dropped_invalid"
    table = parsed.tables.get(owner)
    if table is None or table.status != STATUS_OK:
        return "dropped_unknown_owner"
    if owner == neighbor:
        return "dropped_self"
    if not isinstance(relationship, int) or isinstance(relationship, bool):
        return "dropped_invalid"
    if relationship > 3:
        return "dropped_relationship"  # previous child etc., as Zigbee2MQTT does
    if len(table.neighbors) >= MAX_ENTRIES:
        return "dropped_over_limit"
    lqi = lqi_value(link.get("linkquality", link.get("lqi")))
    if lqi is None:
        parsed.audit["lqi_missing"] += 1
    depth = link.get("depth")
    device_type = link.get("deviceType")
    table.neighbors.append(
        {
            "ieee": neighbor,
            "nwk": neighbor_nwk,
            "type": NEIGHBOR_TYPES.get(device_type)
            if isinstance(device_type, int)
            else ROLES.get(str((parsed.nodes.get(neighbor) or {}).get("type"))),
            "relationship": RELATIONSHIPS.get(relationship, "none"),
            "lqi": lqi,
            "depth": depth if isinstance(depth, int) and not isinstance(depth, bool) else None,
        }
    )
    parsed.audit["links_used"] += 1
    if parsed.routes_asked and table.routes_status == STATUS_OK:
        for route in _list(link.get("routes")):
            parsed.audit["routes"] += 1
            entry = _route(route, nwk_to_ieee)
            if entry is None or len(table.routes) >= MAX_ENTRIES:
                parsed.audit["routes_dropped"] += 1
                continue
            table.routes.append(entry)
    return None


def _route(route: Any, nwk_to_ieee: Mapping[int, str]) -> dict[str, Any] | None:
    if not isinstance(route, Mapping):
        return None
    destination = _nwk(route.get("destinationAddress"))
    next_hop = _nwk(route.get("nextHopAddress", route.get("nextHop")))
    status = route.get("status")
    if isinstance(status, int) and not isinstance(status, bool):
        status = ROUTE_STATES.get(status)
    if destination is None or next_hop is None or not isinstance(status, str):
        return None
    if not 0 < len(status) <= 40:
        return None  # same bound as for a kept table (Table.from_dict)
    return {
        "destination": destination,
        "destination_ieee": nwk_to_ieee.get(destination),
        "status": status,
        "next_hop": next_hop,
        "next_hop_ieee": nwk_to_ieee.get(next_hop),
    }
