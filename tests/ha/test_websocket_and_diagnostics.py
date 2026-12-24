"""WebSocket API with HA permissions, event push and diagnostics without secrets."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message
from pytest_homeassistant.components.diagnostics import get_diagnostics_for_config_entry

from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, batch, make_entry


async def _setup(hass: HomeAssistant) -> Any:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    return entry


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def test_admin_reads_and_checks(hass: HomeAssistant, mqtt: Any, hass_ws_client: Any) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    status = await _command(client, "system/status")
    assert status["ok"] is True
    assert status["result"]["instances"][0]["id"] == INSTANCE_ID
    assert status["result"]["instances"][0]["connection"]["connected"] is True
    # Instances belong to config entries; the core API has no command for them.
    added = await _command(client, "instance/add", name="x", base_topic="x")
    assert added["error"]["code"] == "unknown_command"


async def test_non_admin_may_only_read(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    status = await _command(client, "system/status")
    assert status["ok"] is True
    for command, params in (
        ("storage/settings/update", {"raw_retention_hours": 24}),
        ("export/create", {"instance_id": INSTANCE_ID}),
    ):
        denied = await _command(client, command, **params)
        assert denied["error"]["code"] == "forbidden", command


async def test_events_are_pushed(hass: HomeAssistant, mqtt: Any, hass_ws_client: Any) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "azd/subscribe_events"})
    assert (await client.receive_json())["success"]
    report = {"type": "capabilities", "caps": {"hops": "available"}}
    from .conftest import now_ms

    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/azd/events", batch(0, {**report, "t": now_ms()})
    )
    await hass.async_block_till_done()
    message = await client.receive_json()
    assert message["type"] == "event"
    assert message["event"]["type"] == "diagnostic_event"
    assert message["event"]["data"]["type"] == "capability_changed"


async def test_bridge_mirror_is_pushed_and_read(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    """Zigbee2MQTT inventory arrives through HA MQTT; changes are pushed."""
    import json

    from homeassistant.helpers import area_registry as ar
    from homeassistant.helpers import device_registry as dr

    entry = await _setup(hass)
    ieee = "0x00124b0000000042"
    area = ar.async_get(hass).async_create("Keller")
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("mqtt", f"zigbee2mqtt_{ieee}")}
    )
    dr.async_get(hass).async_update_device(device.id, area_id=area.id)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "azd/subscribe_events"})
    assert (await client.receive_json())["success"]
    inventory = [
        {
            "ieee_address": ieee,
            "friendly_name": "Keller Sensor",
            "type": "EndDevice",
            "power_source": "Battery",
            "network_address": 4660,
        }
    ]
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(inventory))
    await hass.async_block_till_done()
    message = await client.receive_json()
    assert message["event"] == {
        "api_version": 1,
        "type": "bridge_changed",
        "data": {"instance_id": INSTANCE_ID, "part": "devices"},
    }
    state = {"linkquality": 120, "battery": 15, "temperature": 21.437}
    async_fire_mqtt_message(hass, "zigbee2mqtt/Keller Sensor", json.dumps(state))
    await hass.async_block_till_done()
    message = await client.receive_json()
    assert message["event"]["type"] == "device_changed"
    pushed = message["event"]["data"]["device"]
    assert (pushed["linkquality"], pushed["battery_low"], pushed["area"]) == (120, True, "Keller")
    assert '"battery":' not in json.dumps(message)
    assert "21.437" not in json.dumps(message)
    assert "temperature" not in json.dumps(message)
    details = await _command(client, "device/get", instance_id=INSTANCE_ID, ieee=ieee)
    assert details["result"]["fields"]["area"] == {"value": "Keller", "source": "ha"}
    # Nr. 14 over the real HA WebSocket: diagnostics yes, sensor values no.
    assert details["result"]["battery_low"] is True
    for command in ("device/list", "device/state", "system/status"):
        answer = await _command(client, command, instance_id=INSTANCE_ID, ieee=ieee)
        text = json.dumps(answer)
        assert "temperature" not in text
        assert "21.437" not in text


async def test_event_subscription_survives_a_reload(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    from .conftest import now_ms

    entry = await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "azd/subscribe_events"})
    assert (await client.receive_json())["success"]
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    report = {"type": "capabilities", "caps": {"hops": "available"}, "t": now_ms()}
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/azd/events", batch(0, report))
    await hass.async_block_till_done()
    message = await client.receive_json()
    assert message["type"] == "event"


async def test_not_loaded_is_reported(hass: HomeAssistant, hass_ws_client: Any) -> None:
    from homeassistant.setup import async_setup_component

    assert await async_setup_component(hass, "azd", {})
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "azd/command", "command": "system/info"})
    message = await client.receive_json()
    assert message["success"] is False
    assert message["error"]["code"] == "not_loaded"


async def test_diagnostics(hass: HomeAssistant, mqtt: Any, hass_client: Any) -> None:
    entry = await _setup(hass)
    # Safety net: a secret that ends up in an entry is never exported.
    hass.config_entries.async_update_entry(
        entry, data={**entry.data, "password": "s3cret-pw", "username": "zigbee-user"}
    )
    await hass.async_block_till_done()
    data = await get_diagnostics_for_config_entry(hass, hass_client, entry)
    assert data["instance"]["id"] == INSTANCE_ID
    assert data["entry"]["data"]["base_topic"] == "zigbee2mqtt"
    assert data["entry"]["data"]["password"] == "**REDACTED**"
    assert data["core"]["mode"] == "production"
    assert data["core"]["storage"]["backend"] == "sqlite"
    assert data["core"]["storage"]["ready"] is True
    assert "s3cret-pw" not in str(data)
    assert "zigbee-user" not in str(data)
