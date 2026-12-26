"""Last known route, join parent, parent history and route changes per device.

Fed from the ingest path (every stored observation, in order), so live operation and
replay build the same state. Kept in ``azd-routing.json`` next to the database and
written on shutdown and while running: at most every ``SAVE_EVERY_MS`` after a change a
restart must not miss (a new route, join parent or parent, a new last hop of an end
device), otherwise at most every ``SAVE_PROGRESS_EVERY_MS`` (newer times, counters and
the last hop of routers, which comes again with their next frame).
The last route stays known after a restart and after its raw observations are deleted
(with ZeroStack from 1.0.1 a route record only comes when the route changes). Without a
database path (replay, tests) the state lives in memory only. All lists are bounded;
what is cut is counted.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ..model import ObservationKind, Provenance
from ..model.observation import Observation
from ..statefile import load_json, write_atomic
from .chains import COORDINATOR, SELF, parse_chain
from .precedence import Claim, Rank

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-routing.json"
STATE_VERSION = 1
#: Largest file read; a bigger or broken one is set aside, not deleted.
MAX_STATE_BYTES = 32 * 1024 * 1024
#: Devices remembered over all instances; further devices are counted, not kept.
MAX_DEVICES = 20_000
#: Route changes remembered per device ("Letzte Wechsel").
MAX_CHANGES = 50
#: Parent changes remembered per device.
MAX_PARENTS = 20
#: Relays kept per route (the contract allows 32).
MAX_RELAYS = 32


@dataclass(slots=True)
class DeviceRouting:
    """Routing state of one device."""

    #: ``{"relays", "at", "first_seen", "records", "cleaned"}`` of the last route record.
    route: dict[str, Any] | None = None
    #: ``{"parent", "at", "method"}`` of the last join message.
    join: dict[str, Any] | None = None
    #: ``{"value", "at", "hops", "estimated"}`` of the last frame with a last hop.
    last_hop: dict[str, Any] | None = None
    #: Parent changes, oldest first: ``{"parent", "source", "from", "last"}``.
    parents: list[dict[str, Any]] = field(default_factory=list)
    #: Route changes, oldest first: ``{"at", "from", "to"}`` (relay lists).
    changes: list[dict[str, Any]] = field(default_factory=list)

    def route_stale(self) -> bool:
        """A later frame came over another last relay than the route's."""
        route, last = self.route, self.last_hop
        if route is None or last is None or int(last["at"]) <= int(route["at"]):
            return False
        relays = route["relays"]
        return bool(last["value"] != (relays[-1] if relays else SELF))

    def parent_claims(self, hops_measured: bool = False) -> list[Claim]:
        """Parent statements of route record, join and last hop.

        An estimated hop count names the parent only when ``hops_measured``: route
        records confirmed the assumed radius (basis "route").
        """
        claims: list[Claim] = []
        if self.route is not None:
            relays = self.route["relays"]
            value = str(relays[0]) if relays else COORDINATOR
            claims.append(Claim(Rank.ROUTE_RECORD, value, int(self.route["at"])))
        if self.join is not None:
            claims.append(Claim(Rank.JOIN, str(self.join["parent"]), int(self.join["at"])))
        last = self.last_hop
        if last is not None:
            estimated = bool(last.get("estimated"))
            if last["value"] == SELF:
                claims.append(Claim(Rank.LAST_HOP, COORDINATOR, int(last["at"])))
            elif last.get("hops") == 2 and (not estimated or hops_measured):
                claims.append(
                    Claim(Rank.LAST_HOP, str(last["value"]), int(last["at"]), estimated=estimated)
                )
        return claims

    def to_dict(self) -> dict[str, Any]:
        return {
            "route": self.route,
            "join": self.join,
            "last_hop": self.last_hop,
            "parents": self.parents,
            "changes": self.changes,
        }

    @classmethod
    def from_dict(cls, data: Any) -> DeviceRouting:
        if not isinstance(data, dict):
            raise ValueError("device entry must be an object")
        out = cls()
        # Every entry is checked with all keys the service reads; an invalid entry is
        # dropped (or the device is), never loaded half.
        route, join, last = data.get("route"), data.get("join"), data.get("last_hop")
        if route is not None and not (
            _ints(route, "at", "first_seen") and _relays(route.get("relays"))
        ):
            raise ValueError("invalid route")
        if join is not None and not (_ints(join, "at") and isinstance(join.get("parent"), str)):
            raise ValueError("invalid join")
        if last is not None and not (_ints(last, "at") and isinstance(last.get("value"), str)):
            raise ValueError("invalid last_hop")
        out.route, out.join, out.last_hop = route, join, last
        out.parents = [
            p
            for p in _list(data.get("parents"))
            if _ints(p, "from", "last")
            and isinstance(p.get("parent"), str)
            and isinstance(p.get("source"), str)
        ][-MAX_PARENTS:]
        out.changes = [
            c
            for c in _list(data.get("changes"))
            if _ints(c, "at") and _relays(c.get("from")) and _relays(c.get("to"))
        ][-MAX_CHANGES:]
        return out


def _ints(value: Any, *keys: str) -> bool:
    return isinstance(value, dict) and all(
        isinstance(value.get(k), int) and not isinstance(value.get(k), bool) for k in keys
    )


def _relays(value: Any) -> bool:
    return (
        isinstance(value, list)
        and len(value) <= MAX_RELAYS
        and all(isinstance(r, str) for r in value)
    )


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _empty_counters() -> dict[str, int]:
    return {
        "route_records": 0,
        "route_records_cleaned": 0,
        "coordinator_removed": 0,
        "duplicates_removed": 0,
        "devices_not_kept": 0,
    }


class RoutingState:
    """In-memory routing state of every instance, optionally kept in a JSON file."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path
        self.load_error: str | None = None
        self.devices: dict[tuple[str, str], DeviceRouting] = {}
        #: Cleaning counters per instance.
        self.counters: dict[str, dict[str, int]] = {}
        #: Base topic the state of an instance belongs to (a new one starts empty, see
        #: ``Core.add_instance``).
        self.base_topics: dict[str, str] = {}
        #: Anything changed since the last write.
        self.dirty = False
        #: A change a restart must not miss: a new route, join parent or parent, the
        #: first last hop of a device or a new one of an end device. The last hop of a
        #: router alternates in busy networks and comes again with its next frame.
        self.significant = False
        self._lock = asyncio.Lock()

    # -- feeding --------------------------------------------------------------------

    def _device(self, instance_id: str, ieee: str) -> DeviceRouting | None:
        key = (instance_id, ieee)
        found = self.devices.get(key)
        if found is None:
            if len(self.devices) >= MAX_DEVICES:
                self._counters(instance_id)["devices_not_kept"] += 1
                return None
            found = self.devices[key] = DeviceRouting()
        return found

    def _counters(self, instance_id: str) -> dict[str, int]:
        return self.counters.setdefault(instance_id, _empty_counters())

    def feed(
        self,
        observations: Iterable[Observation],
        coordinator_of: Callable[[str], str | None],
        is_end_device: Callable[[str, str], bool],
    ) -> None:
        """Update from stored observations (in ingest order)."""
        for obs in observations:
            kind = obs.kind
            if kind not in (
                ObservationKind.ROUTE_RECORD,
                ObservationKind.JOIN_PARENT,
                ObservationKind.LAST_HOP,
                ObservationKind.HOP_COUNT,
            ):
                continue
            instance_id, ieee = obs.device.instance_id, obs.device.ieee
            device = self._device(instance_id, ieee)
            if device is None:
                continue
            end_device = is_end_device(instance_id, ieee)
            if kind is ObservationKind.ROUTE_RECORD:
                self._route(device, instance_id, obs, coordinator_of(instance_id), end_device)
            elif kind is ObservationKind.JOIN_PARENT and isinstance(obs.value, str):
                if device.join is None or obs.at >= device.join["at"]:
                    if device.join is None or device.join["parent"] != obs.value:
                        self.significant = True
                    device.join = {"parent": obs.value, "at": obs.at, "method": obs.method}
                    self._parent(device, obs.value, "join", obs.at)
                    self.dirty = True
            elif kind is ObservationKind.LAST_HOP and isinstance(obs.value, str):
                if device.last_hop is None or obs.at >= device.last_hop["at"]:
                    # For an end device a new last hop may name a new parent, and a
                    # sleeping one may not send again for long.
                    if device.last_hop is None or (
                        end_device and device.last_hop["value"] != obs.value
                    ):
                        self.significant = True
                    device.last_hop = {
                        "value": obs.value,
                        "at": obs.at,
                        "hops": None,
                        "estimated": None,
                    }
                    if obs.value == SELF:
                        device.last_hop.update(hops=1, estimated=False)
                        if end_device:
                            self._parent(device, COORDINATOR, "last_hop", obs.at)
                    self.dirty = True
            elif kind is ObservationKind.HOP_COUNT and isinstance(obs.value, int | float):
                last = device.last_hop
                if last is not None and last["at"] == obs.at and last["value"] != SELF:
                    last["hops"] = int(obs.value)
                    last["estimated"] = obs.provenance is Provenance.ESTIMATED
                    # The last hop is the parent only when it is the only relay.
                    # Estimated hops (assumed initial radius) never name a parent.
                    if end_device and int(obs.value) == 2 and not last["estimated"]:
                        self._parent(device, last["value"], "last_hop", obs.at)

    def table_parents(self, instance_id: str, parents: Iterable[tuple[str, Claim]]) -> None:
        """Parents of end devices from tables the backend read by itself (ZHA)."""
        for ieee, claim in parents:
            device = self._device(instance_id, ieee)
            if device is None:
                continue
            known = device.parents[-1] if device.parents else None
            if known is None or known["parent"] != claim.value or known["last"] < claim.at:
                self._parent(device, claim.value, "neighbor_table", claim.at)

    def _route(
        self,
        device: DeviceRouting,
        instance_id: str,
        obs: Observation,
        coordinator: str | None,
        end_device: bool,
    ) -> None:
        chain = parse_chain(obs.value, coordinator)
        if chain is None:
            return
        counters = self._counters(instance_id)
        counters["route_records"] += 1
        if chain.cleaned:
            counters["route_records_cleaned"] += 1
            counters["coordinator_removed"] += chain.removed_coordinator
            counters["duplicates_removed"] += chain.removed_duplicates
        relays = list(chain.relays[:MAX_RELAYS])
        route = device.route
        if route is not None and obs.at < route["at"]:
            return  # a late record never replaces a newer one
        if route is None or route["relays"] != relays:
            self.significant = True
            if route is not None:
                device.changes.append({"at": obs.at, "from": route["relays"], "to": relays})
                del device.changes[:-MAX_CHANGES]
            device.route = {
                "relays": relays,
                "at": obs.at,
                "first_seen": obs.at,
                "records": 1,
                "complete": obs.quality.value == "good",
            }
        else:
            route["at"] = obs.at
            route["records"] = int(route.get("records") or 0) + 1
        if end_device:
            # Index 0 is the parent of an end device; no relay: the coordinator.
            self._parent(device, relays[0] if relays else COORDINATOR, "route_record", obs.at)
        self.dirty = True

    def _parent(self, device: DeviceRouting, parent: str, source: str, at: int) -> None:
        parents = device.parents
        if parents and parents[-1]["parent"] == parent:
            last = parents[-1]
            last["last"] = max(int(last["last"]), at)
            sources = set(last.get("sources") or [last["source"]])
            if source not in sources:
                self.significant = True
            sources.add(source)
            last["sources"] = sorted(sources)
        elif parents and at < int(parents[-1]["last"]):
            return  # older than what is known: no change in the history
        else:
            parents.append(
                {"parent": parent, "source": source, "sources": [source], "from": at, "last": at}
            )
            del parents[:-MAX_PARENTS]
            self.significant = True
        self.dirty = True

    def get(self, instance_id: str, ieee: str) -> DeviceRouting | None:
        return self.devices.get((instance_id, ieee))

    def count_instance(self, instance_id: str) -> int:
        """Entries of an instance: its devices and its counters."""
        return sum(k[0] == instance_id for k in self.devices) + (instance_id in self.counters)

    def remove_instance(self, instance_id: str) -> int:
        """Drop the state of a deleted instance (on request); returns the entries dropped.

        Stopping an instance (also reloading its HA entry) keeps its state.
        """
        removed = self.count_instance(instance_id)
        for key in [k for k in self.devices if k[0] == instance_id]:
            del self.devices[key]
        self.counters.pop(instance_id, None)
        if self.base_topics.pop(instance_id, None) is not None:
            self.dirty = True
        if removed:
            self.dirty = self.significant = True
        return removed

    # -- file -----------------------------------------------------------------------

    def to_dict(self) -> dict[str, Any]:
        instances: dict[str, Any] = {}
        for (instance_id, ieee), device in sorted(self.devices.items()):
            instances.setdefault(instance_id, {"devices": {}})["devices"][ieee] = device.to_dict()
        for instance_id, counters in self.counters.items():
            instances.setdefault(instance_id, {"devices": {}})["counters"] = dict(counters)
        for instance_id, topic in self.base_topics.items():
            instances.setdefault(instance_id, {"devices": {}})["base_topic"] = topic
        return {"version": STATE_VERSION, "instances": instances}

    def load_dict(self, data: Any) -> None:
        if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
            raise ValueError("unknown version")
        devices: dict[tuple[str, str], DeviceRouting] = {}
        counters: dict[str, dict[str, int]] = {}
        topics: dict[str, str] = {}
        instances = data.get("instances")
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        for instance_id, entry in instances.items():
            if not isinstance(entry, dict):
                raise ValueError("instance entry must be an object")
            stored_devices = entry.get("devices") or {}
            if not isinstance(stored_devices, dict):
                raise ValueError("devices must be an object")
            for ieee, item in stored_devices.items():
                if len(devices) >= MAX_DEVICES:
                    break
                try:
                    devices[(str(instance_id), str(ieee))] = DeviceRouting.from_dict(item)
                except ValueError as err:
                    _LOGGER.warning("routing state of %s ignored: %s", ieee, err)
            if isinstance(entry.get("base_topic"), str):
                topics[str(instance_id)] = entry["base_topic"]
            stored = entry.get("counters")
            if isinstance(stored, dict):
                base = _empty_counters()
                for key in base:
                    value = stored.get(key)
                    if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
                        base[key] = value
                counters[str(instance_id)] = base
        self.devices, self.counters, self.base_topics = devices, counters, topics

    async def load(self) -> None:
        error = await load_json(self.path, MAX_STATE_BYTES, self.load_dict, "routing state")
        self.load_error = error or self.load_error

    async def save(self) -> None:
        if self.path is None or not self.dirty:
            return
        async with self._lock:
            significant = self.significant
            self.dirty = self.significant = False
            text = json.dumps(self.to_dict(), separators=(",", ":"))
            try:
                # Replaced atomically but not synced: in a busy network a route changes
                # every minute, and syncing the file each time wrote more than the
                # database did (btrfs; ext4 less). ext4 (default auto_da_alloc) and
                # btrfs keep the previous or the new file after a power cut; elsewhere
                # it may be empty and is then set aside as broken (state lost).
                await asyncio.to_thread(write_atomic, self.path, text, sync=False)
            except OSError as err:
                self.dirty = True
                self.significant = self.significant or significant
                _LOGGER.warning("routing state %s not written: %s", self.path, err)
