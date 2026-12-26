"""Values behind the AZD entities of one entry.

One ``DataUpdateCoordinator`` per config entry reads the network values and the values
of the devices chosen in the options from the core (``azd_core.automation.values``).
Only the values of enabled entities are computed: a disabled entity does not listen,
so its key is not in ``async_contexts()``. The values refresh every
``ENTITY_UPDATE_INTERVAL_S``, shortly after each diagnosis run of the instance and when a
device goes offline, comes back or is gone.
The first values come at once (state and coordinator need no history); the metric
values follow as soon as the history database is open, not only at the next interval.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator

from .azd_core.api import ApiEvent
from .azd_core.automation import device_values, network_values
from .azd_core.model import DiagnosticEvent, EventType
from .azd_core.runtime import Core
from .const import CONF_ENTITY_DEVICES, DOMAIN, ENTITY_UPDATE_INTERVAL_S

_LOGGER = logging.getLogger(__name__)

#: Events after which the network state or the coordinator may have changed.
_REFRESH_EVENTS = frozenset(
    {
        EventType.INFRASTRUCTURE_PROBLEM,
        EventType.MASS_OUTAGE,
        EventType.COMMUNICATION_INTERRUPTED,
        EventType.Z2M_RESTARTED,
        EventType.STABILIZED,
        EventType.COORDINATOR_RESET,
    }
)

type Context = tuple[str, str]
"""Listener context of an entity: ``("network", key)`` or ``(ieee, key)``."""


def entity_devices(entry: ConfigEntry[Any]) -> dict[str, dict[str, Any]]:
    """Devices chosen in the options: IEEE -> ``{name, router}``.

    Name and role are kept from the time of the choice, so the entities can be set up
    before Zigbee2MQTT sent its inventory.
    """
    chosen = entry.options.get(CONF_ENTITY_DEVICES) or {}
    if not isinstance(chosen, dict):
        return {}
    return {
        ieee: {"name": str(info.get("name") or ieee), "router": bool(info.get("router"))}
        for ieee, info in chosen.items()
        if isinstance(ieee, str) and isinstance(info, dict)
    }


class AzdValues(DataUpdateCoordinator[dict[str, Any]]):
    """Network and device values of one instance."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry[Any], core: Core) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN} values {entry.entry_id}",
            update_interval=timedelta(seconds=ENTITY_UPDATE_INTERVAL_S),
        )
        self.core = core
        self.instance_id: str = entry.runtime_data
        #: Devices chosen when the entities were set up.
        self.chosen = set(entity_devices(entry))
        self._unsubscribe = (
            core.subscribe_updates(self._on_update),
            core.services.events.subscribe(self._on_event),
            core.outages.subscribe(self._on_availability),
        )
        #: A refresh is waiting for its turn: many devices may change at once.
        self._requested = False

        self._first: asyncio.Task[None] | None = None

    @callback
    def start(self) -> None:
        """Read the first values now and once more when the database has opened."""
        self.hass.async_create_task(self.async_refresh(), eager_start=False)
        if not self.core.storage_is_ready:
            # A background task: Home Assistant's start does not wait for the database.
            self._first = self.hass.async_create_background_task(
                self._after_storage(), f"{DOMAIN} values {self.instance_id}", eager_start=False
            )

    async def _after_storage(self) -> None:
        try:
            await self.core.storage_ready()
        except RuntimeError:
            return  # the core was never started: nothing to read
        # Values from the history said "storage is not ready yet" until now. (A stopping
        # core also sets the event; the entry unloads then and stop() cancels this.)
        await self.async_refresh()

    @callback
    def stop(self) -> None:
        """Stop following the core (entry unloads)."""
        for stop in self._unsubscribe:
            stop()
        if self._first is not None and not self._first.done():
            self._first.cancel()

    @callback
    def _on_update(self, event: ApiEvent) -> None:
        if event.type == "diagnosis_updated" and event.data.get("instance_id") == self.instance_id:
            self.hass.async_create_task(self.async_request_refresh(), eager_start=False)

    @callback
    def _on_event(self, event: DiagnosticEvent) -> None:
        if event.instance_id == self.instance_id and event.type in _REFRESH_EVENTS:
            self.hass.async_create_task(self.async_request_refresh(), eager_start=False)

    @callback
    def _on_availability(self, instance_id: str) -> None:
        if instance_id != self.instance_id or self._requested:
            return
        self._requested = True
        self.hass.async_create_task(self._refresh_once(), eager_start=False)

    async def _refresh_once(self) -> None:
        self._requested = False
        await self.async_request_refresh()

    async def _async_update_data(self) -> dict[str, Any]:
        contexts: set[Context] = {c for c in self.async_contexts() if isinstance(c, tuple)}
        network_keys = {key for scope, key in contexts if scope == "network"}
        per_device: dict[str, set[str]] = {}
        for scope, key in contexts:
            if scope != "network":
                per_device.setdefault(scope, set()).add(key)
        data: dict[str, Any] = {"network": {}, "devices": {}}
        keys = set().union(*per_device.values()) if per_device else set()
        if per_device:
            data["devices"] = await device_values(
                self.core, self.instance_id, sorted(per_device), keys
            )
        if network_keys:
            # Last: Home Assistant drops a request for a refresh while one is running, so
            # the state of the devices must be the one at its end.
            data["network"] = await network_values(self.core, self.instance_id, network_keys)
        return data
