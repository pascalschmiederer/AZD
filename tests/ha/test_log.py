"""In Home Assistant: the Zigbee2MQTT log only for administrators.

Pairing, its temporary log level and the area after pairing were removed;
their commands are unknown. MQTT is the harness's mock; nothing reaches a broker.
"""

from __future__ import annotations

import json
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry

LAMP = "0x00124b0000000002"
INVENTORY = [{"ieee_address": LAMP, "friendly_name": "Flur Lampe", "type": "Router"}]


async def _setup(hass: HomeAssistant) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(INVENTORY))
    await hass.async_block_till_done()


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def test_non_admin_gets_no_log(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    """Log lines carry MQTT payloads; refused server-side."""
    await _setup(hass)
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/logging", json.dumps({"level": "info", "message": "x"})
    )
    await hass.async_block_till_done()
    client = await hass_ws_client(hass, hass_read_only_access_token)
    denied = await _command(client, "log/list", instance_id=INSTANCE_ID)
    assert denied["error"]["code"] == "forbidden"
    admin = await hass_ws_client(hass)
    lines = await _command(admin, "log/list", instance_id=INSTANCE_ID)
    assert [x["message"] for x in lines["result"]["lines"]] == ["x"]
    # Pairing and areas were removed: nothing is sent.
    for name in ("pairing/status", "pairing/permit", "area/list", "device/area/set"):
        gone = await _command(admin, name, instance_id=INSTANCE_ID)
        assert gone["error"]["code"] == "unknown_command", name
    assert not [c for c in mqtt.async_publish.call_args_list if "/request/" in str(c)]
