"""Download diagnostics of one instance (no secrets; HA MQTT holds the credentials)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .hub import HUB_KEY

#: Keys removed wherever they appear, as a safety net for future fields.
TO_REDACT = {"password", "token", "username"}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: ConfigEntry[str]
) -> dict[str, Any]:
    """Core status of the instance behind ``entry``."""
    hub = hass.data.get(HUB_KEY)
    status: dict[str, Any] = hub.core.status() if hub else {}
    instance = next((i for i in status.get("instances", []) if i["id"] == entry.runtime_data), None)
    transport = hub.connector._transports.get(entry.runtime_data) if hub else None
    data = {
        "entry": {"title": entry.title, "data": dict(entry.data), "options": dict(entry.options)},
        "core": {k: v for k, v in status.items() if k != "instances"},
        "instance": instance,
        "mqtt_queue_dropped": transport.dropped if transport else None,
    }
    return async_redact_data(data, TO_REDACT)
