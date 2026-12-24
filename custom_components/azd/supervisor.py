"""Zigbee2MQTT add-on through the Home Assistant Supervisor (detection and control).

Detection feeds the ``management`` capability. Stopping and starting the add-on is the
Supervisor way of the energy scan: it is offered only on installations
with a Supervisor and used only for the add-on the user chose in AZD; there is no
built-in add-on slug.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.hassio import is_hassio

from .azd_core.energy_scan.service import Backend, ServiceError, ServiceState
from .azd_core.energy_scan.settings import KIND_SUPERVISOR
from .azd_core.model import CapabilityState


def find_z2m_addons(addons: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Add-ons whose slug or name names Zigbee2MQTT."""
    return [
        addon
        for addon in addons
        if "zigbee2mqtt" in f"{addon.get('slug', '')} {addon.get('name', '')}".lower()
    ]


def management_capability(hass: HomeAssistant) -> tuple[CapabilityState, str]:
    """State and reason of the ``management`` capability."""
    if not is_hassio(hass):
        return CapabilityState.UNSUPPORTED, "no Home Assistant Supervisor"
    # Imported late: the hassio integration exists only on supervised installations.
    from homeassistant.components.hassio import (  # noqa: PLC0415
        HassioNotReadyError,
        get_addons_list,
    )

    try:
        addons = get_addons_list(hass)
    except HassioNotReadyError:
        return CapabilityState.UNKNOWN, "Supervisor data not ready yet"
    found = find_z2m_addons(addons)
    if not found:
        return CapabilityState.UNSUPPORTED, "no Zigbee2MQTT add-on installed"
    if len(found) > 1:
        slugs = ", ".join(str(a.get("slug")) for a in found)
        return (
            CapabilityState.LIMITED,
            f"several Zigbee2MQTT add-ons ({slugs}); assignment to instances follows later",
        )
    addon = found[0]
    return (
        CapabilityState.AVAILABLE,
        f"Zigbee2MQTT add-on {addon.get('slug')} ({addon.get('state')}) detected; "
        "the energy scan uses it once it is chosen in AZD",
    )


#: Add-on states of the Supervisor and what they mean for the energy scan.
_STATES = {
    "started": ServiceState.RUNNING,
    "startup": ServiceState.RUNNING,
    "stopped": ServiceState.STOPPED,
    "error": ServiceState.STOPPED,
}


class SupervisorControl:
    """Stops and starts one add-on over the Supervisor API (aiohasupervisor)."""

    def __init__(self, hass: HomeAssistant, settings: Mapping[str, Any]) -> None:
        self._hass = hass
        self._slug = str(settings["addon"])

    def _addons(self) -> Any:
        from homeassistant.components.hassio import get_supervisor_client  # noqa: PLC0415

        return get_supervisor_client(self._hass).addons

    async def state(self) -> ServiceState:
        try:
            info = await self._addons().addon_info(self._slug)
        except Exception as err:  # SupervisorError, not found, connection
            raise ServiceError(f"add-on {self._slug}: {type(err).__name__}") from err
        return _STATES.get(str(getattr(info, "state", "")), ServiceState.UNKNOWN)

    async def stop(self) -> None:
        try:
            await self._addons().stop_addon(self._slug)
        except Exception as err:
            raise ServiceError(f"stopping add-on {self._slug} failed") from err

    async def start(self) -> None:
        try:
            await self._addons().start_addon(self._slug)
        except Exception as err:
            raise ServiceError(f"starting add-on {self._slug} failed") from err


def supervisor_backend(hass: HomeAssistant) -> Backend | None:
    """The Supervisor way of the energy scan; ``None`` without a Supervisor."""
    if not is_hassio(hass):
        return None

    async def candidates() -> list[dict[str, Any]]:
        from homeassistant.components.hassio import (  # noqa: PLC0415
            HassioNotReadyError,
            get_addons_list,
        )

        try:
            found = find_z2m_addons(get_addons_list(hass))
        except HassioNotReadyError:
            return []
        return [
            {"target": a.get("slug"), "name": a.get("name"), "state": a.get("state")} for a in found
        ]

    return Backend(KIND_SUPERVISOR, lambda settings: SupervisorControl(hass, settings), candidates)


def disk_life_provider(hass: HomeAssistant) -> Any:
    """Host disk wear from the Supervisor; ``None`` without one.

    Only the wear percentage is read; nothing else of the host info is kept.
    """
    if not is_hassio(hass):
        return None

    async def provide() -> dict[str, Any] | None:
        from homeassistant.components.hassio import get_supervisor_client  # noqa: PLC0415

        info = await get_supervisor_client(hass).host.info()
        life = getattr(info, "disk_life_time", None)
        return None if life is None else {"disk_life_time": float(life), "source": "supervisor"}

    return provide
