"""Network map service and the ``network_map/*`` commands (docs/API.md "Network map").

* ``network_map/get`` reads the map: inventory, paths of the routing analysis and
  the newest tables.
  It never sends anything.
* ``network_map/scan`` starts the map scan as a task (``network_map``,
  ``active``, ``write``). With a query channel (the collector reporting
  ``table_requests``, or one registered) the scan is streamed router by router;
  without one AZD asks Zigbee2MQTT for its own map.
* ``network_map/layout/move`` and ``network_map/layout/reset`` change the kept layout;
  ``network_map/unsupported/reset`` forgets routers that do not answer
  ``Mgmt_Rtg``.

A map that someone else asks Zigbee2MQTT for (its frontend) is read along passively
and shown like a scan of the source ``z2m_observed``.
"""

from __future__ import annotations

import asyncio
import logging
import math
from collections.abc import Iterable, Mapping
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiEvent,
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    Impact,
    command,
)
from ..backend import Feature
from ..bridge_requests import BridgeClosedError, BridgeTimeoutError
from ..inventory import NetworkInventory
from ..model import ModelError, normalize_ieee
from ..operations import (
    PRIORITY_MANUAL,
    PRIORITY_URGENT,
    TYPE_NETWORK_MAP,
    TaskContext,
    TaskPlan,
    TaskRefused,
    TaskState,
)
from ..params import bool_param, ieee_param, instance_param
from ..ports import SafetyError, TransportKind
from ..profiles.model import instance_layers
from ..routing.precedence import ROLES, Claim, active_routes
from ..statefile import state_path
from .collector import TABLE_CAPABILITY, CollectorTables
from .layout import LayoutNode, depths, place
from .scan import (
    ChannelError,
    ScanOptions,
    StreamedScan,
    TableChannel,
    Target,
    adapter_timeout_s,
    order_targets,
    scan_bound_s,
    z2m_timeout_s,
)
from .state import STATE_FILE, MapState
from .tables import (
    SOURCE_SCAN,
    SOURCE_Z2M_OBSERVED,
    SOURCE_Z2M_REQUEST,
    STATUS_OK,
    ParsedMap,
    Table,
    empty_audit,
    last_seen_ms,
    parse_z2m_map,
    table_change,
)
from .view import DEFAULT_TOP, MAX_TOP, MapInput, build, neighbor_parent_claims, sole_parents

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Pushed when tables, the scan or the layout change.
EVENT_CHANGED = "network_map_changed"
#: Observed Zigbee2MQTT maps are parsed at most this often per instance (ms).
OBSERVE_INTERVAL_MS = 5_000
#: Largest observed map parsed (bytes).
MAX_MAP_BYTES = 16 * 1024 * 1024
#: The state is written at most this often while scans run (and on shutdown).
SAVE_DELAY_S = 5.0
#: Most positions of one ``network_map/layout/settle`` call.
MAX_SETTLE = 5_000
#: Longest wait for the radio behind other tasks, added to the scan bound (s).
RADIO_WAIT_S = 1800.0
#: Least time between two scans of the same single router (s), from the end of the last.
ROUTER_MIN_INTERVAL_S = 30.0
MODE_STREAMED = "streamed"
MODE_NOT_STREAMED = "not_streamed"


class NetworkMapService:
    """Map state of every instance and the map scan."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.state = MapState(None)
        self._channels: dict[str, TableChannel] = {}
        #: Table queries over the collector's query channel (``table_requests``).
        self.collector = CollectorTables(
            core.management._publish,
            lambda instance_id: self.core.bridge_mirror(instance_id).base_topic,
            self._addresses,
        )
        self._running: dict[str, dict[str, Any]] = {}
        self._observed_at: dict[str, int] = {}
        #: End of the last single-router scan per (instance, router), epoch ms.
        self._router_scanned: dict[tuple[str, str], int] = {}
        self._tasks: set[asyncio.Task[Any]] = set()
        self._save_task: asyncio.Task[None] | None = None
        self._loaded = False
        #: Tests shrink all waits of a scan (pauses, Zigbee2MQTT timeout).
        self.time_scale = 1.0

    # -- lifecycle ------------------------------------------------------------------

    async def load(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        if (path := state_path(self.core.services.storage, STATE_FILE)) is not None:
            self.state = MapState(path)
        await self.state.load()

    async def close(self) -> None:
        for task in list(self._tasks):
            task.cancel()
        for task in list(self._tasks):
            await asyncio.gather(task, return_exceptions=True)
        if self._save_task is not None:
            self._save_task.cancel()
            await asyncio.gather(self._save_task, return_exceptions=True)
            self._save_task = None
        await self.state.save()

    def forget(self, instance_id: str) -> None:
        """Instance stopped (also on every reload of its HA entry): its connection state
        goes, the kept map stays (deleted only on request, :meth:`remove_instance`)."""
        self._channels.pop(instance_id, None)
        self.collector.forget(instance_id)
        self._observed_at.pop(instance_id, None)

    def count_instance(self, instance_id: str) -> int:
        return int(instance_id in self.state.instances)

    def instance_ids(self) -> set[str]:
        return set(self.state.instances)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the kept map of a deleted instance and write the file."""
        self.forget(instance_id)
        for key in [k for k in self._router_scanned if k[0] == instance_id]:
            del self._router_scanned[key]
        removed = self.state.remove_instance(instance_id)
        await self.state.save()
        return removed

    def register_channel(self, instance_id: str, channel: TableChannel | None) -> None:
        """Query channel of an instance (tests, other sources); ``None`` removes it.

        Without one, the collector's table queries serve as channel while the running
        collector reports ``table_requests`` (:meth:`channel`).
        """
        if channel is None:
            self._channels.pop(instance_id, None)
        else:
            self._channels[instance_id] = channel

    def channel(self, instance_id: str) -> TableChannel | None:
        """The query channel a scan of this instance uses now, or ``None`` (not streamed).

        Checked at every map read and scan start, so a collector that stops reporting
        ``table_requests`` (an older one, none, no batch for a while) is never used.
        """
        channel = self._channels.get(instance_id)
        if channel is not None:
            return channel
        if self.core.active_tests.channel_ready(instance_id, TABLE_CAPABILITY):
            return self.collector.channel(instance_id)
        return None

    def on_response(self, instance_id: str, message: Any) -> None:
        """An answer on the collector's query channel (``bridge/azd/response``)."""
        self.collector.on_response(instance_id, message)

    def _addresses(self, instance_id: str) -> dict[int, str]:
        """Network address to IEEE of the inventory."""
        return {
            nwk: ieee
            for ieee, record in self._mirror(instance_id).devices.items()
            if isinstance(nwk := record.get("nwk"), int)
        }

    def _save_soon(self) -> None:
        self.state.dirty = True
        if self.state.path is None or self._save_task is not None:
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        async def later() -> None:
            try:
                await asyncio.sleep(SAVE_DELAY_S)
            finally:
                self._save_task = None
            await self.state.save()

        self._save_task = loop.create_task(later())

    def _push(self, instance_id: str, reason: str) -> None:
        self.core.push_update(
            ApiEvent(
                EVENT_CHANGED,
                {
                    "instance_id": instance_id,
                    "reason": reason,
                    "at": self.core.services.clock.now_ms(),
                },
            )
        )

    def _spawn(self, coro: Any) -> None:
        try:
            task = asyncio.get_running_loop().create_task(coro)
        except RuntimeError:
            coro.close()
            return
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    # -- tables ---------------------------------------------------------------------

    def tables(self, instance_id: str) -> dict[str, Table]:
        return self.state.of(instance_id).tables

    def parent_claims(self, instance_id: str, ieee: str) -> list[Claim]:
        """Child entries naming the parent of ``ieee`` (for the routing view)."""
        coordinator = self._coordinator(instance_id)
        return neighbor_parent_claims(self.tables(instance_id), coordinator).get(ieee, [])

    def sole_parents(self, instance_id: str) -> dict[str, Claim]:
        """Parent per device where exactly one current table names it as child."""
        return sole_parents(self.tables(instance_id), self._coordinator(instance_id))

    def table_changes(
        self, instance_id: str, owner: str, start: int, end: int
    ) -> list[dict[str, Any]]:
        """Kept changes of the tables of a router in ``[start, end)``, oldest first."""
        kept = self.state.of(instance_id).changes.get(owner, [])
        return [c for c in kept if start <= int(c["at"]) < end]

    def route_claims(self, instance_id: str, destination: str) -> list[Claim]:
        """Next hop towards ``destination`` from the coordinator's routing table.

        Only ``ACTIVE`` entries, with the query time of the table; used by the routing
        view as the lowest-ranked source of the last section (presumed reverse path).
        """
        coordinator = self._coordinator(instance_id)
        table = self.tables(instance_id).get(coordinator) if coordinator else None
        if table is None or table.routes_status != STATUS_OK or table.routes_at is None:
            return []
        if not table.routes_exact:
            return []  # Without a time it cannot be weighed against dated statements.
        rows = [
            {
                "destination": r.get("destination_ieee"),
                "status": r.get("status"),
                "next_hop": r.get("next_hop_ieee"),
            }
            for r in table.routes
        ]
        found = active_routes({"owner": coordinator, "at": table.routes_at, "routes": rows})
        claim = found.get(destination)
        return [claim] if claim is not None else []

    def link(self, instance_id: str, a: str, b: str) -> dict[str, Any] | None:
        """LQI between two nodes from the newest neighbour tables, with age."""
        tables = self.tables(instance_id)
        now = self.core.services.clock.now_ms()
        found = []
        for owner, other in ((a, b), (b, a)):
            table = tables.get(owner)
            entry = (
                table.neighbor(other) if table is not None and table.status == STATUS_OK else None
            )
            if entry is not None:
                found.append((owner, entry["lqi"], table.at))  # type: ignore[union-attr]
        if not found:
            return None
        values = [v for _o, v, _at in found if v is not None]
        newest = max(at for _o, _v, at in found)
        return {
            "lqi": min(values) if values else None,
            "measured": bool(values),
            "by": {owner: value for owner, value, _at in found},
            "by_at": {owner: at for owner, _value, at in found},
            "observed_at": newest,
            "age_ms": now - newest,
            "source": "neighbor_table",
            "provenance": "measured",
        }

    def _apply(
        self, instance_id: str, tables: Mapping[str, Table], audit: Mapping[str, int] | None
    ) -> None:
        inst = self.state.of(instance_id)
        provisional = not inst.answered()
        for owner, table in tables.items():
            before = inst.tables.get(owner)
            if table.status != STATUS_OK and before is not None and before.status == STATUS_OK:
                # A failed or skipped query keeps the previous table with its time
                # ("Stand des vorigen Scans"); `reason` names the last failure and
                # the view shows it as `last_query` (dead routers marked failed).
                kept = Table.from_dict(before.to_dict())
                kept.reason = table.reason or table.status
                inst.tables[owner] = kept
                continue
            if table.routes_status != STATUS_OK and before is not None and before.routes:
                table.routes = before.routes  # keep the older routing table with its time
                table.routes_at = before.routes_at
                table.routes_exact = before.routes_exact
            inst.tables[owner] = table
        if audit is not None:
            inst.audit = dict(audit)
        if provisional and inst.answered():
            # First answered table: the provisional layout (paths only) is placed anew
            # from the real neighbours; nodes placed by hand stay.
            inst.keep_positions(lambda v: bool(v[2]))
        self._save_soon()

    def take_tables(
        self, instance_id: str, tables: Mapping[str, Table], devices: set[str] | None
    ) -> None:
        """Tables the backend read by itself (ZHA). With ``devices`` the kept tables of
        routers that are gone are dropped. What changed since the last tables is kept
        for the device history."""
        inst = self.state.of(instance_id)
        gone = [] if devices is None else [i for i in inst.tables if i not in devices]
        for owner in gone:
            del inst.tables[owner]
            inst.changes.pop(owner, None)
        if not tables and not gone:
            return
        for owner, table in tables.items():
            before = inst.tables.get(owner)
            change = table_change(before, table) if before is not None else None
            if change is not None:
                inst.add_change(owner, change)
        self._apply(instance_id, tables, None)
        self.core.routing.on_table_parents(instance_id, self.sole_parents(instance_id))
        self._push(instance_id, "table")

    # -- observed maps ----------------------------------------------------------

    def on_z2m_map(self, instance_id: str, data: Mapping[str, Any], size: int) -> None:
        """A ``bridge/response/networkmap`` AZD did not ask for: read it along.

        ``data`` is the decoded answer of ``size`` bytes (decoded once by the caller).
        """
        if size > MAX_MAP_BYTES:
            return
        now = self.core.services.clock.now_ms()
        last = self._observed_at.get(instance_id)
        if last is not None and now - last < OBSERVE_INTERVAL_MS:
            return
        self._observed_at[instance_id] = now
        self._spawn(self._observe(instance_id, data, now))

    async def _observe(self, instance_id: str, data: Mapping[str, Any], at: int) -> None:
        try:
            parsed = await asyncio.to_thread(_parse_answer, data, at, SOURCE_Z2M_OBSERVED)
        except Exception:
            _LOGGER.exception("network map of %s not read", instance_id)
            return
        if parsed is None or self.core.config.instance(instance_id) is None:
            return
        self._apply(instance_id, parsed.tables, parsed.audit)
        self.state.of(instance_id).scan = {
            "source": SOURCE_Z2M_OBSERVED,
            "mode": MODE_NOT_STREAMED,
            "routes": parsed.routes_asked,
            "task_id": None,
            "started_at": None,
            "finished_at": at,
            "state": "succeeded",
            "routers": len(parsed.tables),
            "answered": sum(t.status == STATUS_OK for t in parsed.tables.values()),
        }
        self._push(instance_id, "observed")

    # -- inputs ---------------------------------------------------------------------

    def _mirror(self, instance_id: str) -> NetworkInventory:
        return self.core.inventory(instance_id)

    def _coordinator(self, instance_id: str) -> str | None:
        mirror = self._mirror(instance_id)
        info = mirror.info or {}
        coordinator = info.get("coordinator") or {}
        ieee = coordinator.get("ieee")
        if isinstance(ieee, str):
            try:
                return normalize_ieee(ieee)
            except ModelError:
                pass
        return next((i for i, d in mirror.devices.items() if d.get("type") == "Coordinator"), None)

    def _min_lqi(self, instance_id: str, layers: Mapping[str, Any]) -> Any:
        engine = getattr(self.core, "diagnosis", None)

        def lookup(ieee: str) -> int | None:
            if engine is None:
                return None
            try:
                _info, values, _custom = engine._profile(instance_id, ieee, layers)
            except Exception:  # profiles are optional for the map
                return None
            value = values.get("min_lqi")
            return int(value) if isinstance(value, int | float) else None

        return lookup

    def _availability(self, instance_id: str) -> Any:
        mirror = self._mirror(instance_id)

        def lookup(ieee: str) -> str | None:
            found = mirror.availability(ieee)
            return found[0] if found else None

        return lookup

    def _last_seen(self, instance_id: str) -> Any:
        mirror = self._mirror(instance_id)

        def lookup(ieee: str) -> int | None:
            return last_seen_ms(mirror.state_of(ieee)["values"].get("last_seen"))

        return lookup

    def _area(self, instance_id: str) -> Any:
        def lookup(ieee: str) -> str | None:
            try:
                area = self.core._extras(instance_id, ieee).area
            except Exception:
                return None
            return area if isinstance(area, str) else None

        return lookup

    # -- network_map/get ---------------------------------------------------------------

    def snapshot(self, instance_id: str, top: int | None = DEFAULT_TOP) -> dict[str, Any]:
        """The whole map of one instance (also used by the Lovelace card)."""
        core = self.core
        now = core.services.clock.now_ms()
        mirror = self._mirror(instance_id)
        inst = self.state.of(instance_id)
        coordinator = self._coordinator(instance_id)
        running = self._running.get(instance_id)
        layers = instance_layers(core.config.diagnostics, instance_id)
        routing = getattr(core, "routing", None)
        scan = inst.scan or {}
        data = MapInput(
            instance_id=instance_id,
            now=now,
            devices=mirror.devices,
            coordinator=coordinator,
            tables=inst.tables,
            routing=(lambda ieee: routing.state.get(instance_id, ieee))
            if routing is not None
            else (lambda ieee: None),
            availability=self._availability(instance_id),
            last_seen=self._last_seen(instance_id),
            area=self._area(instance_id),
            min_lqi=self._min_lqi(instance_id, layers),
            positions=inst.positions,
            settled=inst.settled,
            offline_zone={},
            refreshed=set(running["refreshed"]) if running else None,
            top=top,
            last_scan_at=scan.get("finished_at")
            or (min((t.at for t in inst.tables.values()), default=None)),
            rtg_unsupported=inst.rtg_unsupported,
        )
        out = build(data)
        self._place_missing(instance_id, out)
        min_interval = core.config.operations.map_scan_min_interval_s
        last_azd = scan.get("finished_at") if scan.get("source") != SOURCE_Z2M_OBSERVED else None
        next_at = None
        if last_azd is not None and not running:
            next_at = _lock_until(scan, min_interval)
            if next_at is not None and next_at <= now:
                next_at = None
        channel = self.channel(instance_id) is not None
        return {
            "instance_id": instance_id,
            "generated_at": now,
            "coordinator": coordinator,
            "layout_version": inst.layout_version,
            "nodes": out["nodes"],
            "edges": out["edges"],
            "edge_counts": out["edge_counts"],
            "top_neighbors": top,
            "scan": self._scan_info(instance_id),
            "next_scan_at": next_at,
            "min_interval_s": min_interval,
            "channel": {
                "streamed": channel,
                "reason": None if channel else "no_query_channel",
            },
            "scan_estimate": self._scan_estimate(instance_id, channel),
            "tables": {
                "count": len(inst.tables),
                "newest_at": max((t.at for t in inst.tables.values()), default=None),
                "oldest_at": min((t.at for t in inst.tables.values()), default=None),
            },
            "audit": dict(inst.audit),
            "rtg_unsupported": len(inst.rtg_unsupported),
            "last_seen_unit": "ms",
            "provenance": {"paths": "coordinator", "tables": "measured", "layout": "computed"},
        }

    def _scan_wait_s(self, instance_id: str, targets: int, routes: bool, streamed: bool) -> float:
        """How long a scan of ``targets`` waits at most (without waiting for the radio)."""
        if streamed:
            return scan_bound_s(targets, routes)
        info = self._mirror(instance_id).info or {}
        timeout_s = adapter_timeout_s(str((info.get("coordinator") or {}).get("type") or ""))
        return z2m_timeout_s(targets, routes, timeout_s)

    def _scan_estimate(self, instance_id: str, streamed: bool) -> dict[str, Any]:
        """Devices a scan would ask (routers and coordinator, the ``total`` of its progress)
        and the most it waits, without and with routes: the same bound the scan uses."""
        targets = self._targets(instance_id)
        return {
            "routers": len(targets),
            "max_s": round(self._scan_wait_s(instance_id, len(targets), False, streamed)),
            "max_routes_s": round(self._scan_wait_s(instance_id, len(targets), True, streamed)),
        }

    def _scan_info(self, instance_id: str) -> dict[str, Any] | None:
        running = self._running.get(instance_id)
        if running is not None:
            info = {k: v for k, v in running.items() if k != "refreshed"}
            info["running"] = True
            return info
        scan = self.state.of(instance_id).scan
        return None if scan is None else {**scan, "running": False}

    def _place_missing(self, instance_id: str, out: dict[str, Any]) -> None:
        inst = self.state.of(instance_id)
        missing = [n for n in out["nodes"] if n["ieee"] not in inst.positions]
        if not missing:
            return
        coordinator = self._coordinator(instance_id)
        routers = {n["ieee"] for n in out["nodes"] if n["role"] == "router"}
        links = [(e["a"], e["b"]) for e in out["edges"] if e["kind"] in ("observed", "possible")]
        depth = depths(coordinator, links, routers)
        best = _best_uplinks(out["edges"], depth, routers, coordinator)
        items = [
            LayoutNode(
                node["ieee"],
                node["role"],
                depth.get(node["ieee"]),
                _anchor(node, best),
                node["availability"] == "offline",
            )
            for node in out["nodes"]
        ]
        known = {k: (float(v[0]), float(v[1])) for k, v in inst.positions.items()}
        fresh, zone = place(items, known)
        for ieee, (x, y) in fresh.items():
            inst.positions[ieee] = [x, y, False]
            inst.settled.discard(ieee)
        for node in out["nodes"]:
            if node["ieee"] in fresh:
                node["x"], node["y"] = fresh[node["ieee"]]
            elif node["ieee"] in zone:
                node["x"], node["y"] = zone[node["ieee"]]
                node["zone"] = "offline"
        if fresh:
            self._save_soon()

    async def get(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        top = _top(params)
        return self.snapshot(instance_id, top)

    # -- layout -----------------------------------------------------------------------

    async def layout_move(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ieee = ieee_param(params)
        if ieee not in self._mirror(instance_id).devices:
            raise ApiNotFoundError(f"device {ieee} is not in the Zigbee2MQTT inventory")
        x, y = _coord(params, "x"), _coord(params, "y")
        pinned = bool_param(params, "pinned", default=True)
        inst = self.state.of(instance_id)
        inst.positions[ieee] = [round(x, 1), round(y, 1), pinned]
        inst.settled.add(ieee)  # placed by hand: never a start value to settle from
        inst.layout_version += 1
        self._save_soon()
        self._push(instance_id, "layout")
        return {"ieee": ieee, "x": round(x, 1), "y": round(y, 1), "pinned": pinned}

    async def layout_settle(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Keep the rest state of the browser's force layout in one call.

        Pinned nodes and devices that are not in the inventory are left out. One call per
        settling (after the first opening, new devices, dragging or "Neu anordnen"), so
        the state file is written once instead of once per node.
        """
        instance_id = instance_param(self.core.config, params)
        raw = params.get("positions")
        if not isinstance(raw, list) or len(raw) > MAX_SETTLE:
            raise ApiInputError(f"positions must be a list of at most {MAX_SETTLE} entries")
        wanted: list[tuple[str, float, float]] = []
        for item in raw:  # all checked before anything changes
            if not isinstance(item, Mapping):
                raise ApiInputError("each position must be an object")
            wanted.append(
                (ieee_param(item), round(_coord(item, "x"), 1), round(_coord(item, "y"), 1))
            )
        seen = params.get("layout_version")
        if seen is not None and (isinstance(seen, bool) or not isinstance(seen, int)):
            raise ApiInputError("layout_version must be a whole number")
        devices = self._mirror(instance_id).devices
        inst = self.state.of(instance_id)
        if seen is not None and seen < inst.reset_version:
            # Computed before a newer "Neu anordnen": that arrangement settles anew.
            return {"stored": 0, "stale": True}
        changed = 0
        for ieee, x, y in wanted:
            if ieee not in devices:
                continue
            before = inst.positions.get(ieee)
            if before is not None and bool(before[2]):
                continue  # pinned nodes stay where the user put them
            if before is None or (before[0], before[1]) != (x, y) or ieee not in inst.settled:
                inst.positions[ieee] = [x, y, False]
                inst.settled.add(ieee)
                changed += 1
        if changed:
            inst.layout_version += 1
            self._save_soon()
            self._push(instance_id, "layout")
        return {"stored": changed, "stale": False}

    async def layout_reset(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """ "Neu anordnen": every position is computed again; pinned nodes stay by default."""
        instance_id = instance_param(self.core.config, params)
        keep_pinned = bool_param(params, "keep_pinned", default=True)
        inst = self.state.of(instance_id)
        before = len(inst.positions)
        inst.keep_positions(lambda v: keep_pinned and bool(v[2]))
        self._save_soon()
        self._push(instance_id, "layout")
        return {"reset": before - len(inst.positions), "kept": len(inst.positions)}

    async def unsupported_reset(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        inst = self.state.of(instance_id)
        count = len(inst.rtg_unsupported)
        inst.rtg_unsupported.clear()
        self._save_soon()
        self._push(instance_id, "unsupported")
        return {"forgotten": count}

    # -- scan ------------------------------------------------------------------

    def _check_live(self, instance_id: str) -> None:
        core = self.core
        if core.mode.value == "replay":
            raise ApiUnavailableError("replay: the map scan is blocked")
        if not core.has_feature(instance_id, Feature.MAP_SCAN):
            raise ApiUnavailableError("AZD does not scan this network; its backend does")
        transport = core.transport_for(instance_id)
        if transport is None:
            raise ApiUnavailableError("the instance has no MQTT connection")
        if transport.kind is TransportKind.REPLAY:
            raise ApiUnavailableError("replay: the map scan is blocked")
        if not transport.state().connected:
            raise ApiUnavailableError("the MQTT connection is down")
        if self._mirror(instance_id).state == "offline":
            raise ApiUnavailableError("Zigbee2MQTT is offline")

    def _targets(self, instance_id: str) -> list[Target]:
        mirror = self._mirror(instance_id)
        coordinator = self._coordinator(instance_id)
        out = []
        for ieee, record in mirror.devices.items():
            role = ROLES.get(str(record.get("type")))
            if role not in ("router", "coordinator") or record.get("disabled"):
                continue
            availability = mirror.availability(ieee)
            out.append(
                Target(
                    ieee,
                    record.get("nwk"),
                    role,
                    offline=availability is not None and availability[0] == "offline",
                )
            )
        return order_targets(out, coordinator)

    async def scan(self, params: Mapping[str, Any]) -> dict[str, Any]:
        core = self.core
        instance_id = instance_param(core.config, params)
        routes = bool_param(params, "routes", default=False)
        skip_offline = bool_param(params, "skip_offline", default=False)
        target_ieee = params.get("ieee")
        targets = self._targets(instance_id)
        if target_ieee is not None:
            targets = self._single_target(instance_id, params, targets)
        self._check_live(instance_id)
        channel = self.channel(instance_id)
        if target_ieee is not None and channel is None:
            raise ApiUnavailableError(
                "asking a single router needs the query channel of the collector"
            )
        now = core.services.clock.now_ms()
        scan = self.state.of(instance_id).scan or {}
        if target_ieee is None:
            _check_interval(scan, now, core.config.operations.map_scan_min_interval_s)
        else:
            last = self._router_scanned.get((instance_id, targets[0].ieee))
            retry = None if last is None else last + int(ROUTER_MIN_INTERVAL_S * 1000)
            if retry is not None and now < retry:
                raise ApiUnavailableError(
                    "too_soon_router: this router can be asked again in "
                    f"{math.ceil((retry - now) / 1000)} s"
                )
        info = self._mirror(instance_id).info or {}
        timeout_s = adapter_timeout_s(str((info.get("coordinator") or {}).get("type") or ""))
        options = ScanOptions(routes=routes, skip_offline=skip_offline, timeout_s=timeout_s)
        mode = MODE_STREAMED if channel is not None else MODE_NOT_STREAMED
        if mode == MODE_STREAMED:
            bound = scan_bound_s(len(targets), routes)
        else:
            bound = z2m_timeout_s(len(targets), routes, timeout_s) + 60
        key = f"{TYPE_NETWORK_MAP}:{instance_id}" + (f":{target_ieee}" if target_ieee else "")
        target: dict[str, Any] = {"routes": routes, "mode": mode}
        if target_ieee is not None:
            target["ieee"] = targets[0].ieee
        if skip_offline:
            target["skip_offline"] = True
        plan = TaskPlan(
            type=TYPE_NETWORK_MAP,
            instance_id=instance_id,
            impact=Impact.ACTIVE.value,
            target=target,
            run=lambda ctx: self._run(
                ctx, instance_id, targets, options, mode, channel, single=target_ieee is not None
            ),
            key=key,
            # Radio waiting included: a scan may wait behind other tasks.
            max_duration_s=(bound + RADIO_WAIT_S) * self.time_scale,
            # The lock time is checked above (with the remaining time), not twice.
            min_interval_s=0.0,
            # One router the user just asked for goes before a series over many devices.
            priority=PRIORITY_URGENT if target_ieee is not None else PRIORITY_MANUAL,
        )
        running = self._running.get(instance_id)
        if running is not None:
            # One scan per instance at a time, whole map or single router.
            return {
                "started": False,
                "reason": "already_running",
                "task": {"id": running["task_id"]},
                "mode": running["mode"],
            }
        return self._submit(plan, mode)

    def _single_target(
        self, instance_id: str, params: Mapping[str, Any], targets: list[Target]
    ) -> list[Target]:
        """The one router asked for, or an error that says why it cannot be asked."""
        ieee = ieee_param(params)
        record = self._mirror(instance_id).devices.get(ieee)
        if record is None:
            raise ApiNotFoundError(f"device {ieee} is not in the Zigbee2MQTT inventory")
        if record.get("type") == "EndDevice":
            # Answered at once with the reason, never by waiting for a timeout.
            raise ApiInputError(
                "end_device: end devices are not asked for neighbour tables; "
                "their parent's table lists them"
            )
        found = [t for t in targets if t.ieee == ieee]
        if not found:
            raise ApiInputError("the device is disabled or no router")
        return found

    def _submit(self, plan: TaskPlan, mode: str) -> dict[str, Any]:
        try:
            task = self.core.operations.submit(plan)
        except TaskRefused as err:
            refusal = err.refusal
            if refusal.code == "already_running":
                # A second viewer joins the running scan instead of starting another.
                return {
                    "started": False,
                    "reason": "already_running",
                    "task": refusal.task,
                    "mode": mode,
                }
            raise ApiUnavailableError(f"not started: {refusal.code}") from err
        return {"started": True, "task": task.to_dict(), "mode": mode}

    async def _run(
        self,
        ctx: TaskContext,
        instance_id: str,
        targets: list[Target],
        options: ScanOptions,
        mode: str,
        channel: TableChannel | None,
        single: bool = False,
    ) -> None:
        if instance_id in self._running:
            ctx.finish(TaskState.FAILED, reason={"code": "already_running"})
            return
        now = ctx.now_ms()
        running: dict[str, Any] = {
            "task_id": ctx.task.id,
            "source": SOURCE_SCAN if mode == MODE_STREAMED else SOURCE_Z2M_REQUEST,
            "mode": mode,
            "routes": options.routes,
            "skip_offline": options.skip_offline,
            "started_at": now,
            "finished_at": None,
            "state": "waiting",
            "done": 0,
            "total": len(targets),
            "current": None,
            "last_answer": None,
            "refreshed": set(),
        }
        self._running[instance_id] = running
        self._push(instance_id, "scan")
        outcome = "failed"
        report: dict[str, Any] = {}
        try:
            async with ctx.radio():
                running["state"] = "running"
                running["started_at"] = ctx.now_ms()
                self._push(instance_id, "scan")
                if mode == MODE_STREAMED and channel is not None:
                    report = await self._streamed(
                        ctx, instance_id, targets, options, channel, running
                    )
                else:
                    report = await self._z2m(ctx, instance_id, targets, options, running)
            outcome = (ctx.outcome or TaskState.SUCCEEDED).value
        except asyncio.CancelledError:
            outcome = "cancelled" if ctx.cancel_reason() else "interrupted"
            raise
        finally:
            del self._running[instance_id]
            inst = self.state.of(instance_id)
            # Answers so far stay; the summary records how the scan ended. A
            # single router does not replace the summary nor start the lock time.
            summary = {
                "source": running["source"],
                "mode": mode,
                "routes": options.routes,
                "task_id": ctx.task.id,
                "started_at": running["started_at"],
                "finished_at": ctx.now_ms(),
                "state": outcome,
                "routers": len(targets),
                "answered": report.get("answered"),
                "failed": report.get("failed"),
                "reason": (ctx.task.reason or {}).get("code"),
            }
            if outcome in ("cancelled", "interrupted") and running.get("current"):
                # Zigbee2MQTT keeps scanning after a cancel until its own time limit.
                busy_ms = running["current"].get("timeout_ms")
                if running["current"].get("query") == "z2m_networkmap" and busy_ms:
                    summary["busy_until"] = int(running["current"]["since"]) + int(busy_ms)
            if not single:
                inst.scan = summary
            else:
                self._router_scanned[(instance_id, targets[0].ieee)] = ctx.now_ms()
            self._save_soon()
            self._push(instance_id, "scan")

    async def _sleep(self, seconds: float) -> None:
        await asyncio.sleep(seconds * self.time_scale)

    async def _streamed(
        self,
        ctx: TaskContext,
        instance_id: str,
        targets: list[Target],
        options: ScanOptions,
        channel: TableChannel,
        running: dict[str, Any],
    ) -> dict[str, Any]:
        inst = self.state.of(instance_id)

        def on_table(table: Table) -> None:
            self._apply(instance_id, {table.owner: table}, None)
            running["refreshed"].add(table.owner)
            if table.status == STATUS_OK:
                running["last_answer"] = {"ieee": table.owner, "at": table.at}
            self._push(instance_id, "table")

        def on_progress(done: int, total: int, current: dict[str, Any] | None) -> None:
            running["done"], running["total"], running["current"] = done, total, current
            ctx.progress(done, total, mode=MODE_STREAMED)
            if current is not None:
                self._push(instance_id, "query")

        def on_unsupported(ieee: str, at: int) -> None:
            inst.rtg_unsupported[ieee] = at

        scan = StreamedScan(
            channel,
            targets,
            options,
            sleep=self._sleep,
            now_ms=ctx.now_ms,
            on_table=on_table,
            on_progress=on_progress,
            rtg_unsupported=set(inst.rtg_unsupported),
            on_rtg_unsupported=on_unsupported,
            between=ctx.yield_radio,
        )
        report = (await scan.run()).to_dict()
        result = {
            **report,
            "mode": MODE_STREAMED,
            "routes": options.routes,
            "nodes": len(self._mirror(instance_id).devices),
            "links": sum(len(t.neighbors) for t in inst.tables.values() if t.status == STATUS_OK),
        }
        ctx.finish(TaskState.SUCCEEDED, result=result)
        return report

    async def _z2m(
        self,
        ctx: TaskContext,
        instance_id: str,
        targets: list[Target],
        options: ScanOptions,
        running: dict[str, Any],
    ) -> dict[str, Any]:
        total = len(targets)
        ctx.progress(0, total, mode=MODE_NOT_STREAMED)
        timeout = z2m_timeout_s(total, options.routes, options.timeout_s) * self.time_scale
        running["current"] = {
            "ieee": None,
            "query": "z2m_networkmap",
            "page": None,
            "attempt": 1,
            "since": ctx.now_ms(),
            "timeout_ms": int(timeout * 1000),
        }
        self._push(instance_id, "query")
        requester = self.core.management.requester(instance_id)
        try:
            reply = await requester.read(
                "networkmap", {"type": "raw", "routes": options.routes}, timeout
            )
        except BridgeTimeoutError:
            ctx.finish(TaskState.FAILED, reason={"code": "timeout", "status": None})
            return {"failed": total}
        except (BridgeClosedError, SafetyError) as err:
            ctx.finish(TaskState.FAILED, reason={"code": "unavailable", "status": str(err)[:200]})
            return {"failed": total}
        if not reply.ok:
            ctx.finish(
                TaskState.FAILED, reason={"code": "z2m_error", "status": (reply.error or "")[:200]}
            )
            return {"failed": total}
        at = ctx.now_ms()
        parsed = await asyncio.to_thread(parse_z2m_map, reply.data, at, SOURCE_Z2M_REQUEST)
        if parsed is None:
            ctx.finish(TaskState.FAILED, reason={"code": "invalid_answer", "status": None})
            return {"failed": total}
        self._apply(instance_id, parsed.tables, parsed.audit)
        running["refreshed"].update(parsed.tables)
        failed = [t.owner for t in parsed.tables.values() if t.status != STATUS_OK]
        report = {
            "asked": len(parsed.tables),
            "answered": len(parsed.tables) - len(failed),
            "failed": len(failed),
            "failed_routers": failed,
            "routes_answered": sum(t.routes_status == STATUS_OK for t in parsed.tables.values())
            if options.routes
            else 0,
            "routes_failed": sum(t.routes_status == "failed" for t in parsed.tables.values()),
        }
        running["done"] = total
        running["current"] = None
        running["last_answer"] = {"ieee": None, "at": at}
        ctx.progress(total, total, mode=MODE_NOT_STREAMED)
        ctx.finish(
            TaskState.SUCCEEDED,
            result={
                **report,
                "mode": MODE_NOT_STREAMED,
                "routes": options.routes,
                "nodes": len(parsed.nodes),
                "links": parsed.audit["links_used"],
            },
        )
        self._push(instance_id, "table")
        return report


def _lock_until(scan: Mapping[str, Any], min_interval: float) -> int | None:
    """End of the wait after the last whole-map scan, ``None`` without one.

    A cancelled scan only waits while Zigbee2MQTT may still be busy with it; a
    cancelled scan of AZD's own stopped sending at once and needs no wait.
    """
    finished = scan.get("finished_at")
    if scan.get("source") not in (SOURCE_SCAN, SOURCE_Z2M_REQUEST) or finished is None:
        return None
    if scan.get("state") in ("cancelled", "interrupted"):
        busy = scan.get("busy_until")
        return int(busy) if busy is not None else None
    return int(finished) + int(min_interval * 1000) if min_interval > 0 else None


def _check_interval(scan: Mapping[str, Any], now: int, min_interval: float) -> None:
    """A whole-map scan waits the minimum interval after the last one."""
    retry = _lock_until(scan, min_interval)
    if retry is not None and now < retry:
        raise ApiUnavailableError(
            f"too_soon: the next map scan is possible in {math.ceil((retry - now) / 1000)} s"
        )


def _best_uplinks(
    edges: Iterable[Mapping[str, Any]],
    depth: Mapping[str, int],
    routers: set[str],
    coordinator: str | None,
) -> dict[str, tuple[int, str]]:
    """Per router its best link (by LQI) to a router or coordinator closer to the root."""
    best: dict[str, tuple[int, str]] = {}
    for e in edges:
        for me, other in ((e["a"], e["b"]), (e["b"], e["a"])):
            closer = depth.get(other, 0 if other == coordinator else 99) < depth.get(me, 99)
            if me in routers and (other == coordinator or other in routers) and closer:
                score = e["lqi"] if e["lqi"] is not None else -1
                if me not in best or score > best[me][0]:
                    best[me] = (score, other)
    return best


def _anchor(node: Mapping[str, Any], best: Mapping[str, tuple[int, str]]) -> str | None:
    """Node a new position is placed near: uplink, parent or first path relay."""
    if node["role"] == "router":
        return best.get(node["ieee"], (0, None))[1]
    if node["role"] not in ("end_device", "unknown"):
        return None
    parent = node.get("parent") or {}
    anchor = parent.get("value")
    path = node.get("path") or {}
    if anchor is None and len(path.get("nodes") or ()) > 1:
        anchor = path["nodes"][1]
    return anchor


def _parse_answer(data: Mapping[str, Any], at: int, source: str) -> ParsedMap | None:
    if data.get("status") != "ok":
        return None
    body = data.get("data")
    if not isinstance(body, Mapping):
        return None
    return parse_z2m_map(body, at, source)


def _coord(params: Mapping[str, Any], key: str) -> float:
    value = params.get(key)
    if isinstance(value, bool) or not isinstance(value, int | float) or not math.isfinite(value):
        raise ApiInputError(f"{key} must be a number")
    if abs(value) > 100_000:
        raise ApiInputError(f"{key} must be within ±100000")
    return float(value)


def _top(params: Mapping[str, Any]) -> int | None:
    value = params.get("neighbors", DEFAULT_TOP)
    if value == "all":
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_TOP:
        raise ApiInputError(f'neighbors must be 1..{MAX_TOP} or "all"')
    return value


def register_network_map_commands(core: Core) -> NetworkMapService:
    """Register ``network_map/*`` on ``core`` and return the service."""
    service = NetworkMapService(core)
    core.api.register_all(
        command("network_map/get", "read", "Network map from known data.", service.get),
        command(
            "network_map/scan",
            "write",
            "Ask every router for its tables.",
            service.scan,
            Impact.ACTIVE,
        ),
        command(
            "network_map/layout/move", "write", "Keep a node at a position.", service.layout_move
        ),
        command(
            "network_map/layout/settle",
            "write",
            "Keep the rest state of the map's force layout.",
            service.layout_settle,
        ),
        command(
            "network_map/layout/reset", "write", "Arrange the map again.", service.layout_reset
        ),
        command(
            "network_map/unsupported/reset",
            "write",
            "Ask routers without Mgmt_Rtg support again.",
            service.unsupported_reset,
        ),
    )
    return service


__all__ = [
    "EVENT_CHANGED",
    "ChannelError",
    "NetworkMapService",
    "empty_audit",
    "register_network_map_commands",
]
