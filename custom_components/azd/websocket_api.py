"""WebSocket commands: the core API v1 for the HA frontend.

* ``azd/command``: ``{command, params}`` -> the core's response object.
* ``azd/subscribe_events``: diagnostic events and bridge mirror changes
  (``bridge_changed``, ``device_changed``) as they happen.

Permissions: every logged-in user may read, only administrators may change.
"""

from __future__ import annotations

from typing import Any

import probatio as vol  # HA 2026.11+: API-compatible successor of voluptuous
from homeassistant.auth.models import User
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .azd_core.api import ApiEvent, ApiRequest
from .azd_core.model import DiagnosticEvent
from .azd_core.ports import Permission, Principal
from .hub import HUB_KEY

_REGISTERED: str = "azd_websocket_registered"


def user_principal(user: User) -> Principal:
    """Map the HA user to the two permission levels of the core."""
    permissions = {Permission.READ, Permission.WRITE} if user.is_admin else {Permission.READ}
    return Principal(f"ha:{user.id}", user.name or user.id, frozenset(permissions))


def principal_for(connection: websocket_api.ActiveConnection) -> Principal:
    """Principal of the user of a WebSocket connection."""
    return user_principal(connection.user)


@callback
def async_register(hass: HomeAssistant) -> None:
    """Register the commands once per HA instance."""
    if hass.data.get(_REGISTERED):
        return
    hass.data[_REGISTERED] = True
    websocket_api.async_register_command(hass, ws_command)
    websocket_api.async_register_command(hass, ws_subscribe_events)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "azd/command",
        vol.Required("command"): str,
        vol.Optional("params", default={}): dict,
    }
)
@websocket_api.async_response
async def ws_command(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Run one core command."""
    hub = hass.data.get(HUB_KEY)
    if hub is None:
        connection.send_error(msg["id"], "not_loaded", "Advanced Zigbee Diagnostics is not set up")
        return
    request = ApiRequest(str(msg["id"]), msg["command"], msg["params"])
    response = await hub.core.api.handle(request, principal_for(connection))
    connection.send_result(msg["id"], response.to_dict())


@websocket_api.websocket_command({vol.Required("type"): "azd/subscribe_events"})
@callback
def ws_subscribe_events(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Push diagnostic events until the subscription ends."""
    hub = hass.data.get(HUB_KEY)
    if hub is None:
        connection.send_error(msg["id"], "not_loaded", "Advanced Zigbee Diagnostics is not set up")
        return

    @callback
    def forward(event: DiagnosticEvent) -> None:
        data = ApiEvent("diagnostic_event", event.to_dict()).to_dict()
        connection.send_message(websocket_api.event_message(msg["id"], data))

    @callback
    def forward_update(event: ApiEvent) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], event.to_dict()))

    unsubscribers = (
        hub.core.services.events.subscribe(forward),
        hub.core.subscribe_updates(forward_update),
    )

    @callback
    def unsubscribe() -> None:
        for stop in unsubscribers:
            stop()

    connection.subscriptions[msg["id"]] = unsubscribe
    connection.send_result(msg["id"])
