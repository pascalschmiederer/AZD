"""Stable layout of the network map.

Positions are computed in the core and kept per instance, so every browser, the
Lovelace card and a reload show the same picture. The rules:

* Known positions never move unless the user asks ("Neu anordnen") or drags a node.
* A new node is placed next to where it belongs (router ring by depth, end device
  around its parent) on the first free spot; nobody else moves.
* Everything is deterministic: the same topology gives the same layout (angles come
  from a hash of the IEEE address, not from chance).
* Offline routers keep their last position; without one they sit in the "offline"
  zone below the map, which is not stored (they get a real place once online).
"""

from __future__ import annotations

import hashlib
import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

#: Radius of the first router ring and the distance between rings (map units ~ px).
RING_BASE = 180.0
RING_STEP = 140.0
#: End devices circle their parent at this distance.
ORBIT = 58.0
#: Devices without known parent sit this far beyond the outermost ring.
HALO_PAD = 120.0
#: Smallest distance between two node centres.
MIN_GAP = 30.0
#: Grid of the offline zone.
OFFLINE_STEP = 46.0
OFFLINE_PER_ROW = 12
#: Candidates tried by the free-spot search before taking the last one.
MAX_TRIES = 400


@dataclass(slots=True)
class LayoutNode:
    """What the layout needs to know about one node."""

    ieee: str
    role: str  # coordinator, router, end_device, unknown
    #: Hop distance of a router from the coordinator (``None`` unknown).
    depth: int | None = None
    #: Parent (end devices) or neighbour closer to the coordinator (routers).
    anchor: str | None = None
    offline: bool = False


def _angle(ieee: str) -> float:
    digest = hashlib.sha256(ieee.encode()).digest()
    return int.from_bytes(digest[:4], "big") / 2**32 * 2 * math.pi


class _Grid:
    """Spatial hash for the free-spot search (keeps 500 nodes fast)."""

    def __init__(self) -> None:
        self.cells: dict[tuple[int, int], list[tuple[float, float]]] = {}

    def _cell(self, x: float, y: float) -> tuple[int, int]:
        return (math.floor(x / MIN_GAP), math.floor(y / MIN_GAP))

    def add(self, x: float, y: float) -> None:
        self.cells.setdefault(self._cell(x, y), []).append((x, y))

    def free(self, x: float, y: float) -> bool:
        cx, cy = self._cell(x, y)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for px, py in self.cells.get((cx + dx, cy + dy), ()):
                    if (px - x) ** 2 + (py - y) ** 2 < MIN_GAP**2:
                        return False
        return True


def _free_spot(grid: _Grid, x: float, y: float, seed: float) -> tuple[float, float]:
    """First free point on a spiral around ``(x, y)``; deterministic."""
    if grid.free(x, y):
        return x, y
    for step in range(1, MAX_TRIES):
        radius = MIN_GAP * 0.5 * math.sqrt(step)
        angle = seed + step * 2.399963  # golden angle
        cx, cy = x + radius * math.cos(angle), y + radius * math.sin(angle)
        if grid.free(cx, cy):
            return cx, cy
    return x + MIN_GAP * math.sqrt(MAX_TRIES), y


def place(
    nodes: Iterable[LayoutNode],
    known: Mapping[str, tuple[float, float]],
) -> tuple[dict[str, tuple[float, float]], dict[str, tuple[float, float]]]:
    """``(new positions to keep, offline zone positions)`` for the nodes without a place.

    ``known`` positions are taken as they are. New positions are rounded to 0.1.
    """
    items = list(nodes)
    grid = _Grid()
    placed: dict[str, tuple[float, float]] = {}
    for item in items:
        if item.ieee in known:
            x, y = known[item.ieee]
            placed[item.ieee] = (x, y)
            grid.add(x, y)
    depths = [n.depth for n in items if n.role == "router" and n.depth is not None]
    max_depth = max(depths, default=1)
    outer = RING_BASE + max(0, max_depth - 1) * RING_STEP
    fresh: dict[str, tuple[float, float]] = {}
    offline_zone: list[LayoutNode] = []

    def put(item: LayoutNode, x: float, y: float) -> None:
        x, y = _free_spot(grid, x, y, _angle(item.ieee))
        x, y = round(x, 1), round(y, 1)
        grid.add(x, y)
        placed[item.ieee] = fresh[item.ieee] = (x, y)

    rank = {"coordinator": 0, "router": 1, "end_device": 2}
    order = sorted(
        (n for n in items if n.ieee not in known),
        key=lambda n: (rank.get(n.role, 3), n.depth if n.depth is not None else 99, n.ieee),
    )
    for item in order:
        if item.role == "router" and item.offline:
            offline_zone.append(item)
            continue
        put(item, *_wanted_spot(item, placed, max_depth, outer))
    return fresh, _offline_zone(offline_zone, placed)


def _wanted_spot(
    item: LayoutNode,
    placed: Mapping[str, tuple[float, float]],
    max_depth: int,
    outer: float,
) -> tuple[float, float]:
    """Wanted position before collisions: centre, router ring, orbit or outer halo."""
    if item.role == "coordinator":
        return 0.0, 0.0
    anchor = placed.get(item.anchor) if item.anchor else None
    angle = _angle(item.ieee)
    if item.role == "router":
        depth = item.depth if item.depth is not None else max_depth + 1
        radius = RING_BASE + max(0, depth - 1) * RING_STEP
        if anchor is not None and (anchor[0] or anchor[1]):
            # Next to the router it hangs on, so lines stay short.
            angle = math.atan2(anchor[1], anchor[0]) + (_angle(item.ieee) - math.pi) * 0.15
        return radius * math.cos(angle), radius * math.sin(angle)
    if anchor is not None:
        return anchor[0] + ORBIT * math.cos(angle), anchor[1] + ORBIT * math.sin(angle)
    radius = outer + HALO_PAD
    return radius * math.cos(angle), radius * math.sin(angle)


def _offline_zone(
    offline: list[LayoutNode], placed: Mapping[str, tuple[float, float]]
) -> dict[str, tuple[float, float]]:
    """Grid above the map for offline routers (not kept as positions)."""
    zone: dict[str, tuple[float, float]] = {}
    if offline:
        ys = [p[1] for p in placed.values()] or [0.0]
        xs = [p[0] for p in placed.values()] or [0.0]
        top = max(ys) + 2 * OFFLINE_STEP
        left = min(xs)
        for index, item in enumerate(sorted(offline, key=lambda n: n.ieee)):
            row, col = divmod(index, OFFLINE_PER_ROW)
            zone[item.ieee] = (
                round(left + col * OFFLINE_STEP, 1),
                round(top + row * OFFLINE_STEP, 1),
            )
    return zone


def depths(
    coordinator: str | None, edges: Iterable[tuple[str, str]], routers: set[str]
) -> dict[str, int]:
    """Hop distance of routers from the coordinator over router links (BFS)."""
    if coordinator is None:
        return {}
    adjacent: dict[str, set[str]] = {}
    for a, b in edges:
        if a in routers | {coordinator} and b in routers | {coordinator}:
            adjacent.setdefault(a, set()).add(b)
            adjacent.setdefault(b, set()).add(a)
    out = {coordinator: 0}
    frontier = [coordinator]
    while frontier:
        nxt = []
        for node in sorted(frontier):
            for other in sorted(adjacent.get(node, ())):
                if other not in out:
                    out[other] = out[node] + 1
                    nxt.append(other)
        frontier = nxt
    out.pop(coordinator, None)
    return out
