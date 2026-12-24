"""The Zigbee2MQTT log of every instance.

Keeps the last lines of ``<base>/bridge/logging`` per instance, in memory only.
Zigbee2MQTT logs carry MQTT payloads (sensor values): AZD replaces device values with
``HIDDEN`` before it keeps a line, and the lines are only returned
with the ``write`` permission (``log/list``) and are never pushed to all
subscribers, stored on disk, exported or logged by AZD. Pairing, its temporary log
level and the area after pairing were removed (user decision of
2026-12-23: Zigbee2MQTT does this itself).

Contract: docs/API.md, "Z2M log".
"""

from __future__ import annotations

import re
from collections import deque
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from .api import command
from .bridge import BridgeMirror
from .params import int_param, text_param
from .payload import json_object
from .ports import InboundMessage

if TYPE_CHECKING:
    from .runtime import Core

#: Log lines kept per instance (memory only).
LOG_LINES = 1_000
#: Longest log message kept (characters).
MAX_LOG_MESSAGE = 2_000
#: Most lines one ``log/list`` returns.
MAX_LOG_PAGE = 1_000
_LEVEL_TOKEN = re.compile(r"^[a-z]{1,16}$")
#: Stands in for device values in a log line; the panel shows it in the user's language.
HIDDEN = "<values hidden>"
# ``MQTT publish: topic 'base/name', payload '{...}'``: the payload of a device topic.
_PUBLISH = re.compile(r"(topic '(?P<topic>[^']*)', payload ')(?P<value>.*?)('(?:,|$))", re.DOTALL)
# ``Received Zigbee message from 'x', ..., data '{...}'`` and similar ``data``/``payload`` parts.
_DATA = re.compile(r"(\b(?:data|payload) ')(?P<value>.*?)('(?:,| from|$))", re.DOTALL)


def hide_device_values(text: str) -> str:
    """``text`` without sensor and state values (user decision: no sensor data anywhere).

    Payloads of ``<base>/bridge/...`` topics stay: they carry no device values.
    """

    def publish(m: re.Match[str]) -> str:
        if "/bridge/" in m.group("topic") or m.group("topic").endswith("/bridge"):
            return m.group(0)
        return m.group(1) + HIDDEN + m.group(4)

    text = _PUBLISH.sub(publish, text)
    if "topic '" in text and "/bridge/" in text:
        return text
    return _DATA.sub(lambda m: m.group(1) + HIDDEN + m.group(3), text)


@dataclass(slots=True)
class _Buffer:
    lines: deque[dict[str, Any]] = field(default_factory=lambda: deque(maxlen=LOG_LINES))
    seq: int = 0


class Z2mLog:
    """Log buffers of all instances."""

    def __init__(self, core: Core) -> None:
        self._core = core
        self._buffers: dict[str, _Buffer] = {}

    def _buffer(self, instance_id: str) -> _Buffer:
        buffer = self._buffers.get(instance_id)
        if buffer is None:
            buffer = self._buffers[instance_id] = _Buffer()
        return buffer

    def forget(self, instance_id: str) -> None:
        """Instance disconnected: a removed instance loses its lines."""
        if self._core.config.instance(instance_id) is None:
            self._buffers.pop(instance_id, None)

    def on_message(self, instance_id: str, mirror: BridgeMirror, message: InboundMessage) -> None:
        """Take a line of ``bridge/logging`` (retained copies are old news)."""
        if message.retained or message.topic != mirror.base_topic + "/bridge/logging":
            return
        data = json_object(message.payload, 64 * 1024)
        if data is None:
            return
        text = data.get("message")
        level = data.get("level")
        if not isinstance(text, str):
            return
        buffer = self._buffer(instance_id)
        buffer.seq += 1
        buffer.lines.append(
            {
                "seq": buffer.seq,
                "at": self._core.services.clock.now_ms(),
                "level": level if isinstance(level, str) and _LEVEL_TOKEN.match(level) else "info",
                "message": hide_device_values(text)[:MAX_LOG_MESSAGE],
            }
        )

    async def log_list(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Log lines after ``after`` (sequence number), at most ``limit``."""
        instance_id = text_param(params, "instance_id")
        mirror = self._core.bridge_mirror(instance_id)
        after = int_param(params, "after", 0, 2**53) if "after" in params else 0
        limit = int_param(params, "limit", 1, MAX_LOG_PAGE) if "limit" in params else MAX_LOG_PAGE
        buffer = self._buffer(instance_id)
        # A cursor from before an AZD restart (numbering starts again): all kept lines, gap.
        restarted = after > buffer.seq
        if restarted:
            after = 0
        first = buffer.lines[0]["seq"] if buffer.lines else buffer.seq + 1
        newer = [line for line in buffer.lines if line["seq"] > after]
        return {
            "instance_id": instance_id,
            "lines": newer[-limit:],
            # Next call: lines after this one.
            "next": buffer.seq,
            "first": first,
            # Lines between ``after`` and the oldest kept one were lost (buffer, limit).
            "gap": restarted or (after > 0 and after + 1 < first) or len(newer) > limit,
            "log_level": (mirror.info or {}).get("log_level"),
        }


def register_log_commands(core: Core) -> Z2mLog:
    """Register ``log/list`` on ``core``."""
    log = Z2mLog(core)
    # Log lines carry MQTT payloads: write permission only.
    core.api.register_all(
        command("log/list", "protected", "Last lines of the Zigbee2MQTT log.", log.log_list)
    )
    return log
