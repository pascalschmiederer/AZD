"""In Home Assistant: entities, actions, bus events, notifications and Repairs.

MQTT is the harness's mock. A device answers a test query when the test fixture fires
its state message after the ``/get`` publish; nothing reaches a real broker.
"""

from __future__ import annotations

import asyncio
import json
import re
from datetime import timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.const import STATE_UNKNOWN
from homeassistant.core import Context, HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.exceptions import Unauthorized
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import (
    MockConfigEntry,
    async_capture_events,
    async_fire_mqtt_message,
    async_fire_time_changed,
)

from custom_components.azd import async_remove_config_entry_device
from custom_components.azd.azd_core.api import ApiRequest
from custom_components.azd.azd_core.infrastructure.monitor import Incident
from custom_components.azd.azd_core.model import Certainty, DiagnosticEvent, EventType
from custom_components.azd.azd_core.ports import Permission, Principal
from custom_components.azd.azd_core.storage.sqlite import SqliteStorage
from custom_components.azd.const import DOMAIN, MAX_ENTITY_DEVICES
from custom_components.azd.hub import HUB_KEY, async_stop_hub
from custom_components.azd.notification_texts import TEXTS, event_summary
from custom_components.azd.notifications import LOGBOOK_TYPES

from .conftest import INSTANCE_ID, make_entry

LAMP = "0x00124b0000000002"
SENSOR = "0x00124b0000000003"
SECOND_INSTANCE = "00000000-0000-4000-8000-0000000000b2"
NETWORK_ENABLED = {
    "network_state",
    "conspicuous_devices",
    "response_time",
    "unanswered_requests",
    "coordinator",
}
NETWORK_DISABLED = {"retry_rate", "bottleneck_routers"}
#: Known at once from the inventory, tested in ``test_device_status.py``.
DEVICE_COUNTS = {
    f"devices_{state}" for state in ("total", "online", "offline", "unknown", "missing", "excluded")
}
PROBLEMS = {"network_problem", "communication_failure"}


def _device(ieee: str, name: str, kind: str, power: str) -> dict[str, Any]:
    return {
        "ieee_address": ieee,
        "friendly_name": name,
        "type": kind,
        "power_source": power,
        "interview_state": "SUCCESSFUL",
        "definition": {
            "model": "M",
            "vendor": "V",
            "exposes": [{"type": "binary", "property": "state", "access": 7}],
        },
    }


def _inventory(extra: int = 0) -> list[dict[str, Any]]:
    devices = [
        {
            "ieee_address": "0x00124b0000000001",
            "friendly_name": "Coordinator",
            "type": "Coordinator",
        },
        _device(LAMP, "Flur Lampe", "Router", "Mains (single phase)"),
        _device(SENSOR, "Flur Sensor", "EndDevice", "Battery"),
    ]
    devices.extend(
        _device(f"0x00124b00{i:08x}", f"Gerät {i}", "EndDevice", "Battery")
        for i in range(100, 100 + extra)
    )
    return devices


async def _setup(
    hass: HomeAssistant,
    entry: MockConfigEntry | None = None,
    extra: int = 0,
    base: str = "zigbee2mqtt",
) -> MockConfigEntry:
    entry = entry or make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    async_fire_mqtt_message(hass, f"{base}/bridge/state", json.dumps({"state": "online"}))
    async_fire_mqtt_message(hass, f"{base}/bridge/devices", json.dumps(_inventory(extra)))
    await hass.async_block_till_done()
    return entry


def _unique_ids(hass: HomeAssistant, entry: MockConfigEntry) -> dict[str, er.RegistryEntry]:
    registry = er.async_get(hass)
    return {e.unique_id: e for e in er.async_entries_for_config_entry(registry, entry.entry_id)}


async def _choose(hass: HomeAssistant, entry: MockConfigEntry, devices: list[str]) -> Any:
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.MENU
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "entities"}
    )
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"entity_devices": devices}
    )
    await hass.async_block_till_done()
    return result


async def test_network_entities_without_a_flood_of_device_entities(
    hass: HomeAssistant, mqtt: Any
) -> None:
    """500 devices, only the network entities; missing data unknown."""
    entry = await _setup(hass, extra=497)
    assert len(hass.data[HUB_KEY].core.bridge_mirror(INSTANCE_ID).devices) == 500
    # The first values may come before or after the database opened: read them again
    # with the database open, so the test does not depend on that order.
    await hass.data[HUB_KEY].values[entry.entry_id].async_refresh()
    await hass.async_block_till_done()
    entities = _unique_ids(hass, entry)
    expected_keys = NETWORK_ENABLED | NETWORK_DISABLED | DEVICE_COUNTS | PROBLEMS
    expected = {f"{INSTANCE_ID}_{key}" for key in expected_keys}
    assert set(entities) == expected
    for key in NETWORK_DISABLED:
        assert entities[f"{INSTANCE_ID}_{key}"].disabled_by is er.RegistryEntryDisabler.INTEGRATION
    for key in NETWORK_ENABLED:
        item = entities[f"{INSTANCE_ID}_{key}"]
        assert item.disabled_by is None
        state = hass.states.get(item.entity_id)
        assert state is not None
        # no evaluation and no requests yet: unknown with a reason, never 0.
        assert state.state == STATE_UNKNOWN, key
        assert state.attributes["reason"], key
    response = hass.states.get(entities[f"{INSTANCE_ID}_response_time"].entity_id)
    assert response is not None
    assert response.attributes["unit_of_measurement"] == "ms"
    assert response.attributes["period"] == "1h"
    # No request yet: the metric exists (measured), but without a value.
    assert response.attributes["provenance"] == ["measured"]
    assert response.attributes["data_state"] != "ok"


async def test_values_follow_as_soon_as_the_database_is_open(
    hass: HomeAssistant, mqtt: Any
) -> None:
    """Values from the history come once the database opened, not after 5 minutes."""
    gate = asyncio.Event()
    real_open = SqliteStorage.open

    async def slow_open(self: SqliteStorage) -> Any:
        await gate.wait()
        return await real_open(self)

    with patch.object(SqliteStorage, "open", slow_open):
        entry = make_entry()
        entry.add_to_hass(hass)
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        hub = hass.data[HUB_KEY]
        assert not hub.core.storage_is_ready
        ids = _unique_ids(hass, entry)
        response = hass.states.get(ids[f"{INSTANCE_ID}_response_time"].entity_id)
        assert response is not None
        assert response.attributes["reason"] == "unavailable: storage is not ready yet"
        # Values without history are there at once.
        state = hass.states.get(ids[f"{INSTANCE_ID}_network_state"].entity_id)
        assert state is not None
        assert state.attributes["reason"] != "unavailable: storage is not ready yet"
        gate.set()
        await hub.core.storage_ready()
        # No time passes: a new value can only come from the opened database.
        for _ in range(200):
            await hass.async_block_till_done()
            response = hass.states.get(ids[f"{INSTANCE_ID}_response_time"].entity_id)
            assert response is not None
            if response.attributes["provenance"]:
                break
            await asyncio.sleep(0.01)
    assert response.attributes["provenance"] == ["measured"]
    assert "storage is not ready" not in str(response.attributes.get("reason"))


async def test_network_state_follows_the_diagnosis(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    hub = hass.data[HUB_KEY]
    hub.core.diagnosis.last[INSTANCE_ID] = {
        "at": 1_767_225_600_000,
        "counts": {"critical": 1, "warning": 2, "watch": 0, "ok": 5, "insufficient": 0},
        "events": 0,
    }
    await hub.values[entry.entry_id].async_refresh()
    await hass.async_block_till_done()
    ids = _unique_ids(hass, entry)
    state = hass.states.get(ids[f"{INSTANCE_ID}_network_state"].entity_id)
    assert state is not None
    assert state.state == "critical"
    count = hass.states.get(ids[f"{INSTANCE_ID}_conspicuous_devices"].entity_id)
    assert count is not None
    assert count.state == "3"
    assert count.attributes["counts"]["warning"] == 2


async def test_chosen_devices_get_entities_and_lose_them(hass: HomeAssistant, mqtt: Any) -> None:
    """Device entities only for chosen devices; router usage only for routers."""
    entry = await _setup(hass, extra=30)
    result = await _choose(hass, entry, [LAMP, SENSOR])
    assert result["type"] is FlowResultType.CREATE_ENTRY
    ids = _unique_ids(hass, entry)
    lamp = {u for u in ids if u.startswith(f"{INSTANCE_ID}_{LAMP}_")}
    sensor = {u for u in ids if u.startswith(f"{INSTANCE_ID}_{SENSOR}_")}
    assert {u.rsplit("_", 1)[-1] for u in lamp} >= {"category", "time", "requests", "uses"}
    assert len(lamp) == 4
    assert len(sensor) == 3
    assert all(ids[u].disabled_by is None for u in lamp | sensor)
    # The core instance was not reloaded for this.
    assert hass.data[HUB_KEY].core.config.instance(INSTANCE_ID) is not None
    # Too many devices are refused.
    many = [d["ieee_address"] for d in _inventory(30)[1:]][: MAX_ENTITY_DEVICES + 1]
    refused = await _choose(hass, entry, many)
    assert refused["type"] is FlowResultType.FORM
    assert refused["errors"] == {"entity_devices": "too_many_devices"}
    # Deselecting removes the entities of that device from the registry.
    await _choose(hass, entry, [LAMP])
    ids = _unique_ids(hass, entry)
    assert not {u for u in ids if u.startswith(f"{INSTANCE_ID}_{SENSOR}_")}
    assert len({u for u in ids if u.startswith(f"{INSTANCE_ID}_{LAMP}_")}) == 4
    # Other options survive the entity choice and vice versa.
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    await hass.config_entries.options.async_configure(result["flow_id"], {"name": "Haus"})
    await hass.async_block_till_done()
    assert set(entry.options["entity_devices"]) == {LAMP}


async def test_device_entities_join_the_zigbee2mqtt_device(hass: HomeAssistant, mqtt: Any) -> None:
    """Entities of a chosen device sit on the device Zigbee2MQTT created in HA."""
    mqtt_entry = hass.config_entries.async_entries("mqtt")[0]
    z2m_device = dr.async_get(hass).async_get_or_create(
        config_entry_id=mqtt_entry.entry_id,
        identifiers={("mqtt", f"zigbee2mqtt_{LAMP}")},
        name="Flur Lampe",
    )
    entry = await _setup(hass)
    await _choose(hass, entry, [LAMP, SENSOR])
    ids = _unique_ids(hass, entry)
    assert ids[f"{INSTANCE_ID}_{LAMP}_category"].device_id == z2m_device.id
    # Without a Zigbee2MQTT device in HA: an own device below the AZD service device.
    own = dr.async_get(hass).async_get(ids[f"{INSTANCE_ID}_{SENSOR}_category"].device_id or "")
    assert isinstance(own, dr.DeviceEntry)
    assert own.name == "Flur Sensor"
    service = dr.async_get(hass).async_get(own.via_device_id or "")
    assert isinstance(service, dr.DeviceEntry)
    assert service.name == "AZD zigbee2mqtt"
    # Chosen devices and the service device cannot be deleted in the device view.
    assert not await async_remove_config_entry_device(hass, entry, own)
    assert not await async_remove_config_entry_device(hass, entry, service)
    # Deselecting removes the own device too; the Zigbee2MQTT device stays.
    await _choose(hass, entry, [LAMP])
    assert dr.async_get(hass).async_get(own.id) is None
    assert dr.async_get(hass).async_get(z2m_device.id) is not None


async def test_own_devices_follow_zigbee2mqtt_without_a_reload(
    hass: HomeAssistant, mqtt: Any
) -> None:
    """A rename in Zigbee2MQTT renames AZD's own device; a Zigbee2MQTT device created
    later in HA takes the entities over and the own device goes (no reload)."""
    entry = await _setup(hass)
    await _choose(hass, entry, [SENSOR])
    devices = dr.async_get(hass)
    ids = _unique_ids(hass, entry)
    own = devices.async_get(ids[f"{INSTANCE_ID}_{SENSOR}_category"].device_id or "")
    assert isinstance(own, dr.DeviceEntry)
    assert own.name == "Flur Sensor"
    values = hass.data[HUB_KEY].values[entry.entry_id]
    renamed = [
        dict(d, friendly_name="Bad Sensor") if d["ieee_address"] == SENSOR else d
        for d in _inventory()
    ]
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(renamed))
    await hass.async_block_till_done()
    own = devices.async_get(own.id)
    assert own is not None
    assert own.name == "Bad Sensor"
    category = er.async_get(hass).async_get(ids[f"{INSTANCE_ID}_{SENSOR}_category"].entity_id)
    assert category is not None
    state = hass.states.get(category.entity_id)
    assert state is not None
    assert state.name.startswith("Bad Sensor")
    # The MQTT integration creates the Zigbee2MQTT device later.
    mqtt_entry = hass.config_entries.async_entries("mqtt")[0]
    z2m_device = devices.async_get_or_create(
        config_entry_id=mqtt_entry.entry_id,
        identifiers={("mqtt", f"zigbee2mqtt_{SENSOR}")},
        name="Bad Sensor",
    )
    await hass.async_block_till_done()
    ids = _unique_ids(hass, entry)
    moved = {u: e for u, e in ids.items() if u.startswith(f"{INSTANCE_ID}_{SENSOR}_")}
    assert len(moved) == 3
    assert all(e.device_id == z2m_device.id for e in moved.values())
    assert devices.async_get(own.id) is None
    # Nothing was reloaded: the same values object still serves the entities.
    assert hass.data[HUB_KEY].values[entry.entry_id] is values
    assert hass.states.get(category.entity_id) is not None


async def test_two_instances_keep_separate_entities(hass: HomeAssistant, mqtt: Any) -> None:
    """Same device names in two instances give separate, stable unique ids."""
    first = await _setup(hass)
    second = await _setup(hass, make_entry("garage", SECOND_INSTANCE), base="garage")
    await _choose(hass, first, [LAMP])
    await _choose(hass, second, [LAMP])
    one, two = _unique_ids(hass, first), _unique_ids(hass, second)
    assert f"{INSTANCE_ID}_{LAMP}_category" in one
    assert f"{SECOND_INSTANCE}_{LAMP}_category" in two
    assert not set(one) & set(two)
    ids = {e.entity_id for e in (*one.values(), *two.values())}
    assert len(ids) == len(one) + len(two)
    # Unloading ends the MQTT subscriptions of both entries (no timer left behind).
    for entry in (first, second):
        assert await hass.config_entries.async_unload(entry.entry_id)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=10))
    await hass.async_block_till_done()


async def test_actions_check_the_caller(
    hass: HomeAssistant, mqtt: Any, hass_read_only_user: Any, hass_admin_user: Any
) -> None:
    """Reading for every user, tests and exports for admins and automations."""
    entry = await _setup(hass)
    user = Context(user_id=hass_read_only_user.id)
    rating = await hass.services.async_call(
        DOMAIN,
        "evaluate",
        {"config_entry_id": entry.entry_id},
        blocking=True,
        return_response=True,
        context=user,
    )
    assert rating is not None
    assert rating["counts"] is not None
    assert rating["network_state"] is None  # nothing rated yet
    for service, data in (
        ("test_device", {"ieee": LAMP, "wait": False}),
        ("test_network", {"config_entry_id": entry.entry_id, "wait": False}),
        ("export", {"config_entry_id": entry.entry_id}),
    ):
        with pytest.raises(Unauthorized):
            await hass.services.async_call(
                DOMAIN, service, data, blocking=True, return_response=True, context=user
            )
    admin = Context(user_id=hass_admin_user.id)
    exported = await hass.services.async_call(
        DOMAIN,
        "export",
        {"config_entry_id": entry.entry_id, "period": "1h"},
        blocking=True,
        return_response=True,
        context=admin,
    )
    assert exported is not None
    path = Path(str(exported["path"]))
    assert path.parent == Path(hass.config.path("azd", "exports"))
    size = await hass.async_add_executor_job(lambda: path.stat().st_size)
    assert size == exported["size"]
    # A battery device is accepted: asked at once, otherwise when it wakes up.
    started = await hass.services.async_call(
        DOMAIN,
        "test_device",
        {"ieee": SENSOR, "wait": False},
        blocking=True,
        return_response=True,
        context=admin,
    )
    assert started is not None
    assert started["started"] is True
    hub = hass.data[HUB_KEY]
    writer = Principal("test", "Test", frozenset(Permission))
    cancel = ApiRequest("1", "task/cancel", {"id": started["task_id"]})
    assert (await hub.core.api.handle(cancel, writer)).ok


async def test_automation_starts_a_test_and_uses_the_result(hass: HomeAssistant, mqtt: Any) -> None:
    """An automation runs a device test, waits and evaluates the answer."""
    entry = await _setup(hass)
    hub = hass.data[HUB_KEY]
    # One query per test keeps the test short.
    writer = Principal("test", "Test", frozenset(Permission))
    request = ApiRequest("1", "operations/settings/update", {"device_test_queries": 1})
    assert (await hub.core.api.handle(request, writer)).ok

    async def publish(_hass: HomeAssistant, topic: str, *_args: Any, **_kwargs: Any) -> None:
        # The lamp answers each query with its next state message.
        if topic == "zigbee2mqtt/Flur Lampe/get":
            hass.loop.call_later(
                0.05,
                async_fire_mqtt_message,
                hass,
                "zigbee2mqtt/Flur Lampe",
                json.dumps({"state": "ON"}),
            )

    stack = patch("custom_components.azd.transport.mqtt.async_publish", publish)
    stack.start()
    done = async_capture_events(hass, "azd_test_done")
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "triggers": [{"trigger": "event", "event_type": "azd_test_go"}],
                "actions": [
                    {
                        "action": "azd.test_device",
                        "data": {"ieee": LAMP, "config_entry_id": entry.entry_id, "timeout": 60},
                        "response_variable": "outcome",
                    },
                    {
                        "if": [
                            {
                                "condition": "template",
                                "value_template": "{{ outcome.task.result.failed == 0 }}",
                            }
                        ],
                        "then": [
                            {
                                "event": "azd_test_done",
                                "event_data": {
                                    "state": "{{ outcome.task.state }}",
                                    "answered": "{{ outcome.task.result.answered }}",
                                },
                            }
                        ],
                    },
                ],
            }
        },
    )
    hass.bus.async_fire("azd_test_go")
    for _ in range(200):
        await hass.async_block_till_done()
        if done:
            break
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=1))
        await asyncio.sleep(0.05)
    stack.stop()
    assert done, "the automation did not finish"
    assert done[0].data["state"] == "succeeded"
    assert int(done[0].data["answered"]) >= 1


def _diagnostic(
    etype: EventType, correlation_id: str | None = "corr-1", **details: Any
) -> DiagnosticEvent:
    return DiagnosticEvent(
        instance_id=INSTANCE_ID,
        type=etype,
        at=int(dt_util.utcnow().timestamp() * 1000),
        certainty=Certainty.OBSERVED,
        summary=f"{etype.value} of Flur Lampe",
        devices=(LAMP,),
        details=details,
        correlation_id=correlation_id,
    )


async def test_events_notifications_and_repairs(hass: HomeAssistant, mqtt: Any) -> None:
    """Bus event, persistent notification and Repairs issue are all used."""
    entry = await _setup(hass)
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "notifications": {"window_s": 0, "cooldown_min": 15}}
    )
    await hass.async_block_till_done()
    hub = hass.data[HUB_KEY]
    raw = async_capture_events(hass, "azd_event")
    sent = async_capture_events(hass, "azd_notification")
    logbook = async_capture_events(hass, "logbook_entry")
    monitor = hub.core.infrastructure.monitor
    monitor.state(INSTANCE_ID).incidents["mass_outage"] = Incident(
        "mass_outage", 1_767_225_600_000, "corr-1", (LAMP,)
    )
    with patch(
        "custom_components.azd.notifications.persistent_notification.async_create"
    ) as create:
        hub.core.services.events.publish(_diagnostic(EventType.MASS_OUTAGE, phase="start"))
        hub.core.services.events.publish(_diagnostic(EventType.CAPTURE_DISTURBED))
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
        await hass.async_block_till_done()
    mine = [e for e in raw if e.data["summary"].endswith("of Flur Lampe")]
    assert [e.data["type"] for e in mine] == ["mass_outage", "capture_disturbed"]
    assert mine[0].data["config_entry_id"] == entry.entry_id
    # Important events also go into the HA logbook, worded in the HA language.
    assert [e.data["domain"] for e in logbook] == [DOMAIN, DOMAIN]
    assert logbook[0].data["name"].startswith("AZD ")
    assert logbook[0].data["message"] == "Start: 1 devices offline together."
    assert len(sent) == 1
    assert sent[0].data["type"] == "mass_outage"
    assert sent[0].data["device_names"] == ["Flur Lampe"]
    create.assert_called_once()
    assert create.call_args.kwargs["notification_id"] == f"azd_{entry.entry_id}_mass_outage"
    # Worded from type and details, not the core's summary (HA language: English).
    message = create.call_args.args[1]
    assert "- Start: 1 devices offline together." in message
    assert "of Flur Lampe" not in message
    issue_id = f"incident_{entry.entry_id}_mass_outage"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is not None
    # The problem ends: the Repairs issue goes by itself.
    del monitor.state(INSTANCE_ID).incidents["mass_outage"]
    hub.core.services.events.publish(_diagnostic(EventType.MASS_OUTAGE, phase="end"))
    await hass.async_block_till_done()
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is None
    # Persistent notifications can be switched off; the bus event stays.
    hass.config_entries.async_update_entry(
        entry,
        options={**entry.options, "notifications": {"window_s": 0, "persistent": False}},
    )
    await hass.async_block_till_done()
    with patch(
        "custom_components.azd.notifications.persistent_notification.async_create"
    ) as create:
        hub.core.services.events.publish(_diagnostic(EventType.TEST_FAILED, None))
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
        await hass.async_block_till_done()
    assert [e.data["type"] for e in sent] == ["mass_outage", "test_failed"]
    create.assert_not_called()
    # A failed test is no logbook entry: only network and capture events are.
    assert len(logbook) == 3  # the end of the mass outage came in between


async def test_notification_cooldown_survives_a_restart(
    hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any]
) -> None:
    """The cool-down is kept in .storage/azd.notifications, written late and
    only after a notification, and holds after Home Assistant restarted."""
    entry = await _setup(hass)
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "notifications": {"window_s": 0, "cooldown_min": 15}}
    )
    await hass.async_block_till_done()
    sent = async_capture_events(hass, "azd_notification")
    with patch("custom_components.azd.notifications.persistent_notification.async_create"):
        hass.data[HUB_KEY].core.services.events.publish(_diagnostic(EventType.TEST_FAILED, None))
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
        await hass.async_block_till_done()
    assert len(sent) == 1
    # Not written at once; the delayed write follows.
    assert "azd.notifications" not in hass_storage
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=40))
    await hass.async_block_till_done()
    kept = hass_storage["azd.notifications"]["data"]["entries"][entry.entry_id]
    assert set(kept) == {"test_failed"}

    # Restart: entry and hub stop, the hub starts again from the store.
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    await async_stop_hub(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    notifier = hass.data[HUB_KEY].notifications[entry.entry_id].notifier
    assert notifier.sent_times() == kept
    with patch("custom_components.azd.notifications.persistent_notification.async_create"):
        hass.data[HUB_KEY].core.services.events.publish(_diagnostic(EventType.TEST_FAILED, None))
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=70))
        await hass.async_block_till_done()
    assert len(sent) == 1  # still in the cool-down of the notification before the restart
    assert notifier.next_due() == kept["test_failed"] + 15 * 60_000


async def test_notification_options_are_validated(hass: HomeAssistant, mqtt: Any) -> None:
    entry = await _setup(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "notifications"}
    )
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "enabled": True,
            "persistent": False,
            "types": ["rating_changed", "mass_outage"],
            "min_severity": "critical",
            "cooldown_min": 30,
            "window_s": 120,
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    stored = entry.options["notifications"]
    assert stored["types"] == ["mass_outage", "rating_changed"]
    assert stored["persistent"] is False
    notifier = hass.data[HUB_KEY].notifications[entry.entry_id]
    assert notifier.notifier.settings.cooldown_min == 30
    assert notifier.persistent is False


async def test_notifications_follow_the_language_of_home_assistant(
    hass: HomeAssistant, mqtt: Any
) -> None:
    """Title, header and event summaries in German; unknown details keep the core text."""
    await hass.config.async_update(language="de")
    entry = await _setup(hass)
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "notifications": {"window_s": 0}}
    )
    await hass.async_block_till_done()
    hub = hass.data[HUB_KEY]
    with patch(
        "custom_components.azd.notifications.persistent_notification.async_create"
    ) as create:
        hub.core.services.events.publish(
            _diagnostic(EventType.RATING_CHANGED, None, from_level="normal", to_level="critical")
        )
        hub.core.services.events.publish(
            _diagnostic(EventType.INFRASTRUCTURE_PROBLEM, "corr-2", kind="unknown_kind")
        )
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
        await hass.async_block_till_done()
    messages = {c.kwargs["notification_id"]: c.args[1] for c in create.call_args_list}
    rating = messages[f"azd_{entry.entry_id}_rating_changed"]
    assert "Kategorie" in rating
    assert "- Bewertung geändert: unauffällig → kritisch." in rating
    assert "Geräte: Flur Lampe" in rating
    problem = messages[f"azd_{entry.entry_id}_infrastructure_problem"]
    assert "- infrastructure_problem of Flur Lampe" in problem


def test_notification_texts_have_the_same_keys_in_both_languages() -> None:
    assert set(TEXTS["de"]) == set(TEXTS["en"])
    for lang in ("de", "en"):
        for key, template in TEXTS[lang].items():
            # Same placeholders in both languages.
            assert re.findall(r"{(\w+)}", template) == re.findall(r"{(\w+)}", TEXTS["en"][key])


def test_firmware_change_is_worded_and_logged() -> None:
    event = _diagnostic(
        EventType.FIRMWARE_CHANGED,
        None,
        from_revision="20230507",
        from_release=None,
        to_revision="20240710",
        to_release="2.7.8",
    )
    assert event_summary(event, "de") == (
        "Neue Firmware am Coordinator: 20230507 → 2.7.8 (20240710)."
    )
    assert event_summary(event, "en") == ("New coordinator firmware: 20230507 → 2.7.8 (20240710).")
    assert EventType.FIRMWARE_CHANGED in LOGBOOK_TYPES
