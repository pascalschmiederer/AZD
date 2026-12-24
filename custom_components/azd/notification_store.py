"""Cool-downs of the notifications, kept across restarts of Home Assistant.

Per config entry the time each event type was last notified, in
``.storage/azd.notifications``. Without it a restart would forget the cool-down and
the next problem would notify at once although one just went out. Written only after
a notification was sent (at most one per type and cool-down), delayed by
:data:`SAVE_DELAY_S`; Home Assistant writes a pending save before it stops.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

_LOGGER = logging.getLogger(__name__)

STORE_KEY = "azd.notifications"
STORE_VERSION = 1
#: Changes in this time share one write (s).
SAVE_DELAY_S = 30.0


class NotificationCooldowns:
    """Last send time per event type of every entry (one store for all entries)."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, STORE_VERSION, STORE_KEY)
        self._entries: dict[str, dict[str, int]] = {}

    async def async_load(self) -> None:
        """Read the kept times; an unreadable file starts empty (never stops the setup)."""
        try:
            data = await self._store.async_load()
        except Exception as err:  # a broken file must not stop the integration
            _LOGGER.warning("notification cool-downs not read, starting empty: %s", err)
            return
        entries = data.get("entries") if isinstance(data, Mapping) else None
        if not isinstance(entries, Mapping):
            return
        for entry_id, times in entries.items():
            if isinstance(times, Mapping):
                self._entries[str(entry_id)] = {
                    str(k): v
                    for k, v in times.items()
                    if isinstance(v, int) and not isinstance(v, bool)
                }

    def get(self, entry_id: str) -> dict[str, int]:
        """Kept times of an entry (the notifier checks them again)."""
        return dict(self._entries.get(entry_id, {}))

    @callback
    def update(self, entry_id: str, times: Mapping[str, int]) -> None:
        """New send times of an entry; written later and only if they changed."""
        new = dict(times)
        if self._entries.get(entry_id) == new:
            return
        self._entries[entry_id] = new
        self._store.async_delay_save(self._data, SAVE_DELAY_S)

    @callback
    def forget(self, entry_id: str) -> None:
        """Entry deleted: its times go, too."""
        if self._entries.pop(entry_id, None) is not None:
            self._store.async_delay_save(self._data, SAVE_DELAY_S)

    @callback
    def keep_only(self, entry_ids: set[str]) -> None:
        """Drop times of entries deleted while AZD was not running."""
        for entry_id in set(self._entries) - entry_ids:
            self.forget(entry_id)

    async def async_remove(self) -> None:
        """Delete ``.storage/azd.notifications``; a pending delayed save is dropped."""
        self._entries.clear()
        await self._store.async_remove()

    def _data(self) -> dict[str, Any]:
        return {"entries": {k: dict(v) for k, v in sorted(self._entries.items())}}
