"""In Home Assistant: tasks survive the page, end cleanly on reload and restart.

MQTT is the harness's mock; the device never answers, so a read stays running until
the entry is reloaded or Home Assistant (the shared core) restarts.
"""

from __future__ import annotations

import json
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.hub import HUB_KEY, async_stop_hub

from .conftest import INSTANCE_ID, make_entry

LAMP = "0x00124b0000000002"
INVENTORY = [
    {
        "ieee_address": LAMP,
        "friendly_name": "Flur Lampe",
        "type": "Router",
        "power_source": "Mains (single phase)",
        "definition": {
            "model": "L",
            "vendor": "V",
            "exposes": [{"type": "binary", "property": "state", "access": 7}],
        },
    }
]


async def _inventory(hass: HomeAssistant) -> None:
    await hass.data[HUB_KEY].core.storage_ready()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", json.dumps({"state": "online"}))
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(INVENTORY))
    await hass.async_block_till_done()


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def _start_read(client: Any) -> str:
    read = await _command(client, "device/read", instance_id=INSTANCE_ID, ieee=LAMP)
    assert read["ok"], read
    task_id: str = read["result"]["task_id"]
    listed = await _command(client, "task/list")
    assert task_id in [t["id"] for t in listed["result"]["tasks"]]
    return task_id


async def test_reload_and_restart_end_a_running_read(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await _inventory(hass)
    client = await hass_ws_client(hass)
    # Reload of the config entry during a read: cancelled, the radio is free again.
    first = await _start_read(client)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await _inventory(hass)
    task = (await _command(client, "task/get", id=first))["result"]
    assert task["state"] == "cancelled"
    assert task["reason"]["code"] == "instance_stopped"
    assert (await _command(client, "task/list"))["result"]["radio"] == {}
    # Home Assistant restart during a read: cancelled (restart), kept in the history.
    second = await _start_read(client)
    gets_before = len([c for c in mqtt.async_publish.call_args_list if "/get" in str(c)])
    await async_stop_hub(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await _inventory(hass)
    client = await hass_ws_client(hass)
    history = (await _command(client, "task/history"))["result"]
    assert history["persistent"] is True
    ids = [t["id"] for t in history["tasks"]]
    assert ids[:2] == [second, first]
    assert history["tasks"][0]["reason"]["code"] == "restart"
    listed = (await _command(client, "task/list"))["result"]
    assert listed["tasks"] == []  # nothing restarted on its own
    gets_after = len([c for c in mqtt.async_publish.call_args_list if "/get" in str(c)])
    assert gets_after == gets_before


async def test_limits_are_kept_by_home_assistant(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_storage: dict[str, Any]
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    changed = await _command(client, "operations/settings/update", max_wake_waiting=3)
    assert changed["ok"], changed
    assert hass_storage["azd.settings"]["data"]["operations"]["max_wake_waiting"] == 3
    await async_stop_hub(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.data[HUB_KEY].core.config.operations.max_wake_waiting == 3
