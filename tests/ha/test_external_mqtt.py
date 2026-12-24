"""AZD against Zigbee2MQTT in Docker and external brokers.

Runs only from scripts/extern-mqtt-pruefen.sh, which starts the containers and sets
``AZD_EXTERN_BROKER_PORT``; otherwise skipped. Home Assistant's real MQTT integration
connects to broker A (only reachable on 127.0.0.1). On it: Zigbee2MQTT ``zigbee2mqtt``
and ``haus/zigbee``; ``extern/z2m`` runs on broker B in another network and reaches
broker A through a mosquitto bridge. No radio: the test adapter replaces only the stick.
"""

from __future__ import annotations

import asyncio
import os
import re
from collections.abc import AsyncGenerator, Callable
from pathlib import Path
from typing import Any

import pytest
from homeassistant.components import mqtt
from homeassistant.config_entries import SOURCE_MQTT, SOURCE_USER, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd.azd_core.api import ApiRequest
from custom_components.azd.azd_core.collector_install import COLLECTOR_NAME, load_bundle
from custom_components.azd.azd_core.ports import Permission, Principal
from custom_components.azd.const import CONF_BASE_TOPIC, CONF_INSTANCE_ID, DOMAIN
from custom_components.azd.hub import HUB_KEY, async_stop_hub
from custom_components.azd.transport import discover_instances

PORT = os.environ.get("AZD_EXTERN_BROKER_PORT")
ON_BROKER_A = ("haus/zigbee", "zigbee2mqtt")
BRIDGED = "extern/z2m"
ALL = (BRIDGED, *ON_BROKER_A)
ADMIN = Principal("extern", "Extern", frozenset({Permission.READ, Permission.WRITE}))

pytestmark = [
    pytest.mark.skipif(
        PORT is None, reason="needs the containers of scripts/extern-mqtt-pruefen.sh"
    ),
    pytest.mark.timeout(300),
]


@pytest.fixture
async def broker(hass: HomeAssistant, socket_enabled: None) -> AsyncGenerator[MockConfigEntry]:
    """HA's real MQTT integration on broker A; waits until every Zigbee2MQTT answers."""
    # The MQTT integration reads the YAML configuration on setup; an empty one suffices.
    await hass.async_add_executor_job(Path(hass.config.path("configuration.yaml")).touch)
    entry = MockConfigEntry(domain="mqtt", data={"broker": "127.0.0.1", "port": int(PORT or 0)})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    assert await mqtt.async_wait_for_mqtt_client(hass)
    await _until(lambda: mqtt.is_connected(hass), 10)
    # The containers may still be starting: wait for all three bridge/info messages.
    deadline = asyncio.get_running_loop().time() + 120
    while True:
        found = {i.base_topic for i in await discover_instances(hass, 2.0)}
        if set(ALL) <= found or asyncio.get_running_loop().time() > deadline:
            break
        await asyncio.sleep(1)
    assert set(ALL) <= found, f"Zigbee2MQTT not up: {sorted(found)}"
    yield entry
    await async_stop_hub(hass)
    for azd in hass.config_entries.async_entries(DOMAIN):
        await hass.config_entries.async_unload(azd.entry_id)
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()


async def _until(check: Callable[[], bool], timeout_s: float) -> None:
    deadline = asyncio.get_running_loop().time() + timeout_s
    while not check():
        if asyncio.get_running_loop().time() > deadline:
            raise AssertionError("condition not met in time")
        await asyncio.sleep(0.1)


def _instance(hass: HomeAssistant, base: str) -> dict[str, Any]:
    status = hass.data[HUB_KEY].core.status()
    found: dict[str, Any] = next(i for i in status["instances"] if i["base_topic"] == base)
    return found


def _online(hass: HomeAssistant, base: str) -> bool:
    if HUB_KEY not in hass.data:
        return False
    mirror = hass.data[HUB_KEY].core.bridge_mirror(_instance(hass, base)["id"])
    return mirror.state == "online" and mirror.info is not None


async def _start(hass: HomeAssistant) -> Any:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.MENU
    return result


async def _call(hass: HomeAssistant, command: str, **params: Any) -> tuple[Any, str | None]:
    core = hass.data[HUB_KEY].core
    response = await core.api.handle(ApiRequest("1", command, params), ADMIN)
    return response.result, (response.error.code.value if response.error else None)


async def test_discovery_finds_every_instance_on_the_broker(
    hass: HomeAssistant, broker: MockConfigEntry
) -> None:
    """MQTT discovery and the automatic step see all base topics, bridged ones included."""
    # HA's own MQTT discovery (manifest topics) started a confirm flow per instance.
    await hass.async_block_till_done()
    discovered = {
        flow["context"]["unique_id"]
        for flow in hass.config_entries.flow.async_progress_by_handler(DOMAIN)
        if flow["context"]["source"] == SOURCE_MQTT
    }
    assert set(ALL) <= discovered

    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "auto"}
    )
    assert result["step_id"] == "auto"
    schema = result["data_schema"]
    assert schema is not None
    options = {o["value"]: o["label"] for o in schema.schema[CONF_BASE_TOPIC].config["options"]}
    assert set(ALL) <= set(options)
    # The label names the Zigbee2MQTT version and the coordinator from bridge/info.
    assert re.search(r"\b2\.\d+\.\d+", options["haus/zigbee"])
    assert "no-radio test adapter" in options["haus/zigbee"]
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_BASE_TOPIC: "haus/zigbee"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    entry = result["result"]
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    await _until(lambda: _online(hass, "haus/zigbee"), 30)
    instance = _instance(hass, "haus/zigbee")
    assert instance["connection"]["connected"] is True
    assert instance["transport"] == "production"
    # The pending discovery of the same instance is gone once the entry exists.
    pending = {
        flow["context"]["unique_id"]
        for flow in hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    }
    assert "haus/zigbee" not in pending


async def test_manual_setup_with_other_base_topics_and_two_instances(
    hass: HomeAssistant, broker: MockConfigEntry
) -> None:
    """Manual setup: an unknown topic is questioned, the bridged instance is accepted."""
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_BASE_TOPIC: "nobody/here"}
    )
    assert result["errors"] == {CONF_BASE_TOPIC: "no_answer"}
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_BASE_TOPIC: BRIDGED, "name": "Extern"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_TOPIC] == BRIDGED
    await hass.async_block_till_done()

    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_BASE_TOPIC: "zigbee2mqtt"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()

    entries = hass.config_entries.async_entries(DOMAIN)
    assert len(entries) == 2
    assert len({e.data[CONF_INSTANCE_ID] for e in entries}) == 2
    await _until(lambda: _online(hass, BRIDGED) and _online(hass, "zigbee2mqtt"), 30)
    # Each instance mirrors only its own Zigbee2MQTT.
    core = hass.data[HUB_KEY].core
    ids = {base: _instance(hass, base)["id"] for base in (BRIDGED, "zigbee2mqtt")}
    assert core.bridge_mirror(ids[BRIDGED]).base_topic == BRIDGED
    assert core.bridge_mirror(ids["zigbee2mqtt"]).base_topic == "zigbee2mqtt"


async def test_collector_install_through_the_bridge(
    hass: HomeAssistant, broker: MockConfigEntry
) -> None:
    """Install and remove the collector on Zigbee2MQTT behind broker B (request and answer
    cross the bridge); the other instance on broker A stays untouched."""
    for base in (BRIDGED, "zigbee2mqtt"):
        result = await _start(hass)
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"next_step_id": "manual"}
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: base}
        )
        assert result["type"] is FlowResultType.CREATE_ENTRY
        await hass.async_block_till_done()
    await _until(lambda: _online(hass, BRIDGED), 30)
    bundle = load_bundle()
    assert bundle is not None
    target = _instance(hass, BRIDGED)["id"]
    await _until(lambda: _instance(hass, BRIDGED)["collector_install"]["extensions_known"], 30)
    status = _instance(hass, BRIDGED)["collector_install"]
    assert status["blocked"] is None
    assert status["state"] == "not_installed"

    result, code = await _call(
        hass, "collector/install", instance_id=target, version=bundle.version
    )
    assert code is None, code
    assert result["phase"] == "confirmed", result
    status = _instance(hass, BRIDGED)["collector_install"]
    assert (status["installed"] or {}).get("sha256") == bundle.sha256
    assert status["running_version"] == bundle.version
    assert status["state"] == "current"
    # The instance on broker A did not get the collector.
    other = _instance(hass, "zigbee2mqtt")["collector_install"]
    assert other["state"] == "not_installed"

    result, code = await _call(hass, "collector/remove", instance_id=target)
    assert code is None, code
    assert result["phase"] == "confirmed", result
    status = _instance(hass, BRIDGED)["collector_install"]
    assert status["state"] == "not_installed"
    assert COLLECTOR_NAME not in str(status["other_copies"])


async def test_home_assistant_has_only_one_broker(
    hass: HomeAssistant, broker: MockConfigEntry
) -> None:
    """HA's MQTT integration allows one entry; AZD reaches other brokers only by a bridge."""
    result = await hass.config_entries.flow.async_init("mqtt", context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "single_instance_allowed"
