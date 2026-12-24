"""Precedence of path sources and the parent of a device.

Sources by rank (output/RECHERCHE_ROUTEN_UND_PARENT.md, 6.1): 1 route record, 2 join
message, 3 last hop, 4 neighbour table (child entry), 5 routing table (``ACTIVE``
entries only). A newer statement wins at equal rank. A higher rank wins only when it
is not older than the other statement; otherwise the section is ``contradictory`` and
shows both. Child entries do not age on routers without child aging (Koenkk Z-Stack
firmware), so several routers reporting the same child make the parent contradictory
unless a newer route record or join message decides.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from enum import IntEnum, StrEnum
from typing import Any

from .chains import COORDINATOR


class Rank(IntEnum):
    """Rank of a source; lower wins."""

    ROUTE_RECORD = 1
    JOIN = 2
    LAST_HOP = 3
    NEIGHBOR_TABLE = 4
    ROUTING_TABLE = 5


#: API name of each source.
SOURCE_NAME = {
    Rank.ROUTE_RECORD: "route_record",
    Rank.JOIN: "join",
    Rank.LAST_HOP: "last_hop",
    Rank.NEIGHBOR_TABLE: "neighbor_table",
    Rank.ROUTING_TABLE: "routing_table",
}


class Reliability(StrEnum):
    """Reliability of a path section or parent (REQUIREMENTS Z. 216)."""

    CONFIRMED = "confirmed"
    POSSIBLY_STALE = "possibly_stale"
    CONTRADICTORY = "contradictory"
    UNKNOWN = "unknown"
    #: Only an estimate (e.g. a last hop with an estimated hop count of 2); shown as
    #: "presumed", never as a fact (coordinator decision of 2026-12-23).
    SUSPECTED = "suspected"


@dataclass(frozen=True, slots=True)
class Claim:
    """One statement of a source about a section (e.g. "the parent is X")."""

    rank: Rank
    value: str
    at: int
    #: Router that reported a child entry or routing entry (``None`` otherwise).
    reporter: str | None = None
    #: Whether the statement rests on an estimate (e.g. an estimated hop count).
    estimated: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "value": self.value,
            "source": SOURCE_NAME[self.rank],
            "rank": int(self.rank),
            "observed_at": self.at,
            "reporter": self.reporter,
            "estimated": self.estimated,
        }


@dataclass(slots=True)
class Resolved:
    """Result of :func:`resolve`: a value only when it is not contradictory."""

    value: str | None
    reliability: Reliability
    winner: Claim | None = None
    #: Every statement considered (all shown when contradictory).
    claims: list[Claim] = field(default_factory=list)
    #: Statements that contradict the winner.
    conflicts: list[Claim] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "value": self.value,
            "reliability": self.reliability.value,
            "source": SOURCE_NAME[self.winner.rank] if self.winner else None,
            "observed_at": self.winner.at if self.winner else None,
            "estimated": self.winner.estimated if self.winner else False,
            "claims": [c.to_dict() for c in sorted(self.claims, key=_order)],
            "conflicts": [c.to_dict() for c in sorted(self.conflicts, key=_order)],
        }


def _order(claim: Claim) -> tuple[int, int, str]:
    return (int(claim.rank), -claim.at, claim.value)


def newest_per_rank(claims: Iterable[Claim]) -> dict[Rank, Claim]:
    """The newest statement of each rank (newer wins at equal rank)."""
    best: dict[Rank, Claim] = {}
    for claim in claims:
        current = best.get(claim.rank)
        if current is None or claim.at > current.at:
            best[claim.rank] = claim
    return best


def resolve(claims: Sequence[Claim]) -> Resolved:
    """Apply the source precedence to the statements about one section.

    The best-ranked newest statement wins, unless a lower-ranked statement with a
    different value is newer: then the section is ``contradictory`` (no value, both
    statements kept). Without statements the section is ``unknown``.
    """
    if not claims:
        return Resolved(None, Reliability.UNKNOWN)
    best = newest_per_rank(claims)
    ranks = sorted(best)
    winner = best[ranks[0]]
    conflicts = [
        best[r] for r in ranks[1:] if best[r].value != winner.value and best[r].at > winner.at
    ]
    considered = [best[r] for r in ranks]
    if conflicts:
        return Resolved(None, Reliability.CONTRADICTORY, winner, considered, conflicts)
    return Resolved(winner.value, Reliability.CONFIRMED, winner, considered)


def resolve_parent(claims: Sequence[Claim]) -> Resolved:
    """Parent of an end device.

    Child entries (rank 4) of different routers contradict each other; only a route
    record or join message newer than all of them decides. A single child entry is a
    normal statement of rank 4.
    """
    children = [c for c in claims if c.rank is Rank.NEIGHBOR_TABLE]
    reporters = {c.value for c in children}
    if len(reporters) > 1:
        newest_child = max(c.at for c in children)
        deciding = [
            c for c in claims if c.rank in (Rank.ROUTE_RECORD, Rank.JOIN) and c.at > newest_child
        ]
        if not deciding:
            latest: dict[str, Claim] = {}
            for c in children:
                if c.value not in latest or c.at > latest[c.value].at:
                    latest[c.value] = c
            shown = sorted(latest.values(), key=_order)
            others = [c for c in claims if c.rank is not Rank.NEIGHBOR_TABLE]
            return Resolved(
                None,
                Reliability.CONTRADICTORY,
                None,
                [*newest_per_rank(others).values(), *shown],
                shown,
            )
        claims = [c for c in claims if c.rank is not Rank.NEIGHBOR_TABLE]
    return resolve(claims)


# -- neighbour and routing tables (map scan and routing table query) --------------

#: Device types of a neighbour table entry (R23 table 2-102).
NEIGHBOR_TYPES = {0: "coordinator", 1: "router", 2: "end_device"}
#: Role of a device by its Zigbee2MQTT ``type``.
ROLES = {"Coordinator": "coordinator", "Router": "router", "EndDevice": "end_device"}
#: Relationship of a neighbour table entry (R23 table 2-102; 4 = previous child).
RELATIONSHIPS = {0: "parent", 1: "child", 2: "sibling", 3: "none", 4: "previous_child"}


def child_claims(table: Mapping[str, Any]) -> list[tuple[str, Claim]]:
    """Parent statements from one neighbour table: ``[(child ieee, claim)]``.

    ``table``: ``{"owner", "owner_type", "at", "neighbors": [{"ieee", "type",
    "relationship"}]}`` with types and relationships as names. The direction follows
    the table owner: an entry ``child`` makes the owner the parent of that
    neighbour; an entry ``parent`` makes the neighbour the owner's parent. An end
    device is never a parent, and an end device's own table makes nobody its child.
    """
    owner = table.get("owner")
    owner_type = table.get("owner_type")
    at = table.get("at")
    if not isinstance(owner, str) or not isinstance(at, int):
        return []
    out: list[tuple[str, Claim]] = []
    for entry in table.get("neighbors") or ():
        ieee = entry.get("ieee")
        kind = entry.get("type")
        relation = entry.get("relationship")
        if not isinstance(ieee, str) or ieee == owner:
            continue
        if relation == "child" and owner_type in ("router", "coordinator"):
            parent = COORDINATOR if owner_type == "coordinator" else owner
            out.append((ieee, Claim(Rank.NEIGHBOR_TABLE, parent, at, reporter=owner)))
        elif relation == "parent" and kind in ("router", "coordinator"):
            parent = COORDINATOR if kind == "coordinator" else ieee
            out.append((owner, Claim(Rank.NEIGHBOR_TABLE, parent, at, reporter=owner)))
    return out


def active_routes(table: Mapping[str, Any]) -> dict[str, Claim]:
    """Next hop per destination from a routing table, ``ACTIVE`` entries only.

    ``table``: ``{"owner", "at", "routes": [{"destination", "status", "next_hop"}]}``.
    """
    owner = table.get("owner")
    at = table.get("at")
    out: dict[str, Claim] = {}
    if not isinstance(owner, str) or not isinstance(at, int):
        return out
    for entry in table.get("routes") or ():
        if entry.get("status") != "ACTIVE":
            continue
        destination, next_hop = entry.get("destination"), entry.get("next_hop")
        if isinstance(destination, str) and isinstance(next_hop, str):
            out[destination] = Claim(Rank.ROUTING_TABLE, next_hop, at, reporter=owner)
    return out
