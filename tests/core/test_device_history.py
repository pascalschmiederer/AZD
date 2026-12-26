"""``device/history``: what happened to one device, from data AZD keeps anyway.

Fed over the ingest path of an in-memory core (test mode, nothing is sent anywhere);
events and a finished test are put into their stores directly.
"""

from __future__ import annotations

from typing import Any

from azd_core.api import ApiRequest
from azd_core.model import Certainty, DiagnosticEvent, EventType
from azd_core.operations.model import Task, TaskState
from azd_core.ports import InboundMessage

from .conftest import INSTANCE_ID, READER, CoreFactory
from .test_routing import E1, E2, E3, MINUTE, NAMES, NWK, R1, R2, R3, Net, _run


def _test_task(
    task_id: str, ieee: str, at: int, *, passed: bool, kind: str = "device_test"
) -> Task:
    row = {
        "ieee": ieee,
        "answered": 3 if passed else 0,
        "total": 3,
        "median_ms": 42.0 if passed else None,
        "reason": None if passed else {"code": "no_route", "status": "zstack:0xcd"},
        "verdict": {"passed": passed},
    }
    return Task(
        id=task_id,
        type=kind,
        instance_id=INSTANCE_ID,
        impact="active",
        created_at=at - 5_000,
        target={"ieee": ieee} if kind != "network_test" else {"devices": 2},
        state=TaskState.SUCCEEDED,
        started_at=at - 4_000,
        finished_at=at,
        result={"kind": "devices", "rows": [row, {**row, "ieee": R3}]},
    )


async def _call_error(net: Net, command: str, **params: Any) -> str:
    response = await net.core.api.handle(
        ApiRequest("t", command, {"instance_id": INSTANCE_ID, **params}), READER
    )
    assert response.error is not None
    return str(response.error.code)


def test_history_collects_events_routing_joins_tests_and_availability(
    make_core: CoreFactory,
) -> None:
    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [{"type": "device_join", "ieee": E2, "nwk": NWK[E2], "parent": NWK[R1]}])
        await net.send(t + 1_000, [net.route(E2, [R1])])
        await net.send(t + 2_000, [net.route(E2, [R2, R1])])
        # Another device's changes stay out.
        await net.send(t + 2_500, [net.route(E1, [R3])])
        await net.send(
            t + 3_000, [{"type": "device_join", "ieee": E2, "nwk": NWK[E2], "parent": NWK[R2]}]
        )
        storage = net.core.services.storage
        await storage.append_events(
            [
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.RATING_CHANGED,
                    at=t + 4_000,
                    certainty=Certainty.OBSERVED,
                    summary="rating changed",
                    devices=(E2,),
                    details={"from_level": "normal", "to_level": "warning"},
                ),
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.ADDRESS_CHANGED,
                    at=t + 4_500,
                    certainty=Certainty.OBSERVED,
                    summary="other device",
                    devices=(E1,),
                ),
            ]
        )
        manager = net.core.operations
        manager._add_history(_test_task("t1", E2, t + 5_000, passed=True))
        manager._add_history(_test_task("t2", E1, t + 5_500, passed=False))
        manager._add_history(_test_task("t3", E2, t + 6_000, passed=False, kind="network_test"))
        net.clock.advance(10_000)
        net.core.ingest_bridge(
            INSTANCE_ID,
            InboundMessage(
                f"zigbee2mqtt/{NAMES[E2]}/availability", b'{"state":"offline"}', True, t + 7_000
            ),
        )
        net.clock.advance(5 * MINUTE)
        return await net.call("device/history", ieee=E2, period="1h")

    result = _run(make_core, scenario)
    kinds = [e["kind"] for e in result["entries"]]
    assert result["ieee"] == E2
    assert result["name"] == NAMES[E2]
    assert kinds == [
        "availability",
        "test",
        "test",
        "event",
        "joined",
        "route_changed",
        "parent_changed",
        "parent_changed",
        "joined",
    ]
    at = [e["at"] for e in result["entries"]]
    assert at == sorted(at, reverse=True)
    availability = result["entries"][0]
    assert availability["state"] == "offline"
    # Zigbee2MQTT never said it is online here: only found, not seen changing.
    assert availability["exact"] is False
    tests = [e for e in result["entries"] if e["kind"] == "test"]
    assert [(e["test"], e["passed"]) for e in tests] == [
        ("network_test", False),
        ("device_test", True),
    ]
    assert tests[1]["answered"] == 3
    assert tests[1]["median_ms"] == 42.0
    assert tests[0]["reason"] == {"code": "no_route", "status": "zstack:0xcd"}
    events = [e["event"] for e in result["entries"] if e["kind"] == "event"]
    assert [e["type"] for e in events] == ["rating_changed"]
    routes = [e for e in result["entries"] if e["kind"] == "route_changed"]
    assert routes, "the second route record is a change"
    assert [n["ieee"] for n in routes[0]["to"]] == [R2, R1]
    joins = [e for e in result["entries"] if e["kind"] == "joined"]
    assert [j["parent"]["ieee"] for j in joins] == [R2, R1]
    assert joins[0]["parent"]["name"] == NAMES[R2]
    parents = [e for e in result["entries"] if e["kind"] == "parent_changed"]
    assert parents[0]["parent"]["ieee"] == R2
    assert parents[-1]["previous"] is None
    assert result["joins_complete"] is True
    assert result["truncated"] is False


def test_outage_stays_in_rating_and_history_after_the_return(make_core: CoreFactory) -> None:
    """Five hours offline, then back: the rating still says so."""
    hour = 60 * MINUTE

    async def scenario(net: Net) -> Any:
        def tell(topic: str, state: str, *, retained: bool = False) -> None:
            payload = f'{{"state":"{state}"}}'.encode()
            message = InboundMessage(f"zigbee2mqtt/{topic}", payload, retained, net.clock.now_ms())
            net.core.ingest_bridge(INSTANCE_ID, message)

        availability = f"{NAMES[E2]}/availability"
        await net.hello()
        tell("bridge/state", "online", retained=True)
        tell(availability, "online", retained=True)
        net.clock.advance(hour)
        tell(availability, "offline")
        net.clock.advance(5 * hour)
        during = (await net.call("diagnostics/evaluate", ieee=E2, period="24h"))["devices"][0]
        tell(availability, "online")
        # The same state delivered again is no change.
        tell(availability, "online", retained=True)
        net.clock.advance(hour)
        after = (await net.call("diagnostics/evaluate", ieee=E2, period="24h"))["devices"][0]
        short = (await net.call("diagnostics/evaluate", ieee=E2, period="1h"))["devices"][0]
        history = await net.call("device/history", ieee=E2, period="24h")
        return net.start, during, after, short, history

    start, during, after, short, history = _run(make_core, scenario)
    codes = {r["code"] for r in during["reasons"]}
    assert "offline" in codes
    assert "was_offline" not in codes
    assert after["category"] == "watch"
    (reason,) = [r for r in after["reasons"] if r["code"] == "was_offline"]
    assert reason["values"] == {
        "count": 1,
        "total_ms": 5 * hour,
        "longest_ms": 5 * hour,
        "last_start": start + hour,
        "last_end": start + 6 * hour,
        "last_ms": 5 * hour,
    }
    assert reason["reference"] == {"source": "z2m_availability"}
    assert "was_offline" not in {r["code"] for r in short["reasons"]}
    changes = [e for e in history["entries"] if e["kind"] == "availability"]
    assert [(c["state"], c["exact"]) for c in changes] == [
        ("online", True),
        ("offline", True),
        ("online", False),
    ]


def test_history_limit_period_and_errors(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        for n in range(3):
            await net.send(
                t + n * 1_000,
                [{"type": "device_join", "ieee": E3, "nwk": NWK[E3], "parent": NWK[R1]}],
            )
        net.clock.advance(5 * MINUTE)
        limited = await net.call("device/history", ieee=E3, period="1h", limit=2)
        now = net.clock.now_ms()
        later = await net.call("device/history", ieee=E3, **{"from": now - MINUTE, "to": now})
        empty = await net.call("device/history", ieee=R2, period="1h")
        errors = [
            await _call_error(net, "device/history"),
            await _call_error(net, "device/history", ieee="0x00124b00000000ff"),
            await _call_error(net, "device/history", ieee=E3, limit=0),
            await _call_error(net, "device/history", ieee=E3, period="3d"),
        ]
        return limited, later, empty, errors

    limited, later, empty, errors = _run(make_core, scenario)
    assert len(limited["entries"]) == 2
    assert limited["truncated"] is True
    assert later["entries"] == []
    assert empty["entries"] == []
    assert errors == ["invalid_request", "not_found", "invalid_request", "invalid_request"]


def test_history_is_a_read_only_query_without_effect(make_core: CoreFactory) -> None:
    spec = {s["name"]: s for s in make_core().api.commands()}["device/history"]
    assert (spec["kind"], spec["permission"], spec["impact"]) == ("query", "read", "none")
