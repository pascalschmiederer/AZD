"""Common base of the AZD entities.

Network entities belong to one service device per entry ("AZD <instance>"). Device
entities are attached to the Home Assistant device that Zigbee2MQTT or ZHA created for the
same IEEE address (``hub.device_identifier``); without
one, they get an own device below the service device. Unique ids are built from the
instance id and the IEEE address, so they survive renaming and address changes, and
two instances never share one.

:class:`OwnDevices` keeps those own devices current without a reload: their name
follows a rename in Zigbee2MQTT, and when the MQTT integration creates the
Zigbee2MQTT device later, the entities move to it and the own device goes.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from datetime import UTC, datetime
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .azd_core.api import ApiEvent
from .azd_core.runtime import Core
from .const import DOMAIN
from .hub import device_identifier, instance_name, is_zha
from .values import AzdValues, entity_devices

MANUFACTURER = "Advanced Zigbee Diagnostics"


def network_device(entry: ConfigEntry[Any]) -> DeviceInfo:
    """Service device of one instance."""
    return DeviceInfo(
        identifiers={(DOMAIN, entry.runtime_data)},
        name=f"AZD {instance_name(entry)}",
        manufacturer=MANUFACTURER,
        entry_type=DeviceEntryType.SERVICE,
    )


def _backend_device(
    registry: dr.DeviceRegistry, entry: ConfigEntry[Any], ieee: str
) -> dr.DeviceEntry | None:
    """The device the MQTT integration (Zigbee2MQTT) or ZHA created, if exactly one."""
    found = registry.async_get_devices(identifiers={device_identifier(ieee, is_zha(entry))})
    return found[0] if len(found) == 1 else None


def _own_identifier(entry: ConfigEntry[Any], ieee: str) -> tuple[str, str]:
    return (DOMAIN, f"{entry.runtime_data}_{ieee}")


def zigbee_device(
    registry: dr.DeviceRegistry,
    entry: ConfigEntry[Any],
    ieee: str,
    name: str | None,
    fallback: str,
) -> DeviceInfo | dr.DeviceEntry:
    """The device of Zigbee2MQTT or ZHA in HA, else an own device below the service device.

    ``name`` is the current Zigbee2MQTT name (``None`` before the inventory arrived): it
    renames an own device. Without it an existing own device keeps its name (the stored
    ``fallback`` from the time of the choice may be outdated); a new one gets ``fallback``.
    """
    found = _backend_device(registry, entry, ieee)
    if found is not None:
        return found
    service = registry.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, entry.runtime_data)},
        name=f"AZD {instance_name(entry)}",
        manufacturer=MANUFACTURER,
        entry_type=DeviceEntryType.SERVICE,
    )
    identifier = _own_identifier(entry, ieee)
    own = registry.async_get_device_by_identifier(identifier, entry.entry_id)
    if name is None and own is None:
        name = fallback
    # Built in one call: DeviceInfo is a TypedDict up to HA 2026.11 and a dataclass from
    # 2026.12, where setting a key afterwards is deprecated. Without a name the key stays
    # unset, so an existing own device keeps its name.
    if name is None:
        return DeviceInfo(
            identifiers={identifier}, manufacturer=MANUFACTURER, via_device_id=service.id
        )
    return DeviceInfo(
        identifiers={identifier},
        name=name,
        manufacturer=MANUFACTURER,
        via_device_id=service.id,
    )


class OwnDevices:
    """Keeps AZD's own devices of the chosen Zigbee devices current (no reload needed)."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry[Any], core: Core) -> None:
        self.hass = hass
        self.entry = entry
        self.core = core
        self.instance_id: str = entry.runtime_data
        self._unsubscribe: tuple[Callable[[], None], ...] = (
            core.subscribe_updates(self._on_update),
            hass.bus.async_listen(dr.EVENT_DEVICE_REGISTRY_UPDATED, self._on_device),
        )

    @callback
    def stop(self) -> None:
        """Stop following the core and the device registry."""
        for stop in self._unsubscribe:
            stop()

    @callback
    def _on_update(self, event: ApiEvent) -> None:
        if (
            event.type == "bridge_changed"
            and event.data.get("part") == "devices"
            and event.data.get("instance_id") == self.instance_id
        ):
            self.sync()

    @callback
    def _on_device(self, event: Event[dr.EventDeviceRegistryUpdatedData]) -> None:
        if event.data["action"] in ("create", "update"):
            self.sync()

    @callback
    def sync(self, ieees: Iterable[str] | None = None) -> None:
        """Rename own devices after Zigbee2MQTT, move entities to a new Z2M device."""
        devices = dr.async_get(self.hass)
        entities = er.async_get(self.hass)
        mirror = self.core.inventory(self.instance_id)
        for ieee in ieees if ieees is not None else entity_devices(self.entry):
            own = devices.async_get_device_by_identifier(
                _own_identifier(self.entry, ieee), self.entry.entry_id
            )
            if own is None:
                continue
            target = _backend_device(devices, self.entry, ieee)
            if target is not None:
                for item in er.async_entries_for_device(
                    entities, own.id, include_disabled_entities=True
                ):
                    entities.async_update_entity(item.entity_id, device_id=target.id)
                devices.async_remove_device(own.id)
                continue
            name = mirror.name_of(ieee)
            if name is not None and own.name != name:
                devices.async_update_device(own.id, name=name)


def iso_time(ms: Any) -> str | None:
    if not isinstance(ms, int):
        return None
    return datetime.fromtimestamp(ms / 1000, UTC).isoformat()


class AzdEntity(CoordinatorEntity[AzdValues]):
    """Reads one value of :class:`AzdValues`; ``None`` stays unknown, never 0."""

    _attr_has_entity_name = True

    def __init__(
        self,
        values: AzdValues,
        scope: str,
        key: str,
        unique_id: str,
        device: DeviceInfo | dr.DeviceEntry,
    ) -> None:
        super().__init__(values, context=(scope, key))
        self._scope = scope
        self._key = key
        self._attr_unique_id = unique_id
        self._attr_translation_key = key if scope == "network" else f"device_{key}"
        if isinstance(device, dr.DeviceEntry):
            # Attach to the existing Zigbee2MQTT device of the MQTT integration.
            self.device_entry = device
        else:
            self._attr_device_info = device

    @property
    def _item(self) -> dict[str, Any] | None:
        data = self.coordinator.data or {}
        if self._scope == "network":
            item = (data.get("network") or {}).get(self._key)
        else:
            item = ((data.get("devices") or {}).get(self._scope) or {}).get(self._key)
        return item if isinstance(item, dict) else None

    @property
    def _raw_value(self) -> Any:
        item = self._item
        return None if item is None else item.get("value")

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Period, provenance, observation time and, when missing, the reason."""
        item = self._item
        if item is None:
            return None
        attributes: dict[str, Any] = {
            "period": item.get("period"),
            "provenance": item.get("provenance"),
            "observed_at": iso_time(item.get("observed_at")),
            "period_start": iso_time(item.get("start")),
            "period_end": iso_time(item.get("end")),
        }
        if item.get("unit"):
            attributes["source_unit"] = item["unit"]
        if item.get("value") is None or item.get("state") != "ok":
            attributes["data_state"] = item.get("state")
            attributes["reason"] = item.get("reason")
        attributes.update(item.get("attributes") or {})
        return attributes
