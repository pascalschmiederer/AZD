"""The AZD panel in the Home Assistant sidebar.

One panel for all config entries: registered when the first entry loads, updated
when an option changes and removed when the last entry unloads. The bundle
``frontend/azd-panel.js`` (built from ``frontend/`` of the repository) is served
under ``/azd_frontend``; the version in its URL makes browsers load a new release.

The sidebar title is chosen once at registration from the HA system language
(``hass.config.language``): HA does not translate ``sidebar_title`` of a custom
panel. Users whose profile language differs see the system language's title; the
panel content itself follows each user's language.

The Lovelace card ``frontend/azd-card.js`` is loaded through HA's extra module
URLs while at least one entry is loaded, so no dashboard resource has to be created by
hand; it is removed again with the last entry.
"""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.loader import async_get_integration

from .const import CONF_SHOW_IN_SIDEBAR, DOMAIN

PANEL_URL_PATH = "azd"
WEBCOMPONENT = "azd-panel"
STATIC_URL = "/azd_frontend"
PANEL_JS = "azd-panel.js"
CARD_JS = "azd-card.js"
#: Checked against the HA 2026.11 frontend (hass_frontend/static/mdi/iconList.json).
SIDEBAR_ICON = "mdi:graph-outline"
SIDEBAR_TITLES = {"de": "Zigbee-Diagnose"}
SIDEBAR_TITLE_DEFAULT = "Zigbee Diagnostics"
_STATIC_REGISTERED = "azd_frontend_static"
_VERSION = "azd_frontend_version"
_CARD_URL = "azd_card_url"


def sidebar_title(language: str | None) -> str:
    """Title in the HA system language (German or English)."""
    base = (language or "").lower().replace("_", "-").split("-")[0]
    return SIDEBAR_TITLES.get(base, SIDEBAR_TITLE_DEFAULT)


def show_in_sidebar(entries: list[ConfigEntry]) -> bool:
    """Shown unless an entry switched it off (the option is kept equal on all entries)."""
    return all(entry.options.get(CONF_SHOW_IN_SIDEBAR, True) is not False for entry in entries)


async def async_prepare(hass: HomeAssistant) -> None:
    """Serve the bundle once per HA run (static routes cannot be removed again)."""
    if hass.data.get(_STATIC_REGISTERED):
        return
    hass.data[_STATIC_REGISTERED] = True
    integration = await async_get_integration(hass, DOMAIN)
    hass.data[_VERSION] = str(integration.version or "0")
    directory = Path(__file__).parent / "frontend"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(directory), cache_headers=True)]
    )


@callback
def async_update(hass: HomeAssistant, entries: list[ConfigEntry]) -> None:
    """Register, update or remove the panel for the currently loaded entries."""
    if not entries:
        frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
        _update_card(hass, None)
        return
    version = hass.data.get(_VERSION, "0")
    _update_card(hass, f"{STATIC_URL}/{CARD_JS}?v={version}")
    frontend.async_register_built_in_panel(
        hass,
        component_name="custom",
        sidebar_title=sidebar_title(hass.config.language),
        sidebar_icon=SIDEBAR_ICON,
        frontend_url_path=PANEL_URL_PATH,
        config={
            "_panel_custom": {
                "name": WEBCOMPONENT,
                "module_url": f"{STATIC_URL}/{PANEL_JS}?v={version}",
                "embed_iframe": False,
                "trust_external": False,
            }
        },
        # Visible to every user; only administrators may change anything, and the
        # core checks that on every command (websocket_api.principal_for).
        require_admin=False,
        # No config_panel_domain: with it the gear of an entry opens this panel and
        # Home Assistant offers no other way to the options (user report 2026-12-24).
        show_in_sidebar=show_in_sidebar(entries),
        update=True,
    )


def _update_card(hass: HomeAssistant, url: str | None) -> None:
    """Load the Lovelace card module with the first entry, drop it with the last."""
    current = hass.data.get(_CARD_URL)
    if current == url:
        return
    if current is not None:
        frontend.remove_extra_js_url(hass, current)
        hass.data.pop(_CARD_URL, None)
    if url is not None:
        frontend.add_extra_js_url(hass, url)
        hass.data[_CARD_URL] = url
