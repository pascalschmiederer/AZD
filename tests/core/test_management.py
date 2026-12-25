"""Actions sent to Zigbee2MQTT and the bridge request layer (docs/API.md).

Everything runs against a simulated Zigbee2MQTT (test transport); nothing reaches a
network. Covers transactions, coalescing, serialization and timeouts,
the impact table (decision 3), permissions, the replay lock, log level and
restart, and "Vom Gerät abrufen". Writing device management was
removed (tests/core/test_z2m_log.py checks that its commands are unknown).
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.bridge import readable_properties
from azd_core.bridge_requests import (
    BridgeBusyError,
    BridgeClosedError,
    BridgeRequester,
    BridgeTimeoutError,
)
from azd_core.management import (
    TIMEOUTS_S,
    classify_failure,
    parse_publish_failure,
)
from azd_core.ports import InboundMessage, Principal, TransportKind, TransportState
from azd_core.runtime import Core, RuntimeMode
from azd_testing import RecordingTransport
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

BASE = "zigbee2mqtt"
COORD = "0x00124b00000000c0"
LAMP = "0x00124b0000000002"
SENSOR = "0x00124b0000000001"
SWITCH = "0x00124b0000000003"
#: Values that must never appear in a result (sensor values, decision 2026-12-22).
SENSOR_VALUES = (21.437, 55.5, "ON")

#: Impact and permission of every command to Zigbee2MQTT (decision 3 of output/T006_VORSCHLAG.md).
IMPACTS = {
    "device/read": "active",
    "device/read/cancel": "none",
    "bridge/log_level": "none",
    "bridge/restart": "disruptive",
}


def _exposes(count: int) -> list[dict[str, Any]]:
    return [{"type": "numeric", "property": f"attr_{i}", "access": 7} for i in range(count)]


def _inventory(readable: int = 3) -> list[dict[str, Any]]:
    endpoint = {
        "bindings": [],
        "clusters": {"input": ["genOnOff", "genLevelCtrl"], "output": ["genOta"]},
        "scenes": [],
    }
    return [
        {"ieee_address": COORD, "friendly_name": "Coordinator", "type": "Coordinator"},
        {
            "ieee_address": LAMP,
            "friendly_name": "Flur Lampe",
            "type": "Router",
            "power_source": "Mains (single phase)",
            "definition": {"model": "L", "vendor": "V", "exposes": _exposes(readable)},
            "endpoints": {"1": endpoint, "2": endpoint},
        },
        {
            "ieee_address": SENSOR,
            "friendly_name": "Bad Sensor",
            "type": "EndDevice",
            "power_source": "Battery",
            "definition": {
                "model": "S",
                "vendor": "V",
                "exposes": [
                    {"type": "numeric", "property": "temperature", "access": 5},
                    {"type": "numeric", "property": "humidity", "access": 1},
                ],
            },
            "endpoints": {"1": endpoint},
        },
        {
            "ieee_address": SWITCH,
            "friendly_name": "Doppelschalter",
            "type": "Router",
            "power_source": "Mains (single phase)",
            "endpoints": {"1": endpoint, "2": endpoint},
        },
    ]


class Harness:
    """A started core with a simulated Zigbee2MQTT."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M(BASE)
        core.attach_transport(INSTANCE_ID, self.z2m)
        self.events: list[Any] = []
        core.subscribe_updates(self.events.append)
        core.management.time_scale = 0.002  # 10 s -> 20 ms
        core.management.read_block_delay_s = 0.0
        core.management.read_answer_wait_s = 50.0  # * scale = 100 ms

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    async def ok(self, command: str, **params: Any) -> Any:
        result, code = await self.call(command, **params)
        assert code is None, (command, code)
        return result


def _run(make_core: CoreFactory, body: Callable[[Harness], Awaitable[None]], **kw: Any) -> None:
    async def main() -> None:
        harness = Harness(make_core(**kw))
        await harness.core.start()
        await harness.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await harness.z2m.send("bridge/info", {"log_level": "info"}, retained=True)
        await harness.z2m.send("bridge/devices", _inventory(), retained=True)
        await harness.z2m.send(
            "bridge/groups", [{"id": 7, "friendly_name": "Flur", "members": []}], retained=True
        )
        await body(harness)
        await harness.z2m.settle()
        await harness.core.stop()

    asyncio.run(main())


# -- request layer ------------------------------------------------------------


def test_foreign_and_late_answers_are_dropped() -> None:
    async def main() -> None:
        sent: list[tuple[str, dict[str, Any]]] = []

        async def publish(topic: str, payload: bytes) -> None:
            sent.append((topic, json.loads(payload)))

        requester = BridgeRequester(BASE, publish, lambda: 0.0)
        task = asyncio.create_task(requester.mutate("options", {"from": "a"}, 1.0))
        await asyncio.sleep(0)
        transaction = sent[0][1]["transaction"]
        # Foreign transaction, missing transaction, other path: none resolves the request.
        assert not requester.on_response("options", b'{"status":"ok","transaction":"x"}')
        assert not requester.on_response("options", b'{"status":"ok"}')
        body = json.dumps({"status": "ok", "transaction": transaction}).encode()
        assert not requester.on_response("restart", body)
        assert not task.done()
        assert requester.on_response("options", body)
        reply = await task
        assert reply.ok
        assert reply.transaction == transaction
        # Without an answer: own error type; a later answer counts as late, not as ours.
        with pytest.raises(BridgeTimeoutError):
            await requester.mutate("extension/save", {"id": "a"}, 0.01)
        late = sent[-1][1]["transaction"]
        assert not requester.on_response(
            "extension/save", json.dumps({"status": "ok", "transaction": late}).encode()
        )
        assert requester.stats.late == 1
        assert requester.stats.foreign == 3
        assert requester.stats.timeouts == 1
        assert sent[0][0] == f"{BASE}/bridge/request/options"

    asyncio.run(main())


def test_identical_reads_share_one_request() -> None:
    async def main() -> None:
        sent: list[dict[str, Any]] = []

        async def publish(topic: str, payload: bytes) -> None:
            sent.append(json.loads(payload))

        requester = BridgeRequester(BASE, publish, lambda: 0.0)
        first = asyncio.create_task(requester.read("health_check", {}, 1.0))
        second = asyncio.create_task(requester.read("health_check", {}, 1.0))
        for _ in range(3):  # the shared request runs as its own task
            await asyncio.sleep(0)
        assert len(sent) == 1
        answer = {"status": "ok", "data": {"healthy": True}, "transaction": sent[0]["transaction"]}
        requester.on_response("health_check", json.dumps(answer).encode())
        assert (await first).data == (await second).data == {"healthy": True}
        assert requester.stats.coalesced == 1

    asyncio.run(main())


def test_closing_ends_waiting_requests_with_an_error() -> None:
    """A closed layer fails its requests with an error, never a bare cancellation."""

    async def main() -> None:
        async def publish(topic: str, payload: bytes) -> None:
            return None

        requester = BridgeRequester(BASE, publish, lambda: 0.0)
        task = asyncio.create_task(requester.mutate("extension/save", {"id": "a"}, 5.0))
        read = asyncio.create_task(requester.read("health_check", {}, 5.0))
        await asyncio.sleep(0)
        requester.close()
        with pytest.raises(BridgeClosedError):
            await task
        assert not task.cancelled()
        with pytest.raises((BridgeClosedError, asyncio.CancelledError)):
            await read

    asyncio.run(main())


def test_waiting_for_a_busy_device_is_limited(monkeypatch: pytest.MonkeyPatch) -> None:
    async def main() -> None:
        async def publish(topic: str, payload: bytes) -> None:
            return None

        monkeypatch.setattr("azd_core.bridge_requests.MAX_LOCK_WAIT_S", 0.01)
        requester = BridgeRequester(BASE, publish, lambda: 0.0)
        first = asyncio.create_task(requester.mutate("restart", {}, 1.0, lock_key="d"))
        await asyncio.sleep(0)
        with pytest.raises(BridgeBusyError):
            await requester.mutate("extension/save", {}, 1.0, lock_key="d")
        assert requester.stats.sent == 1  # the second request was never sent
        requester.close()
        with pytest.raises(BridgeClosedError):
            await first

    asyncio.run(main())


def test_a_coalesced_read_survives_a_caller_giving_up() -> None:
    async def main() -> None:
        sent: list[dict[str, Any]] = []

        async def publish(topic: str, payload: bytes) -> None:
            sent.append(json.loads(payload))

        requester = BridgeRequester(BASE, publish, lambda: 0.0)
        first = asyncio.create_task(requester.read("health_check", {}, 1.0))
        second = asyncio.create_task(requester.read("health_check", {}, 1.0))
        await asyncio.sleep(0)
        first.cancel()
        await asyncio.sleep(0)
        answer = {"status": "ok", "data": {}, "transaction": sent[0]["transaction"]}
        assert requester.on_response("health_check", json.dumps(answer).encode())
        assert (await second).ok

    asyncio.run(main())


def test_removed_instance_and_lost_connection_are_unavailable(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.answers["restart"] = lambda body: None
        h.core.management.time_scale = 1.0
        task = asyncio.create_task(h.call("bridge/restart"))
        await asyncio.sleep(0.01)
        h.core.management.forget(INSTANCE_ID)
        assert (await task)[1] == "unavailable"

        async def broken(topic: str, payload: bytes, *, retain: bool = False) -> None:
            raise ConnectionError("broker gone")

        h.z2m.publish = broken  # type: ignore[method-assign]
        assert (await h.call("bridge/log_level", level="debug"))[1] == "unavailable"
        read = await h.ok("device/read", ieee=LAMP)
        for _ in range(50):
            read = await h.ok("device/read/result", ieee=LAMP)
            if read["state"] not in ("waiting", "running"):
                break
            await asyncio.sleep(0.01)
        assert read["reason"]["code"] == "not_sent"
        h.z2m.state = lambda: TransportState(connected=False)  # type: ignore[method-assign]
        assert (await h.call("bridge/log_level", level="debug"))[1] == "unavailable"

    _run(make_core, body)


def test_writes_on_one_path_run_one_after_another(make_core: CoreFactory) -> None:
    """Two log level changes are both sent, each with its own answer."""

    async def body(h: Harness) -> None:
        h.z2m.delay_s = 0.01
        h.core.management.time_scale = 1.0
        first = asyncio.create_task(h.ok("bridge/log_level", level="debug"))
        second = asyncio.create_task(h.ok("bridge/log_level", level="info"))
        await asyncio.sleep(0.005)
        assert len(h.z2m.requests) == 1  # the second waits for the first answer
        results = await asyncio.gather(first, second)
        assert [r["status"] for r in results] == ["confirmed", "confirmed"]
        bodies = [b for p, b in h.z2m.requests if p == "options"]
        assert [b["options"]["advanced"]["log_level"] for b in bodies] == ["debug", "info"]
        assert bodies[0]["transaction"] != bodies[1]["transaction"]

    _run(make_core, body)


def test_timeout_and_rejection(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.answers["restart"] = lambda body: None  # Zigbee2MQTT stays silent
        _, code = await h.call("bridge/restart")
        assert code == "timeout"
        h.z2m.answers["options"] = lambda body: ("error", {}, "Invalid option")
        result = await h.ok("bridge/log_level", level="debug")
        assert result["status"] == "rejected"
        assert result["error"] == "Invalid option"

    _run(make_core, body)


# -- impact, permissions, replay ----------------------------------------------------------------


def test_impact_table_matches_system_info(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        info = await h.ok("system/info")
        commands = {c["name"]: c for c in info["commands"]}
        for name, impact in IMPACTS.items():
            assert commands[name]["impact"] == impact, name
            assert commands[name]["permission"] == "write", name
            assert commands[name]["kind"] == "action", name
        assert commands["device/read/result"]["permission"] == "read"

    _run(make_core, body)


def test_readers_may_send_nothing(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        for name in IMPACTS:
            _, code = await h.call(name, READER, ieee=LAMP, level="debug")
            assert code == "forbidden", name
        assert h.z2m.published == []

    _run(make_core, body)


@pytest.mark.parametrize("kind", ["mode", "transport"])
def test_replay_refuses_every_management_command(make_core: CoreFactory, kind: str) -> None:
    """Neither a replay runtime nor a replay transport sends anything."""

    async def main() -> None:
        core = make_core(RuntimeMode.REPLAY if kind == "mode" else RuntimeMode.TEST)
        transport = RecordingTransport(TransportKind.REPLAY)
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await transport.inject(_msg("bridge/devices", _inventory()))
        params = {"instance_id": INSTANCE_ID, "ieee": LAMP, "level": "debug"}
        for name in IMPACTS:
            if name == "device/read/cancel":
                continue  # sends nothing anyway
            response = await core.api.handle(ApiRequest("1", name, params), WRITER)
            assert response.error is not None, name
            assert response.error.code.value == "unavailable", name
        assert transport.published == []
        await core.stop()

    asyncio.run(main())


def _msg(suffix: str, payload: Any) -> InboundMessage:
    return InboundMessage(f"{BASE}/{suffix}", json.dumps(payload).encode(), True, 0)


def test_log_level_and_restart(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        assert (await h.call("bridge/log_level", level="verbose"))[1] == "invalid_request"
        result = await h.ok("bridge/log_level", level="debug")
        assert result["status"] == "confirmed"
        assert h.z2m.requests[-1][1]["options"] == {"advanced": {"log_level": "debug"}}
        # Shown is the level of bridge/info, i.e. only after Zigbee2MQTT confirmed it.
        (summary,) = await h.ok("bridge/summary")
        assert summary["log_level"] == "info"
        await h.z2m.send("bridge/info", {"log_level": "debug"}, retained=True)
        (summary,) = await h.ok("bridge/summary")
        assert summary["log_level"] == "debug"
        assert (await h.ok("bridge/restart"))["status"] == "confirmed"
        assert h.z2m.requests[-1][0] == "restart"
        # Offline Zigbee2MQTT: nothing is sent.
        await h.z2m.send("bridge/state", {"state": "offline"}, retained=True)
        assert (await h.call("bridge/restart"))[1] == "unavailable"
        stats = h.core.status()["instances"][0]["requests"]
        assert stats["sent"] == stats["answered"] == 2

    _run(make_core, body)


# -- "Vom Gerät abrufen" ----------------------------------------------------------------------


def test_readable_properties() -> None:
    item = {
        "definition": {
            "exposes": [
                {"type": "numeric", "property": "temperature", "access": 1},
                {"type": "numeric", "property": "humidity", "access": 5},
                {
                    "type": "light",
                    "features": [
                        {"type": "binary", "property": "state", "access": 7},
                        {"type": "numeric", "property": "brightness", "access": 3},
                    ],
                },
                {
                    "type": "composite",
                    "property": "color",
                    "features": [{"type": "numeric", "property": "x", "access": 7}],
                },
            ]
        }
    }
    assert readable_properties(item) == ("humidity", "state", "color")


def test_read_82_attributes_in_blocks(make_core: CoreFactory) -> None:
    """82 readable attributes, blocks of 8, every answer assigned."""

    async def body(h: Harness) -> None:
        inventory = _inventory(readable=82)
        await h.z2m.send("bridge/devices", inventory, retained=True)

        def answer(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            messages: list[tuple[str, Any]] = []
            for key in keys:
                if key == "attr_81":
                    error = (
                        "Publish 'get' 'attr_81' to 'Flur Lampe' failed: 'Error: Read failed "
                        "(Data request failed with status '(0xcd: NWK_NO_ROUTE)')'"
                    )
                    messages.append(("bridge/logging", {"level": "error", "message": error}))
                else:
                    messages.append((name, {key: 21.437, "linkquality": 120}))
            return messages

        h.z2m.get_answer = answer
        started = await h.ok("device/read", ieee=LAMP)
        assert started["state"] == "running"
        for _ in range(200):
            await asyncio.sleep(0.005)
            result = await h.ok("device/read/result", ieee=LAMP)
            if result["state"] not in ("running", "waiting"):
                break
        assert result["state"] == "answered"
        assert len(h.z2m.gets) == 11  # ceil(82 / 8)
        assert all(len(keys) <= 8 for _, keys in h.z2m.gets)
        attributes = result["attributes"]
        assert (attributes["total"], attributes["answered"], attributes["failed"]) == (82, 81, 1)
        assert attributes["failed_names"] == ["attr_81"]
        assert attributes["unanswered_names"] == []
        assert result["response_ms"] is not None
        text = json.dumps([result, [e.to_dict() for e in h.events]])
        for value in SENSOR_VALUES:
            assert str(value) not in text  # values are dropped, only names count

    _run(make_core, body)


def test_get_failure_with_and_without_the_log_namespace() -> None:
    """Zigbee2MQTT 2.x logs ``z2m: Publish 'get' ...``; 1.x without the namespace."""

    class _Mirror:
        def ieee_for_name(self, name: str) -> str | None:
            return LAMP if name == "Flur Lampe" else None

    tail = (
        "Publish 'get' 'state' to 'Flur Lampe' failed: 'Error: ZCL command "
        'genOnOff.read(["onOff"]) failed (Timeout - 1 after 10000ms)\''
    )
    for prefix in ("", "z2m: ", "z2m:controller: "):
        payload = json.dumps({"level": "error", "message": prefix + tail}).encode()
        failure = parse_publish_failure(_Mirror(), payload)  # type: ignore[arg-type]
        assert failure is not None, prefix
        assert failure[:3] == ("get", "state", LAMP)
        assert failure[3]["code"] == "timeout"
    foreign = "zh: Publish 'get' 'state' to 'Flur Lampe' failed: 'x'"
    other = json.dumps({"level": "error", "message": foreign})
    assert parse_publish_failure(_Mirror(), other.encode()) is None  # type: ignore[arg-type]
    set_line = tail.replace("Publish 'get' 'state'", "Publish 'set' 'read'")
    payload = json.dumps({"level": "error", "message": set_line}).encode()
    published = parse_publish_failure(_Mirror(), payload)  # type: ignore[arg-type]
    assert published is not None
    assert published[:3] == ("set", "read", LAMP)


def test_read_failure_reason_and_no_answer(make_core: CoreFactory) -> None:
    assert classify_failure("x (Data request failed with status '(0xcd: NWK_NO_ROUTE)')") == {
        "code": "no_route",
        "status": "zstack:0xcd",
    }
    assert classify_failure("Timeout - 1 after 10000ms")["code"] == "timeout"

    async def body(h: Harness) -> None:
        h.z2m.get_answer = None  # the device stays silent
        await h.ok("device/read", ieee=LAMP)
        for _ in range(100):
            await asyncio.sleep(0.005)
            result = await h.ok("device/read/result", ieee=LAMP)
            if result["state"] != "running":
                break
        assert result["state"] == "no_answer"
        assert result["reason"] == {"code": "no_answer", "status": None}

    _run(make_core, body)


async def _read_until(h: Harness, ieee: str, *states: str) -> Any:
    async with asyncio.timeout(5):
        while True:
            result = await h.ok("device/read/result", ieee=ieee)
            if result["state"] in states:
                return result
            await asyncio.sleep(0.005)


def test_read_battery_device_is_asked_at_once(make_core: CoreFactory) -> None:
    """A thermostat polls its parent all the time: no waiting for its next report."""

    async def body(h: Harness) -> None:
        h.z2m.get_answer = lambda name, keys: [(name, dict.fromkeys(keys, 55.5))]
        started = await h.ok("device/read", ieee=SENSOR)
        assert started["state"] == "running"
        assert started["battery"] is True
        assert started["attributes"]["total"] == 1  # only "temperature" can be read
        result = await _read_until(h, SENSOR, "answered")
        assert result["ping"]["ok"] is True
        assert h.z2m.gets == [("Bad Sensor", ["temperature"])] * 2  # ping, then the values
        states = [e.data["read"]["state"] for e in h.events if e.type == "device_read_changed"]
        assert "waiting" not in states

    _run(make_core, body)


def test_read_sleeping_battery_device_is_asked_again_on_wake_up(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.ok("device/read", ieee=SENSOR)  # no answer: it sleeps
        result = await _read_until(h, SENSOR, "waiting")
        assert result["ping"] == {"ok": False, "ms": None, "code": "timeout"}
        assert result["expires_at"] is not None
        assert (await h.ok("device/read", ieee=SENSOR))["state"] == "waiting"  # one at a time
        await asyncio.sleep(0.02)
        assert len(h.z2m.gets) == 1  # nothing more is sent while it sleeps
        # Awake for a moment, but too short: AZD keeps waiting for the next time.
        await h.z2m.send("Bad Sensor", {"humidity": 55.5})
        await _read_until(h, SENSOR, "running")
        await _read_until(h, SENSOR, "waiting")
        h.z2m.get_answer = lambda name, keys: [(name, dict.fromkeys(keys, 55.5))]
        await h.z2m.send("Bad Sensor", {"humidity": 55.5})
        result = await _read_until(h, SENSOR, "answered")
        assert result["attributes"]["answered"] == 1
        assert len(h.z2m.gets) == 3
        # Waiting expires: "not awake" (wait_s is scaled in the test).
        h.z2m.get_answer = None
        await h.ok("device/read", ieee=SENSOR, wait_s=60)
        result = await _read_until(h, SENSOR, "expired")
        assert result["reason"]["code"] == "not_awake"
        # Cancel works and sends nothing more.
        await h.ok("device/read", ieee=SENSOR)
        await _read_until(h, SENSOR, "waiting")
        sent = len(h.z2m.gets)
        assert (await h.ok("device/read/cancel", ieee=SENSOR))["state"] == "cancelled"
        await h.z2m.send("Bad Sensor", {"humidity": 55.5})
        assert len(h.z2m.gets) == sent

    _run(make_core, body)


def _climate_sensor() -> dict[str, Any]:
    """A sensor whose values ``/get`` cannot read, but its clusters can."""
    return {
        "ieee_address": SENSOR,
        "friendly_name": "Bad Sensor",
        "type": "EndDevice",
        "power_source": "Battery",
        "definition": {
            "model": "S",
            "vendor": "V",
            "exposes": [
                {"type": "numeric", "property": "temperature", "access": 1},
                {"type": "numeric", "property": "humidity", "access": 1},
                {"type": "numeric", "property": "battery", "access": 1},
                {"type": "numeric", "property": "pressure", "access": 1},
            ],
        },
        "endpoints": {
            "1": {"clusters": {"input": ["genBasic", "msTemperatureMeasurement"], "output": []}},
            "2": {"clusters": {"input": ["msRelativeHumidity", "genPowerCfg"], "output": []}},
        },
    }


def test_values_without_get_are_read_from_their_clusters(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send("bridge/devices", [_climate_sensor()], retained=True)
        detail = await h.ok("device/get", ieee=SENSOR)
        assert detail["readable"] == []
        assert detail["direct_readable"] == ["temperature", "humidity", "battery"]
        names = {"msTemperatureMeasurement": "temperature", "msRelativeHumidity": "humidity"}

        def answer(name: str, body: dict[str, Any]) -> list[tuple[str, Any]]:
            key = names.get(body["read"]["cluster"])
            if key is not None:
                return [("Bad Sensor", {key: 21.437})]
            text = (
                "z2m: Publish 'set' 'read' to 'Bad Sensor' failed: 'Error: Read failed "
                "(Status 'UNSUPPORTED_ATTRIBUTE')'"
            )
            return [("bridge/logging", {"level": "error", "message": text})]

        h.z2m.set_answer = answer
        await h.ok("device/read", ieee=SENSOR)
        result = await _read_until(h, SENSOR, "answered")
        assert result["direct"] is True
        assert result["attributes"]["answered_names"] == ["temperature", "humidity"]
        assert result["attributes"]["failed_names"] == ["battery"]
        assert [name for name, _ in h.z2m.sets] == ["Bad Sensor", "Bad Sensor/2", "Bad Sensor/2"]
        # It only ever reads: no other key than ``read`` is sent.
        assert all(list(body) == ["read"] for _, body in h.z2m.sets)
        assert h.z2m.gets == []
        assert "21.437" not in json.dumps(result)

    _run(make_core, body)


def test_timeouts_cover_every_path() -> None:
    assert set(TIMEOUTS_S) == {"options", "restart"}
