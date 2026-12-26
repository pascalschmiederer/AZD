"""Setup, ingestion through HA MQTT, unload, Repairs and Supervisor detection."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from typing import Any
from unittest.mock import patch

from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.azd_core.model import CapabilityState
from custom_components.azd.azd_core.runtime import Core
from custom_components.azd.const import DOMAIN
from custom_components.azd.hub import HUB_KEY
from custom_components.azd.supervisor import find_z2m_addons, management_capability
from custom_components.azd.transport import discover_instances

from .conftest import INSTANCE_ID, batch, make_entry, now_ms

FRAME = {"type": "frame_rx", "nwk": 0x1A2B, "ieee": "0x00124b0000000001", "lqi": 200}


async def _setup(
    hass: HomeAssistant, base: str = "zigbee2mqtt", instance: str = INSTANCE_ID
) -> Any:
    entry = make_entry(base, instance)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    return entry


def _instance(hass: HomeAssistant, instance_id: str = INSTANCE_ID) -> dict[str, Any]:
    status = hass.data[HUB_KEY].core.status()
    found: dict[str, Any] = next(i for i in status["instances"] if i["id"] == instance_id)
    return found


async def _settle(hass: HomeAssistant) -> None:
    await hass.async_block_till_done()
    await asyncio.sleep(0)
    await hass.async_block_till_done()


async def _until(hass: HomeAssistant, check: Callable[[], bool], timeout_s: float = 5.0) -> None:
    """Wait until ``check`` holds or ``timeout_s`` passed.

    For work that ``async_block_till_done`` does not cover: the ingest worker is a
    background task and the storage reads in its own executor (e.g. the capability
    baseline of an instance added after the start, read on its first batch).
    """
    deadline = asyncio.get_running_loop().time() + timeout_s
    await _settle(hass)
    while not check() and asyncio.get_running_loop().time() < deadline:
        await asyncio.sleep(0.01)
        await hass.async_block_till_done()


async def test_azd_loads_without_the_mqtt_integration(hass: HomeAssistant) -> None:
    """MQTT is optional: AZD starts without it and does not pull it in."""
    assert await async_setup_component(hass, DOMAIN, {})
    await hass.async_block_till_done()
    assert DOMAIN in hass.config.components
    assert "mqtt" not in hass.config.components


async def test_zigbee2mqtt_entry_waits_for_mqtt(hass: HomeAssistant) -> None:
    """An existing entry is retried until MQTT is there, not given up."""
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_setup_ingests_collector_batches(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    assert entry.state is ConfigEntryState.LOADED
    instance = _instance(hass)
    assert instance["transport"] == "production"
    assert instance["connection"]["connected"] is True
    async_fire_mqtt_message(
        hass, "zigbee2mqtt/bridge/azd/events", batch(0, {**FRAME, "t": now_ms()})
    )
    # Retained messages never count (old batches from a broker's memory).
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/azd/events", batch(1), retain=True)
    await _settle(hass)
    ingest = _instance(hass)["ingest"]
    assert ingest["batches_accepted"] == 1
    assert ingest["batches_retained_ignored"] == 1
    assert ingest["observations_created"] >= 1
    assert _instance(hass)["devices"] == 1


async def test_two_entries_share_one_core_and_stay_separate(hass: HomeAssistant, mqtt: Any) -> None:
    first = await _setup(hass)
    second_id = "00000000-0000-4000-8000-0000000000a2"
    second = await _setup(hass, "lab", second_id)
    async_fire_mqtt_message(hass, "lab/bridge/azd/events", batch(0, {**FRAME, "t": now_ms()}))
    # The second instance was added after the start: its first batch reads the stored
    # capability states in the storage executor before it is counted.
    await _until(hass, lambda: _instance(hass, second_id)["ingest"]["batches_accepted"] >= 1)
    assert _instance(hass)["ingest"]["batches_accepted"] == 0
    assert _instance(hass, second_id)["ingest"]["batches_accepted"] == 1
    assert await hass.config_entries.async_unload(first.entry_id)
    assert await hass.config_entries.async_unload(second.entry_id)
    # The core keeps running until Home Assistant stops, without instances.
    assert hass.data[HUB_KEY].core.config.instances == ()


async def test_concurrent_unloads(hass: HomeAssistant, mqtt: Any) -> None:
    first = await _setup(hass)
    second = await _setup(hass, "lab", "00000000-0000-4000-8000-0000000000a2")
    await asyncio.gather(
        hass.config_entries.async_unload(first.entry_id),
        hass.config_entries.async_unload(second.entry_id),
    )
    assert first.state is ConfigEntryState.NOT_LOADED
    assert second.state is ConfigEntryState.NOT_LOADED


async def test_failed_setup_can_be_retried(hass: HomeAssistant, mqtt: Any) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    with patch(
        "custom_components.azd.transport.mqtt.async_subscribe",
        side_effect=HomeAssistantError("broker gone"),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
    assert entry.state is ConfigEntryState.SETUP_RETRY
    assert hass.data[HUB_KEY].core.config.instances == ()
    assert await hass.config_entries.async_reload(entry.entry_id)
    # Read again: mypy keeps the narrowed state from the first assertion.
    reloaded = hass.config_entries.async_get_entry(entry.entry_id)
    assert reloaded is not None
    assert reloaded.state is ConfigEntryState.LOADED


async def test_core_stops_with_home_assistant(hass: HomeAssistant, mqtt: Any) -> None:
    await _setup(hass)
    hub = hass.data[HUB_KEY]
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)
    await hass.async_block_till_done()
    assert HUB_KEY not in hass.data
    assert hub.core.status()["started"] is False


async def test_no_core_outlives_a_stopping_home_assistant(hass: HomeAssistant, mqtt: Any) -> None:
    """An entry set up while HA stops must not leave a running core behind."""
    entry = make_entry()
    entry.add_to_hass(hass)
    hass.set_state(CoreState.stopping)
    try:
        await hass.config_entries.async_setup(entry.entry_id)
        assert entry.state is ConfigEntryState.SETUP_RETRY
        assert HUB_KEY not in hass.data
    finally:
        hass.set_state(CoreState.running)
    # HA begins to stop while the core starts: the core is stopped again at once.
    started: list[Any] = []
    real_start = Core.start

    async def start(core: Core, *args: Any, **kwargs: Any) -> None:
        started.append(core)
        await real_start(core, *args, **kwargs)
        hass.set_state(CoreState.stopping)

    try:
        with patch.object(Core, "start", start):
            assert await hass.config_entries.async_reload(entry.entry_id) is False
    finally:
        hass.set_state(CoreState.running)
    assert HUB_KEY not in hass.data
    assert [core.status()["started"] for core in started] == [False]
    assert started[0].services.tasks.running() == []


async def test_unload_stops_ingestion(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    core = hass.data[HUB_KEY].core
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert entry.state is ConfigEntryState.NOT_LOADED
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/azd/events", batch(0))
    await _settle(hass)
    assert core.config.instances == ()


async def test_reload_after_options_change(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    hass.config_entries.async_update_entry(entry, options={"name": "Ground floor"})
    await _settle(hass)
    assert entry.state is ConfigEntryState.LOADED
    assert _instance(hass)["name"] == "Ground floor"


async def test_setup_waits_for_mqtt(hass: HomeAssistant) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    with patch("custom_components.azd.mqtt.async_wait_for_mqtt_client", return_value=False):
        await hass.config_entries.async_setup(entry.entry_id)
    assert entry.state is ConfigEntryState.SETUP_RETRY


async def test_collector_missing_repair(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    hub = hass.data[HUB_KEY]
    issue_id = f"collector_missing_{entry.entry_id}"
    registry = ir.async_get(hass)
    hub.check_collector(entry)
    assert registry.async_get_issue(DOMAIN, issue_id) is None  # still in the grace period
    hub.entries[entry.entry_id].since -= 3600
    hub.check_collector(entry)
    issue = registry.async_get_issue(DOMAIN, issue_id)
    assert issue is not None
    assert issue.translation_placeholders == {
        "name": "zigbee2mqtt",
        "topic": "zigbee2mqtt/bridge/azd/events",
    }
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/azd/events", batch(0))
    await _settle(hass)
    hub.check_collector(entry)
    assert registry.async_get_issue(DOMAIN, issue_id) is None
    # A collector that falls silent later raises the hint again.
    hub.entries[entry.entry_id].since -= 3600
    hub.check_collector(entry)
    assert registry.async_get_issue(DOMAIN, issue_id) is not None


async def test_repair_uses_the_chosen_name(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    hass.config_entries.async_update_entry(entry, options={"name": "Ground floor"})
    await _settle(hass)
    hub = hass.data[HUB_KEY]
    hub.entries[entry.entry_id].since -= 3600
    hub.check_collector(entry)
    issue = ir.async_get(hass).async_get_issue(DOMAIN, f"collector_missing_{entry.entry_id}")
    assert issue is not None
    assert issue.translation_placeholders is not None
    assert issue.translation_placeholders["name"] == "Ground floor"


async def test_management_capability_without_supervisor(hass: HomeAssistant, mqtt: Any) -> None:
    await _setup(hass)
    caps = {c["name"]: c for c in _instance(hass)["capabilities"]}
    assert caps["management"]["state"] == "unsupported"
    assert caps["management"]["reason"] == "no Home Assistant Supervisor"


async def test_supervisor_data_arriving_late_updates_the_capability(
    hass: HomeAssistant, mqtt: Any
) -> None:
    from homeassistant.components.hassio import HassioNotReadyError

    addons = [{"slug": "45df7312_zigbee2mqtt", "name": "Zigbee2MQTT", "state": "started"}]
    with (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch(
            "homeassistant.components.hassio.get_addons_list",
            side_effect=HassioNotReadyError,
        ),
    ):
        await _setup(hass)
    caps = {c["name"]: c for c in _instance(hass)["capabilities"]}
    assert caps["management"]["state"] == "unknown"
    with (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_addons_list", return_value=addons),
    ):
        await hass.data[HUB_KEY]._check_collectors()
    caps = {c["name"]: c for c in _instance(hass)["capabilities"]}
    assert caps["management"]["state"] == "available"


def test_supervisor_detection(hass: HomeAssistant) -> None:
    addons = [
        {"slug": "core_mosquitto", "name": "Mosquitto broker", "state": "started"},
        {"slug": "45df7312_zigbee2mqtt", "name": "Zigbee2MQTT", "state": "started"},
    ]
    assert [a["slug"] for a in find_z2m_addons(addons)] == ["45df7312_zigbee2mqtt"]
    with (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_addons_list", return_value=addons),
    ):
        state, reason = management_capability(hass)
    assert state is CapabilityState.AVAILABLE
    assert "45df7312_zigbee2mqtt" in reason
    twice = [*addons, {"slug": "zigbee2mqtt_edge", "name": "Zigbee2MQTT Edge"}]
    with (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_addons_list", return_value=twice),
    ):
        state, _ = management_capability(hass)
    assert state is CapabilityState.LIMITED
    with (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_addons_list", return_value=addons[:1]),
    ):
        state, _ = management_capability(hass)
    assert state is CapabilityState.UNSUPPORTED


async def test_discovery_collects_bridge_info(hass: HomeAssistant, mqtt: Any) -> None:
    # A plain task: async_block_till_done would wait for the whole discovery window.
    task = asyncio.create_task(discover_instances(hass, 2.0))
    for _ in range(20):
        await asyncio.sleep(0.01)
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/info", '{"version": "2.1.0"}', retain=True)
    async_fire_mqtt_message(hass, "home/lab/bridge/info", "{}", retain=True)
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", "online", retain=True)
    found = await task
    assert [(f.base_topic, f.version) for f in found] == [
        ("home/lab", None),
        ("zigbee2mqtt", "2.1.0"),
    ]
