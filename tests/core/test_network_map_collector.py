"""Map scan over the collector's table queries (capability ``table_requests``).

The simulated Zigbee2MQTT stands in for the collector: it answers the requests on
``bridge/azd/request`` with pages like the collector does. Nothing reaches a network.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

from azd_core.api import ApiRequest
from azd_core.networkmap import ChannelError, Page, Target
from azd_core.networkmap.scan import PAUSE_S, RETRY_PAUSE_S, ScanOptions, StreamedScan
from azd_core.ports import InboundMessage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, WRITER
from .test_network_map import BASE, COORD, E1, E2, NWK, R1, R2, R3, H, _run

REQUEST_TOPIC = f"{BASE}/bridge/azd/request"
TABLE_CAPS = {
    "frames": "available",
    "read_requests": "available",
    "table_requests": "available",
}


async def _caps(h: H, caps: dict[str, str], *, seq: int = 0) -> None:
    """A collector batch with a capability report, as the core receives it."""
    now = h.core.services.clock.now_ms()
    batch = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": "run-1", "version": "0.1.31"},
        "seq": seq,
        "sent_at": now,
        "events": [{"type": "capabilities", "t": now, "caps": caps, "reasons": {}}],
    }
    topic = f"{BASE}/bridge/azd/events"
    await h.z2m.inject(InboundMessage(topic, json.dumps(batch).encode(), False, now))


def _answer(request: dict[str, Any], **fields: Any) -> dict[str, Any]:
    return {
        "schema": "azd.collector.response",
        "version": 1,
        "collector": {"id": "run-1", "version": "0.1.31"},
        "id": request["id"],
        "t": 0,
        "ieee": request["ieee"],
        "action": request["action"],
    } | fields


def _neighbor(ieee: str, lqi: int, rel: int = 2, kind: int = 1) -> dict[str, Any]:
    return {
        "ieee": ieee,
        "nwk": NWK[ieee],
        "device_type": kind,
        "relationship": rel,
        "depth": 1,
        "lqi": lqi,
    }


#: Neighbour table per router as the collector would page it (two entries per page).
TABLES: dict[str, list[dict[str, Any]]] = {
    COORD: [_neighbor(R1, 200), _neighbor(R2, 90), _neighbor(E1, 150, rel=1, kind=2)],
    R1: [
        _neighbor(COORD, 210, kind=0),
        # No EUI64 (some Xiaomi devices): the inventory's address names it.
        {**_neighbor(E2, 60, rel=1, kind=2), "ieee": "0x0000000000000000"},
        _neighbor(R3, 30, rel=4),  # previous child: dropped like Zigbee2MQTT does
    ],
    R2: [_neighbor(R1, 45)],
}


def _collector(request: dict[str, Any]) -> list[tuple[str, Any]]:
    """The collector: pages of :data:`TABLES`, R3 does not answer, routes unsupported."""
    if request["action"] == "mgmt_rtg":
        return [("bridge/azd/response", _answer(request, ok=False, code="not_supported"))]
    ieee = request["ieee"]
    if ieee == R3:
        return [("bridge/azd/response", _answer(request, ok=False, code="timeout"))]
    table = TABLES[ieee]
    start = request["start"]
    page = table[start : start + 2]
    return [
        (
            "bridge/azd/response",
            _answer(
                request,
                ok=True,
                ms=20.0,
                total=len(table),
                start=start,
                count=len(page),
                entries=page,
            ),
        )
    ]


def _progress(h: H, task_id: str) -> list[tuple[int, int]]:
    return [
        (e.data["task"]["progress"]["done"], e.data["task"]["progress"]["total"])
        for e in h.events
        if e.type == "task_changed"
        and e.data["task"]["id"] == task_id
        and e.data["task"].get("progress")
    ]


def test_with_table_requests_the_scan_is_streamed_over_the_collector() -> None:
    async def body(h: H) -> None:
        await _caps(h, TABLE_CAPS)
        h.z2m.read_answer = _collector
        result = await h.ok("network_map/get")
        assert result["channel"] == {"streamed": True, "reason": None}
        started = await h.ok("network_map/scan", routes=True)
        assert started["mode"] == "streamed"
        task_id = started["task"]["id"]
        await h.until(lambda: h.task_state(task_id) == "succeeded")
        await h.z2m.settle()
        # Nothing went to Zigbee2MQTT's own network map.
        assert h.z2m.requests == []
        asked = [(r["action"], r["ieee"], r["start"]) for r in h.z2m.reads]
        assert asked == [
            ("mgmt_lqi", COORD, 0),
            ("mgmt_lqi", COORD, 2),
            ("mgmt_rtg", COORD, 0),
            ("mgmt_lqi", R1, 0),
            ("mgmt_lqi", R1, 2),
            ("mgmt_rtg", R1, 0),
            ("mgmt_lqi", R2, 0),
            ("mgmt_rtg", R2, 0),
            # R3 answers nothing: asked twice (one repetition), like Zigbee2MQTT.
            ("mgmt_lqi", R3, 0),
            ("mgmt_lqi", R3, 0),
        ]
        for request in h.z2m.reads:
            assert set(request) == {"id", "action", "ieee", "start", "timeout_ms"}
            assert request["timeout_ms"] == 10_000  # Z-Stack answer timeout
        assert len({r["id"] for r in h.z2m.reads}) == len(h.z2m.reads)
        # The counter moves with every router: Router x of y.
        progress = _progress(h, task_id)
        assert progress[0] == (0, 4)
        assert progress[-1] == (4, 4)
        assert {done for done, _ in progress} == {0, 1, 2, 3, 4}
        tables = {
            o: t.to_dict() for o, t in h.core.network_map.state.of(INSTANCE_ID).tables.items()
        }
        assert [n["ieee"] for n in tables[COORD]["neighbors"]] == [R1, R2, E1]
        assert [n["ieee"] for n in tables[R1]["neighbors"]] == [COORD, E2]
        assert tables[R1]["neighbors"][1]["relationship"] == "child"
        assert tables[R1]["routes_status"] == "not_supported"
        assert tables[R3]["status"] == "failed"
        assert tables[R3]["reason"] == "timeout"
        result = await h.ok("network_map/get")
        assert result["scan"]["source"] == "azd_scan"
        assert result["scan"]["answered"] == 3
        assert result["rtg_unsupported"] == 3  # remembered, not asked next time
        assert h.core.network_map.collector.open == 0

    _run(body)


def test_without_table_requests_the_scan_stays_with_zigbee2mqtt() -> None:
    async def body(h: H) -> None:
        # An older collector: read channel only.
        await _caps(h, {"frames": "available", "read_requests": "available"})
        result = await h.ok("network_map/get")
        assert result["channel"] == {"streamed": False, "reason": "no_query_channel"}
        h.z2m.answers["networkmap"] = lambda req: None  # never answers; the mode counts
        started = await h.ok("network_map/scan")
        assert started["mode"] == "not_streamed"
        await h.ok("task/cancel", id=started["task"]["id"])
        assert h.z2m.reads == []
        # A newer collector reported the channel, then an older one replaced it: the
        # stale entry (older than its "frames" report) does not count.
        await _caps(h, TABLE_CAPS, seq=1)
        assert h.core.network_map.channel(INSTANCE_ID) is not None
        h.core.services.clock.advance(1)  # type: ignore[attr-defined]
        await _caps(h, {"frames": "available"}, seq=2)
        assert h.core.network_map.channel(INSTANCE_ID) is None

    _run(body)


def test_foreign_late_and_mismatched_answers_never_end_a_query() -> None:
    async def body(h: H) -> None:
        await _caps(h, TABLE_CAPS)

        def noisy(request: dict[str, Any]) -> list[tuple[str, Any]]:
            good = _collector(request)
            return [
                ("bridge/azd/response", _answer(request, id="f" * 32, ok=False, code="busy")),
                ("bridge/azd/response", _answer(request, ieee=R1, ok=False, code="busy")),
                ("bridge/azd/response", _answer(request, action="read_zcl_version", ok=True)),
                ("bridge/azd/response", _answer(request, schema="x", ok=False, code="busy")),
                *good,
            ]

        h.z2m.read_answer = noisy
        started = await h.ok("network_map/scan", ieee=R2)
        task_id = started["task"]["id"]
        await h.until(lambda: h.task_state(task_id) == "succeeded")
        tables = {
            o: t.to_dict() for o, t in h.core.network_map.state.of(INSTANCE_ID).tables.items()
        }
        assert tables[R2]["status"] == "ok"
        assert [n["ieee"] for n in tables[R2]["neighbors"]] == [R1]
        assert [r["action"] for r in h.z2m.reads] == ["mgmt_lqi"]

    _run(body)


def test_page_count_moves_the_start_behind_dropped_entries() -> None:
    clock = ManualClock()
    sleeps: list[float] = []

    async def sleep(seconds: float) -> None:
        sleeps.append(seconds)

    calls: list[int] = []

    class Channel:
        async def neighbor_page(self, target: Target, start: int, timeout_s: float) -> Page:
            calls.append(start)
            if start == 0:
                return Page(5, [{"ieee": R1}], count=3)  # two of three dropped
            if start == 3:
                raise ChannelError("timeout")
            return Page(5, [], count=0)

        async def routing_page(self, target: Target, start: int, timeout_s: float) -> Page:
            raise AssertionError("not asked")

    tables: list[Any] = []
    scan = StreamedScan(
        Channel(),
        [Target(R2, NWK[R2], "router")],
        ScanOptions(),
        sleep=sleep,
        now_ms=clock.now_ms,
        on_table=tables.append,
        on_progress=lambda d, t, c: None,
        rtg_unsupported=set(),
        on_rtg_unsupported=lambda i, a: None,
    )
    asyncio.run(scan.run())
    # Page 2 starts behind all three entries sent; its timeout repeats once after 5 s.
    assert calls == [0, 3, 3]
    assert sleeps == [PAUSE_S, RETRY_PAUSE_S]
    assert tables[0].status == "failed"


def test_wrong_page_old_refusals_and_final_codes() -> None:
    """A page with another start is asked again; ``rejected`` of an older collector
    (without ``action``) and ``unknown_device`` end the router without repetition."""

    async def body(h: H) -> None:
        await _caps(h, TABLE_CAPS)
        wrong = {"left": 1}

        def answer(request: dict[str, Any]) -> list[tuple[str, Any]]:
            if request["ieee"] == R1:
                body = _answer(request, ok=False, code="rejected")
                del body["action"]  # an older collector does not name it
                return [("bridge/azd/response", body)]
            if request["ieee"] == R2:
                return [("bridge/azd/response", _answer(request, ok=False, code="unknown_device"))]
            if request["ieee"] == COORD and wrong["left"]:
                wrong["left"] -= 1
                good = _collector({**request, "start": 2})[0][1]
                return [("bridge/azd/response", {**good, "id": request["id"]})]
            return _collector(request)

        h.z2m.read_answer = answer
        started = await h.ok("network_map/scan")
        task_id = started["task"]["id"]
        await h.until(lambda: h.task_state(task_id) == "succeeded")
        asked = [(r["ieee"], r["start"]) for r in h.z2m.reads]
        # Wrong page: once more, after the other online routers.
        assert [a for a in asked if a[0] == COORD] == [(COORD, 0), (COORD, 0), (COORD, 2)]
        assert asked[1][0] != COORD
        assert asked.count((R1, 0)) == 1
        assert asked.count((R2, 0)) == 1
        tables = h.core.network_map.state.of(INSTANCE_ID).tables
        assert [n["ieee"] for n in tables[COORD].neighbors] == [R1, R2, E1]
        assert (tables[R1].status, tables[R1].reason) == ("failed", "rejected")
        assert (tables[R2].status, tables[R2].reason) == ("failed", "unknown_device")

    _run(body)


def test_a_single_router_waits_30_s_before_it_is_asked_again() -> None:
    async def body(h: H) -> None:
        await _caps(h, TABLE_CAPS)
        h.z2m.read_answer = _collector
        started = await h.ok("network_map/scan", ieee=R2)
        await h.until(lambda: h.task_state(started["task"]["id"]) == "succeeded")
        params = {"instance_id": INSTANCE_ID, "ieee": R2}
        response = await h.core.api.handle(ApiRequest("1", "network_map/scan", params), WRITER)
        assert response.error is not None
        assert response.error.code.value == "unavailable"
        assert response.error.message.startswith("too_soon_router:")
        assert response.error.message.endswith(" in 30 s")
        assert len(h.z2m.reads) == 1
        # Another router is not held back.
        other = await h.ok("network_map/scan", ieee=R1)
        await h.until(lambda: h.task_state(other["task"]["id"]) == "succeeded")
        h.core.services.clock.advance(30_000)  # type: ignore[attr-defined]
        again = await h.ok("network_map/scan", ieee=R2)
        assert again["started"] is True

    _run(body)
