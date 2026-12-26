"""Routing service: reads the storage and the routing state, serves the API.

``routing/routers`` lists the routers with the devices whose frames reached the
coordinator through them; ``routing/device`` gives one device's path to
the coordinator with parent, hops, last hops and history; ``routing/performance``
(``performance.py``) the response times by last hop.
All are read-only and send nothing (``Impact.NONE``). Neighbour and routing tables
come from the map scan and the routing table query; until then the sections only
they could know are ``unknown``.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable, Mapping
from dataclasses import replace
from functools import partial
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from ..backend import Backend
from ..metrics.commands import _capabilities, _known_devices, _range, _target
from ..metrics.compute import summarize
from ..model import ModelError, ObservationKind, Resolution, StatsQuery
from ..model.observation import Observation
from ..statefile import state_path
from ..storage import StorageError
from .chains import (
    COORDINATOR,
    SELF,
    Chain,
    changes_of,
    hop_witnesses,
    is_unresolved,
    lqi_level,
    max_in_window,
    parse_chain,
    radius_confirmed,
)
from .history import HistoryInput, chain_history
from .performance import performance_command
from .precedence import ROLES, Claim, Rank, Reliability, Resolved, resolve, resolve_parent
from .state import MAX_CHANGES, STATE_FILE, RoutingState
from .usage import DependencyLimits, DeviceHops, device_usage, router_usage

if TYPE_CHECKING:
    from ..diagnosis.settings import EngineSettings
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

HOUR_MS = 3_600_000
#: Raw values are read at most this far back (``stats/query`` limit for raw values).
RAW_MAX_MS = 2 * 24 * HOUR_MS
#: Short path view when routes change very often.
SHORT_VIEW_MS = 2 * HOUR_MS
#: Period name of the short path view; `routing/device` also accepts it as `period`.
SHORT_VIEW_LABEL = "2h"
#: Safety stop for paging through one answer.
MAX_PAGES = 500
#: The routing state is written at most this often after a change a restart must not
#: miss (new route, join parent or parent; ``RoutingState.significant``), and on shutdown.
SAVE_EVERY_MS = 60_000
#: Newer times, counters and last hops of routers only are written at most this often:
#: every batch moves them on, and the whole file each minute for that was a large part
#: of the bytes AZD wrote in a small network. After a crash the file lags behind by at
#: most this much of that progress; it is not filled in from the database.
SAVE_PROGRESS_EVERY_MS = 15 * 60_000
#: Changes listed per device ("Letzte Wechsel").
MAX_LISTED_CHANGES = 50
#: Reason of everything only neighbour or routing tables could tell.
NEEDS_TABLES = "needs_neighbor_or_routing_table"


def limits_of(eng: EngineSettings) -> DependencyLimits:
    """Dependency limits from the engine settings."""
    return DependencyLimits(
        min_share_pct=eng.dependency_min_share_pct,
        min_messages=eng.dependency_min_messages,
        max_age_ms=eng.dependency_max_age_h * HOUR_MS,
        bottleneck_pct=eng.bottleneck_pct,
    )


class RoutingService:
    """Routing state of every instance and the ``routing/*`` commands."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.state = RoutingState(None)
        self._last_save: float | None = None
        self._tasks: set[asyncio.Task[Any]] = set()
        self._loaded = False

    # -- lifecycle ------------------------------------------------------------------

    async def load(self) -> None:
        """Read ``azd-routing.json`` next to the database (memory only without a path)."""
        if self._loaded:
            return
        self._loaded = True
        if (path := state_path(self.core.services.storage, STATE_FILE)) is not None:
            self.state = RoutingState(path)
        await self.state.load()

    async def close(self) -> None:
        for task in list(self._tasks):
            await asyncio.gather(task, return_exceptions=True)
        await self.state.save()

    def count_instance(self, instance_id: str) -> int:
        return self.state.count_instance(instance_id)

    def instance_ids(self) -> set[str]:
        return {k[0] for k in self.state.devices} | set(self.state.counters)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the kept routing state of a deleted instance and write the file."""
        removed = self.state.remove_instance(instance_id)
        await self.state.save()
        return removed

    # -- input ----------------------------------------------------------------------

    def _coordinator(self, instance_id: str) -> str | None:
        info = self.core.inventory(instance_id).info or {}
        coordinator = info.get("coordinator") or {}
        ieee = coordinator.get("ieee")
        return ieee if isinstance(ieee, str) else None

    def _role(self, instance_id: str, ieee: str) -> str | None:
        record = self.core.inventory(instance_id).devices.get(ieee) or {}
        return ROLES.get(str(record.get("type")))

    def on_observations(self, observations: Iterable[Observation]) -> None:
        """Feed stored observations (ingest path) and write the state now and then.

        Never raises: a fault here must not cost the batch its storage.
        """
        try:
            self.state.feed(
                observations,
                self._coordinator,
                lambda instance_id, ieee: self._role(instance_id, ieee) == "end_device",
            )
        except Exception:
            _LOGGER.exception("routing state not updated")
            return
        self._save_now_and_then()

    def on_table_parents(self, instance_id: str, parents: Mapping[str, Claim]) -> None:
        """Parents named by the tables ZHA read; only end devices have one."""
        self.state.table_parents(
            instance_id,
            (
                (ieee, claim)
                for ieee, claim in parents.items()
                if self._role(instance_id, ieee) == "end_device"
            ),
        )
        self._save_now_and_then()

    def _save_now_and_then(self) -> None:
        if self.state.path is None or not self.state.dirty:
            return
        now = self.core.services.clock.monotonic_ms()
        wait = SAVE_EVERY_MS if self.state.significant else SAVE_PROGRESS_EVERY_MS
        if self._last_save is None or now - self._last_save >= wait:
            self._last_save = now
            try:
                task = asyncio.get_running_loop().create_task(self.state.save())
            except RuntimeError:
                return
            self._tasks.add(task)
            task.add_done_callback(self._tasks.discard)

    # -- helpers --------------------------------------------------------------------

    def name_of(self, instance_id: str, label: str | None) -> str | None:
        if label is None or label in (SELF, COORDINATOR) or is_unresolved(label):
            return None
        return self.core.inventory(instance_id).name_of(label)

    def node(self, instance_id: str, label: str, device: str) -> dict[str, Any]:
        if label == COORDINATOR:
            return {
                "id": COORDINATOR,
                "ieee": self._coordinator(instance_id),
                "name": None,
                "kind": "coordinator",
            }
        if is_unresolved(label):
            # An address without known device stays unknown, never a guessed device.
            return {"id": label, "ieee": None, "name": None, "kind": "unresolved"}
        role = self._role(instance_id, label)
        kind = "device" if label == device else ("router" if role == "router" else "relay")
        return {
            "id": label,
            "ieee": label,
            "name": self.name_of(instance_id, label),
            "kind": kind,
            "role": role,
        }

    async def _pages(self, query: StatsQuery) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        """All series of a paged answer and its first page (for range and gaps)."""
        storage = self.core.services.storage
        first = await storage.query_stats(query)
        series = list(first["series"])
        cursor = first.get("next_cursor")
        pages = 1
        while cursor and pages < MAX_PAGES:
            page = await storage.query_stats(replace(query, cursor=cursor))
            series.extend(page["series"])
            cursor = page.get("next_cursor")
            pages += 1
        first = dict(first)
        first["truncated_pages"] = bool(cursor)
        return series, first

    async def _raw(
        self, instance_id: str, ieee: str, kind: ObservationKind, start: int, end: int
    ) -> tuple[list[dict[str, Any]], bool]:
        """Raw points of one series in ``[start, end)`` (at most 2 days) and completeness."""
        raw_start = max(start, end - RAW_MAX_MS + 1)
        if raw_start >= end:
            return [], False
        series, first = await self._pages(
            StatsQuery(instance_id, raw_start, end, ieee=ieee, kind=kind, resolution=Resolution.RAW)
        )
        points = sorted(
            (p for item in series for p in item.get("points") or ()), key=lambda p: int(p["at"])
        )
        retained = [g["to"] for g in first.get("gaps") or () if g.get("reason") == "retention"]
        complete = raw_start == start and not retained and not first.get("truncated_pages")
        return points, complete

    # -- hops ----------------------------------------------------------------

    async def hop_info(self, instance_id: str, ieee: str, start: int, end: int) -> dict[str, Any]:
        """Hop distribution, basis of the estimates and witnesses."""
        hops, complete = await self._raw(instance_id, ieee, ObservationKind.HOP_COUNT, start, end)
        last, _ = await self._raw(instance_id, ieee, ObservationKind.LAST_HOP, start, end)
        routes, _ = await self._raw(instance_id, ieee, ObservationKind.ROUTE_RECORD, start, end)
        return hop_summary(hops, last, routes, self._coordinator(instance_id), complete)

    # -- route changes (engine input) ------------------------------------------------

    async def route_changes(
        self, instance_id: str, ieee: str, start: int, end: int, eng: EngineSettings
    ) -> dict[str, Any]:
        """Route changes in the period: total, most in a sliding hour, flapping."""
        coordinator = self._coordinator(instance_id)
        points, complete = await self._raw(
            instance_id, ieee, ObservationKind.ROUTE_RECORD, start, end
        )
        covered_from = max(start, end - RAW_MAX_MS + 1)
        keyed: list[tuple[int, str]] = []
        # The first record in the window is a change when it differs from the route
        # known before (records come only on change with ZeroStack >= 1.0.1).
        before = self._before(self.state.get(instance_id, ieee), covered_from)
        if before is not None:
            keyed.append((covered_from - 1, before.key))
        for point in points:
            chain = parse_chain(point.get("value"), coordinator)
            if chain is not None:
                keyed.append((int(point["at"]), chain.key))
        times = [at for at, _a, _b in changes_of(keyed)]
        hour, hour_from, hour_to = max_in_window(times, HOUR_MS)
        window = eng.flapping_window_min * 60_000
        flap, flap_from, flap_to = max_in_window(times, window)
        return {
            "changes": len(times),
            "max_per_hour": hour,
            "hour_start": hour_from,
            "hour_end": hour_to,
            "flapping": flap,
            "flapping_start": flap_from,
            "flapping_end": flap_to,
            "flapping_window_min": eng.flapping_window_min,
            "start": covered_from,
            "complete": complete,
        }

    def current_route(self, instance_id: str, ieee: str, end: int) -> Chain | None:
        """Last known route of a device that was current at ``end`` (``None`` unknown)."""
        device = self.state.get(instance_id, ieee)
        if device is None or device.route is None:
            return None
        if int(device.route["first_seen"]) <= end:
            return Chain(tuple(device.route["relays"]))
        for change in reversed(device.changes):
            if int(change["at"]) <= end:
                return Chain(tuple(change["to"]))
        return None

    async def device_changes(
        self, instance_id: str, ieee: str, start: int, end: int
    ) -> dict[str, Any]:
        """Route, parent and table changes and joins of one device in ``[start, end)``.

        Route and parent changes come from the stored routing state (kept across
        restarts, the newest ones per device); joins from the raw ``join_parent`` values,
        which reach back two days at most (``joins_complete`` says whether they cover the
        whole period). Parent changes only for devices that are not routers, as in
        ``routing/device``. Table changes only where the backend reads the tables by
        itself (ZHA). Oldest first; nothing is sent.
        """
        stored = self.state.get(instance_id, ieee)
        routes = [
            {
                "at": int(c["at"]),
                "from": [self.node(instance_id, r, ieee) for r in c["from"]],
                "to": [self.node(instance_id, r, ieee) for r in c["to"]],
                "hops_from": len(c["from"]) + 1,
                "hops_to": len(c["to"]) + 1,
            }
            for c in (stored.changes if stored is not None else [])
            if start <= int(c["at"]) < end
        ]
        parents: list[dict[str, Any]] = []
        if stored is not None and self._role(instance_id, ieee) != "router":
            previous: str | None = None
            for entry in stored.parents:
                at = int(entry["from"])
                if start <= at < end:
                    parents.append(
                        {
                            "at": at,
                            "parent": self.node(instance_id, str(entry["parent"]), ieee),
                            "previous": None
                            if previous is None
                            else self.node(instance_id, previous, ieee),
                            "sources": list(entry.get("sources") or [entry["source"]]),
                        }
                    )
                previous = str(entry["parent"])
        points, complete = await self._raw(
            instance_id, ieee, ObservationKind.JOIN_PARENT, start, end
        )
        joins = [
            {
                "at": int(p["at"]),
                "parent": self.node(instance_id, str(p["value"]), ieee),
            }
            for p in points
            if isinstance(p.get("value"), str)
        ]
        return {
            "routes": routes,
            "parents": parents,
            "tables": self._table_changes(instance_id, ieee, start, end),
            "joins": joins,
            "joins_complete": complete,
        }

    def _table_changes(
        self, instance_id: str, ieee: str, start: int, end: int
    ) -> list[dict[str, Any]]:
        coordinator = self._coordinator(instance_id)

        def node(other: str) -> dict[str, Any]:
            return self.node(instance_id, COORDINATOR if other == coordinator else other, ieee)

        return [
            {
                "at": int(c["at"]),
                "added": [node(i) for i in c["added"]],
                "removed": [node(i) for i in c["removed"]],
                "routes": [{k: node(i) for k, i in r.items()} for r in c["routes"]],
            }
            for c in self.core.network_map.table_changes(instance_id, ieee, start, end)
        ]

    def _children(self, instance_id: str) -> dict[str, list[dict[str, Any]]]:
        """End devices per router by the child entries of the newest tables."""
        out: dict[str, list[dict[str, Any]]] = {}
        for ieee, claim in sorted(self.core.network_map.sole_parents(instance_id).items()):
            if self._role(instance_id, ieee) == "end_device":
                out.setdefault(claim.value, []).append(
                    {"ieee": ieee, "name": self.name_of(instance_id, ieee), "at": claim.at}
                )
        return out

    # -- routers ---------------------------------------------------------

    async def dependents(
        self, instance_id: str, start: int, end: int, eng: EngineSettings
    ) -> dict[str, int]:
        """Devices per router that depend on it, by the limits of the routers page."""
        series, _first = await self._pages(
            StatsQuery(instance_id, start, end, kind=ObservationKind.LAST_HOP)
        )
        hidden = self.core.hidden_devices(instance_id)
        out: dict[str, int] = {}
        for item in series:
            if item["ieee"] in hidden:
                continue
            for row in device_usage(_device_hops(item, {}), limits_of(eng), end)[1]:
                if row["dependency"] == "dependent":
                    out[row["value"]] = out.get(row["value"], 0) + 1
        return out

    async def routers(self, instance_id: str, start: int, end: int) -> dict[str, Any]:
        core = self.core
        eng = core.diagnosis.settings
        limits = limits_of(eng)
        mirror = core.inventory(instance_id)
        capabilities, ingest = _capabilities(core, instance_id)
        router_ids = sorted(ieee for ieee, d in mirror.devices.items() if d.get("type") == "Router")
        summary_result = await core.services.storage.query_stats(
            StatsQuery(instance_id, start, end, summary_only=True)
        )
        metrics = await asyncio.to_thread(
            partial(
                summarize,
                summary_result,
                settings=core.config.metrics,
                capabilities=capabilities,
                ingest=ingest,
                devices=router_ids,
            )
        )
        by_router = {d["ieee"]: d["metrics"] for d in metrics["devices"] or ()}
        route_relays, in_routes = _route_relays(
            summary_result["series"], self._coordinator(instance_id)
        )
        series, first = await self._pages(
            StatsQuery(instance_id, start, end, kind=ObservationKind.LAST_HOP)
        )
        width = int(first.get("bucket_ms") or 0)
        hidden = core.hidden_devices(instance_id)
        devices = [_device_hops(i, route_relays) for i in series if i["ieee"] not in hidden]
        hops_state = capabilities.get("hops")
        usage = router_usage(
            devices,
            router_ids,
            limits,
            end,
            lambda ieee: self.name_of(instance_id, ieee),
            lambda ieee: self._role(instance_id, ieee),
        )
        unpowered = core.diagnosis.unpowered_devices(instance_id)
        for router in usage["routers"]:
            self._describe_router(instance_id, router, by_router)
        for router in usage["without_observed_traffic"]:
            # A relay of a route record forwarded something, even if never as last
            # hop; route records are no traffic measure, so only a note.
            if router["ieee"] in in_routes:
                router["note"] = "seen_only_in_route_records"
            self._describe_router(instance_id, router, by_router)
        state, reason = _usage_state(hops_state, usage)
        if state != "ok":
            self._usage_unknown(instance_id, usage, router_ids, by_router)
        for router in (*usage["routers"], *usage["without_observed_traffic"]):
            router["regularly_unpowered"] = router["ieee"] in unpowered
        instance = core.config.instance(instance_id)
        if instance is not None and instance.backend is Backend.ZHA:
            # Without last hops the tables are all that says who hangs on which router.
            children = self._children(instance_id)
            for router in (*usage["routers"], *usage["without_observed_traffic"]):
                router["children"] = children.get(router["ieee"], [])
        return {
            "instance_id": instance_id,
            "requested_start": first["requested_start"],
            "requested_end": first["requested_end"],
            "start": first["start"],
            "end": first["end"],
            "resolution": first["resolution"],
            "last_used_resolution_ms": width or None,
            "complete": first["complete"] and not first.get("truncated_pages"),
            "gaps": first["gaps"],
            "generated_at": core.services.clock.now_ms(),
            "state": state,
            "reason": reason,
            "capabilities": {
                "hops": hops_state,
                "route_records": capabilities.get("route_records"),
            },
            "settings": {
                "dependency_min_share_pct": limits.min_share_pct,
                "dependency_min_messages": limits.min_messages,
                "dependency_max_age_h": eng.dependency_max_age_h,
                "bottleneck_pct": limits.bottleneck_pct,
            },
            "provenance": ["coordinator"],
            "relay_cleaning": dict(self.state.counters.get(instance_id) or {}),
            **usage,
        }

    def _describe_router(
        self,
        instance_id: str,
        router: dict[str, Any],
        by_router: Mapping[str, Any],
    ) -> None:
        """Role, link and response time of a router row."""
        router["role"] = self._role(instance_id, router["ieee"])
        router["link"] = _link_summary(by_router.get(router["ieee"]))
        router["response_time"] = _response_summary(by_router.get(router["ieee"]))

    def _usage_unknown(
        self,
        instance_id: str,
        usage: dict[str, Any],
        router_ids: list[str],
        by_router: Mapping[str, Any],
    ) -> None:
        """Usage is unknown: every router without usage values, no derived lists."""
        usage["routers"] = [
            {
                "ieee": r,
                "name": self.name_of(instance_id, r),
                "role": "router",
                "devices": None,
                "observed": None,
                "uses": None,
                "occasional": None,
                "messages": None,
                "last_used": None,
                "bottleneck": None,
                "critical_dependents": None,
                "critical_hints": None,
                "link": _link_summary(by_router.get(r)),
                "response_time": _response_summary(by_router.get(r)),
            }
            for r in router_ids
        ]
        usage["without_observed_traffic"] = []
        usage["bottlenecks"] = []
        usage["critical_dependencies"] = []

    # -- device path -----------------------------------------------------

    async def _period(
        self, instance_id: str, ieee: str, params: Mapping[str, Any], now: int, eng: EngineSettings
    ) -> tuple[int, int, str | None, dict[str, Any] | None]:
        """Period of the path view: 24 h, or 2 h when routes change very often."""
        explicit = any(k in params for k in ("period", "from", "to"))
        start, end, label = _device_range(params, now)
        if explicit:
            return start, end, label, None
        recent = await self.route_changes(instance_id, ieee, end - SHORT_VIEW_MS, end, eng)
        if recent["changes"] >= eng.short_view_changes:
            auto = {
                "reason": "frequent_route_changes",
                "changes": recent["changes"],
                "window_ms": SHORT_VIEW_MS,
                "short_view_changes": eng.short_view_changes,
            }
            return end - SHORT_VIEW_MS, end, "2h", auto
        return start, end, label, None

    async def _link(self, instance_id: str, ieee: str, start: int, end: int) -> dict[str, Any]:
        """Coordinator's view of the link of ``ieee``: only when every frame came direct.

        The coordinator measures the link of the last hop. A device's LQI is its own
        link only when all its frames in the period were handed over by itself;
        otherwise it is unknown.
        """
        result = await self.core.services.storage.query_stats(
            StatsQuery(instance_id, start, end, ieee=ieee, summary_only=True)
        )
        by_kind = {s["kind"]: s["summary"] for s in result["series"]}
        hops = (by_kind.get("last_hop") or {}).get("values") or {}
        lqi = by_kind.get("link_quality") or {}
        if not hops:
            return {"state": "unknown", "reason": "no_frame_with_last_hop"}
        if set(hops) != {SELF}:
            return {"state": "unknown", "reason": "not_heard_directly_only"}
        mean = lqi.get("mean")
        if mean is None:
            return {"state": "unknown", "reason": "no_link_quality"}
        value = round(float(mean), 1)
        return {
            "state": "ok",
            "lqi": value,
            "level": lqi_level(value),
            "n": lqi.get("numeric_count"),
            "source": "coordinator",
            "provenance": "coordinator",
            "view": "coordinator_receives",
            "start": result["start"],
            "end": result["end"],
        }

    async def device(
        self, instance_id: str, ieee: str, params: Mapping[str, Any]
    ) -> dict[str, Any]:
        core = self.core
        now = core.services.clock.now_ms()
        eng = core.diagnosis.settings
        start, end, label, auto = await self._period(instance_id, ieee, params, now, eng)
        live = end >= now - 60_000
        coordinator = self._coordinator(instance_id)
        role = self._role(instance_id, ieee)
        capabilities, _ingest = _capabilities(core, instance_id)
        stored = self.state.get(instance_id, ieee)
        summary = await core.services.storage.query_stats(
            StatsQuery(instance_id, start, end, ieee=ieee, summary_only=True)
        )
        by_kind = {s["kind"]: s["summary"] for s in summary["series"]}
        # Last hops of the period: counted frames per last hop.
        hop_values = (by_kind.get("last_hop") or {}).get("values") or {}
        total, shares = self._hop_shares(instance_id, hop_values)
        latest_hop = stored.last_hop if stored is not None else None
        # Route: last known (survives restarts and deleted raw values).
        route = stored.route if stored is not None else None
        route_chain = Chain(tuple(route["relays"])) if route is not None else None
        stale = stored is not None and stored.route_stale()
        routes_raw, routes_complete = await self._raw(
            instance_id, ieee, ObservationKind.ROUTE_RECORD, start, end
        )
        frames_raw, frames_complete = await self._raw(
            instance_id, ieee, ObservationKind.LAST_HOP, start, end
        )
        hops_raw, hops_complete = await self._raw(
            instance_id, ieee, ObservationKind.HOP_COUNT, start, end
        )
        hops_info = hop_summary(hops_raw, frames_raw, routes_raw, coordinator, hops_complete)
        hop_state = capabilities.get("hops")
        hops = self._hops(latest_hop, route_chain, hops_info, hop_state)
        parent = self._parent(
            instance_id,
            ieee,
            role,
            stored,
            stale,
            now,
            hops_measured=hops_info.get("basis") in ("direct", "route"),
        )
        # Without a route record the path follows the last hop with the largest share in
        # the period, never a rare one: 99 % direct shows no relay.
        dominant = _dominant(shares, frames_raw, hops_raw, latest_hop)
        path = self._path(
            instance_id,
            ieee,
            route,
            route_chain,
            latest_hop,
            dominant,
            parent,
            stale,
            now,
            coordinator,
            hops_measured=hops_info.get("basis") in ("direct", "route"),
        )
        await self._last_section_link(instance_id, path, start, end)
        history = self._history(
            instance_id,
            ieee,
            stored,
            coordinator,
            int(summary["start"]),
            end,
            routes_raw,
            frames_raw,
            complete=routes_complete and frames_complete,
        )
        searches = by_kind.get("no_route_confirm_time") or {}
        return {
            "instance_id": instance_id,
            "ieee": ieee,
            "name": self.name_of(instance_id, ieee),
            "role": role,
            "generated_at": now,
            "live": live,
            "period": label,
            "auto_period": auto,
            "requested_start": summary["requested_start"],
            "requested_end": summary["requested_end"],
            "start": summary["start"],
            "end": summary["end"],
            "complete": summary["complete"],
            "gaps": summary["gaps"],
            "capabilities": {
                name: capabilities.get(name) for name in ("hops", "route_records", "join_parent")
            },
            "hops": hops,
            "last_hop": {
                "latest": self._latest_hop(instance_id, latest_hop, now),
                "total": total,
                "shares": shares,
                "provenance": "coordinator",
                "state": "not_supported"
                if hop_state == "unsupported"
                else ("ok" if total else "no_data"),
            },
            "route": self._route_view(instance_id, ieee, route, route_chain, stale, now),
            "parent": parent,
            "path": path,
            "history": history,
            "route_searches": {
                "count": int(searches.get("count") or 0),
                "provenance": "measured",
                "source": "no_route_confirm_time",
            },
            "relay_cleaning": dict(self.state.counters.get(instance_id) or {}),
        }

    def _hop_shares(
        self, instance_id: str, hop_values: Mapping[str, Any]
    ) -> tuple[int, list[dict[str, Any]]]:
        """Counted frames per last hop: total and shares, largest first."""
        total = sum(int(v) for v in hop_values.values())
        rows: list[dict[str, Any]] = [
            {
                "value": value,
                "name": self.name_of(instance_id, value),
                "kind": "self"
                if value == SELF
                else ("unresolved" if is_unresolved(value) else "relay"),
                "count": int(count),
                "share": int(count) / total,
            }
            for value, count in hop_values.items()
            if int(count) > 0
        ]
        return total, sorted(rows, key=lambda r: (-r["count"], r["value"]))

    async def _last_section_link(
        self, instance_id: str, path: Mapping[str, Any], start: int, end: int
    ) -> None:
        """Link of the last section (coordinator view) where it can be known."""
        if not path["segments"]:
            return
        last = path["segments"][-1]
        sender = last["from"]
        if last.get("unknown") or is_unresolved(sender):
            return
        seen = await self._link(instance_id, sender, start, end)
        # A known LQI from the neighbour tables stays when the coordinator's
        # own view is not available.
        if seen["state"] == "ok":
            # The coordinator's own view replaces only its direction; what the sender
            # reported about the coordinator in its neighbour table stays.
            seen["forward"] = {
                key: seen[key] for key in ("lqi", "level", "n", "source", "provenance")
            }
            seen["backward"] = last["link"].get("backward")
            last["link"] = seen
        elif last["link"].get("state") != "ok":
            last["link"] = seen

    def _history(
        self,
        instance_id: str,
        ieee: str,
        stored: Any,
        coordinator: str | None,
        start: int,
        end: int,
        routes_raw: list[dict[str, Any]],
        frames_raw: list[dict[str, Any]],
        *,
        complete: bool,
    ) -> dict[str, Any]:
        """History of the period; ``start`` is the start of the stored summary."""
        chains = []
        for point in routes_raw:
            chain = parse_chain(point.get("value"), coordinator)
            if chain is not None:
                chains.append((int(point["at"]), chain))
        history = chain_history(
            HistoryInput(
                start=start,
                end=end,
                routes=chains,
                frames=[
                    (int(p["at"]), str(p["value"]))
                    for p in frames_raw
                    if isinstance(p.get("value"), str)
                ],
                before=self._before(stored, start),
            )
        )
        for chain in history["chains"]:
            chain["nodes"] = [self.node(instance_id, r, ieee) for r in chain["relays"]]
        for row in history["last_hops"]:
            # "self": the device handed its frames over itself (direct).
            hop = ieee if row["value"] == SELF else row["value"]
            row["node"] = self.node(instance_id, hop, ieee)
        changes = [
            {
                "at": c["at"],
                "from": [self.node(instance_id, r, ieee) for r in c["from"]],
                "to": [self.node(instance_id, r, ieee) for r in c["to"]],
                "hops_from": len(c["from"]) + 1,
                "hops_to": len(c["to"]) + 1,
            }
            for c in reversed(stored.changes if stored is not None else [])
            if start <= int(c["at"]) < end
        ][:MAX_LISTED_CHANGES]
        history.update(
            changes=changes,
            complete=complete,
            raw_from=max(start, end - RAW_MAX_MS + 1),
        )
        return history

    def _latest_hop(
        self, instance_id: str, latest_hop: Mapping[str, Any] | None, now: int
    ) -> dict[str, Any] | None:
        if latest_hop is None:
            return None
        return {
            "value": latest_hop["value"],
            "name": self.name_of(instance_id, latest_hop["value"]),
            "observed_at": latest_hop["at"],
            "age_ms": now - int(latest_hop["at"]),
        }

    def _route_view(
        self,
        instance_id: str,
        ieee: str,
        route: Mapping[str, Any] | None,
        route_chain: Chain | None,
        stale: bool,
        now: int,
    ) -> dict[str, Any] | None:
        """Last known route record of the device, or ``None``."""
        if route is None:
            return None
        return {
            "relays": [self.node(instance_id, r, ieee) for r in route["relays"]],
            "hops": route_chain.hops,  # type: ignore[union-attr]
            "observed_at": route["at"],
            "first_seen": route["first_seen"],
            "age_ms": now - int(route["at"]),
            "records": route.get("records"),
            "complete": route.get("complete", True),
            "source": "route_record",
            "provenance": "coordinator",
            "direction": "device_to_coordinator",
            "reliability": (Reliability.POSSIBLY_STALE if stale else Reliability.CONFIRMED).value,
            "stale_reason": "later_last_hop_differs" if stale else None,
        }

    def _before(self, stored: Any, start: int) -> Chain | None:
        """Chain current at ``start`` from the routing state (``None`` if unknown)."""
        if stored is None or stored.route is None:
            return None
        later = [c for c in stored.changes if int(c["at"]) > start]
        if not later:
            if int(stored.route["first_seen"]) <= start:
                return Chain(tuple(stored.route["relays"]))
            return None
        first = min(later, key=lambda c: int(c["at"]))
        if len(stored.changes) >= MAX_CHANGES and first is stored.changes[0]:
            return None  # older changes were cut off: the chain at ``start`` is unknown
        return Chain(tuple(first["from"]))

    def _hops(
        self,
        latest: Mapping[str, Any] | None,
        route: Chain | None,
        info: Mapping[str, Any],
        capability: str | None,
    ) -> dict[str, Any]:
        """Hop count with source and whether it is estimated."""
        out: dict[str, Any] = {
            "value": None,
            "source": None,
            "estimated": None,
            "observed_at": None,
            "route_record_hops": route.hops if route is not None else None,
            # The coordinator's own table (ZeroStack topology) is never mixed in; AZD
            # has no source for it yet.
            "table_hops": {"state": "not_supported", "reason": "no_coordinator_table_source"},
            **info,
        }
        if capability == "unsupported":
            out.update(
                state="not_supported",
                reason="capability hops is not supported by this collector or adapter",
            )
            return out
        if latest is None or latest.get("hops") is None:
            out.update(state="no_data", reason="no frame with a hop count")
            return out
        value = int(latest["hops"])
        if latest["value"] == SELF:
            source, estimated = "direct", False
        elif latest.get("estimated") and info.get("basis") == "route":
            source, estimated = "route", False
        elif latest.get("estimated"):
            source, estimated = "estimated", True
        else:
            source, estimated = "direct", False
        out.update(
            state="ok",
            reason=None,
            value=value,
            source=source,
            estimated=estimated,
            observed_at=latest["at"],
            provenance="estimated" if estimated else "derived",
        )
        return out

    def _parent(
        self,
        instance_id: str,
        ieee: str,
        role: str | None,
        stored: Any,
        stale: bool,
        now: int,
        hops_measured: bool = False,
    ) -> dict[str, Any]:
        """Parent field with source and time."""
        if role in ("router", "coordinator"):
            return {
                "applicable": False,
                "reason": "only end devices have a parent that forwards for them",
                "value": None,
                "reliability": Reliability.UNKNOWN.value,
                "history": [],
            }
        children = self._child_claims(instance_id, ieee)
        resolved: Resolved = resolve_parent(
            [*(stored.parent_claims(hops_measured) if stored else []), *children]
        )
        out = resolved.to_dict()
        if (
            stale
            and resolved.winner is not None
            and resolved.winner.rank is Rank.ROUTE_RECORD
            and resolved.reliability is Reliability.CONFIRMED
        ):
            out["reliability"] = Reliability.POSSIBLY_STALE.value
        value = out["value"]
        out.update(
            applicable=True,
            node=None if value is None else self.node(instance_id, value, ieee),
            age_ms=None if out["observed_at"] is None else now - int(out["observed_at"]),
            # Child entries of the newest neighbour tables.
            child_entries=self._child_entries(instance_id, children),
            history=[
                {
                    **p,
                    "node": self.node(instance_id, p["parent"], ieee),
                }
                for p in reversed(stored.parents if stored is not None else [])
            ],
        )
        if role is None:
            out["role_unknown"] = True
        out["certainty"] = None if value is None else "observed"
        if value is None and resolved.reliability is Reliability.UNKNOWN:
            suspected = _suspected_parent(stored)
            if suspected is not None:
                # No source names the parent, but the last frame came over one relay by
                # its estimated hop count: shown as presumed, never as a fact
                # (coordinator decision of 2026-12-23).
                claim = Claim(Rank.LAST_HOP, suspected[0], suspected[1], estimated=True)
                out.update(
                    value=suspected[0],
                    node=self.node(instance_id, suspected[0], ieee),
                    source="last_hop",
                    observed_at=suspected[1],
                    age_ms=now - suspected[1],
                    estimated=True,
                    reliability=Reliability.SUSPECTED.value,
                    certainty="suspected",
                    suspected_reason="last_hop_estimated_two_hops",
                    claims=[claim.to_dict()],
                )
                return out
            # Only a hint, judged with "last heard" (7 of 59 in the real network).
            last = stored.last_hop["at"] if stored is not None and stored.last_hop else None
            out["hint"] = {"code": "parent_unknown", "last_heard": last}
        return out

    def _segment(
        self,
        instance_id: str,
        device: str,
        a: str,
        b: str,
        resolved: Resolved | None,
        now: int,
        **extra: Any,
    ) -> dict[str, Any]:
        source = observed = None
        reliability = Reliability.UNKNOWN
        claims: list[dict[str, Any]] = []
        conflicts: list[dict[str, Any]] = []
        if resolved is not None:
            data = resolved.to_dict()
            source, observed = data["source"], data["observed_at"]
            reliability = resolved.reliability
            claims, conflicts = data["claims"], data["conflicts"]
        return {
            "from": a,
            "to": b,
            "from_node": self.node(instance_id, a, device),
            "to_node": self.node(instance_id, b, device),
            "source": source,
            "observed_at": observed,
            "age_ms": None if observed is None else now - int(observed),
            "direction": "device_to_coordinator",
            "reliability": reliability.value,
            "claims": claims,
            "conflicts": conflicts,
            "unknown": False,
            "unknown_hops": None,
            "link": self._table_link(instance_id, a, b),
            **extra,
        }

    # -- neighbour tables of the network map -----------------------------------

    def _map(self) -> Any:
        return getattr(self.core, "network_map", None)

    def _child_claims(self, instance_id: str, ieee: str) -> list[Claim]:
        network_map = self._map()
        return network_map.parent_claims(instance_id, ieee) if network_map is not None else []

    def _route_claims(self, instance_id: str, ieee: str) -> list[Claim]:
        network_map = self._map()
        return network_map.route_claims(instance_id, ieee) if network_map is not None else []

    def _child_entries(self, instance_id: str, claims: list[Claim]) -> dict[str, Any]:
        network_map = self._map()
        if network_map is None or not network_map.tables(instance_id):
            return {"state": "unknown", "reason": NEEDS_TABLES}
        if not claims:
            return {"state": "not_reported", "reason": "no_child_entry_in_neighbor_tables"}
        return {"state": "ok", "entries": [c.to_dict() for c in claims]}

    def _table_link(self, instance_id: str, a: str, b: str) -> dict[str, Any]:
        """LQI of a section from the newest neighbour tables, with age."""
        network_map = self._map()
        if network_map is None or not network_map.tables(instance_id):
            return {"state": "unknown", "reason": NEEDS_TABLES}
        coordinator = self._coordinator(instance_id)
        ends = [coordinator if x == COORDINATOR else x for x in (a, b)]
        if any(x is None or is_unresolved(x) or x == SELF for x in ends):
            return {"state": "unknown", "reason": NEEDS_TABLES}
        found = network_map.link(instance_id, str(ends[0]), str(ends[1]))
        if found is None:
            # Asked, but neither side listed the other: "nicht gemeldet".
            return {"state": "unknown", "reason": "not_reported"}
        if not found["measured"]:
            return {"state": "unknown", "reason": "not_measured", **found}

        def heard_by(owner: str) -> dict[str, Any] | None:
            """What ``owner`` reported about the other end (its receiving direction)."""
            value = found["by"].get(owner)
            if value is None:
                return None
            at = found["by_at"][owner]
            return {
                "lqi": value,
                "level": lqi_level(value),
                "source": found["source"],
                "provenance": found["provenance"],
                "observed_at": at,
                "age_ms": found["age_ms"] + found["observed_at"] - at,
            }

        return {
            "state": "ok",
            "level": lqi_level(found["lqi"]),
            **found,
            # Along the path (``b`` hears ``a``) and back (``a`` hears ``b``).
            "forward": heard_by(str(ends[1])),
            "backward": heard_by(str(ends[0])),
        }

    def _table_segments(
        self, instance_id: str, ieee: str, claims: list[Claim], now: int
    ) -> list[dict[str, Any]]:
        """Only the coordinator's routing table knows a next hop.

        The last section carries the table's query time (source ``routing_table``); the
        rest stays unknown, and the path kind stays ``unknown`` (no frame showed it).
        """
        relay = claims[0].value
        out = []
        if relay != ieee:
            out.append(self._segment(instance_id, ieee, ieee, relay, None, now, unknown=True))
        out.append(self._segment(instance_id, ieee, relay, COORDINATOR, resolve(claims), now))
        return out

    def _route_record_segments(
        self,
        instance_id: str,
        ieee: str,
        route: Mapping[str, Any],
        chain: Chain,
        hop_claim: Claim | None,
        parent: Mapping[str, Any],
        stale: bool,
        now: int,
    ) -> list[dict[str, Any]]:
        """Sections along a current route record."""
        segments: list[dict[str, Any]] = []
        nodes = [ieee, *chain.relays, COORDINATOR]
        at = int(route["at"])
        for index in range(len(nodes) - 1):
            a, b = nodes[index], nodes[index + 1]
            if index == len(nodes) - 2:
                # Last section: the route record's last relay against the last hop
                # of later frames (precedence; possibly stale).
                # Plus the ACTIVE routing table entry of the coordinator.
                resolved = resolve(
                    [
                        Claim(Rank.ROUTE_RECORD, chain.last_relay, at),
                        *([] if hop_claim is None else [hop_claim]),
                        *self._route_claims(instance_id, ieee),
                    ]
                )
            else:
                resolved = resolve([Claim(Rank.ROUTE_RECORD, b, at)])
                if stale:
                    resolved.reliability = Reliability.POSSIBLY_STALE
            segment = self._segment(instance_id, ieee, a, b, resolved, now)
            if (
                index == 0
                and parent.get("applicable")
                and parent.get("reliability") == Reliability.CONTRADICTORY.value
            ):
                # Device -> parent: route record and join message disagree.
                segment.update(
                    reliability=Reliability.CONTRADICTORY.value,
                    claims=parent.get("claims") or [],
                    conflicts=parent.get("conflicts") or [],
                )
            segments.append(segment)
        return segments

    def _last_hop_segments(
        self,
        instance_id: str,
        ieee: str,
        dominant: Mapping[str, Any],
        parent: Mapping[str, Any],
        now: int,
        hops_measured: bool,
    ) -> list[dict[str, Any]]:
        """Sections from the dominant last hop when no route record is current."""
        segments: list[dict[str, Any]] = []
        relay = str(dominant["value"])
        hops = dominant.get("hops")
        estimated = bool(dominant.get("estimated"))
        hop_claim = Claim(Rank.LAST_HOP, relay, int(dominant["at"]))
        if relay == SELF:
            segments.append(
                self._segment(instance_id, ieee, ieee, COORDINATOR, resolve([hop_claim]), now)
            )
        else:
            first = ieee
            parent_value = parent.get("value") if parent.get("applicable") else None
            if parent_value not in (None, relay, COORDINATOR) and parent.get("source") == "join":
                join = Claim(Rank.JOIN, str(parent_value), int(parent["observed_at"]))
                segments.append(
                    self._segment(instance_id, ieee, ieee, str(parent_value), resolve([join]), now)
                )
                first = str(parent_value)
                # parent -> last relay; the last relay -> coordinator is one hop.
                # A count too small for parent and relay contradicts them: no number.
                gap = None if hops is None or int(hops) < 3 else int(hops) - 2
            else:
                gap = None if hops is None else max(0, int(hops) - 1)
            if gap == 1 and first == ieee:
                # Device -> last hop is a single hop by the hop count; an estimated
                # count only presumes it (shown as presumed, never as a fact).
                segments.append(
                    self._segment(
                        instance_id,
                        ieee,
                        ieee,
                        relay,
                        _presumed(resolve([hop_claim]), estimated and not hops_measured),
                        now,
                        estimated=estimated,
                    )
                )
            else:
                segments.append(
                    self._segment(
                        instance_id,
                        ieee,
                        first,
                        relay,
                        None,
                        now,
                        unknown=True,
                        unknown_hops=gap,
                        estimated=estimated,
                    )
                )
            segments.append(
                self._segment(
                    instance_id,
                    ieee,
                    relay,
                    COORDINATOR,
                    resolve([hop_claim, *self._route_claims(instance_id, ieee)]),
                    now,
                )
            )
        return segments

    def _path(
        self,
        instance_id: str,
        ieee: str,
        route: Mapping[str, Any] | None,
        chain: Chain | None,
        latest_hop: Mapping[str, Any] | None,
        dominant: Mapping[str, Any] | None,
        parent: Mapping[str, Any],
        stale: bool,
        now: int,
        coordinator: str | None,
        hops_measured: bool = False,
    ) -> dict[str, Any]:
        """Sections device -> parent -> relays -> coordinator, each with its source."""
        segments: list[dict[str, Any]] = []
        hop_claim = (
            None
            if latest_hop is None
            else Claim(Rank.LAST_HOP, str(latest_hop["value"]), int(latest_hop["at"]))
        )
        kind = "unknown"
        # A route whose last relay the clear majority of later frames contradicts is
        # only "last known" (`route`); the path follows the frames.
        superseded = _superseded(route, chain, dominant)
        if route is not None and chain is not None and not superseded:
            kind = "route_record"
            segments = self._route_record_segments(
                instance_id, ieee, route, chain, hop_claim, parent, stale, now
            )
        elif dominant is not None:
            kind = "last_hop"
            segments = self._last_hop_segments(
                instance_id, ieee, dominant, parent, now, hops_measured
            )
        elif table_routes := self._route_claims(instance_id, ieee):
            segments.extend(self._table_segments(instance_id, ieee, table_routes, now))
        else:
            segments.append(
                self._segment(instance_id, ieee, ieee, COORDINATOR, None, now, unknown=True)
            )
        nodes_out = [segments[0]["from_node"], *(s["to_node"] for s in segments)]
        return {
            "kind": kind,
            "route_superseded": superseded,
            "direction": "device_to_coordinator",
            # Route records and last hops only describe device -> coordinator; the way
            # back is at most presumed to be the reverse.
            "reverse": "presumed_reverse",
            "nodes": nodes_out,
            "segments": segments,
            "coordinator_ieee": coordinator,
            "last_hop_share": None if dominant is None else dominant.get("share"),
        }


def _route_relays(
    series: Iterable[Mapping[str, Any]], coordinator: str | None
) -> tuple[dict[str, set[str]], set[str]]:
    """Last relay per device from route records, and every relay seen in a route."""
    route_relays: dict[str, set[str]] = {}
    in_routes: set[str] = set()
    for item in series:
        if item["kind"] != "route_record":
            continue
        for value in item["summary"].get("values") or {}:
            chain = parse_chain(value, coordinator)
            if chain is not None:
                route_relays.setdefault(item["ieee"], set()).add(chain.last_relay)
                in_routes.update(chain.relays)
    return route_relays, in_routes


def _device_hops(item: Mapping[str, Any], route_relays: Mapping[str, set[str]]) -> DeviceHops:
    """Frames and last use per last hop of one device from its buckets."""
    counts: dict[str, int] = {}
    last: dict[str, int | None] = {}
    for bucket in item.get("buckets") or ():
        for value, number in (bucket.get("values") or {}).items():
            counts[value] = counts.get(value, 0) + int(number)
            at = int(bucket["start"])
            if last.get(value) is None or at > (last[value] or 0):
                last[value] = at
    return DeviceHops(
        item["ieee"],
        counts,
        last,
        frozenset(route_relays.get(item["ieee"], ())),
    )


def _usage_state(hops_state: Any, usage: Mapping[str, Any]) -> tuple[str, str | None]:
    """Whether router usage is known: ``ok``, ``not_supported`` or ``no_data``."""
    if hops_state == "unsupported":
        # Without last hops nothing is known about forwarded traffic.
        return "not_supported", "capability hops is not supported by this collector or adapter"
    if not usage["devices_with_path_data"]:
        # No frame with a last hop at all (e.g. no collector): no router is shown
        # as "no forwarded traffic observed", usage is simply unknown.
        return "no_data", "no frame with a last hop in the period"
    return "ok", None


def _device_range(params: Mapping[str, Any], now: int) -> tuple[int, int, str | None]:
    """Like the stats periods, plus ``2h``: the short path view as a choice."""
    if params.get("period") == SHORT_VIEW_LABEL:
        if "from" in params or "to" in params:
            raise ApiInputError("give either period or from/to")
        return now - SHORT_VIEW_MS, now, SHORT_VIEW_LABEL
    return _range(params, now)


def _presumed(resolved: Resolved, presumed: bool) -> Resolved:
    """Mark ``resolved`` as only presumed (estimate, never a fact) when ``presumed``."""
    if presumed:
        resolved.reliability = Reliability.SUSPECTED
    return resolved


def _suspected_parent(stored: Any) -> tuple[str, int] | None:
    """``(parent, at)`` presumed from the last frame, or ``None``.

    Only when the last frame came over a known relay with an estimated hop count of
    2 that route records did not confirm: then the relay is probably the parent. The
    estimate rests on the assumed initial radius, so it is never a fact.
    """
    last = stored.last_hop if stored is not None else None
    if last is None or last.get("hops") != 2 or not last.get("estimated"):
        return None
    value = str(last["value"])
    if value == SELF or is_unresolved(value):
        return None
    return value, int(last["at"])


def _superseded(
    route: Mapping[str, Any] | None, chain: Chain | None, dominant: Mapping[str, Any] | None
) -> bool:
    """The clear majority of later frames contradicts the route's last relay."""
    return (
        route is not None
        and chain is not None
        and dominant is not None
        and float(dominant.get("share") or 0) > 0.5
        and int(dominant["at"]) > int(route["at"])
        and dominant["value"] != chain.last_relay
    )


def _dominant(
    shares: list[dict[str, Any]],
    frames: list[dict[str, Any]],
    hops: list[dict[str, Any]],
    latest: Mapping[str, Any] | None,
) -> dict[str, Any] | None:
    """Last hop with the largest share in the period, with its last time and hops."""
    if not shares:
        return None
    top = shares[0]
    value = top["value"]
    at = max((int(p["at"]) for p in frames if p.get("value") == value), default=None)
    hop_by_at = {int(p["at"]): p for p in hops}
    point = hop_by_at.get(at) if at is not None else None
    count, estimated = None, None
    if point is not None and isinstance(point.get("value"), int | float):
        count, estimated = int(point["value"]), point.get("quality") != "good"
    if at is None and latest is not None and latest.get("value") == value:
        at, count, estimated = int(latest["at"]), latest.get("hops"), latest.get("estimated")
    if at is None:
        return None  # only beyond the raw values: no time to show
    if value == SELF:
        count, estimated = 1, False
    return {"value": value, "at": at, "hops": count, "estimated": estimated, "share": top["share"]}


def hop_summary(
    hops: list[dict[str, Any]],
    last: list[dict[str, Any]],
    routes: list[dict[str, Any]],
    coordinator: str | None,
    complete: bool,
) -> dict[str, Any]:
    """Hop distribution of raw points, basis of the estimates and witnesses.

    ``direct``: every frame was heard directly (exact). ``route``: the assumed initial
    radius is confirmed by route records, so the estimates count as measured.
    ``assumed``: estimates only.
    """
    last_by_at = {int(p["at"]): p["value"] for p in last if isinstance(p.get("value"), str)}
    distribution: dict[int, dict[str, int]] = {}
    frames = []
    for point in hops:
        value = point.get("value")
        if not isinstance(value, int | float):
            continue
        estimated = point.get("quality") != "good"
        row = distribution.setdefault(int(value), {"direct": 0, "estimated": 0})
        row["estimated" if estimated else "direct"] += 1
        at = int(point["at"])
        frames.append((at, str(last_by_at.get(at, "")), int(value), estimated))
    chains = []
    for point in routes:
        chain = parse_chain(point.get("value"), coordinator)
        if chain is not None:
            chains.append((int(point["at"]), chain))
    agree, differ = hop_witnesses(chains, frames)
    any_estimated = any(r["estimated"] for r in distribution.values())
    if not distribution:
        basis = None
    elif not any_estimated:
        basis = "direct"
    elif radius_confirmed(agree, differ):
        basis = "route"
    else:
        basis = "assumed"
    n = sum(r["direct"] + r["estimated"] for r in distribution.values())
    mode = None
    if distribution:
        mode = max(distribution, key=lambda h: (sum(distribution[h].values()), -h))
    return {
        "n": n,
        "distribution": [
            {"hops": h, "count": r["direct"] + r["estimated"], **r}
            for h, r in sorted(distribution.items())
        ],
        "mode": mode,
        "basis": basis,
        "votes": {"agree": agree, "differ": differ},
        "complete": complete,
    }


def _link_summary(metrics: Mapping[str, Any] | None) -> dict[str, Any]:
    lqi = (metrics or {}).get("link_quality") or {}
    mean = lqi.get("mean") if lqi.get("state") == "ok" else None
    return {
        "state": lqi.get("state", "no_data"),
        "reason": lqi.get("reason"),
        "lqi_mean": mean,
        "level": lqi_level(mean),
        "n": lqi.get("n"),
        "provenance": "coordinator",
    }


def _response_summary(metrics: Mapping[str, Any] | None) -> dict[str, Any]:
    rtt = (metrics or {}).get("response_time") or {}
    return {
        "state": rtt.get("state", "no_data"),
        "reason": rtt.get("reason"),
        "p50": rtt.get("p50"),
        "p95": rtt.get("p95"),
        "n": rtt.get("n"),
        "provenance": "measured",
    }


# -- commands ---------------------------------------------------------------------------


async def _routers(
    core: Core, service: RoutingService, params: Mapping[str, Any]
) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    if ieee is not None:
        raise ApiInputError("routing/routers takes no ieee")
    start, end, period = _range(params, core.services.clock.now_ms())
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    try:
        result = await service.routers(instance_id, start, end)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    result["period"] = period
    return result


async def _device(core: Core, service: RoutingService, params: Mapping[str, Any]) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    if ieee is None:
        raise ApiInputError("ieee is required")
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    _device_range(params, core.services.clock.now_ms())  # validate early
    if (
        ieee not in _known_devices(core, instance_id)
        and service.state.get(instance_id, ieee) is None
    ):
        raise ApiNotFoundError(f"unknown device {ieee}")
    try:
        return await service.device(instance_id, ieee, params)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err


def register_routing_commands(core: Core) -> RoutingService:
    """Register the ``routing/*`` commands (read, no effect on the network)."""
    service = RoutingService(core)
    core.api.register_all(
        command(
            "routing/routers",
            "read",
            "Routers with the devices whose frames reached the coordinator through them.",
            partial(_routers, core, service),
        ),
        command(
            "routing/device",
            "read",
            "Path of one device to the coordinator with parent, hops, sources and history.",
            partial(_device, core, service),
        ),
        command(
            "routing/performance",
            "read",
            "Response times by the last hop of the answers, hops and route changes.",
            partial(performance_command, core, service),
        ),
    )
    return service
