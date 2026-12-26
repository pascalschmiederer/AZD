"""Availability of the devices as entities, and the action for missing devices."""

from __future__ import annotations

import json
from datetime import timedelta
from typing import Any

import pytest
from homeassistant.const import STATE_OFF, STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import HomeAssistant, State
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import async_fire_mqtt_message, async_fire_time_changed

from custom_components.azd.azd_core.infrastructure.monitor import Incident
from custom_components.azd.azd_core.outages import GRACE_MS
from custom_components.azd.const import DOMAIN
from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry
from .test_automation import LAMP, SECOND_INSTANCE, SENSOR, _inventory, _setup

COUNTS = ("total", "online", "offline", "unknown", "missing", "excluded")
PROBLEMS = ("network_problem", "communication_failure")


def _state(hass: HomeAssistant, entity_id: str) -> State:
    state = hass.states.get(entity_id)
    assert state is not None, entity_id
    return state


def _counts(hass: HomeAssistant) -> dict[str, str]:
    return {key: _state(hass, f"sensor.azd_devices_{key}").state for key in COUNTS}


async def _available(hass: HomeAssistant, name: str, state: str) -> None:
    async_fire_mqtt_message(hass, f"zigbee2mqtt/{name}/availability", json.dumps({"state": state}))
    await _later(hass)


async def _later(hass: HomeAssistant) -> None:
    """Let the refresh waiting for its cool-down run, and the first one with the database.

    That one is a background task, which ``async_block_till_done`` does not wait for.
    """
    for values in hass.data[HUB_KEY].values.values():
        if values._first is not None:
            await values._first
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=15))
    await hass.async_block_till_done()


def _end_grace(hass: HomeAssistant) -> None:
    """As if the last restart and the last removal were long ago."""
    for entry in hass.data[HUB_KEY].core.outages._instances.values():
        entry.blind = [(a - 2 * GRACE_MS, b - 2 * GRACE_MS) for a, b in entry.blind]
        for device in entry.known.values():
            if device.missing_since is not None:
                device.missing_since -= 2 * GRACE_MS


async def test_entities_follow_the_devices(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    _end_grace(hass)
    registry = er.async_get(hass)
    (service,) = dr.async_get(hass).async_get_devices(identifiers={(DOMAIN, INSTANCE_ID)})
    ids = [f"sensor.azd_devices_{key}" for key in COUNTS]
    ids += [f"binary_sensor.azd_{key}" for key in PROBLEMS]
    for entity_id in ids:
        item = registry.async_get(entity_id)
        assert item is not None, entity_id
        assert item.disabled_by is None
        assert item.device_id == service.id
        assert item.unique_id == f"{INSTANCE_ID}_{entity_id.split('.azd_')[1]}"
    # No availability yet: not known, not "0 offline".
    await _later(hass)
    assert _counts(hass) == {
        "total": "2",
        "online": STATE_UNKNOWN,
        "offline": STATE_UNKNOWN,
        "unknown": "2",
        "missing": "0",
        "excluded": "0",
    }
    await _available(hass, "Flur Lampe", "online")
    await _available(hass, "Flur Sensor", "online")
    assert _counts(hass)["online"] == "2"
    # Without waiting for the next interval of five minutes.
    await _available(hass, "Flur Lampe", "offline")
    offline = _state(hass, "sensor.azd_devices_offline")
    assert offline.state == "1"
    (lamp,) = offline.attributes["devices"]
    assert (lamp["ieee"], lamp["name"]) == (LAMP, "Flur Lampe")
    assert dt_util.parse_datetime(lamp["since"]) is not None
    assert _state(hass, "binary_sensor.azd_network_problem").state == STATE_OFF

    # Zigbee2MQTT gone: no numbers, but a problem.
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", json.dumps({"state": "offline"}))
    await _later(hass)
    assert set(_counts(hass).values()) == {STATE_UNAVAILABLE}
    incidents = hass.data[HUB_KEY].core.infrastructure.monitor.state(INSTANCE_ID).incidents
    incidents["z2m_offline"] = Incident("z2m_offline", 1, "test")
    await hass.data[HUB_KEY].values[entry.entry_id].async_refresh()
    await hass.async_block_till_done()
    failure = _state(hass, "binary_sensor.azd_communication_failure")
    assert failure.state == STATE_ON
    assert failure.attributes["causes"] == ["z2m_offline"]
    assert _state(hass, "binary_sensor.azd_network_problem").state == STATE_ON


async def test_missing_device_stays_until_confirmed(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    remaining = [d for d in _inventory() if d["ieee_address"] != SENSOR]
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(remaining))
    await hass.async_block_till_done()
    _end_grace(hass)
    # Kept over a reload of the entry.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", json.dumps({"state": "online"}))
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(remaining))
    await _later(hass)
    missing = _state(hass, "sensor.azd_devices_missing")
    assert missing.state == "1"
    assert missing.attributes["devices"][0]["name"] == "Flur Sensor"

    data = {"config_entry_id": entry.entry_id}
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            DOMAIN, "confirm_missing", {**data, "ieee": LAMP}, blocking=True
        )
    answer = await hass.services.async_call(
        DOMAIN, "confirm_missing", data, blocking=True, return_response=True
    )
    assert answer == {"devices": [{"ieee": SENSOR, "name": "Flur Sensor"}]}
    await _later(hass)
    assert _state(hass, "sensor.azd_devices_missing").state == "0"
    assert _state(hass, "sensor.azd_devices_total").state == "1"


async def test_disabled_and_renamed_entities_stay_so(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    registry = er.async_get(hass)
    registry.async_update_entity(
        "sensor.azd_devices_online", disabled_by=er.RegistryEntryDisabler.USER
    )
    registry.async_update_entity("sensor.azd_devices_offline", new_entity_id="sensor.my_offline")
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    item = registry.async_get("sensor.azd_devices_online")
    assert item is not None
    assert item.disabled_by is er.RegistryEntryDisabler.USER
    assert hass.states.get("sensor.azd_devices_online") is None
    assert hass.states.get("sensor.my_offline") is not None
    assert registry.async_get("sensor.azd_devices_offline") is None


async def test_two_networks_count_for_themselves(hass: HomeAssistant, mqtt: Any) -> None:
    first = await _setup(hass)
    second = await _setup(hass, make_entry("garage", SECOND_INSTANCE), extra=3, base="garage")
    for values in hass.data[HUB_KEY].values.values():
        await values.async_refresh()
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    found = {}
    for instance in (INSTANCE_ID, SECOND_INSTANCE):
        entity_id = registry.async_get_entity_id("sensor", DOMAIN, f"{instance}_devices_total")
        assert entity_id is not None
        found[instance] = _state(hass, entity_id).state
    assert found == {INSTANCE_ID: "2", SECOND_INSTANCE: "5"}
    # Unloading ends the MQTT subscriptions of both entries (no timer left behind).
    for entry in (first, second):
        assert await hass.config_entries.async_unload(entry.entry_id)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=10))
    await hass.async_block_till_done()
