"""Backup platform: the history database does not change while HA makes a backup.

Home Assistant calls ``async_pre_backup`` before and ``async_post_backup`` after a
backup; its own backups call the second one also after errors. A Supervisor backup
reports start and end as separate calls, so the pause also ends by itself after
``BACKUP_PAUSE_LIMIT_S`` (see :meth:`AzdHub.pause_for_backup`).
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .hub import HUB_KEY


async def async_pre_backup(hass: HomeAssistant) -> None:
    """Write the buffer, checkpoint the WAL and stop writing."""
    hub = hass.data.get(HUB_KEY)
    if hub is not None:
        await hub.pause_for_backup()


async def async_post_backup(hass: HomeAssistant) -> None:
    """Continue writing."""
    hub = hass.data.get(HUB_KEY)
    if hub is not None:
        await hub.resume_after_backup()
