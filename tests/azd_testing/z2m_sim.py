"""Simulated Zigbee2MQTT for tests: answers bridge requests, ``/get`` and ``/set``, and
stands in for the collector's read channel (``bridge/azd/request``).

A test transport only: it never reaches a network. By default every request is
answered with ``status: ok``; tests replace answers per request path, delay them,
drop them or send foreign and late ones.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Callable, Mapping
from typing import Any

from azd_core.ports import InboundMessage, TransportKind
from azd_testing import RecordingTransport

#: ``answer(body) -> (status, data, error)`` or ``None`` for "no answer".
type Answer = Callable[[Mapping[str, Any]], tuple[str, Mapping[str, Any], str | None] | None]
#: ``get(device name, requested keys) -> messages (topic suffix, payload)``.
type GetAnswer = Callable[[str, list[str]], list[tuple[str, Any]]]
#: ``set(device name, payload) -> messages (topic suffix, payload)``.
type SetAnswer = Callable[[str, dict[str, Any]], list[tuple[str, Any]]]
#: ``read(request) -> messages (topic suffix, payload)`` of the collector's read channel.
type ReadAnswer = Callable[[dict[str, Any]], list[tuple[str, Any]]]


class SimulatedZ2M(RecordingTransport):
    """Test transport that behaves like Zigbee2MQTT towards AZD."""

    def __init__(self, base_topic: str = "zigbee2mqtt") -> None:
        super().__init__(TransportKind.TEST)
        self.base_topic = base_topic
        self.answers: dict[str, Answer] = {}
        self.delay_s = 0.0
        self.get_answer: GetAnswer | None = None
        self.requests: list[tuple[str, dict[str, Any]]] = []
        self.gets: list[tuple[str, list[str]]] = []
        self.set_answer: SetAnswer | None = None
        self.sets: list[tuple[str, dict[str, Any]]] = []
        #: Requests on the collector's read channel; without ``read_answer`` none is
        #: answered (no collector, or an old one).
        self.reads: list[dict[str, Any]] = []
        self.read_answer: ReadAnswer | None = None
        self._tasks: set[asyncio.Task[None]] = set()
        #: Log level reported in :meth:`bridge_info`.
        self.log_level: str | None = None

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Record and answer like Zigbee2MQTT would."""
        await super().publish(topic, payload, retain=retain)
        prefix = f"{self.base_topic}/bridge/request/"
        if topic.startswith(prefix):
            path = topic[len(prefix) :]
            body = json.loads(payload)
            self.requests.append((path, body))
            answer = self.answers.get(path, _ok)
            reply = answer(body)
            if reply is None:
                return
            status, data, error = reply
            response: dict[str, Any] = {"data": dict(data), "status": status}
            if error is not None:
                response["error"] = error
            if "transaction" in body:
                response["transaction"] = body["transaction"]
            self._later(f"bridge/response/{path}", response)
        elif topic == f"{self.base_topic}/bridge/azd/request":
            body = json.loads(payload)
            self.reads.append(body)
            if self.read_answer is not None:
                for suffix, message in self.read_answer(body):
                    self._later(suffix, message)
        elif topic.endswith("/get") and topic.startswith(self.base_topic + "/"):
            name = topic[len(self.base_topic) + 1 : -len("/get")]
            keys = list(json.loads(payload))
            self.gets.append((name, keys))
            if self.get_answer is not None:
                for suffix, message in self.get_answer(name, keys):
                    self._later(suffix, message)
        elif topic.endswith("/set") and topic.startswith(self.base_topic + "/"):
            name = topic[len(self.base_topic) + 1 : -len("/set")]
            body = json.loads(payload)
            self.sets.append((name, body))
            if self.set_answer is not None:
                for suffix, message in self.set_answer(name, body):
                    self._later(suffix, message)

    def _later(self, suffix: str, payload: Any, *, retained: bool = False) -> None:
        async def deliver() -> None:
            await asyncio.sleep(self.delay_s)
            await self.send(suffix, payload, retained=retained)

        task = asyncio.get_running_loop().create_task(deliver())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def bridge_info(self) -> dict[str, Any]:
        """``bridge/info`` as published now."""
        return {
            "version": "2.14.4",
            "log_level": self.log_level,
            "coordinator": {"type": "zStack3x0", "ieee_address": "0x00124b00000000c0"},
        }

    async def send(self, suffix: str, payload: Any, *, retained: bool = False) -> None:
        """Deliver a message below the base topic to AZD."""
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        await self.inject(InboundMessage(f"{self.base_topic}/{suffix}", data, retained, 0))

    async def settle(self) -> None:
        """Wait until every scheduled answer has been delivered."""
        while self._tasks:
            await asyncio.gather(*list(self._tasks))
            await asyncio.sleep(0)  # let the done callbacks run


def _ok(body: Mapping[str, Any]) -> tuple[str, Mapping[str, Any], str | None]:
    data = {k: v for k, v in body.items() if k != "transaction"}
    return "ok", data, None
