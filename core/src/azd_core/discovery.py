"""Find Zigbee2MQTT instances from their retained ``<base>/bridge/info`` messages.

Pure parsing, shared by every runtime; the runtimes only subscribe and collect.
"""

from __future__ import annotations

import json

from .ports import DiscoveredInstance

#: Topics that reveal instances with base topics of one to three levels.
DISCOVERY_TOPICS = ("+/bridge/info", "+/+/bridge/info", "+/+/+/bridge/info")
INFO_SUFFIX = "/bridge/info"
#: Discovery may end this long after the last bridge info message arrived.
QUIET_S = 0.5


def base_topic_of(topic: str) -> str | None:
    """``zigbee2mqtt/bridge/info`` -> ``zigbee2mqtt``; ``None`` for other topics."""
    if not topic.endswith(INFO_SUFFIX):
        return None
    base = topic[: -len(INFO_SUFFIX)]
    return base or None


def parse_bridge_info(topic: str, payload: bytes | str) -> DiscoveredInstance | None:
    """Describe the instance behind a bridge info message; tolerant of odd payloads."""
    base = base_topic_of(topic)
    if base is None:
        return None
    try:
        data = json.loads(payload)
    except ValueError, RecursionError:
        return DiscoveredInstance(base)
    if not isinstance(data, dict):
        return DiscoveredInstance(base)
    version = data.get("version")
    coordinator = data.get("coordinator")
    label = None
    if isinstance(coordinator, dict):
        meta = coordinator.get("meta")
        revision = meta.get("revision") if isinstance(meta, dict) else None
        parts = [str(p) for p in (coordinator.get("type"), revision) if p is not None]
        label = " ".join(parts) or None
    return DiscoveredInstance(base, version if isinstance(version, str) else None, label)
