"""The AZD panel: one for all entries, title by language, sidebar option, rights."""

from __future__ import annotations

from typing import Any

import pytest
from homeassistant.components.frontend import DATA_PANELS
from homeassistant.core import HomeAssistant

from custom_components.azd.const import CONF_SHOW_IN_SIDEBAR
from custom_components.azd.hub import HUB_KEY
from custom_components.azd.panel import PANEL_URL_PATH, SIDEBAR_ICON, sidebar_title

from .conftest import make_entry

SECOND_ID = "00000000-0000-4000-8000-0000000000a2"


async def _setup(hass: HomeAssistant, *entries: Any) -> None:
    for entry in entries:
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


def _panel(hass: HomeAssistant) -> Any:
    return hass.data.get(DATA_PANELS, {}).get(PANEL_URL_PATH)


@pytest.mark.parametrize(
    ("language", "title"),
    [("de", "Zigbee-Diagnose"), ("de-CH", "Zigbee-Diagnose"), ("en", "Zigbee Diagnostics")],
)
async def test_panel_is_registered_for_everyone(
    hass: HomeAssistant, mqtt: Any, language: str, title: str
) -> None:
    hass.config.language = language
    await _setup(hass, make_entry())
    panel = _panel(hass)
    assert panel is not None
    response = panel.to_response()
    assert response["title"] == title
    assert response["icon"] == SIDEBAR_ICON == "mdi:graph-outline"
    assert response["require_admin"] is False
    # The gear of an entry must open the options, not the panel (user report 2026-12-24).
    assert response["config_panel_domain"] is None
    assert response["show_in_sidebar"] is True
    custom = response["config"]["_panel_custom"]
    assert custom["name"] == "azd-panel"
    # The version in the URL keeps browsers from using an old bundle.
    assert custom["module_url"].startswith("/azd_frontend/azd-panel.js?v=")


def test_sidebar_title_falls_back_to_english() -> None:
    assert sidebar_title(None) == "Zigbee Diagnostics"
    assert sidebar_title("fr") == "Zigbee Diagnostics"
    assert sidebar_title("de_AT") == "Zigbee-Diagnose"


async def test_one_panel_for_all_entries(hass: HomeAssistant, mqtt: Any) -> None:
    first = make_entry()
    second = make_entry("other", SECOND_ID)
    await _setup(hass, first, second)
    assert _panel(hass) is not None
    assert await hass.config_entries.async_unload(first.entry_id)
    assert _panel(hass) is not None, "the panel must stay while an entry is loaded"
    assert await hass.config_entries.async_reload(first.entry_id)
    assert list(hass.data[DATA_PANELS]).count(PANEL_URL_PATH) == 1
    assert await hass.config_entries.async_unload(first.entry_id)
    assert await hass.config_entries.async_unload(second.entry_id)
    assert _panel(hass) is None, "the panel goes with the last entry"
    assert await hass.config_entries.async_setup(second.entry_id)
    await hass.async_block_till_done()
    assert _panel(hass) is not None


async def test_sidebar_option_applies_without_reload(hass: HomeAssistant, mqtt: Any) -> None:
    first = make_entry()
    second = make_entry("other", SECOND_ID)
    await _setup(hass, first, second)
    watch = hass.data[HUB_KEY].entries[first.entry_id]
    result = await hass.config_entries.options.async_init(first.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"name": "zigbee2mqtt", CONF_SHOW_IN_SIDEBAR: False}
    )
    await hass.async_block_till_done()
    assert _panel(hass).to_response()["show_in_sidebar"] is False
    # Kept equal on all entries, and no entry was reloaded for it.
    assert second.options[CONF_SHOW_IN_SIDEBAR] is False
    assert hass.data[HUB_KEY].entries[first.entry_id] is watch
    result = await hass.config_entries.options.async_init(second.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    await hass.config_entries.options.async_configure(
        result["flow_id"], {"name": "other", CONF_SHOW_IN_SIDEBAR: True}
    )
    await hass.async_block_till_done()
    assert _panel(hass).to_response()["show_in_sidebar"] is True
    assert first.options[CONF_SHOW_IN_SIDEBAR] is True
    for entry in (first, second):
        assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()


async def test_renaming_still_reloads(hass: HomeAssistant, mqtt: Any) -> None:
    entry = make_entry()
    await _setup(hass, entry)
    watch = hass.data[HUB_KEY].entries[entry.entry_id]
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    await hass.config_entries.options.async_configure(result["flow_id"], {"name": "Erdgeschoss"})
    await hass.async_block_till_done()
    assert hass.data[HUB_KEY].entries[entry.entry_id] is not watch
    assert hass.data[HUB_KEY].core.config.instances[0].name == "Erdgeschoss"


async def test_non_admin_sees_the_panel_but_cannot_write(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    await _setup(hass, make_entry())
    await hass.data[HUB_KEY].core.storage_ready()
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": "get_panels"})
    panels = (await client.receive_json())["result"]
    assert PANEL_URL_PATH in panels
    await client.send_json_auto_id({"type": "azd/command", "command": "storage/settings"})
    read = (await client.receive_json())["result"]
    assert read["ok"] is True
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "storage/settings/update",
            "params": {"raw_retention_hours": 24},
        }
    )
    denied = (await client.receive_json())["result"]
    assert denied["ok"] is False
    assert denied["error"]["code"] == "forbidden"


async def test_bundle_is_served(hass: HomeAssistant, mqtt: Any, hass_client: Any) -> None:
    await _setup(hass, make_entry())
    client = await hass_client()
    response = await client.get("/azd_frontend/azd-panel.js")
    assert response.status == 200
    body = await response.text()
    assert "azd-panel" in body
