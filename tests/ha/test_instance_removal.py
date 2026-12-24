"""Deleting the data of one removed instance while other AZD entries remain.

The flows go through Home Assistant's Repairs flow manager like the frontend does. The
database lives in the test's configuration directory below the repository's tmp/.
"""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.components.repairs import repairs_flow_manager
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component

from custom_components.azd import instance_removal
from custom_components.azd.azd_core.model import (
    DeviceKey,
    DeviceSnapshot,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Unit,
)
from custom_components.azd.azd_core.routing.state import DeviceRouting
from custom_components.azd.const import DOMAIN
from custom_components.azd.data_removal import ISSUE_DATA_LEFT
from custom_components.azd.hub import HUB_KEY, async_stop_hub
from custom_components.azd.instance_removal import issue_id

from .conftest import make_entry, now_ms

GONE = "00000000-0000-4000-8000-0000000000d1"
STAYS = "00000000-0000-4000-8000-0000000000d2"
IEEE = "0x00124b0000000001"


async def _setup(hass: HomeAssistant, base: str, instance: str) -> Any:
    entry = make_entry(base, instance)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    return entry


async def _seed(hass: HomeAssistant, instance_id: str) -> None:
    """History rows and a routing entry of the instance."""
    core = hass.data[HUB_KEY].core
    key = DeviceKey(instance_id, IEEE)
    at = now_ms() - 60_000
    observations = [
        Observation(
            key,
            ObservationKind.LINK_QUALITY,
            at + i,
            100,
            Unit.LQI,
            Provenance.COORDINATOR,
            "test",
            Quality.GOOD,
        )
        for i in range(5)
    ]
    await core.services.storage.append_observations(observations)
    await core.services.storage.save_devices([DeviceSnapshot(key, "Lamp")])
    await core.services.storage.flush()
    core.routing.state.devices[(instance_id, IEEE)] = DeviceRouting(
        route={"relays": [], "at": at, "first_seen": at, "records": 1, "complete": True}
    )
    core.routing.state.dirty = True


async def _two_entries_remove_first(hass: HomeAssistant) -> tuple[Any, Any]:
    first = await _setup(hass, "zigbee2mqtt", GONE)
    second = await _setup(hass, "zigbee2mqtt_2", STAYS)
    await _seed(hass, GONE)
    await _seed(hass, STAYS)
    await hass.config_entries.async_remove(first.entry_id)
    await hass.async_block_till_done()
    return first, second


def _issue(hass: HomeAssistant, instance_id: str = GONE) -> ir.IssueEntry | None:
    return ir.async_get(hass).async_get_issue(DOMAIN, issue_id(instance_id))


async def _flow(hass: HomeAssistant, step: str) -> tuple[Any, Any]:
    assert await async_setup_component(hass, "repairs", {})
    manager = repairs_flow_manager(hass)
    assert manager is not None
    result = await manager.async_init(DOMAIN, context={"issue_id": issue_id(GONE)})
    assert result["type"] == "menu"
    assert result["menu_options"] == ["keep", "delete"]
    result = await manager.async_configure(result["flow_id"], {"next_step_id": step})
    return manager, result


async def _settle(hass: HomeAssistant) -> None:
    """Unload every entry and let the MQTT unsubscribe cool-down (0.1 s) run out.

    After an entry was set up a second time in one test, the harness would otherwise
    find the cool-down timer of the unsubscriptions at its teardown.
    """
    for entry in hass.config_entries.async_entries(DOMAIN):
        await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    await asyncio.sleep(0.2)
    await hass.async_block_till_done()


async def _counts(hass: HomeAssistant, instance_id: str) -> dict[str, int]:
    data = await hass.data[HUB_KEY].core.instance_data(instance_id)
    return {**data.rows, "routing": data.entries["routing"]}


async def test_keep_is_the_default(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    issue = _issue(hass)
    assert issue is not None
    assert issue.is_fixable
    assert not issue.is_persistent
    placeholders = issue.translation_placeholders or {}
    assert placeholders["instance_id"] == GONE
    assert placeholders["name"] == "zigbee2mqtt"
    assert placeholders["devices"] == "1"
    assert int(placeholders["entries"]) >= 1
    assert _issue(hass, STAYS) is None
    assert ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_DATA_LEFT) is None
    _manager, result = await _flow(hass, "keep")
    assert result["type"] == "create_entry"
    assert _issue(hass) is None
    counts = await _counts(hass, GONE)
    assert counts["devices"] == 1
    assert counts["routing"] == 1


async def test_delete_after_confirmation(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    stays_before = await _counts(hass, STAYS)
    manager, result = await _flow(hass, "delete")
    assert result["type"] == "form"
    assert result["step_id"] == "delete"
    assert result["description_placeholders"]["devices"] == "1"
    assert result["description_placeholders"]["name"] == "zigbee2mqtt"
    assert (await _counts(hass, GONE))["devices"] == 1  # showing deletes nothing
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert _issue(hass) is None
    gone = await hass.data[HUB_KEY].core.instance_data(GONE)
    assert gone.empty
    assert await _counts(hass, STAYS) == stays_before
    folder = Path(hass.config.path("azd"))
    assert (folder / "azd.db").exists()


async def test_no_deletion_while_a_backup_runs(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    hub = hass.data[HUB_KEY]
    await hub.pause_for_backup()
    manager, result = await _flow(hass, "delete")
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "form"
    assert result["errors"] == {"base": "backup_running"}
    assert (await _counts(hass, GONE))["devices"] == 1
    await hub.resume_after_backup()
    # The storage paused by another way (a Supervisor backup) is refused by the core.
    await hub.core.services.storage.pause()
    result = await manager.async_configure(result["flow_id"], {})
    assert result["errors"] == {"base": "backup_running"}
    assert (await _counts(hass, GONE))["devices"] == 1
    await hub.core.services.storage.resume()
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert (await _counts(hass, GONE))["devices"] == 0


async def test_setting_the_instance_up_again(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    manager, result = await _flow(hass, "delete")
    assert result["type"] == "form"
    await _setup(hass, "zigbee2mqtt", GONE)  # same network: routing etc. stay
    # The issue goes with the setup; a confirmation still open deletes nothing.
    assert _issue(hass) is None
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "abort"
    assert result["reason"] == "in_use"
    assert (await _counts(hass, GONE))["devices"] == 1
    assert (await _counts(hass, GONE))["routing"] == 1
    await _settle(hass)


async def test_deleting_all_data_withdraws_the_instance_issue(
    hass: HomeAssistant, mqtt: Any
) -> None:
    _first, second = await _two_entries_remove_first(hass)
    assert _issue(hass) is not None
    await hass.config_entries.async_remove(second.entry_id)
    await hass.async_block_till_done()
    assert _issue(hass, STAYS) is None  # the last one gets the issue for all data
    assert await async_setup_component(hass, "repairs", {})
    manager = repairs_flow_manager(hass)
    assert manager is not None
    result = await manager.async_init(DOMAIN, context={"issue_id": ISSUE_DATA_LEFT})
    result = await manager.async_configure(result["flow_id"], {"next_step_id": "delete"})
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert _issue(hass) is None
    # An instance flow opened afterwards finds nothing to delete.
    ir.async_create_issue(
        hass,
        DOMAIN,
        issue_id(GONE),
        is_fixable=True,
        severity=ir.IssueSeverity.WARNING,
        translation_key="instance_data_left",
        data={"instance_id": GONE, "name": "zigbee2mqtt"},
    )
    result = await manager.async_init(DOMAIN, context={"issue_id": issue_id(GONE)})
    result = await manager.async_configure(result["flow_id"], {"next_step_id": "delete"})
    assert result["type"] == "abort"
    assert result["reason"] == "gone"


async def _restart(hass: HomeAssistant, entry: Any) -> None:
    """A restart: the hub stops and starts with the remaining entry."""
    assert await hass.config_entries.async_unload(entry.entry_id)
    await async_stop_hub(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    offer = hass.data[HUB_KEY].offer_left
    assert offer is not None
    await offer


async def test_offered_again_after_a_restart_until_kept(hass: HomeAssistant, mqtt: Any) -> None:
    """The issue is not persistent: without an answer the next start offers the data
    again. "Keep" is remembered, so later starts (after an update, say) do not."""
    _first, second = await _two_entries_remove_first(hass)
    ir.async_delete_issue(hass, DOMAIN, issue_id(GONE))  # no answer, gone with a restart
    await _restart(hass, second)
    issue = _issue(hass)
    assert issue is not None
    placeholders = issue.translation_placeholders or {}
    assert placeholders["name"] == GONE  # the entry and its name are gone
    assert placeholders["devices"] == "1"
    assert _issue(hass, STAYS) is None
    _manager, result = await _flow(hass, "keep")
    assert result["type"] == "create_entry"
    assert _issue(hass) is None
    for _ in range(2):
        await _restart(hass, second)
        assert _issue(hass) is None
    assert (await _counts(hass, GONE))["devices"] == 1  # kept, not deleted
    await _settle(hass)


async def test_adding_the_base_topic_again_carries_on(hass: HomeAssistant, mqtt: Any) -> None:
    """A removed instance is remembered with its base topic: setting the same base topic
    up again reuses its instance id (and its data); another base topic gets a new one."""
    await _two_entries_remove_first(hass)
    await _flow(hass, "keep")
    assert await instance_removal.async_reusable_instance(hass, "zigbee2mqtt") == GONE
    assert await instance_removal.async_reusable_instance(hass, "other") is None
    await _setup(hass, "zigbee2mqtt", GONE)
    # In use again: nothing to remember, a later removal asks anew.
    assert await instance_removal.async_reusable_instance(hass, "zigbee2mqtt") is None
    assert await instance_removal.async_kept_ids(hass) == set()
    assert (await _counts(hass, GONE))["devices"] == 1
    await _settle(hass)


async def test_deleting_forgets_the_removed_instance(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    manager, result = await _flow(hass, "delete")
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert await instance_removal.async_reusable_instance(hass, "zigbee2mqtt") is None


async def test_unexpected_error_is_reported_as_failed(hass: HomeAssistant, mqtt: Any) -> None:
    await _two_entries_remove_first(hass)
    manager, result = await _flow(hass, "delete")
    core = hass.data[HUB_KEY].core
    with patch.object(core, "delete_instance_data", side_effect=RuntimeError("boom")):
        result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "abort"
    assert result["reason"] == "failed"
    assert (await _counts(hass, GONE))["devices"] == 1


async def test_removing_does_not_wait_for_the_database(hass: HomeAssistant, mqtt: Any) -> None:
    first = await _setup(hass, "zigbee2mqtt", GONE)
    await _setup(hass, "zigbee2mqtt_2", STAYS)
    await _seed(hass, GONE)
    core = hass.data[HUB_KEY].core
    never = asyncio.Event()

    async def opening() -> None:
        await never.wait()

    with (
        patch.object(instance_removal, "OFFER_WAIT_S", 0.01),
        patch.object(core, "storage_ready", opening),
    ):
        await hass.config_entries.async_remove(first.entry_id)
        await hass.async_block_till_done()
    assert _issue(hass) is None  # offered at the next start instead
