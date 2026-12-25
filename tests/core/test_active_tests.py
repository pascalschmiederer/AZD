"""Device, network, wake-up and end-to-end tests, background checks.

Everything runs against a simulated Zigbee2MQTT (test transport) with a manual clock;
nothing reaches a network. Tests wait for pushed task events, never for fixed
times; the bounds only stop a broken test.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from functools import partial
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiEvent, ApiRequest
from azd_core.config import CONFIG_SCHEMA_VERSION, CoreConfig, parse_config
from azd_core.model import (
    CapabilityState,
    DeviceKey,
    Observation,
    ObservationKind,
    Provenance,
    Unit,
)
from azd_core.ports import InboundMessage, Principal, TransportKind
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock, RecordingTransport
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, make_config

BOUND_S = 5.0
BASE = "zigbee2mqtt"
COORD = "0x00124b00000000c0"
LAMP = "0x00124b0000000002"
LAMP2 = "0x00124b0000000004"
SWITCH = "0x00124b0000000003"
SENSOR = "0x00124b0000000001"
SENSOR2 = "0x00124b0000000005"
#: Values that must never appear in a result.
SENSOR_VALUES = (21.437, 55.5, "ON")
NAMES = {LAMP: "Flur Lampe", LAMP2: "Keller Lampe", SWITCH: "Schalter", SENSOR: "Bad Sensor"}
NO_ROUTE = (
    "Publish 'get' '{attr}' to '{name}' failed: 'Error: Read failed "
    "(Data request failed with status '(0xcd: NWK_NO_ROUTE)')'"
)


def _router(ieee: str, name: str, *, readable: bool = True) -> dict[str, Any]:
    exposes = [{"type": "binary", "property": "state", "access": 7}] if readable else []
    return {
        "ieee_address": ieee,
        "friendly_name": name,
        "type": "Router",
        "power_source": "Mains (single phase)",
        "interview_state": "SUCCESSFUL",
        "definition": {"model": "L", "vendor": "V", "exposes": exposes},
    }


def _battery(ieee: str, name: str) -> dict[str, Any]:
    return {
        "ieee_address": ieee,
        "friendly_name": name,
        "type": "EndDevice",
        "power_source": "Battery",
        "definition": {
            "model": "S",
            "vendor": "V",
            "exposes": [{"type": "numeric", "property": "battery", "access": 5}],
        },
    }


def _inventory() -> list[dict[str, Any]]:
    return [
        {"ieee_address": COORD, "friendly_name": "Coordinator", "type": "Coordinator"},
        _router(LAMP, NAMES[LAMP]),
        _router(LAMP2, NAMES[LAMP2]),
        _router(SWITCH, NAMES[SWITCH], readable=False),
        _battery(SENSOR, NAMES[SENSOR]),
        _battery(SENSOR2, "Flur Sensor"),
    ]


def _core(mode: RuntimeMode = RuntimeMode.TEST, config: CoreConfig | None = None) -> Core:
    cfg = config or make_config()
    services = CoreServices(
        clock=ManualClock(),
        storage=MemoryStorage(),
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(mode, cfg, services)


class H:
    """A started core with a simulated Zigbee2MQTT and a log of task events."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M(BASE)
        core.attach_transport(INSTANCE_ID, self.z2m)
        self.tasks: list[dict[str, Any]] = []
        self._changed = asyncio.Event()
        core.subscribe_updates(self._on_event)
        core.active_tests.time_scale = 0.002  # 10 s -> 20 ms
        self.z2m.get_answer = self.answer_all
        self.fail: set[str] = set()
        self.silent: set[str] = set()

    def answer_all(self, name: str, keys: list[str]) -> list[tuple[str, Any]]:
        if name in self.silent:
            return []
        if name in self.fail:
            text = NO_ROUTE.format(attr=keys[0], name=name)
            return [("bridge/logging", {"level": "error", "message": text})]
        return [(name, {k: "ON" for k in keys} | {"linkquality": 120, "temperature": 21.437})]

    def _on_event(self, event: ApiEvent) -> None:
        if event.type == "task_changed":
            self.tasks.append(dict(event.data["task"]))
            self._changed.set()

    async def until(self, check: Callable[[], bool]) -> None:
        async with asyncio.timeout(BOUND_S):
            while not check():
                self._changed.clear()
                await self._changed.wait()

    def last(self, task_id: str) -> dict[str, Any]:
        return dict(next(t for t in reversed(self.tasks) if t["id"] == task_id))

    async def ended(self, task_id: str) -> dict[str, Any]:
        final = {"succeeded", "failed", "cancelled", "timed_out"}
        await self.until(
            lambda: any(t["id"] == task_id and t["state"] in final for t in self.tasks)
        )
        return self.last(task_id)

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        if not command.startswith(("operations/", "system/")):
            params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    async def ok(self, command: str, **params: Any) -> Any:
        result, code = await self.call(command, **params)
        assert code is None, (command, code, result)
        return result

    async def start(self, command: str, **params: Any) -> str:
        answer = await self.ok(command, **params)
        assert answer["started"] is True, answer
        return str(answer["task"]["id"])

    def published_topics(self) -> list[str]:
        return [topic for topic, _payload, _retain in self.z2m.published]


def _run(body: Callable[[H], Awaitable[None]], core: Core | None = None) -> None:
    async def main() -> None:
        h = H(core or _core())
        await h.core.start()
        await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await h.z2m.send("bridge/devices", _inventory(), retained=True)
        await body(h)
        await h.z2m.settle()
        await h.core.stop()

    asyncio.run(main())


def _no_sensor_values(data: Any) -> None:
    text = json.dumps(data)
    for value in SENSOR_VALUES:
        assert json.dumps(value) not in text, value


# -- ---------------------------------------------------------------------------------


def test_commands_are_registered_with_rights_and_impact() -> None:
    async def body(h: H) -> None:
        info = await h.ok("system/info")
        commands = {c["name"]: c for c in info["commands"]}
        expected = {
            "test/device/start": ("action", "write", "active"),
            "test/network/start": ("action", "write", "active"),
            "test/wake/start": ("action", "write", "active"),
            "test/wake/cancel": ("action", "write", "none"),
            "test/e2e/start": ("action", "write", "active"),
            "test/status": ("query", "read", "none"),
            "test/failures": ("query", "read", "none"),
        }
        for name, triple in expected.items():
            spec = commands[name]
            assert (spec["kind"], spec["permission"], spec["impact"]) == triple, name
        for name in (
            "test/device/start",
            "test/network/start",
            "test/wake/start",
            "test/e2e/start",
        ):
            _result, code = await h.call(name, READER, ieee=LAMP)
            assert code == "forbidden", name
        assert (await h.call("test/status", READER))[1] is None
        types = {t["name"] for t in (await h.ok("task/list"))["types"]}
        assert {"device_test", "network_test", "wake_test", "e2e_test"} <= types
        assert h.z2m.gets == []

    _run(body)


@pytest.mark.parametrize("kind", ["mode", "transport"])
def test_replay_refuses_every_test(kind: str) -> None:
    """Neither a replay runtime nor a replay transport sends a test query."""

    async def main() -> None:
        core = _core(RuntimeMode.REPLAY if kind == "mode" else RuntimeMode.TEST)
        transport = RecordingTransport(TransportKind.REPLAY)
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        payload = json.dumps(_inventory()).encode()
        await transport.inject(InboundMessage(f"{BASE}/bridge/devices", payload, True, 0))
        for name, ieee in (
            ("test/device/start", LAMP),
            ("test/network/start", None),
            ("test/wake/start", SENSOR),
            ("test/e2e/start", None),
        ):
            params = {"instance_id": INSTANCE_ID, **({"ieee": ieee} if ieee else {})}
            response = await core.api.handle(ApiRequest("1", name, params), WRITER)
            assert response.error is not None, name
            assert response.error.code.value == "unavailable", name
        assert transport.published == []
        assert core.operations.active() == []
        await core.stop()

    asyncio.run(main())


# -- device test ----------------------------------------------------


def test_device_get_lists_what_can_be_read_on_demand() -> None:
    """``device/get`` names the readable properties; empty when there are none."""

    async def body(h: H) -> None:
        lamp = await h.ok("device/get", ieee=LAMP)
        switch = await h.ok("device/get", ieee=SWITCH)
        assert lamp["readable"] == ["state"]
        assert switch["readable"] == []

    _run(body)


def test_device_test_only_reads_and_lists_every_answer() -> None:
    async def body(h: H) -> None:
        task_id = await h.start("test/device/start", ieee=LAMP)
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        assert task["type"] == "device_test"
        assert task["impact"] == "active"
        # Only reads: three /get of one readable property, nothing else.
        assert h.published_topics() == [f"{BASE}/Flur Lampe/get"] * 3
        assert h.z2m.gets == [("Flur Lampe", ["state"])] * 3
        result = task["result"]
        row = result["rows"][0]
        assert row["ieee"] == LAMP
        assert row["total"] == 3
        assert row["answered"] == 3
        assert [a["ok"] for a in row["answers"]] == [True, True, True]
        assert all(a["code"] is None for a in row["answers"])
        assert row["median_ms"] is not None
        assert result["answered"] == 3
        assert result["unanswered"] == 0
        assert result["failed"] == 0
        # A verdict with its numbers; the test's own query count is its minimum.
        verdict = row["verdict"]
        assert verdict["answers"] == 3
        assert verdict["insufficient"] is False
        assert verdict["passed"] is True
        assert "limits" in verdict
        assert verdict["profile"]["id"] is not None
        # Waiting behind other tasks is kept apart from the answer times.
        assert "queue_ms" in task["times"]
        assert "response_ms" in task["times"]
        assert task["times"]["radio_reason"] == "no_collector_data"
        _no_sensor_values(task)
        _no_sensor_values(await h.ok("test/status"))

    _run(body)


def test_tests_refuse_devices_they_cannot_ask() -> None:
    async def body(h: H) -> None:
        _result, code = await h.call("test/wake/start", ieee=LAMP)
        assert code == "invalid_request"
        _result, code = await h.call("test/device/start", ieee=SWITCH)
        assert code == "invalid_request"  # nothing readable, no collector
        _result, code = await h.call("test/device/start", ieee=COORD)
        assert code == "invalid_request"
        assert h.z2m.gets == []
        assert h.core.operations.active() == []

    _run(body)


def test_failure_codes_in_clear_text_and_offline_only_when_quiet() -> None:
    """NWK_NO_ROUTE with code; "vermutlich offline" only without passive sign."""

    async def body(h: H) -> None:
        h.fail.add("Flur Lampe")
        # Heard just now: not "offline".
        await h.z2m.send("Flur Lampe", {"linkquality": 100})
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        assert row["answered"] == 0
        assert {a["code"] for a in row["answers"]} == {"no_route"}
        assert {a["status"] for a in row["answers"]} == {"zstack:0xcd"}
        assert row["reason"] == {"code": "no_route", "status": "zstack:0xcd"}
        assert row["offline_suspected"] is False
        assert task["result"]["failed"] == 1
        assert task["result"]["no_answer_reasons"] == {"no_route|zstack:0xcd": 1}
        # Quiet for longer than offline_quiet_s: now "vermutlich offline".
        h.core.services.clock.advance(601_000)  # type: ignore[attr-defined]
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["result"]["rows"][0]["offline_suspected"] is True
        # Never heard at all: unknown, not guessed.
        h.fail.add("Keller Lampe")
        task = await h.ended(await h.start("test/device/start", ieee=LAMP2))
        assert task["result"]["rows"][0]["offline_suspected"] is None
        # A silent device gives a classified "timeout" per query.
        h.silent.add("Keller Lampe")
        task = await h.ended(await h.start("test/device/start", ieee=LAMP2))
        assert [a["code"] for a in task["result"]["rows"][0]["answers"]] == ["timeout"] * 3
        # Counted per device and period.
        failures = await h.ok("test/failures")
        per = {d["ieee"]: d["codes"] for d in failures["devices"]}
        assert per[LAMP] == [{"code": "no_route", "status": "zstack:0xcd", "count": 6}]
        assert {c["code"] for c in per[LAMP2]} == {"no_route", "timeout"}
        later = await h.ok("test/failures", since=h.core.services.clock.now_ms() + 1)
        assert later["devices"] == []

    _run(body)


def test_cancel_stops_sending_and_an_exception_frees_everything() -> None:
    """A cancel stops the test; an exception ends it as failed."""

    async def body(h: H) -> None:
        h.silent.add("Flur Lampe")
        h.core.active_tests.time_scale = 1.0  # 10 s answer time: the cancel comes first
        task_id = await h.start("test/device/start", ieee=LAMP)
        await h.until(lambda: len(h.z2m.gets) == 1)
        assert (await h.ok("task/cancel", id=task_id))["cancelled"] is True
        task = await h.ended(task_id)
        assert task["state"] == "cancelled"
        await asyncio.sleep(0.05)
        assert len(h.z2m.gets) == 1  # nothing after the cancel
        assert h.core.operations.radio.holder(INSTANCE_ID) is None
        assert h.core.active_tests.prober.idle

        async def broken(*_a: Any, **_k: Any) -> Any:
            raise RuntimeError("boom")

        h.core.active_tests.time_scale = 0.002
        original = h.core.active_tests.prober.query
        h.core.active_tests.prober.query = broken  # type: ignore[method-assign]
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["state"] == "failed"
        assert task["reason"]["code"] == "internal"
        assert h.core.operations.radio.holder(INSTANCE_ID) is None
        h.core.active_tests.prober.query = original  # type: ignore[method-assign]
        h.silent.clear()
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["state"] == "succeeded"

    _run(body)


def test_radio_time_from_the_collector() -> None:
    """A round trip time of the collector in the query window is the radio time."""

    async def body(h: H) -> None:
        tests = h.core.active_tests
        observed: list[str] = []

        def answer(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            observed.append(name)
            obs = Observation(
                device=DeviceKey(INSTANCE_ID, LAMP),
                at=h.core.services.clock.now_ms(),
                kind=ObservationKind.ROUND_TRIP_TIME,
                value=12.5,
                unit=Unit.MILLISECONDS,
                provenance=Provenance.MEASURED,
                method="collector_request_timer",
            )
            tests.on_collector([obs])
            return [(name, dict.fromkeys(keys, "ON"))]

        h.z2m.get_answer = answer
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        answers = task["result"]["rows"][0]["answers"]
        assert [a["radio_ms"] for a in answers] == [12.5] * 3
        assert task["times"]["radio_ms"] == 12.5

    _run(body)


def test_answer_is_never_faster_than_the_late_radio_time() -> None:
    """Real test 2026-12-23: a message right after the query carries the cached property.

    The radio time of the collector arrives only with its next batch, after the query
    was answered over MQTT; the answer time is corrected to at least that radio time.
    """

    async def body(h: H) -> None:
        tests = h.core.active_tests
        sent_at: list[int] = []

        def answer(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            sent_at.append(h.core.services.clock.now_ms())
            return [(name, dict.fromkeys(keys, "ON"))]  # at once: not the real answer

        async def batch_later() -> None:
            while len(sent_at) < 3:
                await asyncio.sleep(0.005)
            tests.on_collector(
                [
                    Observation(
                        device=DeviceKey(INSTANCE_ID, LAMP),
                        at=at + 1200,
                        kind=ObservationKind.ROUND_TRIP_TIME,
                        value=1200.0,
                        unit=Unit.MILLISECONDS,
                        provenance=Provenance.MEASURED,
                        method="collector_request_timer",
                    )
                    for at in sent_at
                ]
            )

        # The collector counts as present once it delivered a radio time.
        tests.prober._radio_seen[INSTANCE_ID] = h.core.services.clock.monotonic_ms()
        h.z2m.get_answer = answer
        later = asyncio.create_task(batch_later())
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        await later
        answers = task["result"]["rows"][0]["answers"]
        assert [a["radio_ms"] for a in answers] == [1200.0] * 3
        assert all(a["ms"] >= 1200.0 for a in answers)

    _run(body)


# -- devices without a readable value (basic read) ---------------------------

BASIC_READ = {"read": {"cluster": "genBasic", "attributes": ["zclVersion"]}}
#: Failure line of Zigbee2MQTT for a failed ``/set`` (lib/extension/publish.ts).
SET_NO_ROUTE = (
    "z2m: Publish 'set' 'read' to '{name}' failed: 'Error: ZCL command {ieee}/1 "
    'genBasic.read(["zclVersion"], {{"timeout":10000}}) failed (Data request failed with '
    "status '(0xcd: NWK_NO_ROUTE)')'"
)


def _collector_obs(
    h: H, ieee: str, kind: ObservationKind, value: Any, at: int | None = None
) -> Observation:
    at = h.core.services.clock.now_ms() if at is None else at
    if value is None:
        return Observation(
            device=DeviceKey(INSTANCE_ID, ieee),
            at=at,
            kind=kind,
            value=None,
            unit=Unit.MILLISECONDS,
            provenance=Provenance.MEASURED,
            method="collector_request_timer",
            unavailable_reason="request ended with no_ack",
        )
    return Observation(
        device=DeviceKey(INSTANCE_ID, ieee),
        at=at,
        kind=kind,
        value=value,
        unit=Unit.MILLISECONDS if kind is ObservationKind.ROUND_TRIP_TIME else Unit.RAW,
        provenance=Provenance.MEASURED,
        method="collector_request",
    )


def _collector_present(h: H) -> None:
    h.core.active_tests.prober._radio_seen[INSTANCE_ID] = h.core.services.clock.monotonic_ms()


def _request_done(h: H, ieee: str, outcome: str, rtt: float | None, at: int | None = None) -> None:
    """What the core makes of one ``request_done`` of the collector (``at``: its end)."""
    observations = [_collector_obs(h, ieee, ObservationKind.REQUEST_OUTCOME, outcome, at)]
    observations.append(_collector_obs(h, ieee, ObservationKind.ROUND_TRIP_TIME, rtt, at))
    h.core.active_tests.on_collector(observations)


def test_device_without_readable_value_needs_the_collector() -> None:
    """No readable value and no collector: refused with its own code, nothing sent."""

    async def body(h: H) -> None:
        response = await h.core.api.handle(
            ApiRequest("1", "test/device/start", {"instance_id": INSTANCE_ID, "ieee": SWITCH}),
            WRITER,
        )
        assert response.error is not None
        assert response.error.message.startswith("needs_collector:")
        assert h.z2m.published == []
        assert h.core.operations.active() == []
        assert (await h.ok("test/status"))["collector"] is False

    _run(body)


def test_basic_read_answer_is_the_collector_round_trip() -> None:
    """With the collector: only the read of genBasic/zclVersion, time from request_done."""

    async def body(h: H) -> None:
        def answer(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, SWITCH, "ok", 42.0)
            return []  # Zigbee2MQTT publishes no device message for the read

        _collector_present(h)
        h.z2m.set_answer = answer
        assert (await h.ok("test/status"))["collector"] is True
        task_id = await h.start("test/device/start", ieee=SWITCH)
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        assert task["target"]["query"] == "basic_read"
        assert task["target"]["attribute"] == "zclVersion"
        # Exactly the read, nothing else; no /get.
        assert h.published_topics() == [f"{BASE}/Schalter/set"] * 3
        assert [json.loads(p) for _t, p, _r in h.z2m.published] == [BASIC_READ] * 3
        assert h.z2m.gets == []
        row = task["result"]["rows"][0]
        assert (row["query"], row["attribute"]) == ("basic_read", "zclVersion")
        assert row["answered"] == 3
        assert [(a["ms"], a["radio_ms"]) for a in row["answers"]] == [(42.0, 42.0)] * 3
        assert row["verdict"]["passed"] is True
        # No separate share of Zigbee2MQTT and MQTT without an answer over MQTT.
        assert task["times"]["radio_ms"] == 42.0
        assert task["times"]["z2m_ms"] is None
        # A message of the device during the read is no answer.
        h.z2m.set_answer = lambda name, payload: [(name, {"linkquality": 90})]
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        assert [a["code"] for a in task["result"]["rows"][0]["answers"]] == ["timeout"] * 3

    _run(body)


def test_basic_read_failures_from_the_log_and_the_collector() -> None:
    async def body(h: H) -> None:
        _collector_present(h)
        # Failure line of Zigbee2MQTT on bridge/logging (level error).
        text = SET_NO_ROUTE.format(name=NAMES[SWITCH], ieee=SWITCH)
        h.z2m.set_answer = lambda name, payload: [
            ("bridge/logging", {"level": "error", "message": text})
        ]
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        row = task["result"]["rows"][0]
        assert row["answered"] == 0
        assert row["reason"] == {"code": "no_route", "status": "zstack:0xcd"}
        # A failed /get line of the same device does not end the read.
        get_line = NO_ROUTE.format(attr="read", name=NAMES[SWITCH])
        h.z2m.set_answer = lambda name, payload: [
            ("bridge/logging", {"level": "error", "message": get_line})
        ]
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        assert [a["code"] for a in task["result"]["rows"][0]["answers"]] == ["timeout"] * 3

        # A failed request of the collector.
        def no_ack(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, SWITCH, "no_ack", None)
            return []

        h.z2m.set_answer = no_ack
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        answers = task["result"]["rows"][0]["answers"]
        assert [a["code"] for a in answers] == ["mac_no_ack"] * 3

        # A request_done of another device is no answer.
        def other_device(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, LAMP, "ok", 5.0)
            return []

        h.z2m.set_answer = other_device
        _collector_present(h)
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        assert [a["code"] for a in task["result"]["rows"][0]["answers"]] == ["timeout"] * 3

    _run(body)


@pytest.mark.parametrize(
    ("end_offset_ms", "rtt_ms", "answered"),
    [
        # Same clock: began 40 ms after the send.
        (80, 40.0, True),
        # Clock of the Zigbee2MQTT host 1.5 s behind or ahead of the core.
        (-1_460, 40.0, True),
        (1_540, 40.0, True),
        # Began 5 s before the send (e.g. the availability ping): not this query.
        (40, 5_040.0, False),
        # Late request of the previous query: began 12 s earlier, ends now.
        (0, 12_000.0, False),
    ],
)
def test_basic_read_takes_only_requests_begun_after_the_send(
    end_offset_ms: int, rtt_ms: float, answered: bool
) -> None:
    """The begin of the request (end minus round trip) must lie after the send."""

    async def body(h: H) -> None:
        def answer(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            end = h.core.services.clock.now_ms() + end_offset_ms
            _request_done(h, SWITCH, "ok", rtt_ms, at=end)
            return []

        _collector_present(h)
        h.z2m.set_answer = answer
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        answers = task["result"]["rows"][0]["answers"]
        if answered:
            assert [(a["ok"], a["ms"]) for a in answers] == [(True, rtt_ms)] * 3
        else:
            assert [a["code"] for a in answers] == ["timeout"] * 3

    _run(body)


def test_collector_failure_before_the_send_is_not_the_answer() -> None:
    """A failed request without round trip counts only if it ended after the send."""

    async def body(h: H) -> None:
        def earlier(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, SWITCH, "no_route", None, at=h.core.services.clock.now_ms() - 1)
            return []

        _collector_present(h)
        h.z2m.set_answer = earlier
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        assert [a["code"] for a in task["result"]["rows"][0]["answers"]] == ["timeout"] * 3

    _run(body)


@pytest.mark.parametrize("outcome", ["coordinator_timeout", "busy"])
def test_coordinator_outcomes_are_no_device_failure(outcome: str) -> None:
    """Coordinator timeout and busy keep their codes and never count against the device."""

    async def body(h: H) -> None:
        def answer(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, SWITCH, outcome, None)
            return []

        _collector_present(h)
        h.z2m.set_answer = answer
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        row = task["result"]["rows"][0]
        assert [a["code"] for a in row["answers"]] == [outcome] * 3
        assert row["reason"] == {"code": outcome, "status": None}
        assert row["offline_suspected"] is None
        # No rated attempt at all: neither failing nor unreliable.
        assert row["verdict"]["attempts"] == 0
        assert not {"failing", "unreliable"} & set(row["verdict"]["flags"])

    _run(body)


def test_network_test_and_background_include_repeaters_with_the_collector() -> None:
    async def body(h: H) -> None:
        bg = h.core.active_tests.background
        await h.ok("operations/settings/update", background_checks=1)
        assert SWITCH not in bg.candidates(INSTANCE_ID)

        def answer(name: str, payload: dict[str, Any]) -> list[tuple[str, Any]]:
            _request_done(h, SWITCH, "ok", 30.0)
            return []

        _collector_present(h)
        h.z2m.set_answer = answer
        assert SWITCH in bg.candidates(INSTANCE_ID)
        task_id = await h.start("test/network/start")
        task = await h.ended(task_id)
        assert task["target"]["basic_read"] == 1
        rows = {r["ieee"]: r for r in task["result"]["rows"]}
        assert rows[SWITCH]["query"] == "basic_read"
        assert rows[SWITCH]["answered"] == 3
        # Routers with a readable value: unchanged.
        assert rows[LAMP]["query"] == "property"
        assert h.z2m.gets.count(("Flur Lampe", ["state"])) == 3
        assert [n for n, _p in h.z2m.sets] == ["Schalter"] * 3
        assert task["result"]["failed"] == 0
        # A background check of the repeater uses the same read.
        h.core.services.clock.advance(3_600_000)  # type: ignore[attr-defined]
        _collector_present(h)
        bg._live_since[INSTANCE_ID] = 0
        result = await bg.check(INSTANCE_ID, SWITCH)
        assert result is not None
        assert (result["ok"], result["ms"]) == (True, 30.0)
        assert h.z2m.sets[-1] == ("Schalter", BASIC_READ)

    _run(body)


def test_collector_ready_from_recent_batches_unless_round_trips_unsupported() -> None:
    async def body(h: H) -> None:
        tests = h.core.active_tests
        assert tests.collector_ready(INSTANCE_ID) is False
        normalizer = h.core.normalizer(INSTANCE_ID)
        assert normalizer is not None
        normalizer.stats.last_batch_at = h.core.services.clock.now_ms()
        assert tests.collector_ready(INSTANCE_ID) is True
        await h.core.set_capability(INSTANCE_ID, "round_trips", CapabilityState.UNSUPPORTED)
        assert tests.collector_ready(INSTANCE_ID) is False
        await h.core.set_capability(INSTANCE_ID, "round_trips", CapabilityState.AVAILABLE)
        h.core.services.clock.advance(5 * 60_000 + 1)  # type: ignore[attr-defined]
        assert tests.collector_ready(INSTANCE_ID) is False

    _run(body)


# -- network test -----------------------------------------------------


def test_network_test_offline_last_summary_and_limits() -> None:
    async def body(h: H) -> None:
        await h.z2m.send("Flur Lampe/availability", {"state": "offline"}, retained=True)
        h.fail.add("Flur Lampe")
        task_id = await h.start("test/network/start")
        # A second start of the same test is refused with the running task.
        second = await h.ok("test/network/start")
        assert second["started"] is False
        assert second["reason"] == "already_running"
        assert second["task"]["id"] == task_id
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        result = task["result"]
        # Routers only (switch without readable value and without collector is reported,
        # not skipped silently).
        assert [r["ieee"] for r in result["rows"]] == [SWITCH, LAMP2, LAMP]
        assert result["rows"][0]["reason"]["code"] == "needs_collector"
        assert result["rows"][0]["query"] is None
        assert result["rows"][1]["query"] == "property"
        assert result["devices"] == 3
        assert result["answered"] == 3
        assert result["slowest_ms"] is not None
        assert result["median_ms"] is not None
        assert result["failed"] == 2
        assert result["no_answer_reasons"] == {"needs_collector": 1, "no_route|zstack:0xcd": 1}
        assert result["always"] == 1
        # Progress named device and query while it ran.
        progress = [t["progress"] for t in h.tasks if t["id"] == task_id and t["progress"]]
        assert any(p.get("ieee") == LAMP2 and p.get("query") == 1 for p in progress)
        # Lock of 5 min, from the history, with retry_at.
        again = await h.ok("test/network/start")
        assert again == {
            "started": False,
            "reason": "too_soon",
            "task": None,
            "retry_at": task["finished_at"] + 300_000,
        }
        status = await h.ok("test/status")
        assert status["network_test_retry_at"] == task["finished_at"] + 300_000
        assert status["last"]["network_test"]["id"] == task_id
        h.core.services.clock.advance(300_000)  # type: ignore[attr-defined]
        assert (await h.ok("test/network/start"))["started"] is True

    _run(body)


def test_network_test_lock_survives_a_restart(tmp_path: Any) -> None:
    """Mindestabstand persistent: the lock comes from the journaled history."""

    async def main() -> None:
        storage = MemoryStorage()
        storage.path = tmp_path / "azd.db"  # type: ignore[attr-defined]
        clock = ManualClock()

        def make() -> Core:
            cfg = make_config()
            services = CoreServices(
                clock=clock,
                storage=storage,
                config_store=MemoryConfigStore(cfg.to_dict()),
                events=LocalEventBus(),
                authorizer=PermissionAuthorizer(),
                tasks=AsyncioTaskRunner(),
            )
            return Core(RuntimeMode.TEST, cfg, services)

        h = H(make())
        await h.core.start()
        await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await h.z2m.send("bridge/devices", _inventory(), retained=True)
        await h.ended(await h.start("test/network/start", ieees=[LAMP]))
        await h.core.stop()
        h2 = H(make())
        await h2.core.start()
        await h2.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await h2.z2m.send("bridge/devices", _inventory(), retained=True)
        again = await h2.ok("test/network/start")
        assert again["reason"] == "too_soon"
        assert again["retry_at"] is not None
        await h2.core.stop()

    asyncio.run(main())


def test_selection_is_checked() -> None:
    async def body(h: H) -> None:
        assert (await h.call("test/network/start", ieees=[SENSOR]))[1] == "invalid_request"
        assert (await h.call("test/network/start", ieees=[]))[1] == "invalid_request"
        assert (await h.call("test/network/start", ieees=["0x00124b00000000ff"]))[1] == "not_found"
        task = await h.ended(await h.start("test/network/start", ieees=[LAMP2]))
        assert [r["ieee"] for r in task["result"]["rows"]] == [LAMP2]
        assert task["target"]["selection"] is True

    _run(body)


def test_background_never_slips_into_a_test_and_waits_for_the_radio() -> None:
    """While a test holds the radio, no background check runs."""

    async def body(h: H) -> None:
        await h.ok("operations/settings/update", background_checks=1)
        await h.ok(
            "diagnostics/device/save", ieee=LAMP, profile="auto", settings={"background": True}
        )
        bg = h.core.active_tests.background
        # Every mains device is a candidate; the others are excluded by their profile.
        for other in bg.candidates(INSTANCE_ID):
            if other != LAMP:
                await h.ok(
                    "diagnostics/device/save",
                    ieee=other,
                    profile="auto",
                    settings={"background": False},
                )
        assert bg.candidates(INSTANCE_ID) == [LAMP]
        h.core.services.clock.advance(60_000)  # type: ignore[attr-defined]
        bg._live_since[INSTANCE_ID] = 0  # settled
        h.silent.add("Keller Lampe")
        h.core.active_tests.time_scale = 1.0
        task_id = await h.start("test/network/start", ieees=[LAMP2])
        await h.until(lambda: len(h.z2m.gets) == 1)
        assert await bg.tick(INSTANCE_ID) is None
        assert bg.describe(INSTANCE_ID)["paused"] == "task_active"
        await h.ok("task/cancel", id=task_id)
        await h.ended(task_id)
        # 15 s quiet after a task.
        assert await bg.tick(INSTANCE_ID) is None
        assert bg.describe(INSTANCE_ID)["paused"] == "after_task"
        h.core.services.clock.advance(16_000)  # type: ignore[attr-defined]
        h.core.active_tests.time_scale = 0.002
        checked = await bg.tick(INSTANCE_ID)
        assert checked is not None
        assert checked["ieee"] == LAMP
        assert checked["ok"] is True
        # Only the profile device, and not again before the interval.
        h.core.services.clock.advance(3_000)  # type: ignore[attr-defined]
        assert await bg.tick(INSTANCE_ID) is None
        h.core.services.clock.advance(3_600_000)  # type: ignore[attr-defined]  # default interval 1 h
        assert (await bg.tick(INSTANCE_ID) or {}).get("ieee") == LAMP
        assert bg.describe(INSTANCE_ID)["checks"] == 2
        # Background checks are no tasks (no flood in "Verlauf").
        history = await h.ok("task/history")
        assert all(t["type"] != "background_check" for t in history["tasks"])

    _run(body)


def test_background_is_off_by_default_and_interval_is_bounded() -> None:
    """Off by default; 60..3600 s, outside refused."""

    async def body(h: H) -> None:
        bg = h.core.active_tests.background
        assert bg.enabled is False
        await h.ok(
            "diagnostics/device/save", ieee=LAMP, profile="auto", settings={"background": True}
        )
        h.core.services.clock.advance(60_000)  # type: ignore[attr-defined]
        assert await bg.tick(INSTANCE_ID) is None
        assert bg.describe(INSTANCE_ID)["paused"] == "off"
        assert h.z2m.gets == []
        for bad in (59, 86_401):
            assert (await h.call("operations/settings/update", background_interval_s=bad))[
                1
            ] == "invalid_request"
        for good in (60, 3600, 86_400):
            await h.ok("operations/settings/update", background_interval_s=good)
        # Global on: every mains device counts without a profile setting (real test
        # 2026-12-23); a profile can only exclude a device.
        await h.ok("diagnostics/device/save", ieee=LAMP, profile="auto", settings={})
        await h.ok("operations/settings/update", background_checks=1)
        assert LAMP in bg.candidates(INSTANCE_ID)
        await h.ok(
            "diagnostics/device/save", ieee=LAMP, profile="auto", settings={"background": False}
        )
        assert LAMP not in bg.candidates(INSTANCE_ID)

    _run(body)


async def _kept_state_core(storage: MemoryStorage, clock: ManualClock) -> H:
    """A started core whose state files lie next to ``storage.path``."""
    cfg = make_config()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    h = H(Core(RuntimeMode.TEST, cfg, services))
    await h.core.start()
    await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
    await h.z2m.send("bridge/devices", _inventory(), retained=True)
    return h


async def _stop(h: H) -> None:
    await h.z2m.settle()
    await h.core.stop()


async def _two_background_checks(h: H, clock: ManualClock, state_file: Any) -> None:
    """One answered and one failed check; the file follows late and once."""
    await h.ok("operations/settings/update", background_checks=1)
    bg = h.core.active_tests.background
    assert bg.candidates(INSTANCE_ID) == [LAMP, LAMP2]
    clock.advance(60_000)
    bg._live_since[INSTANCE_ID] = 0  # settled
    h.fail.add(NAMES[LAMP2])
    assert (await bg.tick(INSTANCE_ID) or {}).get("ieee") == LAMP
    # Not written at once: the write waits and takes later changes along.
    assert not state_file.exists()
    clock.advance(1_800_000)  # spacing: interval / 2 candidates
    failed = await bg.tick(INSTANCE_ID)
    assert failed is not None
    assert (failed["ieee"], failed["code"]) == (LAMP2, "no_route")
    async with asyncio.timeout(BOUND_S):
        while not state_file.exists():
            await asyncio.sleep(0.005)
    written = state_file.stat().st_mtime_ns
    # Nothing changed: no further write.
    await asyncio.sleep(0.05)
    await bg.save()
    assert state_file.stat().st_mtime_ns == written
    # An instance stopping (HA entry reload) keeps the results.
    bg.forget(INSTANCE_ID)
    assert bg.describe(INSTANCE_ID)["checks"] == 2


def test_background_results_survive_a_restart(tmp_path: Any, monkeypatch: Any) -> None:
    """Results, last checks and counters are kept in azd-background.json, written
    late and only after a change; a broken file is set aside."""
    from azd_core.active_tests import background as bg_module  # noqa: PLC0415

    monkeypatch.setattr(bg_module, "SAVE_DELAY_S", 5.0)  # x time_scale 0.002 = 10 ms
    state_file = tmp_path / "azd-background.json"

    async def main() -> None:
        storage = MemoryStorage()
        storage.path = tmp_path / "azd.db"  # type: ignore[attr-defined]
        clock = ManualClock()
        h = await _kept_state_core(storage, clock)
        await _two_background_checks(h, clock, state_file)
        await _stop(h)

        h = await _kept_state_core(storage, clock)
        bg = h.core.active_tests.background
        described = bg.describe(INSTANCE_ID)
        assert described["persistent"] is True
        assert described["checks"] == 2
        assert (described["last"]["ieee"], described["last"]["code"]) == (LAMP2, "no_route")
        failures = await h.ok("test/failures")
        assert failures["devices"][0]["ieee"] == LAMP2
        assert failures["devices"][0]["codes"][0]["code"] == "no_route"
        # The kept last checks hold the interval: no router is due right after the start.
        assert bg.due(INSTANCE_ID, [LAMP, LAMP2]) is None
        # Other instances deleted while AZD was not running go; the configured one stays.
        bg._checks["deleted-instance"] = 1
        bg.keep_only({INSTANCE_ID})
        assert "deleted-instance" not in bg._checks
        assert bg.describe(INSTANCE_ID)["checks"] == 2
        await _stop(h)

        # A clock that ran ahead before the restart: times after "now" are cut back.
        data = json.loads(state_file.read_text(encoding="utf-8"))
        kept = data["instances"][INSTANCE_ID]
        kept["last_check"][LAMP] = clock.now_ms() + 86_400_000
        kept["results"][0][0] = clock.now_ms() + 86_400_000
        state_file.write_text(json.dumps(data), encoding="utf-8")
        h = await _kept_state_core(storage, clock)
        bg = h.core.active_tests.background
        assert bg._last_check[(INSTANCE_ID, LAMP)] == clock.now_ms()
        assert [ieee for ieee, _ in bg.results(INSTANCE_ID, None)] == [LAMP2]
        # Deleting the instance removes its kept results.
        bg.remove(INSTANCE_ID)
        assert bg.describe(INSTANCE_ID)["checks"] == 0
        await _stop(h)
        assert json.loads(state_file.read_text(encoding="utf-8"))["instances"] == {}

        state_file.write_text("{broken", encoding="utf-8")
        h = await _kept_state_core(storage, clock)
        bg = h.core.active_tests.background
        assert bg.load_error is not None
        assert bg.describe(INSTANCE_ID)["load_error"] == bg.load_error
        assert bg.describe(INSTANCE_ID)["checks"] == 0
        assert (tmp_path / "azd-background.json.broken").exists()
        await _stop(h)

    asyncio.run(main())


# -- wake-up test ------------------------------------------------------------


def _asleep_now(h: H, task_id: str, sample: int) -> bool:
    return _asleep(h.last(task_id), sample)


def _samples(h: H, task_id: str, count: int) -> bool:
    return bool((h.last(task_id).get("result") or {}).get("samples") == count)


def _asleep(task: dict[str, Any], sample: int) -> bool:
    wait = task.get("wait") or {}
    return wait.get("code") == "device_asleep" and wait.get("sample") == sample


def test_wake_test_waits_passively_then_measures() -> None:
    async def body(h: H) -> None:
        task_id = await h.start("test/wake/start", ieee=SENSOR)
        await h.until(lambda: (h.last(task_id).get("wait") or {}).get("code") == "device_asleep")
        # Waiting for the device holds no radio and sends nothing.
        assert h.core.operations.radio.holder(INSTANCE_ID) is None
        assert h.z2m.gets == []
        for sample in range(1, 4):
            await h.until(partial(_asleep_now, h, task_id, sample))
            h.core.services.clock.advance(10)  # type: ignore[attr-defined]
            await h.z2m.send("Bad Sensor", {"battery": 80})  # the device wakes up
            await h.until(partial(_samples, h, task_id, sample))
            # The answer itself triggers no follow-up query.
            assert len(h.z2m.gets) == sample
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        assert h.z2m.gets == [("Bad Sensor", ["battery"])] * 3
        result = task["result"]
        assert result["samples"] == 3
        assert result["answered"] == 3
        samples = result["device"]["samples"]
        assert all(s["ok"] and s["woke_at"] is not None for s in samples)
        assert "wake_wait_ms" in samples[0]
        assert "radio_wait_ms" in samples[0]
        _no_sensor_values(task)

    _run(body)


def test_wake_test_ends_with_no_answer_after_three() -> None:
    async def body(h: H) -> None:
        h.silent.add("Bad Sensor")
        task_id = await h.start("test/wake/start", ieee=SENSOR)
        for sample in range(1, 4):
            await h.until(partial(_asleep_now, h, task_id, sample))
            h.core.services.clock.advance(10)  # type: ignore[attr-defined]  # past the quiet time
            await h.z2m.send("Bad Sensor", {"battery": 80})
            await h.until(partial(_samples, h, task_id, sample))
        task = await h.ended(task_id)
        assert task["state"] == "failed"
        assert task["reason"]["code"] == "no_answer"
        assert task["result"]["unanswered"] == 3
        assert [s["code"] for s in task["result"]["device"]["samples"]] == ["timeout"] * 3

    _run(body)


def test_wake_test_limits_duplicates_cancel_and_timeout() -> None:
    """At most 5 waiting, one per device, cancel without test, timeout."""

    async def body(h: H) -> None:
        # Cancel without a running test: false, no error.
        assert await h.ok("test/wake/cancel", ieee=SENSOR) == {"cancelled": False, "task_id": None}
        first = await h.start("test/wake/start", ieee=SENSOR)
        again = await h.ok("test/wake/start", ieee=SENSOR)
        assert again["started"] is False
        assert again["reason"] == "already_running"
        await h.ok("operations/settings/update", max_wake_waiting=2)
        await h.start("test/wake/start", ieee=SENSOR2)
        full = await h.ok("test/wake/start", ieee=SENSOR)
        assert full["reason"] in ("already_running", "wake_limit")
        assert h.core.active_tests.wake_slots_used() == 2
        # A ping of a sleeping device shares the limit: asked once, then it does not wait.
        h.silent.add("Bad Sensor")
        ping = await h.ended(await h.start("test/device/start", ieee=SENSOR))
        assert ping["reason"]["code"] == "wake_limit"
        sent = len(h.z2m.gets)
        cancelled = await h.ok("test/wake/cancel", ieee=SENSOR)
        assert cancelled == {"cancelled": True, "task_id": first}
        assert (await h.ended(first))["state"] == "cancelled"
        assert h.core.active_tests.wake_slots_used() == 1
        # The time limit: wake_test_max_s (min 60 s) scaled to 120 ms.
        await h.ok("operations/settings/update", max_wake_waiting=5)
        task_id = await h.start("test/wake/start", ieee=SENSOR)
        task = await h.ended(task_id)
        assert task["state"] == "timed_out"
        assert task["reason"]["code"] == "timeout"
        assert len(h.z2m.gets) == sent  # a wake-up test alone sends nothing

    _run(body)


def test_wake_start_failure_leaves_no_arming_state() -> None:
    async def body(h: H) -> None:
        await h.z2m.send("bridge/state", {"state": "offline"}, retained=True)
        assert (await h.call("test/wake/start", ieee=SENSOR))[1] == "unavailable"
        assert h.core.active_tests.wake_slots_used() == 0
        assert h.core.active_tests.prober.idle
        assert (await h.ok("test/status"))["tasks"] == []

    _run(body)


def test_slow_wake_answers_are_never_slow() -> None:
    """Slow wake-up answers stay in the wake-up result, never as ``slow``."""

    async def body(h: H) -> None:
        settings = {
            "min_samples": 1,
            "response_ms": 1,
            "response_p95_ms": 1,
            "watch_ms": 1,
            "watch_p95_ms": 1,
        }
        await h.ok("diagnostics/device/save", ieee=SENSOR, profile="auto", settings=settings)
        await h.ok("diagnostics/device/save", ieee=LAMP, profile="auto", settings=settings)
        clock = h.core.services.clock

        def slow(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            clock.advance(50)  # type: ignore[attr-defined]
            return [(name, dict.fromkeys(keys, 1))]

        h.z2m.get_answer = slow
        await h.ok("operations/settings/update", wake_test_samples=1)
        task_id = await h.start("test/wake/start", ieee=SENSOR)
        await h.until(lambda: (h.last(task_id).get("wait") or {}).get("code") == "device_asleep")
        await h.z2m.send("Bad Sensor", {"battery": 80})
        verdict = (await h.ended(task_id))["result"]["device"]["verdict"]
        assert "slow" not in verdict["flags"]
        assert "slow" in verdict["wake_only"]
        # The same answer time on a mains device is "slow".
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert "slow" in task["result"]["rows"][0]["verdict"]["flags"]

    _run(body)


# -- end-to-end test ----------------------------------------------------------------


def test_e2e_test_measures_sections_and_reports_a_failure() -> None:
    async def body(h: H) -> None:
        status = await h.ok("test/status")
        target = status["e2e_target"]
        assert target in (LAMP, LAMP2)
        task = await h.ended(await h.start("test/e2e/start"))
        assert task["state"] == "succeeded"
        sections = task["result"]["sections"]
        assert sections["mqtt_reason"] == "not_separable"
        assert sections["mqtt_ms"] is None
        assert sections["radio_reason"] == "no_collector_data"
        h.fail.update({"Flur Lampe", "Keller Lampe"})
        task = await h.ended(await h.start("test/e2e/start"))
        assert task["state"] == "failed"
        assert task["reason"]["code"] == "no_route"
        assert h.core.active_tests.last_e2e[INSTANCE_ID]["ok"] is False
        events = await h.ok("event/list", types=["test_failed"])
        items = events["events"] if isinstance(events, dict) else events
        assert any(e["details"].get("test") == "e2e_test" for e in items)

    _run(body)


# -- device read follows the wake-up test --------------------------------


def test_max_active_reads_is_a_setting() -> None:
    async def body(h: H) -> None:
        current = (await h.ok("operations/settings"))["settings"]
        assert current["max_active_reads"] == 10
        assert current["device_test_queries"] == 3
        assert current["network_test_min_interval_s"] == 300
        assert current["wake_test_max_s"] == 600
        assert current["wake_test_samples"] == 3
        assert current["background_checks"] == 0
        for key, bad in (
            ("device_test_queries", 0),
            ("device_test_queries", 11),
            ("wake_test_max_s", 59),
        ):
            change: dict[str, Any] = {key: bad}
            assert (await h.call("operations/settings/update", **change))[1] == "invalid_request"

    _run(body)


def test_config_accepts_new_operation_settings() -> None:
    cfg = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [],
            "operations": {"background_checks": 1, "background_interval_s": 60},
        }
    )
    assert cfg.operations.background_checks == 1
    assert cfg.to_dict()["operations"]["background_interval_s"] == 60


def test_late_failure_is_kept_with_its_query_and_never_moves_to_the_next() -> None:
    """Zigbee2MQTT reports an unreachable router only after the answer time limit: the
    late failure gives the code of its own query."""

    async def body(h: H) -> None:
        loop = asyncio.get_running_loop()
        pending: list[asyncio.Task[None]] = []

        def late(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            message = {"level": "error", "message": NO_ROUTE.format(attr=keys[0], name=name)}
            # After the time limit (20 ms) but inside the drain window (40 ms).
            loop.call_later(
                0.03,
                lambda: pending.append(loop.create_task(h.z2m.send("bridge/logging", message))),
            )
            return []

        h.z2m.get_answer = late
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        assert [a["code"] for a in row["answers"]] == ["no_route"] * 3
        assert [a["status"] for a in row["answers"]] == ["zstack:0xcd"] * 3
        await asyncio.gather(*pending)

    _run(body)


def test_no_late_wait_for_routers_already_offline_at_the_start() -> None:
    """The late wait of 20 s after the time limit is left out for a router that was
    reported offline before the test started (coordinator decision of 2026-12-23); it is
    asked once, so its late failure cannot land on a later query."""

    async def body(h: H) -> None:
        prober = h.core.active_tests.prober
        query = prober.query
        drains: dict[str, list[float]] = {}

        async def recording(mirror: Any, instance_id: str, ieee: str, *args: Any, **kw: Any) -> Any:
            drains.setdefault(ieee, []).append(kw.get("drain_s", 0.0))
            return await query(mirror, instance_id, ieee, *args, **kw)

        prober.query = recording  # type: ignore[method-assign]
        await h.z2m.send("Flur Lampe/availability", {"state": "offline"}, retained=True)
        loop = asyncio.get_running_loop()
        pending: list[asyncio.Task[None]] = []

        def answer(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            if name == "Flur Lampe":
                # Zigbee2MQTT reports the unreachable router only after the time limit.
                message = {"level": "error", "message": NO_ROUTE.format(attr=keys[0], name=name)}
                loop.call_later(
                    0.05,
                    lambda: pending.append(loop.create_task(h.z2m.send("bridge/logging", message))),
                )
            return []

        h.z2m.get_answer = answer
        task_id = await h.start("test/network/start", ieees=[LAMP, LAMP2])
        task = await h.ended(task_id)
        await asyncio.gather(*pending)
        assert task["state"] == "succeeded"
        scale = h.core.active_tests.time_scale
        # Asked once without late wait; no second query could take the late failure.
        assert drains[LAMP] == [0.0]
        assert drains[LAMP2] == [pytest.approx(20.0 * scale)] * 3
        rows = {r["ieee"]: r for r in task["result"]["rows"]}
        assert [a["code"] for a in rows[LAMP]["answers"]] == ["timeout"]
        assert rows[LAMP]["verdict"] is None or rows[LAMP]["verdict"]["attempts"] == 1
        late = {
            t["progress"]["ieee"]: t["progress"]["late_ms"]
            for t in h.tasks
            if t["id"] == task_id and (t["progress"] or {}).get("query")
        }
        assert late == {LAMP: 0, LAMP2: 20_000}

    _run(body)


# -- read channel of the collector ----------------------------------------------------

REQUEST_TOPIC = f"{BASE}/bridge/azd/request"


async def _collector_caps(
    h: H, caps: dict[str, str], *, run: str = "run-1", version: str = "0.2.0", seq: int = 0
) -> None:
    """A collector batch with a capability report, as the core receives it."""
    now = h.core.services.clock.now_ms()
    batch = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": run, "version": version},
        "seq": seq,
        "sent_at": now,
        "events": [{"type": "capabilities", "t": now, "caps": caps, "reasons": {}}],
    }
    topic = f"{BASE}/bridge/azd/events"
    await h.z2m.inject(InboundMessage(topic, json.dumps(batch).encode(), False, now))


async def _channel_on(h: H, *, run: str = "run-1", seq: int = 0) -> None:
    await _collector_caps(
        h,
        {"frames": "available", "round_trips": "available", "read_requests": "available"},
        run=run,
        seq=seq,
    )


def _response(body: dict[str, Any], **fields: Any) -> dict[str, Any]:
    """The collector's answer to one request (``ok`` with 12.5 ms unless overridden)."""
    return {
        "schema": "azd.collector.response",
        "version": 1,
        "collector": {"id": "run-1", "version": "0.2.0"},
        "id": body["id"],
        "t": 0,
        "ieee": body["ieee"],
        "ok": True,
        "ms": 12.5,
    } | fields


def test_device_test_over_the_read_channel_with_request_ids() -> None:
    """With the channel: one request per query with its own id, the collector's read only."""

    async def body(h: H) -> None:
        await _channel_on(h)
        h.z2m.read_answer = lambda req: [("bridge/azd/response", _response(req))]
        status = await h.ok("test/status")
        assert status["channel"] == "collector"
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["state"] == "succeeded"
        assert (task["target"]["query"], task["target"]["attribute"]) == (
            "collector_read",
            "zclVersion",
        )
        # Nothing over Zigbee2MQTT: no /get, no /set; only the read channel.
        assert h.published_topics() == [REQUEST_TOPIC] * 3
        assert h.z2m.gets == []
        assert h.z2m.sets == []
        ids = [r["id"] for r in h.z2m.reads]
        assert len(set(ids)) == 3
        for request in h.z2m.reads:
            assert set(request) == {"id", "action", "ieee", "timeout_ms"}
            assert (request["action"], request["ieee"], request["timeout_ms"]) == (
                "read_zcl_version",
                LAMP,
                10_000,
            )
        row = task["result"]["rows"][0]
        assert (row["query"], row["fallback"], row["answered"]) == ("collector_read", False, 3)
        assert [a["radio_ms"] for a in row["answers"]] == [12.5] * 3
        assert all(a["ms"] >= 12.5 for a in row["answers"])
        assert task["times"]["radio_ms"] == 12.5
        assert task["times"]["z2m_ms"] is None  # the answer did not pass Zigbee2MQTT
        # A device without a readable value is tested the same way.
        task = await h.ended(await h.start("test/device/start", ieee=SWITCH))
        assert task["result"]["rows"][0]["answered"] == 3

    _run(body)


def test_reports_pings_and_cached_states_never_answer_the_channel() -> None:
    """Only the collector's answer with the open id counts as the test answer."""

    async def body(h: H) -> None:
        await _channel_on(h)
        name = NAMES[LAMP]

        def noise(req: dict[str, Any]) -> list[tuple[str, Any]]:
            # A request of someone else (the availability ping) ends during the query.
            _request_done(h, LAMP, "ok", 5.0)
            return [
                # A report, as Zigbee2MQTT with cache_state publishes it: every key.
                (name, {"state": "ON", "zclVersion": 8, "linkquality": 120}),
                (f"{name}/availability", {"state": "online"}),
                ("bridge/logging", {"level": "info", "message": "ping ok"}),
                # Answers that are not ours: another id, another device, retained,
                # no schema.
                ("bridge/azd/response", _response(req, id="f" * 32)),
                ("bridge/azd/response", _response(req, ieee=LAMP2)),
                ("bridge/azd/response", _response(req, schema="azd.other")),
            ]

        h.z2m.read_answer = noise
        h.silent.add(NAMES[LAMP])  # the fallback gets no answer either
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        first = row["answers"][0]
        assert (first["ok"], first["code"], first["query"]) == (
            False,
            "channel_timeout",
            "collector_read",
        )
        assert len(h.z2m.reads) == 1
        # A silent channel is no failure of the device; the rest of the run switched
        # to the fallback, visibly.
        assert (row["channel_lost"], row["query"], row["fallback"]) == (True, "property", True)
        assert [a["query"] for a in row["answers"][1:]] == ["property", "property"]
        assert task["result"]["channel_lost"] is True
        assert row["reasons"]["channel_timeout"] == 1
        h.silent.clear()

        # A retained answer with the right id does not count either.
        async def retained(req: dict[str, Any]) -> None:
            data = json.dumps(_response(req)).encode()
            await h.z2m.inject(InboundMessage(f"{BASE}/bridge/azd/response", data, True, 0))

        def answer_retained(req: dict[str, Any]) -> list[tuple[str, Any]]:
            asyncio.get_running_loop().create_task(retained(req))
            return []

        h.z2m.read_answer = answer_retained
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["result"]["rows"][0]["answers"][0]["code"] == "channel_timeout"

    _run(body)


def test_channel_failures_keep_their_code_and_late_answers_never_move_on() -> None:
    async def body(h: H) -> None:
        await _channel_on(h)
        codes = iter(["no_route", "timeout", "channel_busy"])
        h.z2m.read_answer = lambda req: [
            ("bridge/azd/response", _response(req, ok=False, ms=None, code=next(codes)))
        ]
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        assert [a["code"] for a in row["answers"]] == ["no_route", "timeout", "channel_error"]
        assert row["reasons"] == {"no_route": 1, "timeout": 1, "channel_error": 1}

        # A query stays unanswered (the run then switches to the fallback); its late
        # answer arrives with the request of the next run and must not count for it.
        first: list[dict[str, Any]] = []

        def late(req: dict[str, Any]) -> list[tuple[str, Any]]:
            if not first:
                first.append(req)
                return []
            return [("bridge/azd/response", _response(first[0]))]

        h.z2m.read_answer = late
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        assert task["result"]["rows"][0]["answers"][0]["code"] == "channel_timeout"
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        answers = task["result"]["rows"][0]["answers"]
        assert answers[0]["code"] == "channel_timeout"
        assert len(h.z2m.reads) == 3 + 2  # one channel query per run, then the fallback

    _run(body)


def test_without_the_channel_the_fallback_is_used_and_shown() -> None:
    """An old collector (no ``read_requests``) or none: ``/get`` as visible fallback."""

    async def body(h: H) -> None:
        await _collector_caps(h, {"frames": "available", "round_trips": "available"})
        assert (await h.ok("test/status"))["channel"] == "z2m_get"
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        assert (row["query"], row["fallback"], row["answered"]) == ("property", True, 3)
        assert h.z2m.reads == []
        assert REQUEST_TOPIC not in h.published_topics()
        # A newer collector offered the channel, an older one replaced it: its report
        # without ``read_requests`` makes the stale entry void.
        await _channel_on(h, seq=1)
        assert h.core.active_tests.channel_ready(INSTANCE_ID) is True
        h.core.services.clock.advance(1_000)  # type: ignore[attr-defined]
        await _collector_caps(h, {"frames": "available"}, run="run-2")
        assert h.core.active_tests.channel_ready(INSTANCE_ID) is False
        # No batch for five minutes: the collector is gone.
        await _channel_on(h, run="run-3")
        assert h.core.active_tests.channel_ready(INSTANCE_ID) is True
        h.core.services.clock.advance(5 * 60_000 + 1)  # type: ignore[attr-defined]
        assert h.core.active_tests.channel_ready(INSTANCE_ID) is False

    _run(body)


def test_network_test_and_background_check_use_the_channel() -> None:
    async def body(h: H) -> None:
        await _channel_on(h)
        h.z2m.read_answer = lambda req: [("bridge/azd/response", _response(req))]
        task = await h.ended(await h.start("test/network/start"))
        assert task["target"]["collector_read"] == 3
        assert task["target"]["basic_read"] == 0
        rows = task["result"]["rows"]
        assert {r["query"] for r in rows} == {"collector_read"}
        assert all(r["answered"] == 3 for r in rows)
        assert set(h.published_topics()) == {REQUEST_TOPIC}
        before = len(h.z2m.reads)
        result = await h.core.active_tests.background.check(INSTANCE_ID, SWITCH)
        assert result is not None
        assert result["ok"] is True
        assert len(h.z2m.reads) == before + 1
        assert h.z2m.reads[-1]["ieee"] == SWITCH

    _run(body)


class _Mirror:
    base_topic = BASE

    def name_of(self, ieee: str) -> str:
        return NAMES.get(ieee, "x")


async def _open_query(
    timeout_s: float = 5.0,
) -> tuple[Any, list[dict[str, Any]], asyncio.Task[Any]]:
    """A prober with one open channel query to the lamp; the request it sent."""
    from azd_core.active_tests.probe import COLLECTOR_PROBE, Prober  # noqa: PLC0415

    sent: list[dict[str, Any]] = []

    async def publish(_instance: str, _topic: str, payload: bytes) -> None:
        sent.append(json.loads(payload))

    prober = Prober(lambda: 1_000, lambda: 1_000.0, publish)
    task = asyncio.create_task(
        prober.query(_Mirror(), INSTANCE_ID, LAMP, COLLECTOR_PROBE, timeout_s)  # type: ignore[arg-type]
    )
    while not sent:
        await asyncio.sleep(0)
    return prober, sent, task


def _answer_message(body: dict[str, Any] | str, *, retained: bool = False) -> InboundMessage:
    data = body if isinstance(body, str) else json.dumps(body)
    return InboundMessage(f"{BASE}/bridge/azd/response", data.encode(), retained, 0)


def test_channel_answer_of_another_instance_or_with_a_bad_ok_never_counts() -> None:
    async def main() -> None:
        prober, sent, task = await _open_query(timeout_s=0.05)
        good = _response(sent[0])
        prober.on_response("other-instance", _answer_message(good))
        for ok in ("yes", 1, None):
            prober.on_response(INSTANCE_ID, _answer_message(good | {"ok": ok}))
        answer = await task
        assert answer.error == {"code": "channel_timeout", "status": None}
        assert prober._by_id == {}
        assert prober._pending == {}

    asyncio.run(main())


@pytest.mark.parametrize("raw", ["NaN", "-1", "9" * 400, "1e400", "true", '"12"', "700000"])
def test_channel_answer_with_a_bad_time_counts_without_radio_time(raw: str) -> None:
    async def main() -> None:
        prober, sent, task = await _open_query()
        text = json.dumps(_response(sent[0], ms=0)).replace('"ms": 0', f'"ms": {raw}')
        prober.on_response(INSTANCE_ID, _answer_message(text))  # must not raise
        answer = await task
        assert (answer.ok, answer.radio_ms) == (True, None)

    asyncio.run(main())


def test_cancelled_channel_query_leaves_nothing_open() -> None:
    async def main() -> None:
        prober, sent, task = await _open_query()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert prober._by_id == {}
        assert prober._pending == {}
        # Its answer arriving now is dropped quietly.
        prober.on_response(INSTANCE_ID, _answer_message(_response(sent[0])))

    asyncio.run(main())


def test_core_stop_with_an_open_channel_query_frees_it() -> None:
    async def main() -> None:
        h = H(_core())
        await h.core.start()
        await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await h.z2m.send("bridge/devices", _inventory(), retained=True)
        await _channel_on(h)
        h.core.active_tests.time_scale = 1.0  # the query stays open
        await h.start("test/device/start", ieee=LAMP)
        async with asyncio.timeout(BOUND_S):
            while not h.z2m.reads:
                await asyncio.sleep(0.001)
        prober = h.core.active_tests.prober
        assert len(prober._by_id) == 1
        await h.core.stop()
        assert prober._by_id == {}
        assert prober._pending == {}

    asyncio.run(main())


def test_a_broken_channel_answer_never_stops_the_bridge_handler(monkeypatch: Any) -> None:
    async def body(h: H) -> None:
        def broken(_instance: str, _message: Any) -> None:
            raise OverflowError("broken")

        monkeypatch.setattr(h.core.active_tests, "on_response", broken)
        await h.z2m.send("bridge/azd/response", {"id": "x"})  # logged, not raised
        await h.z2m.send("bridge/state", {"state": "online"}, retained=True)

    _run(body)


def test_unknown_device_and_lost_read_are_no_device_failure() -> None:
    async def body(h: H) -> None:
        await _channel_on(h)
        codes = iter(["unknown_device", "no_result", "unknown_device"])
        h.z2m.read_answer = lambda req: [
            ("bridge/azd/response", _response(req, ok=False, ms=None, code=next(codes)))
        ]
        task = await h.ended(await h.start("test/device/start", ieee=LAMP))
        row = task["result"]["rows"][0]
        assert [a["code"] for a in row["answers"]] == [
            "not_in_inventory",
            "channel_error",
            "not_in_inventory",
        ]
        assert row["verdict"]["failures"] == 0
        assert row["offline_suspected"] is None

    _run(body)


def test_device_test_asks_a_battery_device_at_once() -> None:
    async def body(h: H) -> None:
        task = await h.ended(await h.start("test/device/start", ieee=SENSOR))
        assert task["state"] == "succeeded"
        assert task["result"]["answered"] == 3
        assert not any((t["wait"] or {}).get("code") == "device_asleep" for t in h.tasks)

    _run(body)


def test_device_test_of_a_sleeping_device_asks_again_on_wake_up() -> None:
    async def body(h: H) -> None:
        def sleeps(task_id: str) -> bool:
            return (h.last(task_id).get("wait") or {}).get("code") == "device_asleep"

        h.silent.add("Bad Sensor")
        task_id = await h.start("test/device/start", ieee=SENSOR)
        await h.until(partial(sleeps, task_id))
        assert len(h.z2m.gets) == 1
        assert h.core.active_tests.wake_slots_used() == 1
        h.silent.clear()
        await h.z2m.send("Bad Sensor", {"battery": 80})
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        row = task["result"]["rows"][0]
        assert (row["answered"], row["total"]) == (3, 3)  # the try while asleep does not count
        # It never wakes up: time limit, and no verdict about a sleeping device.
        h.silent.add("Bad Sensor")
        task = await h.ended(await h.start("test/device/start", ieee=SENSOR))
        assert task["state"] == "timed_out"
        assert task["result"]["rows"][0]["verdict"] is None

    _run(body)


def test_reading_a_device_without_values_pings_it_over_the_collector() -> None:
    async def body(h: H) -> None:
        h.core.management.time_scale = 0.002
        assert (await h.ok("device/read", ieee=SWITCH))["state"] == "not_readable"
        await _channel_on(h)
        h.z2m.read_answer = lambda req: [("bridge/azd/response", _response(req))]
        read = await h.ok("device/read", ieee=SWITCH)
        assert (await h.ended(read["task_id"]))["state"] == "succeeded"
        result = await h.ok("device/read/result", ieee=SWITCH)
        assert result["state"] == "answered"
        assert result["ping"]["ok"] is True
        assert result["attributes"]["total"] == 0
        assert [r["ieee"] for r in h.z2m.reads] == [SWITCH]
        assert (h.z2m.gets, h.z2m.sets) == ([], [])

    _run(body)


def test_wake_test_of_a_sensor_without_readable_value_uses_the_read_channel() -> None:
    """Aqara-like battery sensor without any readable property (user report 2026-12-24):
    refused without the collector, tested over the read channel with it."""
    aqara = "0x00124b0000000009"
    silent = {
        "ieee_address": aqara,
        "friendly_name": "Testkontakt Nord",
        "type": "EndDevice",
        "power_source": "Battery",
        "definition": {
            "model": "M",
            "vendor": "V",
            "exposes": [
                {"type": "binary", "property": "contact", "access": 1},
            ],
        },
    }

    async def body(h: H) -> None:
        await h.z2m.send("bridge/devices", [*_inventory(), silent], retained=True)
        _result, code = await h.call("test/wake/start", ieee=aqara)
        assert code == "invalid_request"  # nothing readable, no collector
        await _channel_on(h)
        h.z2m.read_answer = lambda req: [("bridge/azd/response", _response(req))]
        task_id = await h.start("test/wake/start", ieee=aqara)
        assert (h.last(task_id)["target"]["query"]) == "collector_read"
        await h.until(partial(_asleep_now, h, task_id, 1))
        h.core.services.clock.advance(10)  # type: ignore[attr-defined]
        await h.z2m.send("Testkontakt Nord", {"contact": True})  # the device wakes up
        await h.until(partial(_samples, h, task_id, 1))
        assert [r["ieee"] for r in h.z2m.reads] == [aqara]
        assert h.z2m.gets == []
        await h.ok("test/wake/cancel", ieee=aqara)

    _run(body)
