"""Read-only mirror of the Zigbee2MQTT bridge data of one instance.

Zigbee2MQTT publishes its inventory and device states on MQTT anyway; the mirror
keeps the parts AZD needs for device management and diagnosis and sends nothing.
Only fields of positive lists are kept: the bridge configuration (credentials,
network key) and every sensor value, state or setting of a device are dropped right
after parsing and never stored, returned or logged (REQUIREMENTS, Geräteverwaltung).

Everything lives in memory and is bounded; after a restart the retained messages
fill it again. Contract: docs/API.md, "Bridge mirror and device management".
"""

from __future__ import annotations

import json
import math
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from .model import ModelError, normalize_ieee
from .profiles.classify import expose_tokens

#: Bounds per instance (docs/API.md).
MAX_DEVICES = 5_000
MAX_GROUPS = 2_000
MAX_DEVICES_PAYLOAD = 32 * 1024 * 1024
MAX_GROUPS_PAYLOAD = 8 * 1024 * 1024
MAX_SMALL_PAYLOAD = 256 * 1024
MAX_AVAILABILITY = 10_000
MAX_ENDPOINTS = 64
MAX_LIST = 256
MAX_TEXT = 200

#: Diagnostic fields of a device message (positive list); everything else is dropped.
#: ``battery`` and ``battery_low`` stay internal: the API only gets the flag
#: ``battery_low`` (REQUIREMENTS, Geräteverwaltung, decision of 2026-12-23).
STATE_FIELDS = (
    "linkquality",
    "battery",
    "battery_low",
    "last_seen",
)
#: Fields of a device message the API may return; the battery level is not one of them.
PUBLIC_STATE_FIELDS = ("linkquality", "last_seen")
#: Battery level (percent) below which a device counts as "battery low".
BATTERY_LOW_PERCENT = 20


@dataclass(frozen=True, slots=True)
class BridgeChange:
    """What a message changed: a bridge part or one device."""

    part: str | None = None
    ieee: str | None = None


@dataclass(frozen=True, slots=True)
class DeviceExtras:
    """What the core adds from the collector and the host for one device."""

    nwk: int | None = None
    address_changes: int = 0
    addresses: tuple[dict[str, Any], ...] = ()
    collector_at: int | None = None
    collector_values: Mapping[str, Mapping[str, Any]] = field(default_factory=dict)
    registry_name: str | None = None
    area: str | None = None
    area_source: str | None = None


def _text(value: object, limit: int = MAX_TEXT) -> str | None:
    if isinstance(value, str):
        return value[:limit]
    return None


def _int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def _number(value: object) -> int | float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def _bool(value: object) -> bool | None:
    return value if isinstance(value, bool) else None


def _ieee(value: object) -> str | None:
    try:
        return normalize_ieee(value)
    except ModelError:
        return None


def _texts(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [v[:MAX_TEXT] for v in value[:MAX_LIST] if isinstance(v, str)]


def _scenes(value: object) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        return []
    scenes = []
    for item in value[:MAX_LIST]:
        if isinstance(item, Mapping) and _int(item.get("id")) is not None:
            scenes.append({"id": item["id"], "name": _text(item.get("name"))})
    return scenes


def parse_last_seen(value: object) -> int | None:
    """``last_seen`` of Zigbee2MQTT (epoch ms or ISO 8601) in UTC milliseconds."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return int(value) if value > 0 else None
    if isinstance(value, str) and len(value) <= 64:
        try:
            moment = datetime.fromisoformat(value)
        except ValueError:
            return None
        return int(moment.timestamp() * 1000)
    return None


#: Version parts of the coordinator ``meta`` per stack: Z-Stack (and ZeroStack) report
#: ``majorrel``/``minorrel``/``maintrel``, EmberZNet ``major``/``minor``/``patch``.
_RELEASE_PARTS = (("majorrel", "minorrel", "maintrel"), ("major", "minor", "patch"))


def coordinator_release(meta: Mapping[str, Any]) -> str | None:
    """Release ``"1.0.4"`` from the coordinator ``meta`` of ``bridge/info`` (like
    ``coordinator/info``: the third part may be missing); ``None`` without major and
    minor part. The revision is kept apart."""
    for keys in _RELEASE_PARTS:
        major, minor, third = (_int(meta.get(key)) for key in keys)
        if major is not None and minor is not None:
            return f"{major}.{minor}" + (f".{third}" if third is not None else "")
    return None


def _json(payload: bytes, limit: int) -> object:
    """Decoded JSON, or the text itself for plain payloads; ``None`` if unusable."""
    if len(payload) > limit:
        raise OverflowError
    try:
        return json.loads(payload)
    except ValueError, RecursionError:
        try:
            return payload.decode().strip()
        except UnicodeDecodeError:
            return None


def _endpoint_list(raw: object) -> list[dict[str, Any]]:
    """Endpoints with clusters, bindings, reportings and scenes; sorted 1, 2, 10."""
    if not isinstance(raw, Mapping):
        return []
    endpoints: list[dict[str, Any]] = []
    for key, value in list(raw.items())[:MAX_ENDPOINTS]:
        try:
            number = int(key)
        except ValueError, TypeError:
            continue
        if not isinstance(value, Mapping):
            continue
        clusters = value.get("clusters")
        clusters = clusters if isinstance(clusters, Mapping) else {}
        bindings = []
        for item in value.get("bindings") or []:
            if not isinstance(item, Mapping) or not isinstance(item.get("target"), Mapping):
                continue
            target = item["target"]
            cluster = _text(item.get("cluster"))
            if target.get("type") == "group" and _int(target.get("id")) is not None:
                bindings.append({"cluster": cluster, "group": target["id"]})
            elif (ieee := _ieee(target.get("ieee_address"))) is not None:
                bindings.append(
                    {"cluster": cluster, "ieee": ieee, "endpoint": _int(target.get("endpoint"))}
                )
            if len(bindings) >= MAX_LIST:
                break
        reportings = []
        for item in value.get("configured_reportings") or []:
            if not isinstance(item, Mapping):
                continue
            change = item.get("reportable_change")
            reportings.append(
                {
                    "cluster": _text(item.get("cluster")),
                    "attribute": _text(item.get("attribute")),
                    "min_interval_s": _int(item.get("minimum_report_interval")),
                    "max_interval_s": _int(item.get("maximum_report_interval")),
                    "reportable_change": _number(change),
                }
            )
            if len(reportings) >= MAX_LIST:
                break
        endpoints.append(
            {
                "endpoint": number,
                "input": _texts(clusters.get("input")),
                "output": _texts(clusters.get("output")),
                "bindings": bindings,
                "reportings": reportings,
                "scenes": _scenes(value.get("scenes")),
            }
        )
    endpoints.sort(key=lambda e: e["endpoint"])
    return endpoints


def _inventory_device(item: Mapping[str, Any]) -> dict[str, Any] | None:
    """Positive list of one ``bridge/devices`` entry."""
    ieee = _ieee(item.get("ieee_address"))
    name = _text(item.get("friendly_name"))
    if ieee is None or name is None:
        return None
    definition = item.get("definition")
    definition = definition if isinstance(definition, Mapping) else {}
    nwk = _int(item.get("network_address"))
    return {
        "ieee": ieee,
        "name": name,
        "nwk": nwk if nwk is not None and 0 <= nwk <= 0xFFFF else None,
        "type": _text(item.get("type"), 32),
        "power_source": _text(item.get("power_source"), 64),
        "manufacturer": _text(item.get("manufacturer")),
        "model_id": _text(item.get("model_id")),
        "model": _text(definition.get("model")),
        "vendor": _text(definition.get("vendor")),
        "description": _text(definition.get("description"), 500),
        "supported": _bool(item.get("supported")),
        "disabled": _bool(item.get("disabled")),
        "interview_state": _text(item.get("interview_state"), 32),
        "software_build_id": _text(item.get("software_build_id"), 64),
        "date_code": _text(item.get("date_code"), 64),
        "endpoints": _endpoint_list(item.get("endpoints")),
    }


#: Access bit of an expose that can be read with ``<device>/get`` (Zigbee2MQTT).
ACCESS_GET = 0b100
#: Expose types whose features are read through the parent property.
_COMPOSITE_TYPES = ("composite",)


def readable_properties(item: Mapping[str, Any]) -> tuple[str, ...]:
    """Names of the properties of a ``bridge/devices`` entry that ``/get`` can read.

    Only names are kept, never values: they tell "Vom Gerät abrufen"
    what to ask for. Features of composite exposes are read through their parent.
    """
    definition = item.get("definition")
    exposes = definition.get("exposes") if isinstance(definition, Mapping) else None
    names: dict[str, None] = {}

    def walk(entries: object, depth: int) -> None:
        if not isinstance(entries, list) or depth > 3:
            return
        for entry in entries[:MAX_LIST]:
            if not isinstance(entry, Mapping) or len(names) >= MAX_LIST:
                continue
            access = _int(entry.get("access"))
            prop = _text(entry.get("property"), 64)
            features = entry.get("features")
            if entry.get("type") in _COMPOSITE_TYPES or not isinstance(features, list):
                readable = bool(access is not None and access & ACCESS_GET)
                if not readable and isinstance(features, list):
                    readable = any(
                        isinstance(f, Mapping) and bool((_int(f.get("access")) or 0) & ACCESS_GET)
                        for f in features
                    )
                if prop and readable:
                    names[prop] = None
                continue
            walk(features, depth + 1)

    walk(exposes, 0)
    return tuple(names)


#: Sensor values read straight from their cluster when ``/get`` offers nothing: property ->
#: cluster and attribute. Zigbee2MQTT publishes the answer (``readResponse``) like a report.
DIRECT_READS = {
    "temperature": ("msTemperatureMeasurement", "measuredValue"),
    "humidity": ("msRelativeHumidity", "measuredValue"),
    "pressure": ("msPressureMeasurement", "measuredValue"),
    "illuminance": ("msIlluminanceMeasurement", "measuredValue"),
    "occupancy": ("msOccupancySensing", "occupancy"),
    "battery": ("genPowerCfg", "batteryPercentageRemaining"),
}


@dataclass(frozen=True, slots=True)
class DirectRead:
    """One cluster attribute behind an exposed property."""

    cluster: str
    attribute: str
    #: Endpoint number, ``None`` for the first (default) endpoint.
    endpoint: int | None


def direct_reads(item: Mapping[str, Any], endpoints: list[dict[str, Any]]) -> dict[str, DirectRead]:
    """Exposed properties whose cluster the device has (names only, no values)."""
    definition = item.get("definition")
    exposes = definition.get("exposes") if isinstance(definition, Mapping) else None
    if not isinstance(exposes, list):
        return {}
    exposed = {e.get("property") for e in exposes[:MAX_LIST] if isinstance(e, Mapping)}
    found: dict[str, DirectRead] = {}
    for name, (cluster, attribute) in DIRECT_READS.items():
        if name not in exposed:
            continue
        for index, endpoint in enumerate(endpoints):
            if cluster in endpoint["input"]:
                number = None if index == 0 else endpoint["endpoint"]
                found[name] = DirectRead(cluster, attribute, number)
                break
    return found


def _battery_powered(device: Mapping[str, Any] | None) -> bool | None:
    source = device.get("power_source") if device else None
    if not isinstance(source, str):
        return None
    return source.lower() == "battery"


def battery_low(values: Mapping[str, Any]) -> bool | None:
    """Battery flag of a device: ``None`` without any battery information.

    Low if Zigbee2MQTT reports ``battery_low`` or the level is below
    ``BATTERY_LOW_PERCENT``; the level itself never leaves the core.
    """
    level, flag = values.get("battery"), values.get("battery_low")
    if flag is True or (level is not None and level < BATTERY_LOW_PERCENT):
        return True
    if flag is False or level is not None:
        return False
    return None


class BridgeMirror:
    """Mirror of one Zigbee2MQTT instance; fed with every message below its base topic."""

    def __init__(self, instance_id: str, base_topic: str) -> None:
        self.instance_id = instance_id
        self.base_topic = base_topic
        self.info: dict[str, Any] | None = None
        self.info_at: int | None = None
        #: Coordinator release from ``bridge/info`` (``coordinator_release``); kept apart
        #: from ``info`` for the firmware tracker.
        self.coordinator_release: str | None = None
        self.state: str | None = None
        self.state_at: int | None = None
        #: IEEE -> inventory record (positive list), in Zigbee2MQTT order.
        self.devices: dict[str, dict[str, Any]] = {}
        self.devices_at: int | None = None
        self.groups: list[dict[str, Any]] = []
        self.groups_at: int | None = None
        self._by_name: dict[str, str] = {}
        #: IEEE -> names of readable properties; names only, no values.
        self._readable: dict[str, tuple[str, ...]] = {}
        #: IEEE -> cluster reads of a device without readable properties.
        self._direct: dict[str, dict[str, DirectRead]] = {}
        #: IEEE -> category tokens of the exposes for profile assignment.
        self._profile_tokens: dict[str, tuple[str, ...]] = {}
        #: Availability by device name (it may arrive before the inventory).
        self._availability: dict[str, tuple[str, int]] = {}
        #: IEEE -> {"values": {...}, "at": ms}; only diagnostic fields.
        self._states: dict[str, dict[str, Any]] = {}
        self.last_device_message: dict[str, Any] | None = None
        self.dropped = 0

    # -- input ------------------------------------------------------------------------

    def subtopic(self, topic: str) -> str | None:
        """Part of ``topic`` after ``<base_topic>/``; ``None`` for foreign topics."""
        prefix = self.base_topic + "/"
        return topic[len(prefix) :] if topic.startswith(prefix) else None

    def handle(self, topic: str, payload: bytes, retained: bool, now: int) -> list[BridgeChange]:
        """Take one MQTT message; return what changed (nothing for foreign topics)."""
        rest = self.subtopic(topic)
        if rest is None:
            return []
        try:
            if rest.startswith("bridge/"):
                return self._bridge(rest[len("bridge/") :], payload, now)
            if rest.endswith("/availability"):
                return self._on_availability(rest[: -len("/availability")], payload, now)
            ieee = self._by_name.get(rest)
            if ieee is None:
                return []
            return self._on_state(ieee, payload, retained, now)
        except OverflowError:
            self.dropped += 1
            return []

    def _bridge(self, part: str, payload: bytes, now: int) -> list[BridgeChange]:
        if part == "info":
            data = _json(payload, MAX_SMALL_PAYLOAD * 8)
            if not isinstance(data, Mapping):
                return []
            info = self._parse_info(data)
            coordinator = data.get("coordinator")
            meta = coordinator.get("meta") if isinstance(coordinator, Mapping) else None
            release = coordinator_release(meta) if isinstance(meta, Mapping) else None
            self.info_at = now
            changed = info != self.info or release != self.coordinator_release
            self.info = info
            self.coordinator_release = release
            return [BridgeChange(part="info")] if changed else []
        if part == "state":
            data = _json(payload, MAX_SMALL_PAYLOAD)
            value = data.get("state") if isinstance(data, Mapping) else data
            state = value if value in ("online", "offline") else None
            if state is None:
                return []
            changed = state != self.state
            self.state, self.state_at = state, now
            return [BridgeChange(part="state")] if changed else []
        if part == "devices":
            data = _json(payload, MAX_DEVICES_PAYLOAD)
            if not isinstance(data, list):
                return []
            return self._on_devices(data, now)
        if part == "groups":
            data = _json(payload, MAX_GROUPS_PAYLOAD)
            if not isinstance(data, list):
                return []
            groups = self._parse_groups(data)
            self.groups_at = now
            changed = groups != self.groups
            self.groups = groups
            return [BridgeChange(part="groups")] if changed else []
        return []

    @staticmethod
    def _parse_info(data: Mapping[str, Any]) -> dict[str, Any]:
        coordinator = data.get("coordinator")
        coordinator = coordinator if isinstance(coordinator, Mapping) else {}
        meta = coordinator.get("meta")
        meta = meta if isinstance(meta, Mapping) else {}
        network = data.get("network")
        network = network if isinstance(network, Mapping) else {}
        config = data.get("config")
        config = config if isinstance(config, Mapping) else {}
        availability = config.get("availability")
        advanced = config.get("advanced")
        last_seen = advanced.get("last_seen") if isinstance(advanced, Mapping) else None
        revision = meta.get("revision")
        return {
            "version": _text(data.get("version"), 64),
            "coordinator": {
                "type": _text(coordinator.get("type"), 64),
                "ieee": _ieee(coordinator.get("ieee_address")),
                "revision": str(revision)[:64]
                if _number(revision) is not None
                else _text(revision, 64),
            },
            "network": {
                "channel": _int(network.get("channel")),
                "pan_id": _int(network.get("pan_id")),
                "extended_pan_id": _text(network.get("extended_pan_id"), 64),
            },
            "log_level": _text(data.get("log_level"), 16),
            "permit_join": _bool(data.get("permit_join")),
            "permit_join_end": _int(data.get("permit_join_end")),
            "restart_required": _bool(data.get("restart_required")),
            "availability_enabled": (
                _bool(availability.get("enabled"))
                if isinstance(availability, Mapping)
                else _bool(availability)
            ),
            "last_seen_enabled": (
                None if not isinstance(last_seen, str) else last_seen.lower() != "disable"
            ),
        }

    def _on_devices(self, data: list[Any], now: int) -> list[BridgeChange]:
        devices: dict[str, dict[str, Any]] = {}
        readable: dict[str, tuple[str, ...]] = {}
        direct: dict[str, dict[str, DirectRead]] = {}
        tokens: dict[str, tuple[str, ...]] = {}
        for item in data:
            if not isinstance(item, Mapping):
                continue
            device = _inventory_device(item)
            if device is None:
                continue
            if len(devices) >= MAX_DEVICES:
                self.dropped += 1
                break
            devices[device["ieee"]] = device
            readable[device["ieee"]] = readable_properties(item)
            if not readable[device["ieee"]]:
                direct[device["ieee"]] = direct_reads(item, device["endpoints"])
            tokens[device["ieee"]] = expose_tokens(item)
        self.devices_at = now
        self._readable = readable
        self._direct = direct
        self._profile_tokens = tokens
        if devices == self.devices:
            return []
        self.devices = devices
        self._by_name = {d["name"]: ieee for ieee, d in devices.items()}
        # A removed device disappears with its state.
        for ieee in list(self._states):
            if ieee not in devices:
                del self._states[ieee]
        return [BridgeChange(part="devices")]

    def _parse_groups(self, data: list[Any]) -> list[dict[str, Any]]:
        groups: list[dict[str, Any]] = []
        for item in data:
            if not isinstance(item, Mapping) or _int(item.get("id")) is None:
                continue
            if len(groups) >= MAX_GROUPS:
                self.dropped += 1
                break
            members = []
            for member in item.get("members") or []:
                if isinstance(member, Mapping) and (ieee := _ieee(member.get("ieee_address"))):
                    members.append({"ieee": ieee, "endpoint": _int(member.get("endpoint"))})
            groups.append(
                {
                    "id": item["id"],
                    "name": _text(item.get("friendly_name")),
                    "members": members[:MAX_LIST],
                    "scenes": _scenes(item.get("scenes")),
                }
            )
        groups.sort(key=lambda g: g["id"])
        return groups

    def _on_availability(self, name: str, payload: bytes, now: int) -> list[BridgeChange]:
        if not payload.strip():
            removed = self._availability.pop(name, None)
            ieee = self._by_name.get(name)
            return [BridgeChange(ieee=ieee)] if removed and ieee else []
        data = _json(payload, MAX_SMALL_PAYLOAD)
        value = data.get("state") if isinstance(data, Mapping) else data
        if value not in ("online", "offline"):
            return []
        previous = self._availability.get(name)
        if previous is None and len(self._availability) >= MAX_AVAILABILITY:
            self.dropped += 1
            return []
        self._availability[name] = (str(value), now)
        ieee = self._by_name.get(name)
        if ieee is None or (previous is not None and previous[0] == value):
            return []
        return [BridgeChange(ieee=ieee)]

    def _on_state(self, ieee: str, payload: bytes, retained: bool, now: int) -> list[BridgeChange]:
        data = _json(payload, MAX_SMALL_PAYLOAD)
        if not isinstance(data, Mapping):
            return []
        # Positive list: only diagnostic fields are looked at, the rest is dropped here.
        values: dict[str, Any] = {}
        if (lqi := _int(data.get("linkquality"))) is not None and 0 <= lqi <= 255:
            values["linkquality"] = lqi
        if (battery := _number(data.get("battery"))) is not None and 0 <= battery <= 100:
            values["battery"] = battery
        if (low := _bool(data.get("battery_low"))) is not None:
            values["battery_low"] = low
        if (seen := parse_last_seen(data.get("last_seen"))) is not None:
            values["last_seen"] = seen
        if not retained:
            self.last_device_message = {"at": now, "ieee": ieee, "name": self.devices[ieee]["name"]}
        if not values:
            return []
        entry = self._states.setdefault(ieee, {"values": {}, "at": None})
        before = dict(entry["values"])
        entry["values"].update(values)
        entry["at"] = now
        return [BridgeChange(ieee=ieee)] if entry["values"] != before else []

    # -- queries ------------------------------------------------------------------------

    def availability(self, ieee: str) -> tuple[str, int] | None:
        """Availability of a device through its current name."""
        device = self.devices.get(ieee)
        return self._availability.get(device["name"]) if device else None

    def state_of(self, ieee: str) -> dict[str, Any]:
        """``{"values", "at"}`` of a device (empty values if nothing arrived)."""
        entry = self._states.get(ieee)
        if entry is None:
            return {"values": {}, "at": None}
        return {"values": dict(entry["values"]), "at": entry["at"]}

    def public_state(self, ieee: str) -> dict[str, Any]:
        """``device/state``: the diagnostic fields with the battery reduced to its flag."""
        state = self.state_of(ieee)
        values = state["values"]
        public = {key: values[key] for key in PUBLIC_STATE_FIELDS if key in values}
        if (low := battery_low(values)) is not None:
            public["battery_low"] = low
        return {"values": public, "at": state["at"]}

    def ieee_for_name(self, name: str) -> str | None:
        """IEEE of the inventory device currently named ``name``."""
        return self._by_name.get(name)

    def readable_of(self, ieee: str) -> tuple[str, ...]:
        """Properties of a device that ``<device>/get`` can read (names only)."""
        return self._readable.get(ieee, ())

    def direct_reads_of(self, ieee: str) -> Mapping[str, DirectRead]:
        """Cluster reads per property for a device ``/get`` can read nothing of."""
        return self._direct.get(ieee, {})

    def profile_tokens_of(self, ieee: str) -> tuple[str, ...]:
        """Category tokens of a device's exposes for profile assignment (no values)."""
        return self._profile_tokens.get(ieee, ())

    def name_of(self, ieee: str) -> str | None:
        """Current Zigbee2MQTT name of a device."""
        device = self.devices.get(ieee)
        return device["name"] if device else None

    def summary(self) -> dict[str, Any]:
        """``bridge/summary`` of this instance (without ``instance_id``)."""
        info = self.info or {}
        devices = [d for d in self.devices.values() if d["type"] != "Coordinator"]
        have_devices = self.devices_at is not None
        known = [self.availability(d["ieee"]) for d in devices]
        known_states = [a for a in known if a is not None]
        return {
            "received": any(
                t is not None
                for t in (self.info_at, self.state_at, self.devices_at, self.groups_at)
            ),
            "state": self.state,
            "state_at": self.state_at,
            "version": info.get("version"),
            "coordinator": info.get("coordinator"),
            "network": info.get("network"),
            "log_level": info.get("log_level"),
            "permit_join": info.get("permit_join"),
            "permit_join_end": info.get("permit_join_end"),
            "restart_required": info.get("restart_required"),
            "availability_enabled": info.get("availability_enabled"),
            "last_seen_enabled": info.get("last_seen_enabled"),
            "devices": len(devices) if have_devices else None,
            "routers": sum(d["type"] == "Router" for d in devices) if have_devices else None,
            "end_devices": sum(d["type"] == "EndDevice" for d in devices) if have_devices else None,
            "offline": (
                sum(a[0] == "offline" for a in known_states)
                if have_devices and known_states
                else None
            ),
            "groups": len(self.groups) if self.groups_at is not None else None,
            "info_at": self.info_at,
            "devices_at": self.devices_at,
            "groups_at": self.groups_at,
            "last_device_message": self.last_device_message,
            "dropped": self.dropped,
        }

    def _last_seen(self, ieee: str, extras: DeviceExtras) -> dict[str, Any]:
        z2m_at = self.state_of(ieee)["values"].get("last_seen")
        if extras.collector_at is not None:
            at, source = extras.collector_at, "collector"
        elif z2m_at is not None:
            at, source = z2m_at, "z2m"
        else:
            at, source = None, None
        return {"at": at, "source": source, "collector_at": extras.collector_at, "z2m_at": z2m_at}

    def list_entry(self, ieee: str, extras: DeviceExtras) -> dict[str, Any]:
        """One entry of ``device/list``."""
        device = self.devices.get(ieee)
        values = self.state_of(ieee)["values"]
        availability = self.availability(ieee)
        # The list carries no in-memory collector values: it must read the same after a
        # restart (tests/core/test_storage_core.py); the full ranking is in device/get.
        seen_at = values.get("last_seen")
        nwk = device["nwk"] if device and device["nwk"] is not None else extras.nwk

        def inv(key: str) -> Any:
            return device.get(key) if device else None

        return {
            "ieee": ieee,
            "name": device["name"] if device else extras.registry_name,
            "nwk": nwk,
            "address_changes": extras.address_changes,
            # When the collector last reported a new address (join or rejoin); stored,
            # so the list reads the same after a restart. Explains devices that
            # Zigbee2MQTT does not know.
            "address_since": extras.addresses[-1]["from"] if extras.addresses else None,
            "in_inventory": device is not None,
            "type": inv("type"),
            "power_source": inv("power_source"),
            "battery_powered": _battery_powered(device),
            "manufacturer": inv("manufacturer"),
            "model": inv("model"),
            "model_id": inv("model_id"),
            "vendor": inv("vendor"),
            "description": inv("description"),
            "supported": inv("supported"),
            "disabled": inv("disabled"),
            "interview_state": inv("interview_state"),
            "availability": availability[0] if availability else None,
            "battery_low": battery_low(values),
            "linkquality": values.get("linkquality"),
            "last_seen": seen_at,
            "last_seen_source": "z2m" if seen_at is not None else None,
            "area": extras.area,
            "area_source": extras.area_source if extras.area is not None else None,
        }

    def details(self, ieee: str, extras: DeviceExtras) -> dict[str, Any]:
        """``device/get`` (without ``instance_id``)."""
        device = self.devices.get(ieee)
        state = self.state_of(ieee)
        values, state_at = state["values"], state["at"]

        def field_(key: str) -> dict[str, Any]:
            value = device.get(key) if device else None
            return {"value": value, "source": "inventory" if value is not None else None}

        fields = {
            key: field_(key)
            for key in (
                "name",
                "manufacturer",
                "model",
                "model_id",
                "vendor",
                "description",
                "nwk",
                "type",
                "power_source",
                "software_build_id",
                "date_code",
                "interview_state",
                "supported",
                "disabled",
            )
        }
        if fields["name"]["value"] is None and extras.registry_name is not None:
            fields["name"] = {"value": extras.registry_name, "source": "collector"}
        if fields["nwk"]["value"] is None and extras.nwk is not None:
            fields["nwk"] = {"value": extras.nwk, "source": "collector"}
        fields["area"] = {
            "value": extras.area,
            "source": extras.area_source if extras.area is not None else None,
        }
        availability = self.availability(ieee)

        def diag(key: str, unit: str | None) -> dict[str, Any] | None:
            if key not in values:
                return None
            return {"value": values[key], "unit": unit, "at": state_at, "source": "z2m_state"}

        groups = [
            {"id": g["id"], "name": g["name"], "endpoint": m["endpoint"]}
            for g in self.groups
            for m in g["members"]
            if m["ieee"] == ieee
        ]
        return {
            "ieee": ieee,
            "in_inventory": device is not None,
            "fields": fields,
            "availability": {
                "value": availability[0] if availability else None,
                "at": availability[1] if availability else None,
                "source": "z2m_availability" if availability else None,
            },
            "last_seen": self._last_seen(ieee, extras),
            "battery_low": battery_low(values),
            "diagnostics": {
                "linkquality": diag("linkquality", "lqi"),
                "collector": {
                    kind: dict(extras.collector_values[kind])
                    if kind in extras.collector_values
                    else None
                    for kind in ("link_quality", "signal_strength", "round_trip_time")
                },
            },
            "addresses": list(extras.addresses),
            "groups": groups,
            "address_changes": extras.address_changes,
            # Names of the properties "Read from device" can ask for (no values): over
            # ``/get``, else straight from the cluster; both empty: it only pings.
            "readable": list(self.readable_of(ieee)),
            "direct_readable": list(self.direct_reads_of(ieee)),
        }

    def _target(self, binding: Mapping[str, Any]) -> dict[str, Any]:
        if "group" in binding:
            group = next((g for g in self.groups if g["id"] == binding["group"]), None)
            return {
                "type": "group",
                "id": binding["group"],
                "name": group["name"] if group else None,
            }
        target = self.devices.get(binding["ieee"])
        return {
            "type": "endpoint",
            "ieee": binding["ieee"],
            "endpoint": binding["endpoint"],
            "name": target["name"] if target else None,
            "is_coordinator": bool(target and target["type"] == "Coordinator"),
        }

    def bindings(self, ieee: str) -> dict[str, Any]:
        """``device/bindings``: own endpoints and who binds to this device."""
        device = self.devices.get(ieee)
        endpoints = []
        for ep in device["endpoints"] if device else []:
            endpoints.append(
                {
                    "endpoint": ep["endpoint"],
                    "clusters": {"input": list(ep["input"]), "output": list(ep["output"])},
                    "bindings": [
                        {"cluster": b["cluster"], "target": self._target(b)} for b in ep["bindings"]
                    ],
                    "reportings": [dict(r) for r in ep["reportings"]],
                    "scenes": [dict(s) for s in ep["scenes"]],
                }
            )
        bound_by = []
        for other in self.devices.values():
            if other["ieee"] == ieee:
                continue
            for ep in other["endpoints"]:
                for b in ep["bindings"]:
                    if b.get("ieee") == ieee:
                        bound_by.append(
                            {
                                "ieee": other["ieee"],
                                "name": other["name"],
                                "endpoint": ep["endpoint"],
                                "cluster": b["cluster"],
                                "target_endpoint": b["endpoint"],
                            }
                        )
        return {"endpoints": endpoints, "bound_by": bound_by}

    def binding_list(self) -> list[dict[str, Any]]:
        """``binding/list``: every binding of the network."""
        items = []
        for device in self.devices.values():
            for ep in device["endpoints"]:
                for b in ep["bindings"]:
                    target = self._target(b)
                    items.append(
                        {
                            "source": {
                                "ieee": device["ieee"],
                                "name": device["name"],
                                "endpoint": ep["endpoint"],
                            },
                            "cluster": b["cluster"],
                            "target": target,
                            "orphaned": target["name"] is None,
                        }
                    )
        items.sort(
            key=lambda i: (
                i["source"]["name"].casefold(),
                i["source"]["endpoint"],
                i["cluster"] or "",
            )
        )
        return items

    def group_list(self) -> list[dict[str, Any]]:
        """``group/list`` with member names."""
        return [
            {
                "id": g["id"],
                "name": g["name"],
                "members": [
                    {"ieee": m["ieee"], "endpoint": m["endpoint"], "name": self.name_of(m["ieee"])}
                    for m in g["members"]
                ],
                "scenes": [dict(s) for s in g["scenes"]],
            }
            for g in self.groups
        ]

    def scene_list(self, ieee: str | None = None) -> dict[str, Any]:
        """``scene/list``: scenes of groups and of device endpoints, only non-empty ones."""
        groups = (
            []
            if ieee is not None
            else [
                {"id": g["id"], "name": g["name"], "scenes": [dict(s) for s in g["scenes"]]}
                for g in self.groups
                if g["scenes"]
            ]
        )
        devices = []
        for device in self.devices.values():
            if ieee is not None and device["ieee"] != ieee:
                continue
            endpoints = [
                {"endpoint": ep["endpoint"], "scenes": [dict(s) for s in ep["scenes"]]}
                for ep in device["endpoints"]
                if ep["scenes"]
            ]
            if endpoints:
                devices.append(
                    {"ieee": device["ieee"], "name": device["name"], "endpoints": endpoints}
                )
        return {"groups": groups, "devices": devices}
