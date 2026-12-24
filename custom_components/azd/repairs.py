"""Fix flows of the Repairs issues offered after AZD entries were removed.

``data_left`` follows the removal of the last entry (all data); ``instance_data_left_<id>``
follows the removal of one of several entries (the data of that instance only).

Home Assistant has no dialog of its own when an entry is deleted, so the question
"delete the data, too?" comes as a Repairs issue. Keeping is the default: choosing
"keep", ignoring the issue or restarting Home Assistant (the issue is not persistent)
deletes nothing. "Keep" for one instance is remembered, so later starts do not ask
again. Deleting needs a second step that shows size and content first.
"""

from __future__ import annotations

import logging
from typing import Any

import probatio as vol  # HA 2026.11+: API-compatible successor of voluptuous
from homeassistant.components.repairs import RepairsFlow, RepairsFlowResult
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .data_removal import (
    ISSUE_DATA_LEFT,
    REASON_BACKUP,
    DataRemovalError,
    async_delete_all_data,
    async_inventory,
    backup_running,
    data_base,
    format_size,
)
from .data_removal import REASON_PARTIAL as REASON_PARTIAL_ALL
from .instance_removal import (
    ISSUE_INSTANCE_DATA_LEFT,
    REASON_FAILED,
    InstanceRemovalError,
    Summary,
    async_delete,
    async_note_kept,
    async_withdraw,
    instance_in_use,
)
from .instance_removal import async_inventory as async_instance_inventory

_LOGGER = logging.getLogger(__name__)


class DataLeftFlow(RepairsFlow):
    """Keep (default) or delete the data AZD left after its last entry."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> RepairsFlowResult:
        return self.async_show_menu(step_id="init", menu_options=["keep", "delete"])

    async def async_step_keep(self, user_input: dict[str, Any] | None = None) -> RepairsFlowResult:
        return self.async_create_entry(data={})

    async def async_step_delete(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        if self.hass.config_entries.async_entries(DOMAIN, include_ignore=False):
            return self.async_abort(reason="in_use")
        errors: dict[str, str] = {}
        if user_input is not None:
            if backup_running(self.hass):
                errors["base"] = "backup_running"
            else:
                try:
                    await async_delete_all_data(self.hass)
                except DataRemovalError as err:
                    if err.reason == REASON_PARTIAL_ALL:
                        async_withdraw(self.hass)
                    return self._abort(err)
                except OSError as err:
                    folder = str(data_base(self.hass))
                    _LOGGER.warning("deleting the AZD data failed: %s", err)
                    return self.async_abort(
                        reason="refused",
                        description_placeholders={"count": "1", "files": f"- {folder}"},
                    )
                async_withdraw(self.hass)  # the data of every instance went, too
                return self.async_create_entry(data={})
        try:
            inventory = await async_inventory(self.hass)
        except DataRemovalError as err:
            return self._abort(err)
        if inventory.empty:
            return self.async_create_entry(data={})
        return self.async_show_form(
            step_id="delete",
            data_schema=vol.Schema({}),
            errors=errors,
            description_placeholders={
                "path": str(inventory.base),
                "size": format_size(inventory.size),
                "content": inventory.describe(),
            },
        )

    def _abort(self, err: DataRemovalError) -> RepairsFlowResult:
        """Abort naming what was refused or remains; the issue stays."""
        return self.async_abort(
            reason=err.reason,
            description_placeholders={
                "count": str(len(err.files)),
                "files": "\n".join(f"- {name}" for name in err.files),
            },
        )


class InstanceDataLeftFlow(RepairsFlow):
    """Keep (default) or delete the data one removed instance left."""

    def __init__(self, instance_id: str, name: str) -> None:
        self.instance_id = instance_id
        self.name = name

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> RepairsFlowResult:
        return self.async_show_menu(
            step_id="init",
            menu_options=["keep", "delete"],
            description_placeholders=self._names(),
        )

    async def async_step_keep(self, user_input: dict[str, Any] | None = None) -> RepairsFlowResult:
        # Remembered: a restart (an update, say) does not offer the data again.
        await async_note_kept(self.hass, self.instance_id)
        return self.async_create_entry(data={})

    async def async_step_delete(
        self, user_input: dict[str, Any] | None = None
    ) -> RepairsFlowResult:
        if instance_in_use(self.hass, self.instance_id):
            return self.async_abort(reason="in_use")
        errors: dict[str, str] = {}
        if user_input is not None:
            if backup_running(self.hass):
                errors["base"] = REASON_BACKUP
            else:
                try:
                    await async_delete(self.hass, self.instance_id)
                except InstanceRemovalError as err:
                    if err.reason == REASON_BACKUP:
                        errors["base"] = REASON_BACKUP
                    else:
                        return self.async_abort(
                            reason=err.reason,
                            description_placeholders={"services": ", ".join(err.names)},
                        )
                except Exception:
                    # Never "Unknown error": the database rolled back, the log says why.
                    _LOGGER.exception("deleting the data of instance %s failed", self.instance_id)
                    return self.async_abort(reason=REASON_FAILED)
                else:
                    return self.async_create_entry(data={})
        try:
            data = await async_instance_inventory(self.hass, self.instance_id)
        except Exception:
            _LOGGER.exception("the data of instance %s cannot be listed", self.instance_id)
            return self.async_abort(reason=REASON_FAILED)
        if data is None:
            return self.async_abort(reason="gone")
        if data.empty:
            return self.async_create_entry(data={})
        return self.async_show_form(
            step_id="delete",
            data_schema=vol.Schema({}),
            errors=errors,
            description_placeholders={**self._names(), **Summary.of(data).placeholders()},
        )

    def _names(self) -> dict[str, str]:
        return {"name": self.name, "instance_id": self.instance_id}


async def async_create_fix_flow(
    hass: HomeAssistant, issue_id: str, data: dict[str, Any] | None
) -> RepairsFlow:
    """The data issues have a fix flow."""
    if issue_id == ISSUE_DATA_LEFT:
        return DataLeftFlow()
    if issue_id.startswith(f"{ISSUE_INSTANCE_DATA_LEFT}_") and data is not None:
        instance_id = str(data["instance_id"])
        return InstanceDataLeftFlow(instance_id, str(data.get("name") or instance_id))
    raise ValueError(f"unknown issue {issue_id}")
