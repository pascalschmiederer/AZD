"""In Home Assistant: write commands only for administrators, sent through HA MQTT.

Writing device management (rename, remove, bindings, groups, ...) was removed.

MQTT is the harness's mock; Zigbee2MQTT is simulated by firing its answer.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry

LAMP = "0x00124b0000000002"
INVENTORY = [
    {
        "ieee_address": LAMP,
        "friendly_name": "Flur Lampe",
        "type": "Router",
        "power_source": "Mains (single phase)",
    }
]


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


async def test_non_admin_cannot_send(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    """Every write command is refused server-side for non-administrators."""
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    info = await _command(client, "system/info")
    writes = [c["name"] for c in info["result"]["commands"] if c["permission"] == "write"]
    assert {"bridge/log_level", "bridge/restart", "device/read"} <= set(writes)
    assert not {"device/rename", "device/remove", "pairing/permit"} & set(writes)
    # Collector installation from the interface is refused the same way.
    assert {"collector/install", "collector/remove"} <= set(writes)
    for name in writes:
        denied = await _command(client, name, instance_id=INSTANCE_ID, ieee=LAMP)
        assert denied["error"]["code"] == "forbidden", name
    assert not [c for c in mqtt.async_publish.call_args_list if "/request/" in str(c)]


async def test_admin_log_level_waits_for_zigbee2mqtt(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "bridge/log_level",
            "params": {"instance_id": INSTANCE_ID, "level": "debug"},
        }
    )
    for _ in range(50):
        await asyncio.sleep(0.01)
        calls = [c for c in mqtt.async_publish.call_args_list if "bridge/request" in str(c)]
        if calls:
            break
    topic, payload = calls[0].args[0], calls[0].args[1]
    assert topic == "zigbee2mqtt/bridge/request/options"
    body = json.loads(payload)
    assert body["options"] == {"advanced": {"log_level": "debug"}}
    async_fire_mqtt_message(
        hass,
        "zigbee2mqtt/bridge/response/options",
        json.dumps({"status": "ok", "data": {}, "transaction": body["transaction"]}),
    )
    message = await client.receive_json()
    assert message["success"], message
    assert message["result"]["result"]["status"] == "confirmed"
