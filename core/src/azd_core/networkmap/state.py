"""Kept state of the network map per instance: tables, positions, unsupported routers.

Written to ``azd-networkmap.json`` next to the database (like ``azd-routing.json``),
so the map, its layout and the routers that do not answer ``Mgmt_Rtg``
survive a restart. Without a database path the state lives in memory.
Historic neighbour tables are not kept: each router has its newest table. For tables
ZHA reads by itself, what changed from one to the next is kept (bounded).
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ..routing.state import MAX_STATE_BYTES
from ..statefile import load_json, write_atomic
from .tables import MAX_TABLES, STATUS_OK, Table, empty_audit, stored_change

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-networkmap.json"
STATE_VERSION = 1
#: How the browser arranges the map. Rest states of an older arrangement become start
#: values again when they are loaded, so the map arranges itself anew once.
ARRANGEMENT = 2
#: Most kept positions per instance.
MAX_POSITIONS = 20_000
#: Most kept changes per router table.
MAX_TABLE_CHANGES = 50
#: Largest coordinate accepted for a position (map units).
MAX_COORD = 100_000.0


@dataclass(slots=True)
class InstanceMap:
    """Everything kept for one instance."""

    tables: dict[str, Table] = field(default_factory=dict)
    #: ``{ieee: [x, y, pinned]}``.
    positions: dict[str, list[Any]] = field(default_factory=dict)
    #: Positions that are the rest state of the browser's force layout; a
    #: computed position without it is a start value the map settles from.
    settled: set[str] = field(default_factory=set)
    #: Routers that answered ``Mgmt_Rtg`` with ``NOT_SUPPORTED``: ``{ieee: at}``.
    rtg_unsupported: dict[str, int] = field(default_factory=dict)
    #: Summary of the last scan or Zigbee2MQTT map (see ``service.scan_info``).
    scan: dict[str, Any] | None = None
    #: Audit of the last parsed Zigbee2MQTT map.
    audit: dict[str, int] = field(default_factory=empty_audit)
    #: Changes whenever positions change (lets clients notice a new layout).
    layout_version: int = 0
    #: ``layout_version`` of the last arrangement from scratch ("Neu anordnen", first
    #: answered table); older rest states of the browser are dropped (not kept on disk).
    reset_version: int = 0
    #: What newer tables of a router changed, oldest first (``tables.table_change``).
    changes: dict[str, list[dict[str, Any]]] = field(default_factory=dict)

    def add_change(self, owner: str, change: dict[str, Any]) -> None:
        kept = self.changes.setdefault(owner, [])
        kept.append(change)
        del kept[:-MAX_TABLE_CHANGES]

    def keep_positions(self, keep: Callable[[list[Any]], bool]) -> None:
        """Keep only the positions for which ``keep(value)`` holds (and their rest flag)."""
        self.positions = {k: v for k, v in self.positions.items() if keep(v)}
        self.settled &= self.positions.keys()
        self.layout_version += 1
        self.reset_version = self.layout_version

    def answered(self) -> bool:
        """At least one neighbour table that was answered (not failed or skipped)."""
        return any(t.status == STATUS_OK for t in self.tables.values())

    def to_dict(self) -> dict[str, Any]:
        # Before the first answered table the computed layout knows only paths and is
        # provisional: only positions placed by hand are written.
        answered = self.answered()
        positions = {
            k: list(v) for k, v in sorted(self.positions.items()) if answered or bool(v[2])
        }
        data = {
            "tables": {k: t.to_dict() for k, t in sorted(self.tables.items())},
            "positions": positions,
            "settled": sorted(k for k in self.settled if k in positions),
            "rtg_unsupported": dict(sorted(self.rtg_unsupported.items())),
            "scan": self.scan,
            "audit": dict(self.audit),
            "layout_version": self.layout_version,
            "arrangement": ARRANGEMENT,
        }
        # Only where there are any, so that the file of a Zigbee2MQTT network stays as is.
        if self.changes:
            data["changes"] = {k: list(v) for k, v in sorted(self.changes.items())}
        return data

    @classmethod
    def from_dict(cls, data: Any) -> InstanceMap:
        if not isinstance(data, dict):
            raise ValueError("instance entry must be an object")
        out = cls()
        for owner, item in (data.get("tables") or {}).items():
            if len(out.tables) >= MAX_TABLES:
                break
            try:
                table = Table.from_dict(item)
            except ValueError as err:
                _LOGGER.warning("network map table of %s ignored: %s", owner, err)
                continue
            out.tables[table.owner] = table
        for ieee, pos in (data.get("positions") or {}).items():
            if len(out.positions) >= MAX_POSITIONS:
                break
            if valid_position(pos):
                out.positions[str(ieee)] = [float(pos[0]), float(pos[1]), bool(pos[2])]
        changes = data.get("changes")
        for owner, entries in changes.items() if isinstance(changes, dict) else ():
            if owner in out.tables and isinstance(entries, list):
                kept = [c for e in entries[-MAX_TABLE_CHANGES:] if (c := stored_change(e))]
                if kept:
                    out.changes[owner] = kept
        settled = data.get("settled")
        if isinstance(settled, list):
            current = data.get("arrangement") == ARRANGEMENT
            out.settled = {
                str(k)
                for k in settled
                if str(k) in out.positions and (current or out.positions[str(k)][2])
            }
        for ieee, at in (data.get("rtg_unsupported") or {}).items():
            if isinstance(at, int) and not isinstance(at, bool):
                out.rtg_unsupported[str(ieee)] = at
        scan = data.get("scan")
        out.scan = scan if isinstance(scan, dict) else None
        audit = data.get("audit")
        if isinstance(audit, dict):
            for key in out.audit:
                value = audit.get(key)
                if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
                    out.audit[key] = value
        version = data.get("layout_version")
        out.layout_version = version if isinstance(version, int) else 0
        return out


def valid_position(pos: Any) -> bool:
    if not isinstance(pos, list | tuple) or len(pos) != 3:
        return False
    x, y, pinned = pos
    return (
        all(isinstance(v, int | float) and not isinstance(v, bool) for v in (x, y))
        and abs(x) <= MAX_COORD
        and abs(y) <= MAX_COORD
        and isinstance(pinned, bool)
    )


class MapState:
    """In-memory map state of every instance, optionally kept in a JSON file."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path
        self.load_error: str | None = None
        self.instances: dict[str, InstanceMap] = {}
        self.dirty = False
        self._lock = asyncio.Lock()

    def of(self, instance_id: str) -> InstanceMap:
        return self.instances.setdefault(instance_id, InstanceMap())

    def remove_instance(self, instance_id: str) -> int:
        """Drop the kept map of a deleted instance (on request); 1 if there was one."""
        if self.instances.pop(instance_id, None) is None:
            return 0
        self.dirty = True
        return 1

    def to_dict(self) -> dict[str, Any]:
        return {
            "version": STATE_VERSION,
            "instances": {k: v.to_dict() for k, v in sorted(self.instances.items())},
        }

    def load_dict(self, data: Any) -> None:
        if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
            raise ValueError("unknown version")
        instances = data.get("instances")
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        self.instances = {str(k): InstanceMap.from_dict(v) for k, v in instances.items()}

    async def load(self) -> None:
        error = await load_json(self.path, MAX_STATE_BYTES, self.load_dict, "network map state")
        self.load_error = error or self.load_error

    async def save(self) -> None:
        if self.path is None or not self.dirty:
            return
        async with self._lock:
            self.dirty = False
            text = json.dumps(self.to_dict(), separators=(",", ":"))
            try:
                await asyncio.to_thread(write_atomic, self.path, text)
            except OSError as err:
                self.dirty = True
                _LOGGER.warning("network map state %s not written: %s", self.path, err)
