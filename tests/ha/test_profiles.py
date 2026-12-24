"""In Home Assistant: profiles kept in ``.storage/azd.settings``, admin only."""

from __future__ import annotations

import json
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.hub import HUB_KEY, async_stop_hub

from .conftest import INSTANCE_ID, make_entry

TRV = "0x00124b0000000101"
INVENTORY = [
    {
        "ieee_address": TRV,
        "friendly_name": "Heizung",
        "type": "EndDevice",
        "power_source": "Battery",
        "definition": {"model": "T", "vendor": "V", "exposes": [{"type": "climate"}]},
    }
]


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def test_profiles_are_kept_and_need_an_administrator(
    hass: HomeAssistant,
    mqtt: Any,
    hass_ws_client: Any,
    hass_storage: dict[str, Any],
    hass_read_only_access_token: str,
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(INVENTORY))
    await hass.async_block_till_done()
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    denied = await _command(reader, "diagnostics/global/update", settings={"max_hops": 5})
    assert denied["error"]["code"] == "forbidden"
    seen = await _command(reader, "diagnostics/effective", instance_id=INSTANCE_ID, ieee=TRV)
    assert seen["result"]["devices"][0]["profile"]["id"] == "thermostat"
    admin = await hass_ws_client(hass)
    saved = await _command(
        admin,
        "diagnostics/profile/save",
        instance_id=INSTANCE_ID,
        profile_id="thermostat",
        settings={"response_ms": 2000, "excluded_warnings": []},
    )
    assert saved["ok"], saved
    await _command(admin, "diagnostics/global/update", settings={"max_hops": 6})
    stored = hass_storage["azd.settings"]["data"]
    assert stored["diagnostics"]["instances"][INSTANCE_ID]["profiles"]["thermostat"] == {
        "settings": {"response_ms": 2000, "excluded_warnings": []}
    }
    assert "storage" in stored  # the other settings stay
    before = hass.data[HUB_KEY].core.config.diagnostics
    await async_stop_hub(hass)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.data[HUB_KEY].core.config.diagnostics == before
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(INVENTORY))
    await hass.async_block_till_done()
    view = await _command(admin, "diagnostics/effective", instance_id=INSTANCE_ID, ieee=TRV)
    effective = view["result"]["devices"][0]["effective"]
    assert effective["response_ms"] == {"value": 2000, "source": "profile"}
    assert effective["max_hops"] == {"value": 6, "source": "global"}


async def test_an_invalid_section_is_set_aside_and_the_others_stay(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_storage: dict[str, Any]
) -> None:
    broken = {"global": {"max_hops": 99}}
    hass_storage["azd.settings"] = {
        "version": 1,
        "key": "azd.settings",
        "data": {"storage": {"raw_retention_hours": 24}, "diagnostics": broken},
    }
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    core = hass.data[HUB_KEY].core
    assert core.config.storage.raw_retention_hours == 24
    assert core.config.diagnostics["global"] == {}
    admin = await hass_ws_client(hass)
    saved = await _command(admin, "diagnostics/global/update", settings={"max_hops": 5})
    assert saved["ok"], saved
    stored = hass_storage["azd.settings"]["data"]
    assert stored["rejected"] == {"diagnostics": broken}
    assert stored["diagnostics"]["global"] == {"max_hops": 5}
    assert stored["storage"]["raw_retention_hours"] == 24
