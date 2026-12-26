"""Advanced Zigbee Diagnostics for Home Assistant.

One config entry per Zigbee2MQTT instance and one for ZHA; all entries share one core
(see docs/ARCHITEKTUR.md). MQTT runs through the HA MQTT integration, which is needed
only for Zigbee2MQTT entries (``after_dependencies`` keeps the start order). The core runs
until Home Assistant stops; entries only attach and detach their instance.
"""

from __future__ import annotations

import logging

from homeassistant.components import mqtt
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.typing import ConfigType

from . import coordinator_entities, panel
from .azd_core.backend import Backend
from .azd_core.config import InstanceConfig
from .azd_core.storage import SqliteStorage
from .const import (
    CAPABILITY_MANAGEMENT,
    CONF_BASE_TOPIC,
    CONF_INSTANCE_ID,
    DOMAIN,
    ISSUE_INCIDENT,
)
from .data_removal import ISSUE_DATA_LEFT, DataRemovalError, async_inventory, format_size
from .entity import OwnDevices
from .hub import HUB_KEY, async_get_hub, instance_name, is_zha
from .instance_removal import async_forget_left, async_remember_removed
from .instance_removal import async_offer_removed as async_offer_instance_data_removal
from .instance_removal import async_withdraw as async_withdraw_instance_data_removal
from .notifications import REPAIR_KINDS, EntryNotifications
from .services import async_register_services
from .supervisor import management_capability
from .values import AzdValues, entity_devices
from .websocket_api import async_register
from .zha import ZhaReader

_LOGGER = logging.getLogger(__name__)

#: Diagnostic entities; the values come from ``values.AzdValues``.
PLATFORMS = (Platform.BINARY_SENSOR, Platform.SENSOR)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

#: ``runtime_data`` is the id of the core instance behind the entry.
type AzdConfigEntry = ConfigEntry[str]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the WebSocket commands and actions, serve the panel bundle."""
    async_register(hass)
    async_register_services(hass)
    await panel.async_prepare(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: AzdConfigEntry) -> bool:
    """Attach one Zigbee2MQTT instance or the ZHA network to the shared core."""
    zha = is_zha(entry)
    if not zha and not await mqtt.async_wait_for_mqtt_client(hass):
        raise ConfigEntryNotReady("the MQTT integration is not available")
    hub = await async_get_hub(hass)
    instance = InstanceConfig(
        entry.data[CONF_INSTANCE_ID],
        instance_name(entry)[:100],
        entry.data[CONF_BASE_TOPIC],
        Backend.ZHA if zha else Backend.ZIGBEE2MQTT,
    )
    try:
        await hub.core.add_instance(instance, persist=False)
    except Exception as err:
        # The core rolled the instance back; HA retries later.
        raise ConfigEntryNotReady(f"could not attach {instance.base_topic}: {err}") from err
    if not zha:
        state, reason = management_capability(hass)
        await hub.core.set_capability(instance.id, CAPABILITY_MANAGEMENT, state, reason)
    entry.runtime_data = instance.id
    # The data is in use again: no more offer to delete it.
    ir.async_delete_issue(hass, DOMAIN, ISSUE_DATA_LEFT)
    async_withdraw_instance_data_removal(hass, instance.id)
    try:
        await async_forget_left(hass, instance.id)
    except Exception as err:  # only a note; never blocks the setup
        _LOGGER.warning("the note on instance %s could not be cleared: %s", instance.id, err)
    # Before the update listener exists: storing by registry id reloads nothing.
    coordinator_entities.migrate(hass, entry)
    hub.attach(entry)
    _update_panel(hass)
    try:
        await _async_start_automation(hass, entry)
    except Exception as err:
        # HA calls no unload after a failed setup: detach everything again.
        await _async_detach(hass, entry)
        raise ConfigEntryNotReady(f"could not set up the entities: {err}") from err
    if zha:
        reader = hub.zha[entry.entry_id] = ZhaReader(hass, entry, hub.core, instance.id)
        reader.start()
    entry.async_on_unload(entry.add_update_listener(_async_options_changed))
    return True


async def _async_start_automation(hass: HomeAssistant, entry: AzdConfigEntry) -> None:
    """Entities, bus events and notifications of an entry."""
    hub = hass.data[HUB_KEY]
    hub.notifications[entry.entry_id] = EntryNotifications(hass, entry, hub.core, hub.cooldowns)
    values = AzdValues(hass, entry, hub.core)
    hub.values[entry.entry_id] = values
    _remove_unchosen_device_entities(hass, entry, set(entity_devices(entry)))
    hub.own_devices[entry.entry_id] = OwnDevices(hass, entry, hub.core)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    # The first values come in the background: the core may still open its database.
    values.start()


def _remove_unchosen_device_entities(
    hass: HomeAssistant, entry: AzdConfigEntry, chosen: set[str]
) -> None:
    """Device entities of devices no longer chosen leave the registry, and so
    do AZD's own devices for them (those of Zigbee2MQTT and ZHA are not AZD's)."""
    registry = er.async_get(hass)
    prefix = f"{entry.runtime_data}_0x"
    for item in er.async_entries_for_config_entry(registry, entry.entry_id):
        if not item.unique_id.startswith(prefix):
            continue
        ieee = item.unique_id[len(entry.runtime_data) + 1 :].split("_", 1)[0]
        if ieee not in chosen:
            registry.async_remove(item.entity_id)
    devices = dr.async_get(hass)
    for device in dr.async_entries_for_config_entry(devices, entry.entry_id):
        own_ieee = _own_device_ieee(entry, device)
        if own_ieee is not None and own_ieee not in chosen:
            devices.async_remove_device(device.id)


def _own_device_ieee(entry: AzdConfigEntry, device: dr.DeviceEntry) -> str | None:
    """IEEE address of an own AZD device of a Zigbee device (not the service device)."""
    prefix = f"{entry.runtime_data}_0x"
    for domain, identifier in device.identifiers:
        if domain == DOMAIN and identifier.startswith(prefix):
            return identifier[len(entry.runtime_data) + 1 :]
    return None


async def async_remove_config_entry_device(
    hass: HomeAssistant, entry: AzdConfigEntry, device: dr.DeviceEntry
) -> bool:
    """Users may delete an own device of a Zigbee device that is no longer chosen;
    chosen devices are deselected in the options, the service device stays."""
    ieee = _own_device_ieee(entry, device)
    return ieee is not None and ieee not in entity_devices(entry)


def _loaded_entries(hass: HomeAssistant) -> list[ConfigEntry]:
    hub = hass.data.get(HUB_KEY)
    if hub is None:
        return []
    return [
        entry
        for entry in hass.config_entries.async_entries(DOMAIN)
        if entry.entry_id in hub.entries
    ]


def _update_panel(hass: HomeAssistant) -> None:
    panel.async_update(hass, _loaded_entries(hass))


async def _async_options_changed(hass: HomeAssistant, entry: AzdConfigEntry) -> None:
    """A changed name needs a reload; the sidebar option only updates the panel."""
    hub = hass.data.get(HUB_KEY)
    current = hub.core.config.instance(entry.runtime_data) if hub is not None else None
    if current is not None and current.name == instance_name(entry)[:100]:
        _update_panel(hass)
        if hub is not None and entry.entry_id in hub.entries:
            hub.track_coordinator_entities(entry)
            notifications = hub.notifications.get(entry.entry_id)
            if notifications is not None:
                notifications.update_options()
            if (reader := hub.zha.get(entry.entry_id)) is not None:
                reader.request()  # the extended diagnosis may be on or off now
            await _async_reload_entities(hass, entry)
        return
    await hass.config_entries.async_reload(entry.entry_id)


async def _async_reload_entities(hass: HomeAssistant, entry: AzdConfigEntry) -> None:
    """Chosen devices changed: set the entity platforms up again (no core reload)."""
    hub = hass.data[HUB_KEY]
    chosen = set(entity_devices(entry))
    if chosen == hub.values[entry.entry_id].chosen:
        return
    await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    hub.values.pop(entry.entry_id).stop()
    _remove_unchosen_device_entities(hass, entry, chosen)
    values = AzdValues(hass, entry, hub.core)
    hub.values[entry.entry_id] = values
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    values.start()


async def async_unload_entry(hass: HomeAssistant, entry: AzdConfigEntry) -> bool:
    """Detach the instance; the shared core keeps running for the other entries."""
    hub = hass.data.get(HUB_KEY)
    if (
        hub is not None
        and entry.entry_id in hub.values
        and not await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    ):
        return False
    await _async_detach(hass, entry)
    return True


async def _async_detach(hass: HomeAssistant, entry: AzdConfigEntry) -> None:
    """Stop values and notifications and detach the instance from the core."""
    hub = hass.data.get(HUB_KEY)
    if hub is not None and (reader := hub.zha.pop(entry.entry_id, None)):
        await reader.async_stop()
    if hub is not None and (values := hub.values.pop(entry.entry_id, None)):
        values.stop()
    if hub is not None and (notifications := hub.notifications.pop(entry.entry_id, None)):
        notifications.stop()
    if hub is not None and (own := hub.own_devices.pop(entry.entry_id, None)):
        own.stop()
    if hub is not None:
        hub.untrack_coordinator_entities(entry.entry_id)
    if hub is not None and hub.entries.pop(entry.entry_id, None) is not None:
        await hub.core.remove_instance(entry.runtime_data, persist=False)
        # The database stays open for the other entries; write what is buffered,
        # including the open 5-minute and hourly intervals.
        storage = hub.core.services.storage
        if isinstance(storage, SqliteStorage):
            await storage.write_open_intervals()
        else:
            await storage.flush()
    _update_panel(hass)
    ir.async_delete_issue(hass, DOMAIN, f"collector_missing_{entry.entry_id}")


async def async_remove_entry(hass: HomeAssistant, entry: AzdConfigEntry) -> None:
    """Entry deleted: its Repairs issues of open infrastructure problems go too, and
    so do its kept notification cool-downs and background check results.

    The data stays. After the last entry a Repairs issue offers to delete all of it;
    while other entries remain, one offers to delete the data of this instance.
    """
    for kind in REPAIR_KINDS:
        ir.async_delete_issue(hass, DOMAIN, f"{ISSUE_INCIDENT}_{entry.entry_id}_{kind}")
    hub = hass.data.get(HUB_KEY)
    if hub is not None and hub.cooldowns is not None:
        hub.cooldowns.forget(entry.entry_id)
    if hub is not None:
        hub.core.active_tests.background.remove(entry.data[CONF_INSTANCE_ID])
    # Adding the base topic again carries on with the data; "keep" is asked anew.
    await async_remember_removed(hass, entry)
    # Ignored discoveries hold no data.
    if not hass.config_entries.async_entries(DOMAIN, include_ignore=False):
        await _async_offer_data_removal(hass)
    else:
        async_offer_instance_data_removal(hass, entry, instance_name(entry))


async def _async_offer_data_removal(hass: HomeAssistant) -> None:
    """Repairs issue with size and content of the data left (not kept across restarts)."""
    try:
        inventory = await async_inventory(hass)
    except (DataRemovalError, OSError) as err:
        _LOGGER.warning("AZD data left in place; it cannot be offered for deletion: %s", err)
        return
    if inventory.empty:
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        ISSUE_DATA_LEFT,
        is_fixable=True,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key=ISSUE_DATA_LEFT,
        translation_placeholders={
            "path": str(inventory.base),
            "size": format_size(inventory.size),
            "content": inventory.describe(),
        },
    )
