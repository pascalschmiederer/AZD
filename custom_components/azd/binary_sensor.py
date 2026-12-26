"""Coordinator reachability and problems of the whole network as binary sensors.

Coordinator: on when the coordinator is passing frames, off when it seems to hang although
reachable; unknown when Zigbee2MQTT is offline, AZD's capture is disturbed or
no frame arrived yet (never "reachable" without evidence). The reason is an
attribute.

Network problem and communication failure: on with an open problem, off only while
Zigbee2MQTT or ZHA reports the state of the devices. The causes are an attribute.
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
from .azd_core.automation.values import PROBLEM_KEYS
from .const import DOMAIN
from .entity import AzdEntity, network_device
from .hub import HUB_KEY
from .values import AzdValues

COORDINATOR = BinarySensorEntityDescription(
    key="coordinator", device_class=BinarySensorDeviceClass.CONNECTIVITY
)
PROBLEMS = tuple(
    BinarySensorEntityDescription(key=key, device_class=BinarySensorDeviceClass.PROBLEM)
    for key in PROBLEM_KEYS
)


async def async_setup_entry(
    hass: HomeAssistant, entry: AzdConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Coordinator and problem sensors of the entry."""
    values = hass.data[HUB_KEY].values[entry.entry_id]
    async_add_entities(
        AzdBinarySensor(values, d, f"{entry.runtime_data}_{d.key}", network_device(entry))
        for d in (COORDINATOR, *PROBLEMS)
    )


class AzdBinarySensor(AzdEntity, BinarySensorEntity):
    """One yes or no of the network."""

    def __init__(
        self,
        values: AzdValues,
        description: BinarySensorEntityDescription,
        unique_id: str,
        device: DeviceInfo,
    ) -> None:
        super().__init__(values, "network", description.key, unique_id, device)
        self.entity_description = description
        if description in PROBLEMS:
            # The same in every language, like the device counts.
            self.entity_id = f"binary_sensor.{DOMAIN}_{description.key}"

    @property
    def is_on(self) -> bool | None:
        """``None`` (unknown) without evidence."""
        value = self._raw_value
        return value if isinstance(value, bool) else None
