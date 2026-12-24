"""Coordinator reachability as a binary sensor.

On when the coordinator is passing frames, off when it seems to hang although
reachable; unknown when Zigbee2MQTT is offline, AZD's capture is disturbed or
no frame arrived yet (never "reachable" without evidence). The reason is an
attribute.
"""

from __future__ import annotations

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import AzdConfigEntry
from .entity import AzdEntity, network_device
from .hub import HUB_KEY
from .values import AzdValues

COORDINATOR = BinarySensorEntityDescription(
    key="coordinator", device_class=BinarySensorDeviceClass.CONNECTIVITY
)


async def async_setup_entry(
    hass: HomeAssistant, entry: AzdConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """One coordinator sensor per entry."""
    values = hass.data[HUB_KEY].values[entry.entry_id]
    unique_id = f"{entry.runtime_data}_{COORDINATOR.key}"
    async_add_entities([AzdBinarySensor(values, unique_id, network_device(entry))])


class AzdBinarySensor(AzdEntity, BinarySensorEntity):
    """Coordinator reachable."""

    entity_description = COORDINATOR

    def __init__(self, values: AzdValues, unique_id: str, device: DeviceInfo) -> None:
        super().__init__(values, "network", COORDINATOR.key, unique_id, device)

    @property
    def is_on(self) -> bool | None:
        """``None`` (unknown) without evidence."""
        value = self._raw_value
        return value if isinstance(value, bool) else None
