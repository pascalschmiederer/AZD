"""Automatic profile assignment from inventory features.

Only features of the Zigbee2MQTT inventory are used: device type, power source, input
and output clusters and the kinds of the definition's exposes, reduced to category
tokens. No measured value is read. The tokens deliberately avoid sensor names, so
no API answer carries one.

A device without a clear feature gets a fallback profile, never a wrong specialist
profile: only "router", "fallback_router", "fallback_mains" and "fallback_battery"
are used without a matching category.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

#: Expose ``type`` -> category token (generic Zigbee2MQTT expose types).
_EXPOSE_TYPES = {
    "light": "lighting",
    "switch": "on_off",
    "climate": "heating",
    "lock": "other_actuator",
    "cover": "other_actuator",
    "fan": "other_actuator",
}
#: Expose ``property``/``name`` -> category token.
_EXPOSE_PROPERTIES = {
    "occupancy": "motion",
    "presence": "motion",
    "contact": "open_close",
    "temperature": "climate",
    "humidity": "climate",
    "action": "buttons",
    "power": "metering",
    "energy": "metering",
    "current": "metering",
    "water_leak": "other_sensor",
    "smoke": "other_sensor",
    "gas": "other_sensor",
    "vibration": "other_sensor",
    "carbon_monoxide": "other_sensor",
}
#: Input cluster -> category token.
_INPUT_CLUSTERS = {
    "hvacThermostat": "heating",
    "lightingColorCtrl": "lighting",
    "lightingBallastCfg": "lighting",
    "msOccupancySensing": "motion",
    "msTemperatureMeasurement": "climate",
    "msRelativeHumidity": "climate",
    "seMetering": "metering",
    "haElectricalMeasurement": "metering",
    "genOnOff": "on_off",
    "closuresWindowCovering": "other_actuator",
    "closuresDoorLock": "other_actuator",
}
#: Output clusters of a sender (remote): it controls others.
_SENDER_CLUSTERS = frozenset({"genOnOff", "genLevelCtrl", "genScenes", "lightingColorCtrl"})
#: Exposes that every device has and that say nothing about its kind.
_NEUTRAL = frozenset(
    {"linkquality", "battery", "voltage", "battery_low", "identify", "update", "update_available"}
)
MAX_TOKENS = 32


def expose_tokens(item: Mapping[str, Any]) -> tuple[str, ...]:
    """Category tokens of one ``bridge/devices`` entry from its exposes (names only).

    ``functional`` is added when the device exposes anything beyond link quality,
    battery and the like; a router without it is a dedicated router.
    """
    definition = item.get("definition")
    exposes = definition.get("exposes") if isinstance(definition, Mapping) else None
    tokens: dict[str, None] = {}

    def walk(entries: object, depth: int) -> None:
        if not isinstance(entries, list) or depth > 3:
            return
        for entry in entries[:200]:
            if not isinstance(entry, Mapping) or len(tokens) >= MAX_TOKENS:
                continue
            kind = entry.get("type")
            name = entry.get("property") or entry.get("name")
            if isinstance(kind, str) and kind in _EXPOSE_TYPES:
                tokens[_EXPOSE_TYPES[kind]] = None
                tokens["functional"] = None
            if isinstance(name, str):
                if name in _NEUTRAL:
                    continue  # its sub-features (e.g. of "update") say nothing either
                if name in _EXPOSE_PROPERTIES:
                    tokens[_EXPOSE_PROPERTIES[name]] = None
                tokens["functional"] = None
            walk(entry.get("features"), depth + 1)

    if not isinstance(exposes, list):
        # No definition (unsupported device): nothing is known about its function.
        return ("undefined",)
    walk(exposes, 0)
    return tuple(tokens)


@dataclass(frozen=True, slots=True)
class Assignment:
    """Automatically chosen profile and why (shown to the user)."""

    profile: str
    #: Reason code; docs/API.md lists them.
    reason: str
    #: Inventory features the decision rests on (category tokens and clusters).
    evidence: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        """Plain data for the API."""
        return {"profile": self.profile, "reason": self.reason, "evidence": list(self.evidence)}


def _clusters(record: Mapping[str, Any], side: str) -> set[str]:
    found: set[str] = set()
    for endpoint in record.get("endpoints") or []:
        if isinstance(endpoint, Mapping):
            found.update(c for c in endpoint.get(side) or [] if isinstance(c, str))
    return found


def classify(record: Mapping[str, Any] | None, tokens: Iterable[str] = ()) -> Assignment:
    """Profile for an inventory record (``BridgeMirror.devices`` entry) and its tokens.

    Order: thermostat, light, plug, motion, door/window, remote, climate sensor,
    dedicated router, then the fallbacks by device type and power source.
    """
    if record is None:
        return Assignment("fallback_battery", "no_inventory", ())
    tokens = tuple(tokens)
    features = set(tokens) - {"functional", "undefined"}
    inputs = _clusters(record, "input")
    outputs = _clusters(record, "output")
    evidence: list[str] = []
    for cluster in sorted(inputs):
        if cluster in _INPUT_CLUSTERS:
            features.add(_INPUT_CLUSTERS[cluster])
            evidence.append(f"cluster:{cluster}")
    evidence = sorted({*evidence, *(f"expose:{t}" for t in tokens)})
    kind = record.get("type")
    power = record.get("power_source")
    battery = isinstance(power, str) and power.lower() == "battery"
    mains = isinstance(power, str) and not battery and power.lower() != "unknown"
    if kind == "Coordinator":
        found: tuple[str, str] | None = ("fallback_router", "coordinator")
    else:
        found = _by_category(features, inputs, outputs, battery=battery, evidence=evidence)
    if found is None:
        found = _fallback(kind, features, tokens, battery=battery, mains=mains)
    return Assignment(found[0], found[1], tuple(evidence))


def _by_category(
    features: set[str],
    inputs: set[str],
    outputs: set[str],
    *,
    battery: bool,
    evidence: list[str],
) -> tuple[str, str] | None:
    """Profile and reason from the device category, or ``None``."""
    if "heating" in features:
        return "thermostat", "category_heating"
    if "lighting" in features:
        return "light", "category_lighting"
    if "on_off" in features and "metering" in features and not battery:
        return "plug", "category_switched_metering"
    actuator = bool(features & {"lighting", "on_off", "heating", "other_actuator"})
    if "other_sensor" in features or actuator:
        return None
    if "motion" in features:
        return "motion", "category_motion"
    if "open_close" in features:
        return "door_window", "category_open_close"
    if "buttons" in features or (
        battery and outputs & _SENDER_CLUSTERS and not inputs & {"genOnOff"}
    ):
        if "buttons" not in features:
            evidence.extend(f"output:{c}" for c in sorted(outputs & _SENDER_CLUSTERS))
        return "remote", "category_buttons"
    if "climate" in features:
        return "climate_sensor", "category_climate"
    return None


def _fallback(
    kind: Any, features: set[str], tokens: tuple[str, ...], *, battery: bool, mains: bool
) -> tuple[str, str]:
    """Profile and reason by device type and power source."""
    if kind == "Router":
        if not features and not {"functional", "undefined"} & set(tokens):
            return "router", "dedicated_router"
        return "fallback_router", "router_unclassified"
    if mains:
        return "fallback_mains", "end_device_mains" if kind == "EndDevice" else "mains_type_unknown"
    if battery:
        return "fallback_battery", "end_device_battery"
    return "fallback_battery", "power_source_unknown"
