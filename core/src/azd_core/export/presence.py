"""Which devices reveal movement or presence through the timing of their messages.

AZD never keeps sensor values, but every report of a motion sensor, a door contact or
a remote is a message, and the time of that message says that someone was there.
The export therefore leaves out the time series of such devices unless asked to
(REQUIREMENTS, "Anonymisierter Diagnoseexport": movement and presence removed by
default). The classification uses only the Zigbee2MQTT definition text and the
clusters of the inventory; it errs on the side of removing (docs/EXPORTFORMAT.md).
"""

from __future__ import annotations

import re
from collections.abc import Collection, Mapping
from typing import Any

#: Words in the model description of Zigbee2MQTT that mark such a device.
_DESCRIPTION = re.compile(
    r"motion|movement|occupancy|presence|human|breath|radar|mmwave|millimeter|pir\b|"
    r"door|window|contact|vibration|remote|button|dimmer switch|wireless switch|"
    r"scene switch|wireless\b.*\bswitch|knob|cube|doorbell|lock|keypad|tilt|shake|alarm",
    re.IGNORECASE,
)
#: Input clusters that report occupancy, intrusion/contact zones, keypads or locks.
_CLUSTERS = frozenset({"msOccupancySensing", "ssIasZone", "ssIasAce", "closuresDoorLock"})
#: Output (client) clusters of battery remotes: a press is sent as a command.
_REMOTE_CLUSTERS = frozenset({"genOnOff", "genLevelCtrl", "genScenes"})


#: Server clusters of lights, plugs, mains switches and covers: their reports and
#: commands follow each switching (user decision of 2026-12-23).
_SWITCHING_CLUSTERS = frozenset(
    {"genOnOff", "genLevelCtrl", "lightingColorCtrl", "closuresWindowCovering"}
)


def is_switching(device: Mapping[str, Any] | None) -> bool:
    """Whether a mains-powered device is switched by people (light, plug, wall switch).

    The time of its messages shows when someone switched it, so the export keeps only
    timeless summaries (docs/EXPORTFORMAT.md, "Switching times"). Battery devices with
    such clusters are remotes and already count as presence-sensitive.
    """
    if device is None:
        return False
    power = device.get("power_source")
    mains = device.get("type") == "Router" or (
        isinstance(power, str) and bool(power) and "battery" not in power.lower()
    )
    if not mains:
        return False
    return any(
        _SWITCHING_CLUSTERS.intersection(endpoint.get("input") or [])
        for endpoint in device.get("endpoints") or []
    )


#: Clusters of an end device whose reports follow a measured value or the device itself,
#: not a person.
_HARMLESS_CLUSTERS = frozenset(
    {
        "genBasic",
        "genPowerCfg",
        "genDeviceTempCfg",
        "genIdentify",
        "genGroups",
        "genTime",
        "genOta",
        "genPollCtrl",
        "hvacThermostat",
        "hvacFanCtrl",
        "hvacUserInterfaceCfg",
        "msIlluminanceMeasurement",
        "msTemperatureMeasurement",
        "msPressureMeasurement",
        "msRelativeHumidity",
        "msSoilMoisture",
        "msCO2",
        "pm25Measurement",
        "seMetering",
        "haElectricalMeasurement",
        "haDiagnostic",
        "touchlink",
    }
)
#: Profile tokens of motion sensors and contacts (from the entities of the host).
_PRESENCE_TOKENS = frozenset({"motion", "open_close"})
#: Tuya's own cluster carries anything, also presence radars.
_TUYA = "0xef00"


def is_presence_sensitive_by_clusters(
    device: Mapping[str, Any] | None, tokens: Collection[str]
) -> bool:
    """Like :func:`is_presence_sensitive` for a backend without model descriptions (ZHA).

    There a contact may look like a switch or use a cluster of its maker only. So an end
    device keeps its timing only if every cluster is known to be harmless, and a device
    without clusters (basic level) never does.
    """
    if device is None or is_presence_sensitive({**device, "description": device.get("model")}):
        return True
    if _PRESENCE_TOKENS.intersection(tokens):
        return True
    inputs = {c for e in device.get("endpoints") or () for c in e.get("input") or ()}
    if not inputs or _TUYA in inputs:
        return True
    if device.get("type") == "Router":
        # A lamp may add clusters of its maker; without a switching cluster nobody knows
        # what such a cluster reports.
        unknown = any(c.startswith("0x") for c in inputs)
        return unknown and not _SWITCHING_CLUSTERS & inputs
    return not inputs <= _HARMLESS_CLUSTERS


def is_presence_sensitive(device: Mapping[str, Any] | None) -> bool:
    """Whether the timing of messages of this inventory device reveals presence.

    Devices without inventory data (only seen by the collector) count as sensitive:
    nothing is known about them.
    """
    if device is None:
        return True
    description = device.get("description")
    if isinstance(description, str) and _DESCRIPTION.search(description):
        return True
    end_device = device.get("type") == "EndDevice"
    for endpoint in device.get("endpoints") or []:
        if _CLUSTERS.intersection(endpoint.get("input") or []):
            return True
        # Mains-powered routers often bind these clusters too; for end devices they
        # mark a remote or a wireless switch.
        if end_device and _REMOTE_CLUSTERS.intersection(endpoint.get("output") or []):
            return True
    return False
