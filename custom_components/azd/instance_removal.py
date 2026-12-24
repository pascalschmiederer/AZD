"""Offer to delete the data of one removed instance while other AZD entries remain.

Removing an entry only detaches its instance: its rows in the history database and its
entries in the ``azd-*.json`` state files stay (keeping is the default, as after the
last entry, see :mod:`.data_removal`). A Repairs issue per removed instance offers to
delete them; its fix flow (:mod:`.repairs`) shows what goes first. Nothing is deleted
while a backup runs or while an entry with the same instance id exists; the deletion
runs under the same lock as creating and stopping the shared core. The issue is not
persistent and disappears when the instance is set up again.

``.storage/azd.instances_left`` remembers each removed instance with its base topic and
whether the user chose "keep": a kept instance is not offered again at the next start,
and adding the same base topic again carries on under the old instance id.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.storage import Store

from .azd_core.instance_data import InstanceData, InstanceInUseError
from .azd_core.storage import StorageError
from .const import CONF_BASE_TOPIC, CONF_INSTANCE_ID, DOMAIN, INSTANCES_LEFT_STORE_KEY
from .data_removal import REASON_BACKUP, REASON_IN_USE, backup_running

_LOGGER = logging.getLogger(__name__)

#: Repairs issue (translation key and id prefix) after removing one of several entries.
ISSUE_INSTANCE_DATA_LEFT = "instance_data_left"
#: The data was already deleted with everything else (or the core is not running).
REASON_GONE = "gone"
REASON_FAILED = "failed"
REASON_PARTIAL = "partial"
#: How long removing an entry lets the offer wait for a database still opening.
OFFER_WAIT_S = 10.0


class InstanceRemovalError(Exception):
    """Deleting was refused or incomplete; ``reason`` is one of the ``REASON_*`` codes."""

    def __init__(self, message: str, reason: str, names: list[str] | None = None) -> None:
        super().__init__(message)
        self.reason = reason
        self.names = names or []


_LEFT_LOCK_KEY = "azd_instances_left_lock"


def _left_lock(hass: HomeAssistant) -> asyncio.Lock:
    lock: asyncio.Lock = hass.data.setdefault(_LEFT_LOCK_KEY, asyncio.Lock())
    return lock


async def _load_left(hass: HomeAssistant) -> dict[str, dict[str, Any]]:
    data = await Store[dict[str, Any]](hass, 1, INSTANCES_LEFT_STORE_KEY).async_load() or {}
    instances = data.get("instances")
    if not isinstance(instances, dict):
        return {}
    return {str(k): dict(v) for k, v in instances.items() if isinstance(v, dict)}


async def _save_left(hass: HomeAssistant, instances: dict[str, dict[str, Any]]) -> None:
    store = Store[dict[str, Any]](hass, 1, INSTANCES_LEFT_STORE_KEY)
    if instances:
        await store.async_save({"instances": instances})
    else:
        await store.async_remove()


async def async_note_removed(hass: HomeAssistant, instance_id: str, base_topic: str) -> None:
    """An entry went: remember its base topic; an earlier "keep" no longer applies."""
    async with _left_lock(hass):
        instances = await _load_left(hass)
        instances[instance_id] = {"base_topic": base_topic}
        await _save_left(hass, instances)


async def async_note_kept(hass: HomeAssistant, instance_id: str) -> None:
    """The user chose "keep": the next start does not offer the data again."""
    async with _left_lock(hass):
        instances = await _load_left(hass)
        instances[instance_id] = {**instances.get(instance_id, {}), "kept": True}
        await _save_left(hass, instances)


async def async_forget_left(hass: HomeAssistant, instance_id: str) -> None:
    """Deleted or set up again: nothing to remember for the instance."""
    async with _left_lock(hass):
        instances = await _load_left(hass)
        if instances.pop(instance_id, None) is not None:
            await _save_left(hass, instances)


async def async_kept_ids(hass: HomeAssistant) -> set[str]:
    """Removed instances whose data the user chose to keep."""
    return {i for i, info in (await _load_left(hass)).items() if info.get("kept")}


async def async_reusable_instance(hass: HomeAssistant, base_topic: str) -> str | None:
    """Instance id a removed instance with this base topic left its data under, so that
    adding it again carries on with that data; ``None`` for a new instance."""
    for instance_id, info in sorted((await _load_left(hass)).items()):
        if info.get("base_topic") == base_topic and not instance_in_use(hass, instance_id):
            return instance_id
    return None


def issue_id(instance_id: str) -> str:
    """Repairs issue of one removed instance."""
    return f"{ISSUE_INSTANCE_DATA_LEFT}_{instance_id}"


@dataclass(frozen=True)
class Summary:
    """Language-neutral figures for the texts of the issue and the confirmation."""

    devices: int
    events: int
    values: int
    entries: int

    @classmethod
    def of(cls, data: InstanceData) -> Summary:
        rows = data.rows
        return cls(
            rows.get("devices", 0),
            rows.get("events", 0),
            rows.get("observations", 0),
            sum(data.entries.values()),
        )

    def placeholders(self) -> dict[str, str]:
        return {
            "devices": str(self.devices),
            "events": str(self.events),
            "values": str(self.values),
            "entries": str(self.entries),
        }


def instance_in_use(hass: HomeAssistant, instance_id: str) -> bool:
    """Whether an entry (not an ignored discovery) has this instance id."""
    return any(
        entry.data.get(CONF_INSTANCE_ID) == instance_id
        for entry in hass.config_entries.async_entries(DOMAIN, include_ignore=False)
    )


async def async_inventory(hass: HomeAssistant, instance_id: str) -> InstanceData | None:
    """What the instance left; ``None`` if the shared core is not running (the flow
    shows it once the database is open)."""
    from .hub import HUB_KEY  # noqa: PLC0415 - avoids an import cycle

    hub = hass.data.get(HUB_KEY)
    if hub is None:
        return None
    return await hub.core.instance_data(instance_id)


async def async_offer(
    hass: HomeAssistant, instance_id: str, name: str, *, wait_s: float = OFFER_WAIT_S
) -> None:
    """Repairs issue for a removed instance that left data (other entries remain).

    Waits at most ``wait_s`` for a database that is still opening; then nothing is
    offered now, the next start of the hub offers it (:func:`async_offer_left`).
    """
    from .hub import HUB_KEY  # noqa: PLC0415 - avoids an import cycle

    if instance_in_use(hass, instance_id):
        return
    hub = hass.data.get(HUB_KEY)
    if hub is None:
        return
    try:
        await asyncio.wait_for(hub.core.storage_ready(), wait_s)
        data = await hub.core.instance_data(instance_id)
    except Exception as err:  # the offer must never break removing the entry
        _LOGGER.warning("data of instance %s left in place; it cannot be offered: %s", name, err)
        return
    # Set up again while the data was counted: nothing to offer.
    if data.empty or instance_in_use(hass, instance_id):
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id(instance_id),
        is_fixable=True,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key=ISSUE_INSTANCE_DATA_LEFT,
        translation_placeholders={
            "name": name,
            "instance_id": instance_id,
            **Summary.of(data).placeholders(),
        },
        data={"instance_id": instance_id, "name": name},
    )


def async_offer_removed(hass: HomeAssistant, entry: ConfigEntry, name: str) -> None:
    """After removing an entry: offer in a task of its own, removing never waits for it."""
    instance_id = str(entry.data[CONF_INSTANCE_ID])
    # Tracked, so Home Assistant waits for it on stop; bounded by OFFER_WAIT_S.
    hass.async_create_task(async_offer(hass, instance_id, name), f"azd offer data of {instance_id}")


async def async_remember_removed(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Note the removed entry's instance; a failure never breaks removing the entry."""
    try:
        await async_note_removed(
            hass, str(entry.data[CONF_INSTANCE_ID]), str(entry.data[CONF_BASE_TOPIC])
        )
    except Exception as err:
        _LOGGER.warning("the removed instance could not be noted: %s", err)


async def async_offer_left(hass: HomeAssistant) -> None:
    """At the start of the hub: offer again every instance that left data and has no
    entry (the issues are not persistent; ignored discoveries are no entries)."""
    from .hub import HUB_KEY  # noqa: PLC0415 - avoids an import cycle

    hub = hass.data.get(HUB_KEY)
    if hub is None:
        return
    try:
        await hub.core.storage_ready()
        found = await hub.core.instance_ids_with_data()
        kept = await async_kept_ids(hass)
    except Exception as err:
        _LOGGER.warning("instances that left data cannot be listed: %s", err)
        return
    for instance_id in sorted(found - kept):
        if not instance_in_use(hass, instance_id):
            # The entry and its name are gone; the id names the instance.
            await async_offer(hass, instance_id, instance_id)


def async_withdraw(hass: HomeAssistant, instance_id: str | None = None) -> None:
    """Remove the issue of an instance (set up again), or of every instance."""
    if instance_id is not None:
        ir.async_delete_issue(hass, DOMAIN, issue_id(instance_id))
        return
    prefix = f"{ISSUE_INSTANCE_DATA_LEFT}_"
    for domain, found in list(ir.async_get(hass).issues):
        if domain == DOMAIN and found.startswith(prefix):
            ir.async_delete_issue(hass, DOMAIN, found)


def _check_allowed(hass: HomeAssistant, instance_id: str) -> None:
    if instance_in_use(hass, instance_id):
        raise InstanceRemovalError("the instance is set up again", REASON_IN_USE)
    if backup_running(hass):
        raise InstanceRemovalError("a backup is running", REASON_BACKUP)


async def async_delete(hass: HomeAssistant, instance_id: str) -> InstanceData:
    """Delete the rows and state file entries of a removed instance.

    Checked before and under the lock that creates and stops the shared core: no entry
    with this instance id, no backup. The core refuses again under its own
    configuration lock (instance configured, storage paused).
    """
    from .hub import HUB_KEY, hub_lock  # noqa: PLC0415 - avoids an import cycle

    _check_allowed(hass, instance_id)
    async with hub_lock(hass):
        _check_allowed(hass, instance_id)
        hub = hass.data.get(HUB_KEY)
        if hub is None:
            raise InstanceRemovalError("the shared core is not running", REASON_GONE)
        try:
            result = await hub.core.delete_instance_data(instance_id)
        except InstanceInUseError as err:
            raise InstanceRemovalError(str(err), REASON_IN_USE) from err
        except StorageError as err:
            if backup_running(hass) or getattr(hub.core.services.storage, "paused", False):
                raise InstanceRemovalError(str(err), REASON_BACKUP) from err
            raise InstanceRemovalError(str(err), REASON_FAILED) from err
    if result.failed:
        raise InstanceRemovalError("some entries remain", REASON_PARTIAL, result.failed)
    await async_forget_left(hass, instance_id)
    return result
