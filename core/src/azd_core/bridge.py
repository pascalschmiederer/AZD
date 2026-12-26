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
from dataclasses import dataclass
from datetime import datetime
from typing import Any, ClassVar

from .inventory import BridgeChange, DeviceExtras, NetworkInventory, battery_low
from .model import ModelError, normalize_ieee
from .profiles.classify import expose_tokens

__all__ = [
    "BridgeChange",
    "BridgeMirror",
    "DeviceExtras",
    "DirectRead",
    "battery_low",
    "coordinator_release",
    "parse_last_seen",
]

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


def removed_device(payload: bytes) -> str | None:
    """Name or IEEE address in a successful ``bridge/response/device/remove``."""
    try:
        answer = _json(payload, MAX_SMALL_PAYLOAD)
    except OverflowError:
        return None
    if not isinstance(answer, Mapping) or answer.get("status") != "ok":
        return None
    data = answer.get("data")
    return _text(data.get("id")) if isinstance(data, Mapping) else None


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


class BridgeMirror(NetworkInventory):
    """Mirror of one Zigbee2MQTT instance; fed with every message below its base topic."""

    source: ClassVar[str] = "z2m"
    state_source: ClassVar[str] = "z2m_state"
    availability_source: ClassVar[str] = "z2m_availability"
    offline_kind: ClassVar[str] = "z2m_offline"

    def __init__(self, instance_id: str, base_topic: str) -> None:
        super().__init__(instance_id)
        self.base_topic = base_topic
        self._by_name: dict[str, str] = {}
        #: IEEE -> names of readable properties; names only, no values.
        self._readable: dict[str, tuple[str, ...]] = {}
        #: IEEE -> cluster reads of a device without readable properties.
        self._direct: dict[str, dict[str, DirectRead]] = {}
        #: Availability by device name (it may arrive before the inventory).
        self._availability: dict[str, tuple[str, int]] = {}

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
            return self.set_info(info, release, now)
        if part == "state":
            data = _json(payload, MAX_SMALL_PAYLOAD)
            value = data.get("state") if isinstance(data, Mapping) else data
            state = value if value in ("online", "offline") else None
            if state is None:
                return []
            return self.set_backend_state(state, now)
        if part == "devices":
            data = _json(payload, MAX_DEVICES_PAYLOAD)
            if not isinstance(data, list):
                return []
            return self._on_devices(data, now)
        if part == "groups":
            data = _json(payload, MAX_GROUPS_PAYLOAD)
            if not isinstance(data, list):
                return []
            return self.set_groups(self._parse_groups(data), now)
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
        self._readable = readable
        self._direct = direct
        changes = self.set_devices(devices, tokens, now)
        if changes:
            self._by_name = {d["name"]: ieee for ieee, d in devices.items()}
        return changes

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
        return self.update_values(ieee, values, now)

    # -- queries ------------------------------------------------------------------------

    def availability(self, ieee: str) -> tuple[str, int] | None:
        """Availability of a device through its current name."""
        device = self.devices.get(ieee)
        return self._availability.get(device["name"]) if device else None

    def ieee_for_name(self, name: str) -> str | None:
        """IEEE of the inventory device currently named ``name``."""
        return self._by_name.get(name)

    def readable_of(self, ieee: str) -> tuple[str, ...]:
        """Properties of a device that ``<device>/get`` can read (names only)."""
        return self._readable.get(ieee, ())

    def direct_reads_of(self, ieee: str) -> Mapping[str, DirectRead]:
        """Cluster reads per property for a device ``/get`` can read nothing of."""
        return self._direct.get(ieee, {})
