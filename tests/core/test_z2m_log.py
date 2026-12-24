"""The Zigbee2MQTT log buffer (docs/API.md, "Z2M log").

Everything runs against a simulated Zigbee2MQTT (test transport); nothing reaches a
network. Pairing was removed: its commands are unknown.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

from azd_core.api import ApiRequest
from azd_core.ports import Principal
from azd_core.runtime import Core
from azd_core.z2m_log import HIDDEN, LOG_LINES, hide_device_values
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

BASE = "zigbee2mqtt"
#: Commands removed (pairing, areas, writing device management).
REMOVED = (
    "pairing/status",
    "pairing/watch",
    "pairing/release",
    "pairing/permit",
    "pairing/stop",
    "area/list",
    "device/area/set",
    "device/rename",
    "device/configure",
    "device/interview",
    "device/remove",
    "device/bind",
    "device/unbind",
    "device/reporting/configure",
    "group/add",
    "group/rename",
    "group/remove",
    "group/members/add",
    "group/members/remove",
)


class Harness:
    """A started core with a simulated Zigbee2MQTT."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M(BASE)
        core.attach_transport(INSTANCE_ID, self.z2m)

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

    async def log(self, level: str, message: str) -> None:
        await self.z2m.send("bridge/logging", {"level": level, "message": message})


def _run(make_core: CoreFactory, body: Callable[[Harness], Awaitable[None]]) -> None:
    async def main() -> None:
        harness = Harness(make_core())
        await harness.core.start()
        await harness.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await harness.z2m.send("bridge/info", {"log_level": "info"}, retained=True)
        await body(harness)
        await harness.z2m.settle()
        await harness.core.stop()

    asyncio.run(main())


def test_log_is_protected_and_pairing_is_gone(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        info = await h.ok("system/info")
        commands = {c["name"]: c for c in info["commands"]}
        entry = commands["log/list"]
        assert (entry["kind"], entry["permission"], entry["impact"]) == ("query", "write", "none")
        # Readers get no log lines (MQTT payloads).
        assert (await h.call("log/list", READER))[1] == "forbidden"
        for name in REMOVED:
            assert name not in commands, name
            assert (await h.call(name))[1] == "unknown_command", name
        assert h.z2m.requests == []

    _run(make_core, body)


def test_log_buffer_cursor_and_limit(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        for i in range(LOG_LINES + 5):
            await h.log("info", f"line {i}")
        first = await h.ok("log/list")
        assert len(first["lines"]) == LOG_LINES
        assert first["lines"][0]["message"] == "line 5"  # oldest dropped
        assert first["lines"][-1]["seq"] == first["next"]
        assert first["log_level"] == "info"
        await h.log("error", "neu")
        more = await h.ok("log/list", after=first["next"])
        assert [(x["level"], x["message"]) for x in more["lines"]] == [("error", "neu")]
        assert more["gap"] is False
        # A cursor older than the buffer reports the gap.
        assert (await h.ok("log/list", after=1))["gap"] is True
        assert len((await h.ok("log/list", limit=10))["lines"]) == 10
        # Retained lines are not taken; an unknown level becomes "info".
        await h.z2m.send("bridge/logging", {"level": "info", "message": "x"}, retained=True)
        assert (await h.ok("log/list", after=more["next"]))["lines"] == []
        await h.log("LOUD!", "y")
        page = await h.ok("log/list", after=more["next"])
        assert [(x["level"], x["message"]) for x in page["lines"]] == [("info", "y")]
        # A cursor from before an AZD restart: everything kept, marked as gap.
        page = await h.ok("log/list", after=10_000)
        assert page["gap"] is True
        assert page["lines"][-1]["message"] == "y"

    _run(make_core, body)


def test_device_values_are_hidden_in_log_lines() -> None:
    """No sensor or state values in the log (user decision: no sensor data anywhere)."""
    head = "MQTT publish: topic 'zigbee2mqtt/Kitchen', payload '"
    publish = head + '{"temperature":21.5,"linkquality":120}\''
    assert hide_device_values(publish) == f"{head}{HIDDEN}'"
    received = (
        "Received Zigbee message from 'Kitchen', type 'attributeReport', "
        "cluster 'msTemperatureMeasurement', "
        "data '{\"measuredValue\":2150}' from endpoint 1 with groupID 0"
    )
    hidden = hide_device_values(received)
    assert "2150" not in hidden
    assert hidden.startswith("Received Zigbee message from 'Kitchen', type 'attributeReport'")
    assert hidden.endswith(f"data '{HIDDEN}' from endpoint 1 with groupID 0")
    # Bridge topics carry no device values and stay readable, as do plain lines.
    bridge = "MQTT publish: topic 'zigbee2mqtt/bridge/state', payload '{\"state\":\"online\"}'"
    assert hide_device_values(bridge) == bridge
    plain = "Coordinator firmware version: 20261218"
    assert hide_device_values(plain) == plain


def test_log_buffer_keeps_no_device_values(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        head = "MQTT publish: topic 'zigbee2mqtt/Bad', payload '"
        await h.log("info", head + '{"humidity":63}\'')
        page = await h.ok("log/list")
        assert page["lines"][-1]["message"] == f"{head}{HIDDEN}'"

    _run(make_core, body)
