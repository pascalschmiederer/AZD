"""Inventory of one Zigbee network, independent of where it comes from.

Holds what a backend reports (network, devices, groups, availability, diagnostic fields)
and answers the queries of the API and the diagnosis. A backend fills it through the
typed ``set_*`` methods: Zigbee2MQTT from its MQTT messages (:mod:`azd_core.bridge`), ZHA
from what the host reads (:mod:`azd_core.zha`).
This module knows no message format and no transport.

Everything lives in memory. Contract: docs/API.md, "Bridge mirror and device management".
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, ClassVar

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


class NetworkInventory:
    """Data and queries of one network; subclasses or adapters feed it."""

    #: Where the values come from, as the API names it.
    source: ClassVar[str] = "backend"
    state_source: ClassVar[str] = "backend_state"
    availability_source: ClassVar[str] = "backend_availability"
    #: Infrastructure incident while the backend is offline.
    offline_kind: ClassVar[str] = "backend_offline"

    def __init__(self, instance_id: str) -> None:
        self.instance_id = instance_id
        #: ``version``, ``coordinator``, ``network`` and settings of the backend.
        self.info: dict[str, Any] | None = None
        self.info_at: int | None = None
        #: Coordinator release; kept apart from ``info`` for the firmware tracker.
        self.coordinator_release: str | None = None
        #: Backend ``online`` or ``offline``.
        self.state: str | None = None
        self.state_at: int | None = None
        #: IEEE -> inventory record (positive list), in the order of the backend.
        self.devices: dict[str, dict[str, Any]] = {}
        self.devices_at: int | None = None
        self.groups: list[dict[str, Any]] = []
        self.groups_at: int | None = None
        #: IEEE -> category tokens for profile assignment.
        self._profile_tokens: dict[str, tuple[str, ...]] = {}
        #: IEEE -> {"values": {...}, "at": ms}; only diagnostic fields.
        self._states: dict[str, dict[str, Any]] = {}
        self.last_device_message: dict[str, Any] | None = None
        self.dropped = 0

    # -- input ------------------------------------------------------------------------

    def set_info(self, info: dict[str, Any], release: str | None, now: int) -> list[BridgeChange]:
        """Take the network data; report a change of content or firmware release."""
        self.info_at = now
        changed = info != self.info or release != self.coordinator_release
        self.info = info
        self.coordinator_release = release
        return [BridgeChange(part="info")] if changed else []

    def set_backend_state(self, state: str, now: int) -> list[BridgeChange]:
        """Take ``online`` or ``offline`` of the backend itself."""
        changed = state != self.state
        self.state, self.state_at = state, now
        return [BridgeChange(part="state")] if changed else []

    def set_devices(
        self,
        devices: dict[str, dict[str, Any]],
        profile_tokens: dict[str, tuple[str, ...]],
        now: int,
    ) -> list[BridgeChange]:
        """Replace the inventory; a removed device disappears with its state."""
        self.devices_at = now
        self._profile_tokens = profile_tokens
        if devices == self.devices:
            return []
        self.devices = devices
        for ieee in list(self._states):
            if ieee not in devices:
                del self._states[ieee]
        return [BridgeChange(part="devices")]

    def set_groups(self, groups: list[dict[str, Any]], now: int) -> list[BridgeChange]:
        """Replace the groups."""
        self.groups_at = now
        changed = groups != self.groups
        self.groups = groups
        return [BridgeChange(part="groups")] if changed else []

    def update_values(self, ieee: str, values: Mapping[str, Any], now: int) -> list[BridgeChange]:
        """Take new diagnostic fields of a device; fields not named stay."""
        if not values:
            return []
        entry = self._states.setdefault(ieee, {"values": {}, "at": None})
        before = dict(entry["values"])
        entry["values"].update(values)
        entry["at"] = now
        return [BridgeChange(ieee=ieee)] if entry["values"] != before else []

    # -- backend specific -------------------------------------------------------------

    def availability(self, ieee: str) -> tuple[str, int] | None:
        """``(online|offline, since when known)``; ``None`` if the backend tells nothing."""
        return None

    def readable_of(self, ieee: str) -> tuple[str, ...]:
        """Properties of a device the backend can read on request (names only)."""
        return ()

    def direct_reads_of(self, ieee: str) -> Mapping[str, Any]:
        """Cluster reads per property for a device without readable properties."""
        return {}

    # -- queries ------------------------------------------------------------------------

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

    def profile_tokens_of(self, ieee: str) -> tuple[str, ...]:
        """Category tokens of a device's exposes for profile assignment (no values)."""
        return self._profile_tokens.get(ieee, ())

    def name_of(self, ieee: str) -> str | None:
        """Current name of a device."""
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
            at, source = z2m_at, self.source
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
            # the backend does not know.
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
            "last_seen_source": self.source if seen_at is not None else None,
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
            return {"value": values[key], "unit": unit, "at": state_at, "source": self.state_source}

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
                "source": self.availability_source if availability else None,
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
