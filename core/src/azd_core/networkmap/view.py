"""Nodes and connections of the network map.

Built from what AZD already has, without any radio traffic: the
inventory, the routing state (route records, last hops, route changes) and the
newest neighbour/routing table of each router. Connections are of four kinds:

* ``observed``: a section of the current path from a route record or a last hop,
* ``possible``: an entry of a neighbour table (the device can hear the other one),
* ``historical``: a section of an earlier path (route change in the last 24 h),
* ``unknown``: the device reaches a relay over a number of hops AZD does not know.

Each pair of nodes gets one connection, of the strongest kind it has. LQI comes only
from neighbour tables; without one the connection is "not measured" and never 0.
Whether a line is weak follows the profiles (``min_lqi``).
"""

from __future__ import annotations

import itertools
from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass, field
from typing import Any

from ..routing.chains import COORDINATOR, SELF, is_unresolved, lqi_level
from ..routing.precedence import ROLES, Claim, Rank, Reliability, resolve_parent
from .tables import STATUS_OK, Table

HOUR_MS = 3_600_000
#: Earlier paths drawn as "historical".
HISTORY_MS = 24 * HOUR_MS
#: Most historical connections drawn per device.
MAX_HISTORY_PER_DEVICE = 3
#: Default of strongest neighbour links per router (Gestaltung Nr. 2).
DEFAULT_TOP = 3
MAX_TOP = 20
#: LQI below which a line is weak when no profile says otherwise.
DEFAULT_MIN_LQI = 50
KIND_ORDER = {"observed": 0, "possible": 1, "historical": 2, "unknown": 3}


@dataclass(slots=True)
class _Edge:
    a: str
    b: str
    kind: str
    sources: set[str] = field(default_factory=set)
    observed_at: int | None = None
    #: ``{reporter: lqi}``: what each side's neighbour table says about the other.
    lqi: dict[str, int | None] = field(default_factory=dict)
    lqi_at: int | None = None
    relationship: str | None = None
    reliability: str | None = None
    estimated: bool = False
    rank: int | None = None
    faded: bool = False

    def stronger(self, kind: str) -> None:
        if KIND_ORDER[kind] < KIND_ORDER[self.kind]:
            self.kind = kind


@dataclass(slots=True)
class MapInput:
    """Everything :func:`build` reads; the service fills it from the core."""

    instance_id: str
    now: int
    devices: Mapping[str, Mapping[str, Any]]
    coordinator: str | None
    tables: Mapping[str, Table]
    routing: Callable[[str], Any]
    availability: Callable[[str], str | None]
    last_seen: Callable[[str], int | None]
    area: Callable[[str], str | None]
    min_lqi: Callable[[str], int | None]
    positions: Mapping[str, list[Any]]
    offline_zone: Mapping[str, tuple[float, float]]
    #: Routers already asked in the running scan (``None``: no scan running).
    refreshed: set[str] | None = None
    #: Neighbour links per router; ``None`` = all.
    top: int | None = DEFAULT_TOP
    #: Time of the newest scan or Zigbee2MQTT map (for "not reported").
    last_scan_at: int | None = None
    rtg_unsupported: Mapping[str, int] = field(default_factory=dict)
    #: Positions that are a rest state of the force layout.
    settled: Collection[str] = frozenset()


def _pair(a: str, b: str) -> tuple[str, str]:
    return (a, b) if a <= b else (b, a)


def _label(value: str, coordinator: str | None) -> str | None:
    """Node id of a routing label (``None`` for unresolved addresses)."""
    if value == COORDINATOR:
        return coordinator
    if is_unresolved(value):
        return None
    return value


def device_path(ieee: str, stored: Any, coordinator: str | None, now: int) -> dict[str, Any] | None:
    """Current known path of a device to the coordinator (passive, from the routing state).

    ``{"kind", "nodes", "observed_at", "gap", "estimated", "reliability"}``: ``nodes``
    runs from the device to the coordinator; ``gap`` is set when the hops between the
    device and the first known relay are unknown (nothing is drawn for them).
    """
    if stored is None or coordinator is None:
        return None
    route, last = stored.route, stored.last_hop
    if route is not None:
        relays = [str(r) for r in route["relays"]]
        stale = stored.route_stale()
        nodes = [ieee]
        gap = None
        for label in relays:
            node = _label(label, coordinator)
            if node is None:
                gap = {"reason": "unresolved_relay"}
                break
            nodes.append(node)
        if gap is None:
            nodes.append(coordinator)
            return {
                "kind": "route_record",
                "nodes": nodes,
                "observed_at": int(route["at"]),
                "gap": None,
                "estimated": False,
                "reliability": (
                    Reliability.POSSIBLY_STALE if stale else Reliability.CONFIRMED
                ).value,
            }
    if last is None:
        return None
    value = str(last["value"])
    at = int(last["at"])
    if value == SELF:
        return {
            "kind": "last_hop",
            "nodes": [ieee, coordinator],
            "observed_at": at,
            "gap": None,
            "estimated": False,
            "reliability": Reliability.CONFIRMED.value,
        }
    relay = _label(value, coordinator)
    if relay is None:
        return {
            "kind": "last_hop",
            "nodes": [ieee],
            "observed_at": at,
            "gap": {"reason": "unresolved_relay", "hops": last.get("hops")},
            "estimated": bool(last.get("estimated")),
            "reliability": Reliability.UNKNOWN.value,
        }
    hops = last.get("hops")
    estimated = bool(last.get("estimated"))
    if hops == 2:
        return {
            "kind": "last_hop",
            "nodes": [ieee, relay, coordinator],
            "observed_at": at,
            "gap": None,
            "estimated": estimated,
            "reliability": (Reliability.SUSPECTED if estimated else Reliability.CONFIRMED).value,
        }
    # Three or more hops (or unknown): the intermediate stations are not known; the
    # device -> relay section is not drawn as a line of its own (Z. 226).
    return {
        "kind": "last_hop",
        "nodes": [ieee, relay, coordinator],
        "observed_at": at,
        "gap": {"after": ieee, "before": relay, "hops": hops},
        "estimated": estimated,
        "reliability": Reliability.CONFIRMED.value,
    }


def neighbor_parent_claims(
    tables: Mapping[str, Table], coordinator: str | None
) -> dict[str, list[Claim]]:
    """Parent statements of the neighbour tables per child."""
    out: dict[str, list[Claim]] = {}
    for table in tables.values():
        if table.status != STATUS_OK:
            continue
        owner_is_coordinator = table.owner == coordinator
        for entry in table.neighbors:
            if entry["relationship"] == "child":
                parent = COORDINATOR if owner_is_coordinator else table.owner
                out.setdefault(entry["ieee"], []).append(
                    Claim(Rank.NEIGHBOR_TABLE, parent, table.at, reporter=table.owner)
                )
    return out


#: ZHA reads the tables about every 4 h. A child entry in a table this much older than
#: another claim is from a router that no longer answers and does not count.
CLAIM_AGE_MS = 9 * 3_600_000


def sole_parents(tables: Mapping[str, Table], coordinator: str | None) -> dict[str, Claim]:
    """Parent per child where exactly one current table names it.

    A router keeps the entry of a child that moved on for a while; as long as two
    routers claim the same child, the tables do not say which one it is.
    """
    out: dict[str, Claim] = {}
    for child, claims in neighbor_parent_claims(tables, coordinator).items():
        newest = max(c.at for c in claims)
        current = [c for c in claims if newest - c.at <= CLAIM_AGE_MS]
        if len(current) == 1:
            out[child] = current[0]
    return out


def parent_of(
    ieee: str, stored: Any, child_claims: list[Claim], coordinator: str | None
) -> dict[str, Any] | None:
    """Parent of an end device from route record, join, last hop and child entries.

    Same rules as the device page (``routing/service.py``): a confirmed route record that a
    later frame over another last relay contradicts is only "possibly stale". Unlike there,
    an estimated hop count never names the parent here: whether route records confirmed
    the radius needs the raw values of the period, which the map does not read per device;
    the map then shows no parent rather than another one.
    """
    claims = [*child_claims, *(stored.parent_claims() if stored is not None else [])]
    resolved = resolve_parent(claims)
    stale = (
        stored is not None
        and stored.route_stale()
        and resolved.winner is not None
        and resolved.winner.rank is Rank.ROUTE_RECORD
        and resolved.reliability is Reliability.CONFIRMED
    )
    if resolved.value is None:
        if resolved.reliability is Reliability.CONTRADICTORY:
            return {
                "value": None,
                "reliability": "contradictory",
                "source": None,
                "observed_at": None,
            }
        return None
    value = _label(resolved.value, coordinator)
    if value is None:
        return None
    data = resolved.to_dict()
    return {
        "value": value,
        "reliability": Reliability.POSSIBLY_STALE.value if stale else data["reliability"],
        "source": data["source"],
        "observed_at": data["observed_at"],
    }


def build(data: MapInput) -> dict[str, Any]:
    """Nodes, connections and counts of one instance."""
    return _Builder(data).run()


class _Builder:
    """One pass over inventory, tables and routing state."""

    def __init__(self, data: MapInput) -> None:
        self.data = data
        self.known = set(data.devices)
        self.edges: dict[tuple[str, str], _Edge] = {}
        self.reported: set[str] = set()
        self.paths: dict[str, dict[str, Any]] = {}
        self.parents: dict[str, dict[str, Any]] = {}
        self._min: dict[str, int | None] = {}

    def run(self) -> dict[str, Any]:
        self._tables()
        self._routing()
        edges = self._drawn()
        degree: dict[str, int] = {}
        for e in edges:
            degree[e["a"]] = degree.get(e["a"], 0) + 1
            degree[e["b"]] = degree.get(e["b"], 0) + 1
        nodes = [self._node(ieee, degree) for ieee in sorted(self.data.devices)]
        counts: dict[str, int] = dict.fromkeys(KIND_ORDER, 0)
        for e in edges:
            counts[e["kind"]] += 1
        return {"nodes": nodes, "edges": edges, "edge_counts": counts}

    def _edge(self, a: str, b: str, kind: str) -> _Edge | None:
        if a == b or a not in self.known or b not in self.known:
            return None
        key = _pair(a, b)
        found = self.edges.get(key)
        if found is None:
            found = self.edges[key] = _Edge(key[0], key[1], kind)
        else:
            found.stronger(kind)
        return found

    def _tables(self) -> None:
        """Possible connections from the neighbour tables, ranked per router."""
        refreshed = self.data.refreshed
        strength: dict[str, list[tuple[int, str]]] = {}
        for table in self.data.tables.values():
            if table.status != STATUS_OK or table.owner not in self.known:
                continue
            for entry in table.neighbors:
                other = entry["ieee"]
                found = self._edge(table.owner, other, "possible")
                if found is None:
                    continue
                self.reported.add(other)
                found.sources.add("neighbor_table")
                found.lqi[table.owner] = entry["lqi"]
                found.lqi_at = max(found.lqi_at or 0, table.at)
                if entry["relationship"] in ("parent", "child") or found.relationship is None:
                    found.relationship = entry["relationship"]
                if refreshed is not None:
                    # Not asked again yet in the running scan: pale.
                    found.faded = table.owner not in refreshed
                lqi = entry["lqi"] if entry["lqi"] is not None else -1
                strength.setdefault(table.owner, []).append((lqi, other))
        for owner, items in strength.items():
            for index, (_lqi, other) in enumerate(sorted(items, key=lambda i: (-i[0], i[1]))):
                found = self.edges.get(_pair(owner, other))
                if found is not None:
                    found.rank = index if found.rank is None else min(found.rank, index)

    def _routing(self) -> None:
        """Observed, unknown and historical connections and parents (routing state)."""
        data = self.data
        child_claims = neighbor_parent_claims(data.tables, data.coordinator)
        for ieee, record in data.devices.items():
            role = ROLES.get(str(record.get("type")))
            if role == "coordinator":
                continue
            stored = data.routing(ieee)
            path = device_path(ieee, stored, data.coordinator, data.now)
            if path is not None:
                self.paths[ieee] = path
                self._path_edges(path)
            if role == "end_device":
                parent = parent_of(ieee, stored, child_claims.get(ieee, []), data.coordinator)
                if parent is not None:
                    self.parents[ieee] = parent
            if stored is not None:
                self._history(ieee, stored)

    def _path_edges(self, path: Mapping[str, Any]) -> None:
        gap = path["gap"]
        for a, b in itertools.pairwise(path["nodes"]):
            if gap is not None and gap.get("after") == a and gap.get("before") == b:
                # Unknown hop count: an "unknown" line; 3+ hops: no line at all.
                if gap.get("hops") is None and (found := self._edge(a, b, "unknown")):
                    found.sources.add("last_hop")
                    found.observed_at = max(found.observed_at or 0, path["observed_at"])
                continue
            found = self._edge(a, b, "observed")
            if found is None:
                continue
            found.sources.add(path["kind"])
            found.observed_at = max(found.observed_at or 0, path["observed_at"])
            found.estimated = found.estimated or path["estimated"]
            found.reliability = path["reliability"]

    def _history(self, ieee: str, stored: Any) -> None:
        coordinator, now = self.data.coordinator, self.data.now
        drawn = 0
        for change in reversed(stored.changes):
            if drawn >= MAX_HISTORY_PER_DEVICE or now - int(change["at"]) > HISTORY_MS:
                break
            relays = [_label(str(r), coordinator) for r in change["from"]]
            chain = [ieee, *relays, coordinator]
            if any(n is None for n in chain):
                continue
            for a, b in itertools.pairwise(str(n) for n in chain):
                found = self._edge(a, b, "historical")
                if found is not None:
                    found.sources.add("route_change")
                    found.observed_at = max(found.observed_at or 0, int(change["at"]))
            drawn += 1

    def _threshold(self, ieee: str) -> int | None:
        if ieee == self.data.coordinator:
            return None
        if ieee not in self._min:
            self._min[ieee] = self.data.min_lqi(ieee)
        return self._min[ieee]

    def _drawn(self) -> list[dict[str, Any]]:
        """Connections that are drawn: strongest neighbour links only."""
        top, now = self.data.top, self.data.now
        out = []
        for key in sorted(self.edges):
            e = self.edges[key]
            if (
                e.kind == "possible"
                and top is not None
                and e.relationship not in ("parent", "child")
                and (e.rank is None or e.rank >= top)
            ):
                continue
            known_lqi = [v for v in e.lqi.values() if v is not None]
            value = min(known_lqi) if known_lqi else None
            limits = [t for t in (self._threshold(e.a), self._threshold(e.b)) if t is not None]
            limit = min(limits) if limits else DEFAULT_MIN_LQI
            out.append(
                {
                    "id": f"{e.a}|{e.b}",
                    "a": e.a,
                    "b": e.b,
                    "kind": e.kind,
                    "sources": sorted(e.sources),
                    "lqi": value,
                    "lqi_by": dict(sorted(e.lqi.items())),
                    "measured": value is not None,
                    "level": lqi_level(value),
                    "weak": value is not None and value < limit,
                    "weak_below": limit,
                    "lqi_at": e.lqi_at,
                    "observed_at": e.observed_at,
                    "age_ms": None if e.observed_at is None else now - e.observed_at,
                    "lqi_age_ms": None if e.lqi_at is None else now - e.lqi_at,
                    "relationship": e.relationship,
                    "reliability": e.reliability,
                    "estimated": e.estimated,
                    "rank": e.rank,
                    "faded": e.faded,
                }
            )
        return out

    def _node(self, ieee: str, degree: Mapping[str, int]) -> dict[str, Any]:
        data = self.data
        record = data.devices[ieee]
        role = ROLES.get(str(record.get("type")), "unknown")
        position = data.positions.get(ieee)
        zone = "map"
        if position is not None:
            x, y, pinned = float(position[0]), float(position[1]), bool(position[2])
        elif ieee in data.offline_zone:
            (x, y), pinned, zone = data.offline_zone[ieee], False, "offline"
        else:
            x = y = 0.0
            pinned = False
        parent = self.parents.get(ieee)
        path = self.paths.get(ieee)
        unattached = None
        if role == "end_device":
            # Shown as such, never as failed (Gestaltung Nr. 5).
            if not degree.get(ieee) and path is None:
                unattached = "no_connection"
            elif parent is None or parent.get("value") is None:
                unattached = "no_parent"
        if ieee in self.reported:
            neighbor_state = "reported"
        elif data.last_scan_at is not None:
            neighbor_state = "not_reported"
        else:
            neighbor_state = "no_scan"
        return {
            "ieee": ieee,
            "name": record.get("name"),
            "role": role,
            "manufacturer": record.get("manufacturer") or record.get("vendor"),
            "model": record.get("model") or record.get("model_id"),
            "x": x,
            "y": y,
            "pinned": pinned,
            # A kept rest state (or a hand-placed node): the map starts there and does
            # not move it when opened; otherwise the position is a start value.
            "settled": position is not None and (pinned or ieee in data.settled),
            "zone": zone,
            "availability": data.availability(ieee),
            "last_seen": data.last_seen(ieee),
            "area": data.area(ieee),
            "parent": parent,
            "unattached": unattached,
            "path": path,
            "neighbor_state": neighbor_state,
            "table": _table_info(data.tables.get(ieee), data.now),
            "rtg_unsupported": ieee in data.rtg_unsupported,
            "faded": data.refreshed is not None
            and role in ("router", "coordinator")
            and ieee not in data.refreshed,
        }


def _table_info(table: Table | None, now: int) -> dict[str, Any] | None:
    if table is None:
        return None
    return {
        "status": table.status,
        "reason": table.reason,
        # The last query failed or was skipped; the data are from `at`.
        "last_query": None
        if table.status != STATUS_OK or table.reason is None
        else {
            "status": "offline_skipped" if table.reason == "offline_skipped" else "failed",
            "reason": table.reason,
        },
        "at": table.at,
        "age_ms": now - table.at,
        "source": table.source,
        "neighbors": len(table.neighbors),
        "routes_status": table.routes_status,
        "routes_at": table.routes_at,
        "active_routes": sum(r["status"] == "ACTIVE" for r in table.routes),
        # "At the latest": ZHA does not say when it read the table.
        **({} if table.exact else {"exact": False}),
    }
