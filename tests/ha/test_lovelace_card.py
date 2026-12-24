"""Lovelace card of the network map: loaded without a manually
created resource, removed with the last entry, readable for non-admins."""

from __future__ import annotations

from typing import Any

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.core import HomeAssistant

from custom_components.azd.hub import HUB_KEY

from .conftest import make_entry

SECOND_ID = "00000000-0000-4000-8000-0000000000a2"


def _card_urls(hass: HomeAssistant) -> list[str]:
    return [
        url for url in hass.data[DATA_EXTRA_MODULE_URL].urls if "/azd_frontend/azd-card.js" in url
    ]


async def _setup(hass: HomeAssistant, *entries: Any) -> None:
    for entry in entries:
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_card_module_follows_the_entries(hass: HomeAssistant, mqtt: Any) -> None:
    first = make_entry()
    second = make_entry("other", SECOND_ID)
    await _setup(hass, first, second)
    urls = _card_urls(hass)
    assert len(urls) == 1
    assert urls[0].startswith("/azd_frontend/azd-card.js?v=")
    # Reload and unloading one entry keep exactly one module URL.
    assert await hass.config_entries.async_reload(first.entry_id)
    await hass.async_block_till_done()
    assert len(_card_urls(hass)) == 1
    assert await hass.config_entries.async_unload(first.entry_id)
    assert len(_card_urls(hass)) == 1
    # The last entry takes the module with it, without an error.
    assert await hass.config_entries.async_unload(second.entry_id)
    await hass.async_block_till_done()
    assert _card_urls(hass) == []
    # Loading again registers it again.
    assert await hass.config_entries.async_setup(second.entry_id)
    await hass.async_block_till_done()
    assert len(_card_urls(hass)) == 1
    assert await hass.config_entries.async_unload(second.entry_id)
    await hass.async_block_till_done()


async def test_card_bundle_is_served(hass: HomeAssistant, mqtt: Any, hass_client: Any) -> None:
    await _setup(hass, make_entry())
    client = await hass_client()
    response = await client.get("/azd_frontend/azd-card.js")
    assert response.status == 200
    body = await response.text()
    assert "azd-network-map-card" in body
    assert "customCards" in body


async def test_non_admin_reads_the_map_but_cannot_scan(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    entry = make_entry()
    await _setup(hass, entry)
    core = hass.data[HUB_KEY].core
    await core.storage_ready()
    instance_id = core.config.instances[0].id
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "network_map/get",
            "params": {"instance_id": instance_id},
        }
    )
    read = (await client.receive_json())["result"]
    assert read["ok"] is True
    assert read["result"]["instance_id"] == instance_id
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "network_map/scan",
            "params": {"instance_id": instance_id},
        }
    )
    denied = (await client.receive_json())["result"]
    assert denied["ok"] is False
    assert denied["error"]["code"] == "forbidden"
