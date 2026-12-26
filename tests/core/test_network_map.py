"""Network map (tables, view, layout, scan) against a simulated Zigbee2MQTT.

Nothing reaches a network: the core talks to :class:`SimulatedZ2M` (test transport) or
to a fake query channel. Waits end on pushed events; the bounds only stop a broken test.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import pytest

from azd_core import bridge_requests, management
from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiEvent, ApiRequest
from azd_core.networkmap import ChannelError, Page, Target
from azd_core.networkmap.layout import LayoutNode, place
from azd_core.networkmap.scan import (
    PAUSE_S,
    RETRY_PAUSE_S,
    ScanOptions,
    StreamedScan,
    adapter_timeout_s,
    order_targets,
    scan_bound_s,
)
from azd_core.networkmap.state import InstanceMap
from azd_core.networkmap.tables import SOURCE_Z2M_OBSERVED, Table, parse_z2m_map
from azd_core.networkmap.view import MapInput, build, device_path, parent_of
from azd_core.ports import Principal
from azd_core.routing.state import DeviceRouting
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, make_config

BASE = "zigbee2mqtt"
COORD = "0x00124b00000000c0"
R1 = "0x00124b0000000a01"
R2 = "0x00124b0000000a02"
R3 = "0x00124b0000000a03"
E1 = "0x00124b0000000e01"
E2 = "0x00124b0000000e02"
NWK = {COORD: 0, R1: 0x1001, R2: 0x1002, R3: 0x1003, E1: 0x2001, E2: 0x2002}
BOUND_S = 5.0


def _inventory(extra: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    def dev(ieee: str, name: str, kind: str) -> dict[str, Any]:
        return {
            "ieee_address": ieee,
            "friendly_name": name,
            "type": kind,
            "network_address": NWK.get(ieee, 0x3000),
            "definition": {"model": "M-" + name, "vendor": "V"},
        }

    return [
        dev(COORD, "Coordinator", "Coordinator"),
        dev(R1, "Router Flur", "Router"),
        dev(R2, "Router Keller", "Router"),
        dev(R3, "Router Garage", "Router"),
        dev(E1, "Sensor Bad", "EndDevice"),
        dev(E2, "Sensor Dach", "EndDevice"),
        *(extra or []),
    ]


def _link(
    owner: str, neighbor: str, lqi: Any, rel: int, routes: list[Any] | None = None
) -> dict[str, Any]:
    return {
        "source": {"ieeeAddr": neighbor, "networkAddress": NWK.get(neighbor, 0x3000)},
        "target": {"ieeeAddr": owner, "networkAddress": NWK[owner]},
        "linkquality": lqi,
        "relationship": rel,
        "depth": 1,
        "routes": routes or [],
    }


def _map(routes: bool = False) -> dict[str, Any]:
    """A raw map: coordinator, R1 and R2 answered, R3 failed (offline)."""
    nodes = [
        {
            "ieeeAddr": i,
            "type": t,
            "networkAddress": NWK[i],
            "failed": f,
            "lastSeen": 1_766_399_990_000,
        }
        for i, t, f in (
            (COORD, "Coordinator", []),
            (R1, "Router", []),
            (R2, "Router", ["routingTable"] if routes else []),
            (R3, "Router", ["lqi", "routingTable"]),
            (E1, "EndDevice", None),
            (E2, "EndDevice", None),
        )
    ]
    route = [{"destinationAddress": NWK[R2], "nextHopAddress": NWK[R1], "status": "ACTIVE"}]
    links = [
        _link(COORD, R1, 200, 2, route if routes else None),
        _link(COORD, R2, 90, 2),
        _link(COORD, E1, 150, 1),
        _link(R1, COORD, 210, 2),
        _link(R1, R2, 40, 2),
        _link(R1, E2, None, 1),
        _link(R2, R1, 45, 2),
        _link(R2, COORD, 80, 2),
    ]
    return {"type": "raw", "routes": routes, "value": {"nodes": nodes, "links": links}}


# -- tables and audit -------------------------------------------------------------


def test_parse_counts_every_dropped_row_and_keeps_missing_lqi_unmeasured() -> None:
    data = _map()
    links = data["value"]["links"]
    links.append("not a link")  # invalid
    links.append(_link(R1, R1, 100, 2))  # self
    links.append(_link(R1, R2, 100, 4))  # previous child (relationship > 3)
    links.append(_link(R3, R1, 100, 2))  # owner failed
    links.append({"source": {}, "target": {"ieeeAddr": R1}, "relationship": 1})  # no neighbour
    parsed = parse_z2m_map(data, 1000, SOURCE_Z2M_OBSERVED)
    assert parsed is not None
    audit = parsed.audit
    dropped = sum(v for k, v in audit.items() if k.startswith("dropped_"))
    assert audit["links"] == len(links)
    assert audit["links_used"] + dropped == audit["links"]
    assert audit["dropped_invalid"] == 2
    assert audit["dropped_self"] == 1
    assert audit["dropped_relationship"] == 1
    assert audit["dropped_unknown_owner"] == 1
    assert audit["lqi_missing"] == 1
    assert parsed.tables[R3].status == "failed"
    entry = parsed.tables[R1].neighbor(E2)
    assert entry is not None
    assert entry["lqi"] is None
    assert parsed.nodes[R1]["last_seen"] == 1_766_399_990_000  # ms, like device/list


def test_parse_routes_keeps_status_and_time() -> None:
    parsed = parse_z2m_map(_map(routes=True), 5000, SOURCE_Z2M_OBSERVED)
    assert parsed is not None
    coordinator = parsed.tables[COORD]
    assert coordinator.routes_status == "ok"
    assert coordinator.routes_at == 5000
    assert coordinator.routes[0]["destination_ieee"] == R2
    assert coordinator.routes[0]["next_hop_ieee"] == R1
    assert parsed.tables[R2].routes_status == "failed"


# -- view -----------------------------------------------------------------------


def _input(tables: dict[str, Table], **kw: Any) -> MapInput:
    devices = {
        d["ieee_address"]: {"type": d["type"], "name": d["friendly_name"]} for d in _inventory()
    }
    routing = kw.pop("routing", {})
    return MapInput(
        instance_id="i",
        now=10_000,
        devices=devices,
        coordinator=COORD,
        tables=tables,
        routing=routing.get,
        availability=lambda ieee: None,
        last_seen=lambda ieee: None,
        area=lambda ieee: None,
        min_lqi=kw.pop("min_lqi", lambda ieee: None),
        positions={},
        offline_zone={},
        **kw,
    )


def _edge(out: dict[str, Any], a: str, b: str) -> dict[str, Any] | None:
    key = f"{min(a, b)}|{max(a, b)}"
    return next((e for e in out["edges"] if e["id"] == key), None)


def test_weak_line_follows_the_profile_and_unmeasured_is_not_weak() -> None:
    parsed = parse_z2m_map(_map(), 1000, SOURCE_Z2M_OBSERVED)
    assert parsed is not None
    out = build(_input(parsed.tables))
    r1_r2 = _edge(out, R1, R2)
    assert r1_r2 is not None
    assert r1_r2["lqi"] == 40
    assert r1_r2["weak"]
    unmeasured = _edge(out, R1, E2)
    assert unmeasured is not None
    assert unmeasured["measured"] is False
    assert unmeasured["level"] is None
    assert unmeasured["weak"] is False
    # min_lqi 30 for R2: LQI 40 is not weak.
    out = build(_input(parsed.tables, min_lqi=lambda ieee: 30 if ieee == R2 else None))
    edge = _edge(out, R1, R2)
    assert edge is not None
    assert not edge["weak"]


@pytest.mark.parametrize(("lqi", "weak"), [(49, True), (50, False)])
def test_default_weak_limit_boundaries(lqi: int, weak: bool) -> None:
    data = _map()
    data["value"]["links"] = [_link(R1, R2, lqi, 2)]
    parsed = parse_z2m_map(data, 1000, SOURCE_Z2M_OBSERVED)
    assert parsed is not None
    edge = _edge(build(_input(parsed.tables)), R1, R2)
    assert edge is not None
    assert edge["weak"] is weak


def test_top_neighbors_per_router_and_all() -> None:
    data = _map()
    data["value"]["links"] = [_link(R1, n, 200 - i * 10, 2) for i, n in enumerate((COORD, R2, R3))]
    data["value"]["links"].append(_link(R1, E1, 20, 1))  # child: always shown
    parsed = parse_z2m_map(data, 1000, SOURCE_Z2M_OBSERVED)
    assert parsed is not None
    out = build(_input(parsed.tables, top=2))
    assert _edge(out, R1, R3) is None
    assert _edge(out, R1, E1) is not None
    assert out["edge_counts"]["possible"] == len(out["edges"]) == 3
    out = build(_input(parsed.tables, top=None))
    assert _edge(out, R1, R3) is not None


def test_paths_observed_unknown_and_no_line_for_hidden_hops() -> None:
    route = DeviceRouting(route={"relays": [R1], "at": 9000, "first_seen": 8000, "records": 1})
    far = DeviceRouting(last_hop={"value": R2, "at": 9000, "hops": 4, "estimated": False})
    unknown = DeviceRouting(last_hop={"value": R2, "at": 9000, "hops": None})
    routing = {E1: route, E2: far, R3: unknown}
    out = build(_input({}, routing=routing))
    assert _edge(out, E1, R1)["kind"] == "observed"  # type: ignore[index]
    assert _edge(out, R1, COORD)["kind"] == "observed"  # type: ignore[index]
    assert _edge(out, E2, R2) is None  # 4 hops: the stations between are unknown
    assert _edge(out, R2, COORD)["kind"] == "observed"  # type: ignore[index]
    assert _edge(out, R3, R2)["kind"] == "unknown"  # type: ignore[index]
    path = device_path(E2, far, COORD, 10_000)
    assert path is not None
    assert path["gap"]["hops"] == 4
    e2 = next(n for n in out["nodes"] if n["ieee"] == E2)
    assert e2["unattached"] == "no_parent"  # end device without parent: not failed


def test_historical_route_and_counts_match_edges() -> None:
    stored = DeviceRouting(
        route={"relays": [R1], "at": 9000, "first_seen": 9000, "records": 1},
        changes=[{"at": 9000, "from": [R2], "to": [R1]}],
    )
    out = build(_input({}, routing={E1: stored}))
    assert _edge(out, E1, R2)["kind"] == "historical"  # type: ignore[index]
    counts = {k: sum(e["kind"] == k for e in out["edges"]) for k in out["edge_counts"]}
    assert counts == out["edge_counts"]


# -- layout --------------------------------------------------------------------------


def _layout_nodes() -> list[LayoutNode]:
    return [
        LayoutNode(COORD, "coordinator"),
        LayoutNode(R1, "router", 1, COORD),
        LayoutNode(R2, "router", 2, R1),
        LayoutNode(R3, "router", None, None, offline=True),
        LayoutNode(E1, "end_device", None, R1),
        LayoutNode(E2, "end_device", None, None),
    ]


def test_layout_is_deterministic_and_new_nodes_do_not_move_others() -> None:
    first, zone = place(_layout_nodes(), {})
    again, _ = place(_layout_nodes(), {})
    assert first == again
    assert R3 not in first
    assert R3 in zone
    extra = [*_layout_nodes(), LayoutNode("0x00124b0000000e09", "end_device", None, R1)]
    fresh, _ = place(extra, first)
    assert set(fresh) == {"0x00124b0000000e09"}
    x, y = fresh["0x00124b0000000e09"]
    for px, py in first.values():
        assert (px - x) ** 2 + (py - y) ** 2 >= 29.9**2


def test_layout_spreads_a_hundred_nodes() -> None:
    nodes = [LayoutNode(COORD, "coordinator")]
    nodes += [LayoutNode(f"0x00124b00000001{i:02x}", "router", 1 + i % 3, COORD) for i in range(30)]
    nodes += [
        LayoutNode(f"0x00124b00000002{i:02x}", "end_device", None, f"0x00124b00000001{i % 30:02x}")
        for i in range(70)
    ]
    placed, _ = place(nodes, {})
    points = list(placed.values())
    assert len(points) == 101
    for i, (ax, ay) in enumerate(points):
        for bx, by in points[i + 1 :]:
            assert (ax - bx) ** 2 + (ay - by) ** 2 >= 29.9**2


# -- streamed scan ---------------------------------------------------------------------


class FakeChannel:
    """Query channel of a test: scripted answers, records every call."""

    def __init__(self, clock: ManualClock) -> None:
        self.clock = clock
        self.calls: list[tuple[str, str, int, float, int]] = []
        self.lqi: dict[str, list[Any]] = {}
        self.rtg: dict[str, list[Any]] = {}

    async def _answer(
        self, script: dict[str, list[Any]], kind: str, t: Target, start: int, timeout: float
    ) -> Page:
        self.calls.append((kind, t.ieee, start, timeout, int(self.clock.monotonic_ms())))
        steps = script.get(t.ieee) or [Page(0, [])]
        step = steps.pop(0) if len(steps) > 1 else steps[0]
        if isinstance(step, Exception):
            raise step
        assert isinstance(step, Page)
        return step

    async def neighbor_page(self, target: Target, start: int, timeout_s: float) -> Page:
        return await self._answer(self.lqi, "lqi", target, start, timeout_s)

    async def routing_page(self, target: Target, start: int, timeout_s: float) -> Page:
        return await self._answer(self.rtg, "rtg", target, start, timeout_s)


def _entry(ieee: str, lqi: int) -> dict[str, Any]:
    return {
        "ieee": ieee,
        "nwk": NWK[ieee],
        "type": "router",
        "relationship": "sibling",
        "lqi": lqi,
        "depth": 1,
    }


def test_streamed_scan_order_pauses_repeats_pages_and_memory() -> None:
    clock = ManualClock()
    sleeps: list[float] = []

    async def sleep(seconds: float) -> None:
        sleeps.append(seconds)
        clock.advance(int(seconds * 1000))

    channel = FakeChannel(clock)
    # Coordinator: two pages. R1: timeout, then answer. R2: Mgmt_Rtg not supported.
    channel.lqi[COORD] = [Page(3, [_entry(R1, 200), _entry(R2, 90)]), Page(3, [_entry(E1, 150)])]
    channel.lqi[R1] = [ChannelError("timeout"), Page(1, [_entry(COORD, 210)])]
    channel.lqi[R2] = [Page(1, [_entry(R1, 45)])]
    channel.rtg[R2] = [ChannelError("not_supported")]
    channel.lqi[R3] = [ChannelError("timeout")]  # offline: one try, no repeat
    tables: list[Table] = []
    unsupported: dict[str, int] = {}
    targets = order_targets(
        [
            Target(R3, NWK[R3], "router", offline=True),
            Target(R2, NWK[R2], "router"),
            Target(COORD, 0, "coordinator"),
            Target(R1, NWK[R1], "router"),
        ],
        COORD,
    )
    assert [t.ieee for t in targets] == [COORD, R1, R2, R3]
    scan = StreamedScan(
        channel,
        targets,
        ScanOptions(routes=True, timeout_s=adapter_timeout_s("zStack3x0")),
        sleep=sleep,
        now_ms=clock.now_ms,
        on_table=tables.append,
        on_progress=lambda d, t, c: None,
        rtg_unsupported=set(),
        on_rtg_unsupported=unsupported.__setitem__,
    )
    report = asyncio.run(scan.run())
    lqi_calls = [(c[1], c[2]) for c in channel.calls if c[0] == "lqi"]
    assert lqi_calls == [(COORD, 0), (COORD, 2), (R1, 0), (R2, 0), (R1, 0), (R3, 0)]
    assert all(c[3] == 10.0 for c in channel.calls)  # Z-Stack answer timeout
    assert sleeps.count(RETRY_PAUSE_S) == 1  # one repeat (R1), none for offline R3
    assert sleeps.count(PAUSE_S) >= 4  # one pause before each router
    # The silent R1 does not hold up R2: it is asked again after the online routers.
    assert [t.owner for t in tables] == [COORD, R2, R1, R3]
    assert tables[0].neighbors[-1]["ieee"] == E1  # every page read
    assert tables[1].routes_status == "not_supported"
    assert R2 in unsupported
    assert tables[3].status == "failed"
    assert tables[2].status == "ok"
    assert report.repeats == 1
    assert (report.asked, report.answered) == (4, 3)
    assert report.failed == [R3]
    # Remembered: the next scan does not ask R2 for its routing table again.
    channel.calls.clear()
    again = StreamedScan(
        channel,
        [Target(R2, NWK[R2], "router")],
        ScanOptions(routes=True),
        sleep=sleep,
        now_ms=clock.now_ms,
        on_table=tables.append,
        on_progress=lambda d, t, c: None,
        rtg_unsupported=set(unsupported),
        on_rtg_unsupported=lambda ieee, at: None,
    )
    asyncio.run(again.run())
    assert [c[0] for c in channel.calls] == ["lqi"]
    assert tables[-1].routes_status == "not_supported"


def test_streamed_scan_skips_offline_and_answers_end_devices_at_once() -> None:
    clock = ManualClock()

    async def sleep(seconds: float) -> None:
        clock.advance(int(seconds * 1000))

    channel = FakeChannel(clock)
    tables: list[Table] = []
    scan = StreamedScan(
        channel,
        [Target(R3, NWK[R3], "router", offline=True), Target(E1, NWK[E1], "end_device")],
        ScanOptions(skip_offline=True),
        sleep=sleep,
        now_ms=clock.now_ms,
        on_table=tables.append,
        on_progress=lambda d, t, c: None,
        rtg_unsupported=set(),
        on_rtg_unsupported=lambda ieee, at: None,
    )
    asyncio.run(scan.run())
    assert channel.calls == []
    assert (tables[0].status, tables[0].reason) == ("failed", "end_device")
    assert tables[1].status == "offline_skipped"  # offline routers come last


@pytest.mark.parametrize(
    ("targets", "routes", "bound"), [(1, False, 120), (10, False, 225), (11, True, 540)]
)
def test_scan_bound(targets: int, routes: bool, bound: float) -> None:
    assert scan_bound_s(targets, routes) == bound


# -- through the core -------------------------------------------------------------------------


def _core(path: Path | None = None) -> Core:
    cfg = make_config()
    storage = MemoryStorage()
    if path is not None:
        storage.path = path  # type: ignore[attr-defined]
    services = CoreServices(
        clock=ManualClock(),
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


class H:
    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M(BASE)
        core.attach_transport(INSTANCE_ID, self.z2m)
        self.events: list[ApiEvent] = []
        self._changed = asyncio.Event()
        core.subscribe_updates(self._on)
        core.management.time_scale = 0.01
        core.network_map.time_scale = 0.001

    def _on(self, event: ApiEvent) -> None:
        self.events.append(event)
        self._changed.set()

    async def until(self, check: Callable[[], bool]) -> None:
        async with asyncio.timeout(BOUND_S):
            while not check():
                self._changed.clear()
                await self._changed.wait()

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    async def ok(self, command: str, **params: Any) -> Any:
        result, code = await self.call(command, **params)
        assert code is None, (command, code, result)
        return result

    def task_state(self, task_id: str) -> str | None:
        states = [
            e.data["task"]["state"]
            for e in self.events
            if e.type == "task_changed" and e.data["task"]["id"] == task_id
        ]
        return states[-1] if states else None


async def _start(core: Core) -> H:
    h = H(core)
    await core.start()
    await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
    await h.z2m.send("bridge/info", h.z2m.bridge_info(), retained=True)
    await h.z2m.send("bridge/devices", _inventory(), retained=True)
    return h


def _run(body: Callable[[H], Awaitable[None]], path: Path | None = None) -> None:
    async def main() -> None:
        h = await _start(_core(path))
        try:
            await body(h)
            await h.z2m.settle()
        finally:
            await h.core.stop()

    asyncio.run(main())


def test_opening_the_map_sends_nothing_and_shows_every_device() -> None:
    async def body(h: H) -> None:
        sent = len(h.z2m.published)
        result = await h.ok("network_map/get")
        assert len(h.z2m.published) == sent  # no publish
        assert {n["ieee"] for n in result["nodes"]} == {COORD, R1, R2, R3, E1, E2}
        assert result["scan"] is None
        assert result["channel"]["streamed"] is False
        # The hint before a scan names the same bound the scan waits for: Z2M pattern,
        # coordinator and three routers, Z-Stack 10 s: max(120, 5 x 26) s, doubled with routes.
        assert result["scan_estimate"] == {"routers": 4, "max_s": 130, "max_routes_s": 260}
        reader, code = await h.call("network_map/get", READER)
        assert code is None
        assert reader["nodes"]
        # Same topology, same layout.
        again = await h.ok("network_map/get")
        assert [(n["x"], n["y"]) for n in again["nodes"]] == [
            (n["x"], n["y"]) for n in result["nodes"]
        ]

    _run(body)


def test_observed_z2m_map_is_read_along() -> None:
    async def body(h: H) -> None:
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "z2m_observed"
        assert result["edge_counts"]["possible"] > 0
        r3 = next(n for n in result["nodes"] if n["ieee"] == R3)
        assert r3["table"]["status"] == "failed"
        e1 = next(n for n in result["nodes"] if n["ieee"] == E1)
        assert e1["parent"]["value"] == COORD
        assert e1["parent"]["source"] == "neighbor_table"
        # no sensor values in the answer.
        await h.z2m.send("Sensor Bad", {"temperature": 21.437, "battery": 87})
        text = json.dumps(await h.ok("network_map/get"))
        assert "temperature" not in text
        assert "21.437" not in text
        assert "battery" not in text

    _run(body)


def _large_map(routers: int, end_devices: int) -> dict[str, Any]:
    """A raw map of a large network: every router sees ten others and its children."""
    ids = [f"0x00124b0001{i:06x}" for i in range(routers + end_devices)]
    nodes: list[dict[str, Any]] = [
        {
            "ieeeAddr": ieee,
            "type": "Router" if i < routers else "EndDevice",
            "networkAddress": 0x4000 + i,
            "failed": [] if i < routers else None,
            "lastSeen": 1_766_399_990_000,
        }
        for i, ieee in enumerate(ids)
    ]
    links: list[dict[str, Any]] = []
    for i, owner in enumerate(ids[:routers]):
        seen = [ids[(i + k) % routers] for k in range(1, 11)]
        seen += ids[routers + i :: routers]
        for neighbor in seen:
            links.append(
                {
                    "source": {"ieeeAddr": neighbor, "networkAddress": 0x4000},
                    "target": {"ieeeAddr": owner, "networkAddress": 0x4000 + i},
                    "linkquality": 120,
                    "relationship": 2 if neighbor in ids[:routers] else 1,
                    "depth": 1,
                    "routes": [],
                }
            )
    return {"type": "raw", "routes": False, "value": {"nodes": nodes, "links": links}}


def test_large_network_map_is_decoded_once(monkeypatch: pytest.MonkeyPatch) -> None:
    """A map of 600 devices (own scan and one read along) is decoded once, not per reader."""
    big = _large_map(150, 450)
    decoded: list[int] = []
    decode = bridge_requests.decode_response

    def spy(path: str, payload: bytes) -> Any:
        decoded.append(len(payload))
        return decode(path, payload)

    monkeypatch.setattr(management, "decode_response", spy)

    async def body(h: H) -> None:
        h.z2m.answers["networkmap"] = lambda req: ("ok", big, None)
        task_id = (await h.ok("network_map/scan"))["task"]["id"]
        await h.until(lambda: h.task_state(task_id) == "succeeded")
        assert len(decoded) == 1
        assert decoded[0] > 400_000
        assert h.core.management.request_stats(INSTANCE_ID)["answered"] == 1  # type: ignore[index]
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "z2m_request"
        # A map asked by someone else: decoded once for the request layer, the read
        # along and the observed task together.
        decoded.clear()
        h.core.network_map._observed_at.clear()  # the read along is rate-limited
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": big})
        await h.until(
            lambda: any(
                e.data.get("reason") == "observed"
                for e in h.events
                if e.type == "network_map_changed"
            )
        )
        assert len(decoded) == 1
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "z2m_observed"

    _run(body)


def test_scan_falls_back_to_the_z2m_map_and_is_a_task(tmp_path: Path) -> None:
    async def body(h: H) -> None:
        h.z2m.answers["networkmap"] = lambda req: (
            "ok",
            _map(routes=req.get("routes") is True),
            None,
        )
        _, code = await h.call("network_map/scan", READER)
        assert code == "forbidden"  # a reader cannot force a scan
        started = await h.ok("network_map/scan", routes=True)
        assert started["started"]
        assert started["mode"] == "not_streamed"
        task_id = started["task"]["id"]
        second = await h.ok("network_map/scan")  # a second viewer joins
        assert second["started"] is False
        assert second["task"]["id"] == task_id
        await h.until(lambda: h.task_state(task_id) == "succeeded")
        assert [p for p, _ in h.z2m.requests] == ["networkmap"]
        assert h.z2m.requests[0][1]["routes"] is True
        assert h.z2m.requests[0][1]["type"] == "raw"
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "z2m_request"
        assert result["scan"]["mode"] == "not_streamed"
        assert result["next_scan_at"] is not None  # lock time (10 min)
        _, code = await h.call("network_map/scan")
        assert code == "unavailable"
        history = await h.ok("task/history")
        assert history["tasks"][0]["type"] == "network_map"
        assert history["tasks"][0]["result"]["mode"] == "not_streamed"

    _run(body, tmp_path / "azd.db")


def test_scan_streamed_through_a_channel_builds_the_map_live() -> None:
    async def body(h: H) -> None:
        channel = FakeChannel(h.core.services.clock)  # type: ignore[arg-type]
        channel.lqi[COORD] = [Page(2, [_entry(R1, 200), _entry(R2, 90)])]
        channel.lqi[R1] = [Page(1, [_entry(R2, 120)])]
        h.core.network_map.register_channel(INSTANCE_ID, channel)
        estimate = (await h.ok("network_map/get"))["scan_estimate"]
        assert estimate == {"routers": 4, "max_s": 120, "max_routes_s": 240}
        started = await h.ok("network_map/scan")
        assert started["mode"] == "streamed"
        await h.until(lambda: h.task_state(started["task"]["id"]) == "succeeded")
        tables = [
            e for e in h.events if e.type == "network_map_changed" and e.data["reason"] == "table"
        ]
        assert len(tables) >= 3  # every router answer is pushed at once
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "azd_scan"
        progress = [
            e.data["task"]["progress"]
            for e in h.events
            if e.type == "task_changed" and e.data["task"].get("progress")
        ]
        assert progress[-1]["done"] == progress[-1]["total"] == 4
        assert h.z2m.requests == []  # nothing went to Zigbee2MQTT
        _, code = await h.call("network_map/scan", ieee=E1)
        assert code == "invalid_request"  # end device: reason at once

    _run(body)


def test_cancel_keeps_the_answers_so_far() -> None:
    async def body(h: H) -> None:
        gate = asyncio.Event()

        class Slow(FakeChannel):
            async def neighbor_page(self, target: Target, start: int, timeout_s: float) -> Page:
                if target.ieee != COORD:
                    await gate.wait()
                return Page(1, [_entry(R1, 200)])

        h.core.network_map.register_channel(INSTANCE_ID, Slow(h.core.services.clock))  # type: ignore[arg-type]
        started = await h.ok("network_map/scan")
        task_id = started["task"]["id"]
        await h.until(
            lambda: any(
                e.type == "network_map_changed" and e.data["reason"] == "table" for e in h.events
            )
        )
        await h.ok("task/cancel", id=task_id)
        await h.until(lambda: h.task_state(task_id) == "cancelled")
        result = await h.ok("network_map/get")
        assert result["scan"]["state"] == "cancelled"
        coord = next(n for n in result["nodes"] if n["ieee"] == COORD)
        assert coord["table"]["status"] == "ok"
        # AZD stopped asking at once: no lock time after a cancel (real test 2026-12-23).
        assert result["next_scan_at"] is None
        gate.set()
        again = await h.ok("network_map/scan")
        assert again["started"] is True

    _run(body)


def test_cancelled_z2m_scan_waits_only_while_zigbee2mqtt_is_busy() -> None:
    async def body(h: H) -> None:
        h.z2m.answers["networkmap"] = lambda req: None  # no answer: Zigbee2MQTT keeps scanning
        h.core.network_map.time_scale = 1.0  # the time limit must not end the scan first
        started = await h.ok("network_map/scan")
        assert started["mode"] == "not_streamed"
        task_id = started["task"]["id"]
        await h.until(lambda: h.task_state(task_id) == "running")
        await h.ok("task/cancel", id=task_id)
        await h.until(lambda: h.task_state(task_id) == "cancelled")
        scan = h.core.network_map.state.of(INSTANCE_ID).scan or {}
        assert scan["state"] == "cancelled"
        assert scan["busy_until"] <= scan["started_at"] + 3_600_000  # its time limit, not 10 min
        assert scan["busy_until"] > scan["started_at"]

    _run(body)


def test_replay_refuses_the_scan() -> None:
    async def main() -> None:
        cfg = make_config()
        services = CoreServices(
            clock=ManualClock(),
            storage=MemoryStorage(),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        )
        core = Core(RuntimeMode.REPLAY, cfg, services)
        await core.start()
        try:
            response = await core.api.handle(
                ApiRequest("1", "network_map/scan", {"instance_id": INSTANCE_ID}), WRITER
            )
            assert response.error is not None
            assert response.error.code.value == "unavailable"
        finally:
            await core.stop()

    asyncio.run(main())


def test_layout_moves_and_survives_a_restart(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"

    async def first(h: H) -> None:
        before = await h.ok("network_map/get")
        _, code = await h.call("network_map/layout/move", READER, ieee=R1, x=10, y=20)
        assert code == "forbidden"
        await h.ok("network_map/layout/move", ieee=R1, x=10, y=20)
        moved = await h.ok("network_map/get")
        assert next(n for n in moved["nodes"] if n["ieee"] == R1)["pinned"] is True
        others = {n["ieee"]: (n["x"], n["y"]) for n in before["nodes"] if n["ieee"] != R1}
        assert {n["ieee"]: (n["x"], n["y"]) for n in moved["nodes"] if n["ieee"] != R1} == others

    async def second(h: H) -> None:
        result = await h.ok("network_map/get")
        r1 = next(n for n in result["nodes"] if n["ieee"] == R1)
        assert (r1["x"], r1["y"], r1["pinned"]) == (10.0, 20.0, True)
        reset = await h.ok("network_map/layout/reset")
        assert reset["kept"] == 1  # the pinned node keeps its place

    _run(first, path)
    _run(second, path)


def test_layout_settle_keeps_the_rest_state_in_one_write(tmp_path: Path) -> None:
    """The browser's rest state is kept per call; pinned nodes stay."""
    path = tmp_path / "azd.db"

    async def first(h: H) -> None:
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        before = await h.ok("network_map/get")
        assert not any(n["settled"] for n in before["nodes"])  # computed start values
        await h.ok("network_map/layout/move", ieee=R1, x=10, y=20)
        _, code = await h.call("network_map/layout/settle", READER, positions=[])
        assert code == "forbidden"
        # A bad entry rejects the whole call before anything changes.
        _, code = await h.call(
            "network_map/layout/settle",
            positions=[{"ieee": R2, "x": 1, "y": 2}, {"ieee": R3, "x": "a", "y": 0}],
        )
        assert code == "invalid_request"
        version = (await h.ok("network_map/get"))["layout_version"]
        h.events.clear()
        stored = await h.ok(
            "network_map/layout/settle",
            positions=[
                {"ieee": R1, "x": 99, "y": 99},  # pinned: left out
                {"ieee": R2, "x": 30.04, "y": -40},
                {"ieee": E1, "x": 50, "y": 60},
                {"ieee": "0x00124b00000000ff", "x": 0, "y": 0},  # not in the inventory
            ],
        )
        assert stored == {"stored": 2, "stale": False}
        assert [e.data["reason"] for e in h.events if e.type == "network_map_changed"] == ["layout"]
        after = await h.ok("network_map/get")
        assert after["layout_version"] == version + 1
        nodes = {n["ieee"]: n for n in after["nodes"]}
        assert (nodes[R1]["x"], nodes[R1]["y"], nodes[R1]["pinned"]) == (10.0, 20.0, True)
        assert (nodes[R2]["x"], nodes[R2]["y"], nodes[R2]["settled"]) == (30.0, -40.0, True)
        assert nodes[R1]["settled"] is True
        assert nodes[R3]["settled"] is False
        # The same rest state again changes nothing (no write, no push).
        again = await h.ok("network_map/layout/settle", positions=[{"ieee": R2, "x": 30, "y": -40}])
        assert again == {"stored": 0, "stale": False}

    async def second(h: H) -> None:
        nodes = {n["ieee"]: n for n in (await h.ok("network_map/get"))["nodes"]}
        assert (nodes[R2]["x"], nodes[R2]["y"], nodes[R2]["settled"]) == (30.0, -40.0, True)
        assert nodes[E1]["settled"] is True
        version = (await h.ok("network_map/get"))["layout_version"]
        await h.ok("network_map/layout/reset")
        # A rest state computed before "Neu anordnen" arrives late: it is dropped.
        late = await h.ok(
            "network_map/layout/settle",
            positions=[{"ieee": R2, "x": 30, "y": -40}],
            layout_version=version,
        )
        assert late == {"stored": 0, "stale": True}
        nodes = {n["ieee"]: n for n in (await h.ok("network_map/get"))["nodes"]}
        # "Neu anordnen": start values again, the pinned node stays.
        assert nodes[R2]["settled"] is False
        assert nodes[E1]["settled"] is False
        assert nodes[R1]["settled"] is True

    _run(first, path)
    _run(second, path)


def test_rest_states_of_an_older_arrangement_are_arranged_anew_once() -> None:
    old = InstanceMap(
        positions={R1: [1.0, 2.0, False], R2: [3.0, 4.0, True]}, settled={R1, R2}
    ).to_dict()
    old["positions"] = {R1: [1.0, 2.0, False], R2: [3.0, 4.0, True]}
    old["settled"] = [R1, R2]
    assert InstanceMap.from_dict(old).settled == {R1, R2}
    del old["arrangement"]  # written before beta.9
    loaded = InstanceMap.from_dict(old)
    assert loaded.settled == {R2}  # placed by hand: stays
    assert set(loaded.positions) == {R1, R2}


def test_commands_are_registered_with_impact() -> None:
    async def body(h: H) -> None:
        info = await h.ok("system/info")
        commands = {c["name"]: c for c in info["commands"]}
        assert commands["network_map/get"]["impact"] == "none"
        assert commands["network_map/get"]["permission"] == "read"
        assert commands["network_map/scan"]["impact"] == "active"
        assert commands["network_map/scan"]["permission"] == "write"
        assert commands["network_map/layout/move"]["permission"] == "write"

    _run(body)


def test_routing_view_uses_child_entries_and_table_links() -> None:
    async def body(h: H) -> None:
        before = await h.ok("routing/device", ieee=E1)
        assert before["parent"]["child_entries"]["reason"] == "needs_neighbor_or_routing_table"
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        after = await h.ok("routing/device", ieee=E1)
        parent = after["parent"]
        assert parent["child_entries"]["state"] == "ok"
        assert parent["source"] == "neighbor_table"
        other = await h.ok("routing/device", ieee=E2)
        assert other["parent"]["child_entries"]["entries"][0]["reporter"] == R1
        link = h.core.network_map.link(INSTANCE_ID, R1, R2)
        assert link is not None
        assert link["lqi"] == 40
        assert link["by"] == {R1: 40, R2: 45}

    _run(body)


def test_section_links_carry_both_directions() -> None:
    """The coordinator's own view replaces its direction only, never the way back."""

    async def body(h: H) -> None:
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        routing = h.core.routing
        between = routing._table_link(INSTANCE_ID, R1, R2)
        assert between["forward"]["lqi"] == 45  # R2 hears R1
        assert between["backward"]["lqi"] == 40  # R1 hears R2
        child = routing._table_link(INSTANCE_ID, E1, "coordinator")
        assert child["forward"]["lqi"] == 150
        assert child["backward"] is None  # end devices keep no table

        seen: dict[str, Any] = {
            "state": "ok",
            "lqi": 60.5,
            "level": "medium",
            "n": 13,
            "source": "coordinator",
            "provenance": "coordinator",
        }

        async def own_view(*_args: Any) -> dict[str, Any]:
            return dict(seen)

        routing._link = own_view  # type: ignore[assignment,method-assign]
        link = routing._table_link(INSTANCE_ID, R1, "coordinator")
        path = {"segments": [{"from": R1, "link": link}]}
        await routing._last_section_link(INSTANCE_ID, path, 0, 1)
        merged: Any = path["segments"][0]["link"]
        assert merged["lqi"] == 60.5
        assert (merged["forward"]["lqi"], merged["forward"]["n"]) == (60.5, 13)
        assert merged["backward"]["lqi"] == 210
        assert merged["backward"]["source"] == "neighbor_table"

    _run(body)


def test_failed_router_keeps_its_table_marked_failed() -> None:
    async def body(h: H) -> None:
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        first = await h.ok("network_map/get")
        r1 = next(n for n in first["nodes"] if n["ieee"] == R1)
        assert r1["table"]["last_query"] is None
        # Second map: R1 does not answer any more.
        data = _map()
        for node in data["value"]["nodes"]:
            if node["ieeeAddr"] == R1:
                node["failed"] = ["lqi", "routingTable"]
        data["value"]["links"] = [
            link for link in data["value"]["links"] if link["target"]["ieeeAddr"] != R1
        ]
        h.events.clear()
        h.core.services.clock.advance(60_000)  # type: ignore[attr-defined]
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": data})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        second = await h.ok("network_map/get")
        r1 = next(n for n in second["nodes"] if n["ieee"] == R1)
        assert r1["table"]["neighbors"] == 3  # the previous answer stays visible
        assert (
            r1["table"]["at"] == next(n for n in first["nodes"] if n["ieee"] == R1)["table"]["at"]
        )
        assert r1["table"]["last_query"]["status"] == "failed"

    _run(body)


def test_only_active_routing_entries_enter_the_path() -> None:
    async def body(h: H) -> None:
        data = _map(routes=True)
        coordinator_link = data["value"]["links"][0]
        coordinator_link["routes"].append(
            {"destinationAddress": NWK[R3], "nextHopAddress": NWK[R1], "status": "INACTIVE"}
        )
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": data})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        r2 = await h.ok("routing/device", ieee=R2)
        last = r2["path"]["segments"][-1]
        assert last["from"] == R1
        assert last["source"] == "routing_table"  # with the query time
        assert last["observed_at"] is not None
        r3 = await h.ok("routing/device", ieee=R3)
        assert all(s["source"] != "routing_table" for s in r3["path"]["segments"])

    _run(body)


def test_damaged_table_entries_are_dropped_on_load() -> None:
    good_neighbor = {
        "ieee": R1,
        "nwk": NWK[R1],
        "type": "router",
        "relationship": "sibling",
        "lqi": 200,
        "depth": 1,
    }
    good_route = {
        "destination": NWK[R2],
        "destination_ieee": R2,
        "status": "ACTIVE",
        "next_hop": NWK[R1],
        "next_hop_ieee": R1,
    }
    table = Table.from_dict(
        {
            "owner": COORD,
            "at": 1000,
            "source": "azd_scan",
            "status": "ok",
            "neighbors": [
                good_neighbor,
                {**good_neighbor, "ieee": "kaputt"},
                {**good_neighbor, "relationship": 7},
                {**good_neighbor, "lqi": 300},
                {**good_neighbor, "lqi": "hoch"},
                {**good_neighbor, "type": "toaster"},
                "kein Objekt",
                {**good_neighbor, "ieee": R2, "lqi": None, "nwk": "x", "depth": True},
            ],
            "routes_status": "ok",
            "routes_at": True,
            "routes": [good_route, {**good_route, "next_hop": -1}, {**good_route, "status": 3}],
            "reason": 5,
        }
    )
    assert table.neighbors == [
        good_neighbor,
        {**good_neighbor, "ieee": R2, "lqi": None, "nwk": None, "depth": None},
    ]
    assert table.routes == [good_route]
    assert table.routes_at is None
    assert table.reason is None
    # A table written by the parser survives the round trip unchanged.
    parsed = parse_z2m_map(_map(routes=True), 1000, "z2m_request")
    assert parsed is not None
    for kept in parsed.tables.values():
        assert Table.from_dict(kept.to_dict()).to_dict() == kept.to_dict()


def test_layout_is_kept_only_after_the_first_tables(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    state_file = tmp_path / "azd-networkmap.json"

    def kept_positions() -> dict[str, Any]:
        data = json.loads(state_file.read_text(encoding="utf-8"))
        return dict(data["instances"][INSTANCE_ID]["positions"])

    async def without_tables(h: H) -> None:
        await h.ok("network_map/get")
        await h.ok("network_map/layout/move", ieee=R3, x=5, y=6)

    async def with_tables(h: H) -> None:
        # A map in which no router answered keeps the layout provisional.
        failed = _map()
        for node in failed["value"]["nodes"]:
            if node["type"] in ("Coordinator", "Router"):
                node["failed"] = ["lqi"]
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": failed})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        before = await h.ok("network_map/get")
        kept = h.core.network_map.state.to_dict()["instances"][INSTANCE_ID]["positions"]
        assert kept == {R3: [5.0, 6.0, True]}
        h.events.clear()
        h.core.services.clock.advance(60_000)  # type: ignore[attr-defined]
        await h.z2m.send("bridge/response/networkmap", {"status": "ok", "data": _map()})
        await h.until(lambda: any(e.type == "network_map_changed" for e in h.events))
        after = await h.ok("network_map/get")
        assert after["layout_version"] > before["layout_version"]
        r3 = next(n for n in after["nodes"] if n["ieee"] == R3)
        assert (r3["x"], r3["y"], r3["pinned"]) == (5.0, 6.0, True)

    _run(without_tables, path)
    # Paths only: the provisional layout is not written, the hand-placed node is.
    assert kept_positions() == {R3: [5.0, 6.0, True]}
    _run(with_tables, path)
    assert set(kept_positions()) == {COORD, R1, R2, R3, E1, E2}


def test_map_parent_marks_a_contradicted_route_record_like_the_device_page() -> None:
    """A later frame over another last relay makes the route record's parent only
    "possibly stale", on the map as on the device page."""
    relay, other = "0x00124b00000000a1", "0x00124b00000000a2"
    fresh = DeviceRouting(
        route={"relays": [relay], "at": 1_000, "first_seen": 1_000, "records": 1, "cleaned": False},
        last_hop={"value": relay, "at": 2_000, "hops": 2, "estimated": False},
    )
    parent = parent_of("0x00124b00000000e1", fresh, [], None)
    assert parent is not None
    assert (parent["value"], parent["reliability"]) == (relay, "confirmed")
    stale = DeviceRouting(
        route={"relays": [relay], "at": 1_000, "first_seen": 1_000, "records": 1, "cleaned": False},
        last_hop={"value": other, "at": 2_000, "hops": 3, "estimated": False},
    )
    assert stale.route_stale()
    parent = parent_of("0x00124b00000000e1", stale, [], None)
    assert parent is not None
    assert (parent["value"], parent["reliability"]) == (relay, "possibly_stale")
