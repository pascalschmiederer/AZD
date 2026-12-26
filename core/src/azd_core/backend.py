"""Which Zigbee backend an instance uses and what AZD offers with it.

The interface and the core ask for a feature, never for the name of a backend. A new
backend gets its own entry here.
"""

from __future__ import annotations

from collections.abc import Mapping
from enum import StrEnum
from types import MappingProxyType


class Backend(StrEnum):
    """Where the data of an instance comes from."""

    ZIGBEE2MQTT = "zigbee2mqtt"
    #: Zigbee Home Automation of Home Assistant; read by the host, no MQTT.
    ZHA = "zha"


class Feature(StrEnum):
    """Parts of AZD that depend on the backend, not on the coordinator adapter."""

    ACTIVE_TESTS = "active_tests"
    BACKEND_LOG = "backend_log"
    #: Log level and restart of the backend.
    BACKEND_MANAGEMENT = "backend_management"
    COLLECTOR = "collector"
    DEVICE_READ = "device_read"
    ENERGY_SCAN = "energy_scan"
    EXPORT = "export"
    MAP_SCAN = "map_scan"
    #: Answers of the devices can be measured (whether they are depends on the adapter).
    RESPONSE_TIMES = "response_times"
    ZEROSTACK = "zerostack"


FEATURES: Mapping[Backend, frozenset[Feature]] = MappingProxyType(
    {
        Backend.ZIGBEE2MQTT: frozenset(Feature),
        # AZD only reads ZHA: nothing is sent and answers cannot be observed.
        Backend.ZHA: frozenset({Feature.EXPORT}),
    }
)
