"""ZHA as data source, with the real ZHA integration on a made-up radio (``zha_radio``)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator
from typing import Any
from unittest.mock import Mock, PropertyMock, patch

import pytest
import zigpy.types as t
from homeassistant.components.zha.helpers import get_zha_gateway_proxy
from homeassistant.config_entries import SOURCE_RECONFIGURE, SOURCE_USER, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd.azd_core.api import ApiRequest
from custom_components.azd.azd_core.model import EventQuery, EventType
from custom_components.azd.azd_core.ports import Permission, Principal
from custom_components.azd.const import (
    CONF_BACKEND,
    CONF_BASE_TOPIC,
    CONF_ENTITY_DEVICES,
    CONF_INSTANCE_ID,
    CONF_ZHA_EXTENDED,
    DOMAIN,
)
from custom_components.azd.diagnostics import async_get_config_entry_diagnostics
from custom_components.azd.hub import HUB_KEY
from custom_components.azd.zha import TESTED_VERSIONS, zha_version

from .conftest import INSTANCE_ID, make_entry
from .zha_radio import COORDINATOR, KEY, ROUTER, SENSOR, FakeRadio, add_zha, fake_radio, scan

ZHA_ID = "00000000-0000-4000-8000-0000000000b2"
READER = Principal("test", "Test", frozenset({Permission.READ}))
PROXY = "homeassistant.components.zha.helpers.ZHADeviceProxy"


def azd(ieee: str) -> str:
    return "0x" + ieee.replace(":", "")


@pytest.fixture
async def radio(hass: HomeAssistant) -> AsyncGenerator[FakeRadio]:
    async with fake_radio() as found:
        yield found
        for domain in (DOMAIN, "zha"):
            for entry in hass.config_entries.async_entries(domain):
                if entry.state is ConfigEntryState.LOADED:
                    await hass.config_entries.async_unload(entry.entry_id)
        await settle(hass)


async def settle(hass: HomeAssistant) -> None:
    """Wait for the readings of ZHA; the MQTT workers of the core never end."""
    await hass.async_block_till_done()
    hub = hass.data.get(HUB_KEY)
    for reader in hub.zha.values() if hub is not None else ():
        while reader._task is not None and not reader._task.done():
            await asyncio.wait({reader._task})
    await hass.async_block_till_done()


async def add_azd(hass: HomeAssistant, *, extended: bool, **options: Any) -> MockConfigEntry:
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="ZHA",
        unique_id="zha:network",
        data={CONF_BASE_TOPIC: "zha:network", CONF_INSTANCE_ID: ZHA_ID, CONF_BACKEND: "zha"},
        options={CONF_ZHA_EXTENDED: extended, **options},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    return entry


async def read(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    """One more reading, as every minute."""
    hass.data[HUB_KEY].zha[entry.entry_id].request()
    await settle(hass)


async def ask(hass: HomeAssistant, command: str, **params: Any) -> Any:
    request = ApiRequest("1", command, {"instance_id": ZHA_ID, **params})
    answer = await hass.data[HUB_KEY].core.api.handle(request, READER)
    assert answer.error is None, answer.error
    return answer.result


def status(hass: HomeAssistant, instance_id: str = ZHA_ID) -> dict[str, Any]:
    found = hass.data[HUB_KEY].core.status()["instances"]
    result: dict[str, Any] = next(i for i in found if i["id"] == instance_id)
    return result


async def events(hass: HomeAssistant, kind: EventType) -> list[Any]:
    storage = hass.data[HUB_KEY].core.services.storage
    return list((await storage.list_events(EventQuery(instance_id=ZHA_ID, types=(kind,)))).events)


# -- setup --------------------------------------------------------------------------------


async def test_setup_without_mqtt_leads_to_zha(hass: HomeAssistant, radio: FakeRadio) -> None:
    """Only ZHA in Home Assistant; the extended diagnosis is off unless chosen."""
    zha = await add_zha(hass)
    before = (dict(zha.data), dict(zha.options))
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert (result["type"], result["step_id"]) == (FlowResultType.FORM, "zha")
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "ZHA"
    assert result["data"][CONF_BACKEND] == "zha"
    assert result["options"] == {CONF_ZHA_EXTENDED: False}
    await settle(hass)
    assert result["result"].state is ConfigEntryState.LOADED
    assert (dict(zha.data), dict(zha.options)) == before
    # There is one ZHA network: a second entry is not offered.
    again = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert again["reason"] == "mqtt_missing"
    change = await hass.config_entries.flow.async_init(
        DOMAIN,
        context={"source": SOURCE_RECONFIGURE, "entry_id": result["result"].entry_id},
    )
    assert change["reason"] == "zha_no_base_topic"


async def test_setup_offers_both(hass: HomeAssistant, mqtt: Any, radio: FakeRadio) -> None:
    await add_zha(hass)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["menu_options"] == ["auto", "manual", "zha"]
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "zha"}
    )
    assert result["step_id"] == "zha"
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_ZHA_EXTENDED: True}
    )
    assert result["options"] == {CONF_ZHA_EXTENDED: True}
    await settle(hass)


async def test_setup_without_any_network(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["reason"] == "mqtt_missing"


async def test_extended_is_checked_before_it_is_turned_on(
    hass: HomeAssistant, radio: FakeRadio
) -> None:
    zha = await add_zha(hass)
    entry = await add_azd(hass, extended=False)
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    assert flow["menu_options"] == ["general", "entities", "notifications", "zha"]
    flow = await hass.config_entries.options.async_configure(
        flow["flow_id"], {"next_step_id": "zha"}
    )
    with patch(f"{PROXY}.zha_device_info", PropertyMock(side_effect=AttributeError("gone"))):
        flow = await hass.config_entries.options.async_configure(
            flow["flow_id"], {CONF_ZHA_EXTENDED: True}
        )
    assert flow["errors"] == {CONF_ZHA_EXTENDED: "zha_unreadable"}
    await hass.config_entries.async_unload(zha.entry_id)
    flow = await hass.config_entries.options.async_configure(
        flow["flow_id"], {CONF_ZHA_EXTENDED: True}
    )
    assert flow["errors"] == {CONF_ZHA_EXTENDED: "zha_not_running"}
    await hass.config_entries.async_setup(zha.entry_id)
    await settle(hass)
    assert status(hass)["zha"]["extended"] is False
    flow = await hass.config_entries.options.async_configure(
        flow["flow_id"], {CONF_ZHA_EXTENDED: True}
    )
    assert flow["type"] is FlowResultType.CREATE_ENTRY
    await settle(hass)
    # Read at once, without a restart; another part of the options keeps the choice.
    assert status(hass)["zha"]["extended"] is True
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    flow = await hass.config_entries.options.async_configure(
        flow["flow_id"], {"next_step_id": "general"}
    )
    await hass.config_entries.options.async_configure(flow["flow_id"], {"name": "ZHA"})
    assert entry.options[CONF_ZHA_EXTENDED] is True


# -- data ---------------------------------------------------------------------------------


async def test_basic_reads_only_the_registries(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    with patch(
        f"{PROXY}.zha_device_info", PropertyMock(side_effect=AssertionError("internal access"))
    ):
        await add_azd(hass, extended=False)
    devices = {d["ieee"]: d for d in await ask(hass, "device/list")}
    assert set(devices) == {azd(COORDINATOR), azd(ROUTER), azd(SENSOR)}
    assert devices[azd(COORDINATOR)]["type"] == "Coordinator"
    assert devices[azd(ROUTER)]["name"] == "Example Plug"
    assert devices[azd(ROUTER)]["type"] is None
    assert devices[azd(ROUTER)]["linkquality"] is None
    found = status(hass)
    assert found["backend"] == "zha"
    assert found["zha"]["missing"] == []
    assert found["zha"]["radio"] == "znp"
    assert (await ask(hass, "device/get", ieee=azd(ROUTER)))["availability"]["value"] == "online"


async def test_extended_reads_types_values_and_tables(
    hass: HomeAssistant, radio: FakeRadio
) -> None:
    await add_zha(hass)
    sent = len(radio.sent)
    await add_azd(hass, extended=True)
    found = status(hass)
    assert found["zha"]["missing"] == []
    # A Home Assistant newer than AZD may bring a version AZD does not know yet.
    assert found["zha"]["version_tested"] is (zha_version() in TESTED_VERSIONS)
    assert found["bridge"]["coordinator"]["type"] == "CC2652"
    assert found["bridge"]["network"]["channel"] == 15
    devices = {d["ieee"]: d for d in await ask(hass, "device/list")}
    assert devices[azd(ROUTER)]["type"] == "Router"
    assert devices[azd(SENSOR)]["type"] == "EndDevice"
    assert devices[azd(SENSOR)]["linkquality"] == 120
    graph = await ask(hass, "network_map/get")
    nodes = {n["ieee"]: n for n in graph["nodes"]}
    assert nodes[azd(SENSOR)]["parent"]["value"] == azd(ROUTER)
    assert {e["kind"] for e in graph["edges"]} == {"possible"}
    # Reading sends nothing.
    assert len(radio.sent) == sent


async def test_no_key_anywhere(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    text = json.dumps(
        [
            hass.data[HUB_KEY].core.status(),
            await async_get_config_entry_diagnostics(hass, entry),
            await ask(hass, "network_map/get"),
        ],
        default=str,
    ).lower()
    for form in (KEY.hex(), ":".join(f"{b:02x}" for b in KEY), str(list(KEY)), "network_key"):
        assert form not in text


async def test_another_version_is_named(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    with patch("custom_components.azd.zha.zha_version", return_value="9.9.9"):
        await add_azd(hass, extended=False)
    assert status(hass)["zha"]["version_tested"] is False


async def test_unknown_version_is_no_warning(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    with patch("custom_components.azd.zha.zha_version", return_value=None):
        await add_azd(hass, extended=False)
    assert status(hass)["zha"]["version_tested"] is None


async def test_new_scan_new_way_and_last_hop(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    core = hass.data[HUB_KEY].core
    table = core.network_map.tables(ZHA_ID)[azd(ROUTER)]
    assert table.exact is False
    await read(hass, entry)
    assert core.network_map.tables(ZHA_ID)[azd(ROUTER)].at == table.at
    scan(radio.app)
    radio.device(SENSOR).relays = t.Relays([t.NWK(0x1111)])
    radio.frame(0x2222, 0x1111)
    await read(hass, entry)
    after = core.network_map.tables(ZHA_ID)[azd(ROUTER)]
    assert after.exact is True
    assert after.at > table.at
    route = await ask(hass, "routing/device", ieee=azd(SENSOR), period="1h")
    text = json.dumps(route)
    assert "route_record" in text
    assert "last_hop" in text
    # A route record deleted by ZHA is no new way.
    radio.device(SENSOR).relays = None
    await read(hass, entry)


async def test_area_entities_and_device(hass: HomeAssistant, radio: FakeRadio) -> None:
    """The area of the device itself, and AZD's entities on the device ZHA created."""
    await add_zha(hass)
    registry = dr.async_get(hass)
    areas = ar.async_get(hass)
    plug = next(iter(registry.async_get_devices(identifiers={("zha", ROUTER)})))
    stick = next(iter(registry.async_get_devices(identifiers={("zha", COORDINATOR)})))
    registry.async_update_device(plug.id, area_id=areas.async_create("Kitchen").id)
    registry.async_update_device(stick.id, area_id=areas.async_create("Rack").id)
    chosen = {azd(ROUTER): {"name": "Example Plug", "router": True}}
    entry = await add_azd(hass, extended=True, **{CONF_ENTITY_DEVICES: chosen})
    devices = {d["ieee"]: d for d in await ask(hass, "device/list")}
    assert devices[azd(ROUTER)]["area"] == "Kitchen"
    assert devices[azd(SENSOR)]["area"] is None
    own = [
        e
        for e in er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
        if e.unique_id.startswith(f"{ZHA_ID}_{azd(ROUTER)}")
    ]
    assert own
    assert {e.device_id for e in own} == {plug.id}


# -- failures and restarts -------------------------------------------------------------------


async def test_reload_of_zha_is_a_restart_and_listeners_move_along(
    hass: HomeAssistant, radio: FakeRadio
) -> None:
    zha = await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    first = hass.data[HUB_KEY].zha[entry.entry_id]._session
    assert first is not None
    assert await hass.config_entries.async_reload(zha.entry_id)
    await settle(hass)
    assert first.unsubscribe == []
    second = hass.data[HUB_KEY].zha[entry.entry_id]._session
    assert second is not None
    assert second is not first
    assert second.gateway is not first.gateway
    await hass.data[HUB_KEY].core.infrastructure.monitor.evaluate(ZHA_ID)
    assert len(await events(hass, EventType.ZHA_RESTARTED)) == 1
    assert status(hass)["zha"]["online"] is True
    assert len(await ask(hass, "device/list")) == 3
    radio.frame(0x2222, 0x1111)
    await read(hass, entry)
    route = await ask(hass, "routing/device", ieee=azd(SENSOR), period="1h")
    assert "last_hop" in json.dumps(route)


async def test_zha_that_cannot_start(hass: HomeAssistant, radio: FakeRadio) -> None:
    """The stick is gone: an own problem, the devices stay and are not rated as failed."""
    zha = await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    radio.fail = True
    await hass.config_entries.async_reload(zha.entry_id)
    await settle(hass)
    assert zha.state is ConfigEntryState.SETUP_RETRY
    await read(hass, entry)
    assert status(hass)["zha"]["online"] is False
    core = hass.data[HUB_KEY].core
    await core.infrastructure.monitor.evaluate(ZHA_ID)
    assert [o["kind"] for o in core.infrastructure.monitor.overrides(ZHA_ID)] == ["zha_offline"]
    assert len(await ask(hass, "device/list")) == 3
    radio.fail = False


async def test_unavailable_device(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    entry = await add_azd(hass, extended=False)
    hass.states.async_set("switch.example_plug", "unavailable")
    await read(hass, entry)
    plug = await ask(hass, "device/get", ieee=azd(ROUTER))
    assert plug["availability"]["value"] == "offline"


async def test_device_removed_in_zha_is_not_missing(hass: HomeAssistant, radio: FakeRadio) -> None:
    await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    outages = hass.data[HUB_KEY].core.outages
    total = hass.states.get("sensor.azd_devices_total")
    assert total is not None
    # Gone without a word, as after a lost database.
    radio.app.devices.pop(t.EUI64.convert(SENSOR))
    session = hass.data[HUB_KEY].zha[entry.entry_id]._session
    assert session is not None
    session.gateway._devices.pop(t.EUI64.convert(SENSOR))
    get_zha_gateway_proxy(hass).device_proxies.pop(t.EUI64.convert(SENSOR))
    await read(hass, entry)
    assert set(outages.missing(ZHA_ID)) == {azd(SENSOR)}
    # Removed by the user.
    session.gateway.device_removed(radio.device(ROUTER))
    await read(hass, entry)
    assert azd(ROUTER) not in hass.data[HUB_KEY].core.inventory(ZHA_ID).devices
    assert set(outages.missing(ZHA_ID)) == {azd(SENSOR)}


@pytest.mark.parametrize(
    ("target", "missing"),
    [
        ("homeassistant.components.zha.helpers.get_zha_gateway_proxy", {"gateway"}),
        (f"{PROXY}.zha_device_info", {"neighbors", "routes"}),
    ],
)
async def test_changed_zha_keeps_the_basic_data(
    hass: HomeAssistant, radio: FakeRadio, target: str, missing: set[str]
) -> None:
    """What AZD reads internally is gone in a new version: named, the rest goes on."""
    await add_zha(hass)
    broken: Any = (
        PropertyMock(side_effect=AttributeError("gone"))
        if target.startswith(PROXY)
        else Mock(side_effect=AttributeError("gone"))
    )
    with patch(target, broken):
        await add_azd(hass, extended=True)
        assert missing <= set(status(hass)["zha"]["missing"])
        assert len(await ask(hass, "device/list")) == 3


async def test_a_failing_zha_leaves_zigbee2mqtt_alone(
    hass: HomeAssistant, mqtt: Any, radio: FakeRadio
) -> None:
    """Both networks side by side; reading ZHA fails in every way it can."""
    await add_zha(hass)
    other = make_entry()
    other.add_to_hass(hass)
    assert await hass.config_entries.async_setup(other.entry_id)
    with patch("custom_components.azd.zha.registry_devices", side_effect=RuntimeError("broken")):
        entry = await add_azd(hass, extended=True)
        await read(hass, entry)
    assert other.state is ConfigEntryState.LOADED
    found = status(hass, INSTANCE_ID)
    assert found["backend"] == "zigbee2mqtt"
    assert "zha" not in found or found["zha"] is None
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert status(hass, INSTANCE_ID)["features"]
    await read_again(hass, entry)


async def read_again(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    """Set the entry up again: it carries on."""
    assert await hass.config_entries.async_setup(entry.entry_id)
    await settle(hass)
    assert len(await ask(hass, "device/list")) == 3


async def test_removed_zha(hass: HomeAssistant, radio: FakeRadio) -> None:
    zha = await add_zha(hass)
    entry = await add_azd(hass, extended=True)
    await hass.config_entries.async_remove(zha.entry_id)
    await settle(hass)
    assert status(hass)["zha"]["online"] is False
    assert entry.state is ConfigEntryState.LOADED


async def test_start_before_zha_is_no_outage(hass: HomeAssistant, radio: FakeRadio) -> None:
    """AZD may be set up first at the start of Home Assistant."""
    from homeassistant.core import CoreState

    hass.set_state(CoreState.starting)
    zha = MockConfigEntry(domain="zha", data={"radio_type": "znp"})
    zha.add_to_hass(hass)
    await add_azd(hass, extended=True)
    assert status(hass)["zha"]["online"] is None
    assert await events(hass, EventType.COMMUNICATION_INTERRUPTED) == []
    hass.set_state(CoreState.running)
