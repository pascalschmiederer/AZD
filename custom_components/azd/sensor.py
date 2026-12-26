"""AZD sensors.

Per entry (network, ``AZD <instance>``): network state, conspicuous devices, response
time, unanswered requests and the number of devices per availability are enabled; retry
rate (Z-Stack only) and bottleneck routers (needs the routing analysis on every refresh)
are created disabled. Per device
chosen in the options: category, response time, unanswered requests and, for routers,
router usage. Devices not chosen get no entity at all, so a large network does not
fill the registry (Z. 387).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, replace
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import AzdConfigEntry
from .azd_core.automation.values import (
    CATEGORIES,
    CATEGORIES_WITHOUT_ANSWERS,
    DEVICE_COUNT_KEYS,
    NETWORK_STATES,
    NETWORK_STATES_WITHOUT_ANSWERS,
)
from .azd_core.backend import Feature
from .const import DOMAIN
from .entity import AzdEntity, iso_time, network_device, zigbee_device
from .hub import HUB_KEY
from .values import AzdValues, entity_devices


@dataclass(frozen=True, kw_only=True)
class AzdSensorDescription(SensorEntityDescription):
    """A sensor of the network or of a device."""


NETWORK_SENSORS = (
    AzdSensorDescription(
        key="network_state", device_class=SensorDeviceClass.ENUM, options=list(NETWORK_STATES)
    ),
    AzdSensorDescription(key="conspicuous_devices", state_class=SensorStateClass.MEASUREMENT),
    AzdSensorDescription(
        key="response_time",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MILLISECONDS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
    ),
    AzdSensorDescription(
        key="unanswered_requests",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
    ),
    AzdSensorDescription(
        key="retry_rate",
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=2,
        entity_registry_enabled_default=False,
    ),
    AzdSensorDescription(
        key="bottleneck_routers",
        state_class=SensorStateClass.MEASUREMENT,
        entity_registry_enabled_default=False,
    ),
    *(
        AzdSensorDescription(key=key, state_class=SensorStateClass.MEASUREMENT)
        for key in DEVICE_COUNT_KEYS
    ),
)

DEVICE_SENSORS = (
    AzdSensorDescription(
        key="category",
        device_class=SensorDeviceClass.ENUM,
        options=list(CATEGORIES),
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    AzdSensorDescription(
        key="response_time",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MILLISECONDS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    AzdSensorDescription(
        key="unanswered_requests",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
)

ROUTER_SENSOR = AzdSensorDescription(
    key="router_uses",
    state_class=SensorStateClass.MEASUREMENT,
    entity_category=EntityCategory.DIAGNOSTIC,
)


#: States of the enum sensors where the backend cannot measure answers.
_WITHOUT_ANSWERS = {
    "network_state": NETWORK_STATES_WITHOUT_ANSWERS,
    "category": CATEGORIES_WITHOUT_ANSWERS,
}


def _offered(
    descriptions: Iterable[AzdSensorDescription], answers: bool
) -> list[AzdSensorDescription]:
    """The descriptions with the states this backend can reach."""
    if answers:
        return list(descriptions)
    return [
        replace(d, options=list(_WITHOUT_ANSWERS[d.key])) if d.key in _WITHOUT_ANSWERS else d
        for d in descriptions
    ]


async def async_setup_entry(
    hass: HomeAssistant, entry: AzdConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Network sensors and the sensors of the chosen devices."""
    values = hass.data[HUB_KEY].values[entry.entry_id]
    instance = entry.runtime_data
    core = hass.data[HUB_KEY].core
    answers = core.has_feature(instance, Feature.RESPONSE_TIMES)
    entities: list[AzdSensor] = [
        (DeviceCountSensor if d.key in DEVICE_COUNT_KEYS else AzdSensor)(
            values, d, "network", f"{instance}_{d.key}", network_device(entry)
        )
        for d in _offered(NETWORK_SENSORS, answers)
    ]
    registry = dr.async_get(hass)
    mirror = core.inventory(instance)
    device_sensors = _offered(DEVICE_SENSORS, answers)
    for ieee, info in entity_devices(entry).items():
        device = zigbee_device(registry, entry, ieee, mirror.name_of(ieee), info["name"])
        descriptions = [*device_sensors, ROUTER_SENSOR] if info["router"] else device_sensors
        entities.extend(
            AzdSensor(values, d, ieee, f"{instance}_{ieee}_{d.key}", device) for d in descriptions
        )
    async_add_entities(entities)


class AzdSensor(AzdEntity, SensorEntity):
    """One diagnostic value as a sensor."""

    entity_description: AzdSensorDescription

    def __init__(
        self,
        values: AzdValues,
        description: AzdSensorDescription,
        scope: str,
        unique_id: str,
        device: DeviceInfo | dr.DeviceEntry,
    ) -> None:
        super().__init__(values, scope, description.key, unique_id, device)
        self.entity_description = description

    @property
    def native_value(self) -> Any:
        """The value, ``None`` (unknown) when it is missing."""
        return self._raw_value


class DeviceCountSensor(AzdSensor):
    """Number of devices in one state, their names as attribute.

    Unavailable while Zigbee2MQTT or ZHA is not reachable: the last number would claim
    something nobody knows.
    """

    #: Up to hundreds of devices: too much for every row of the recorder.
    _unrecorded_attributes = frozenset({"devices"})

    def __init__(
        self,
        values: AzdValues,
        description: AzdSensorDescription,
        scope: str,
        unique_id: str,
        device: DeviceInfo | dr.DeviceEntry,
    ) -> None:
        super().__init__(values, description, scope, unique_id, device)
        # The same in every language; Home Assistant numbers those of further networks.
        self.entity_id = f"sensor.{DOMAIN}_{description.key}"

    @property
    def available(self) -> bool:
        """Whether there is a present status of the devices."""
        item = self._item
        return super().available and item is not None and item.get("state") != "unavailable"

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """The devices with readable times."""
        attributes = super().extra_state_attributes
        if attributes and "devices" in attributes:
            attributes["devices"] = [
                {**device, "since": iso_time(device["since"])} for device in attributes["devices"]
            ]
        return attributes
