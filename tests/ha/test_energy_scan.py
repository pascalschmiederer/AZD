"""In Home Assistant: the Supervisor way of the energy scan, with test doubles only.

The Supervisor client is a mock whose stop and start publish ``bridge/state`` like the
Zigbee2MQTT add-on; the coordinator is the simulated Z-Stack coordinator on
127.0.0.1. Nothing reaches a Supervisor, an add-on or a radio.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers.hassio import is_hassio
from pytest_homeassistant.common import async_fire_mqtt_message

from azd_testing.znp_sim import SimulatedCoordinator
from custom_components.azd.azd_core.energy_scan.store import STATE_FILE
from custom_components.azd.const import DOMAIN
from custom_components.azd.hub import HUB_KEY, async_stop_hub

from .conftest import INSTANCE_ID, make_entry

SLUG = "abc123_zigbee2mqtt"
ADDONS = [{"slug": SLUG, "name": "Zigbee2MQTT", "state": "started"}]


class FakeAddons:
    """``SupervisorClient.addons`` double that behaves like the add-on."""

    def __init__(self, hass: HomeAssistant, state: str = "started") -> None:
        self.hass = hass
        self.state = state
        self.calls: list[str] = []

    async def addon_info(self, slug: str) -> Any:
        self.calls.append(f"info {slug}")
        return SimpleNamespace(state=self.state)

    async def stop_addon(self, slug: str) -> None:
        self.calls.append(f"stop {slug}")
        self.state = "stopped"
        async_fire_mqtt_message(self.hass, "zigbee2mqtt/bridge/state", '{"state":"offline"}')

    async def start_addon(self, slug: str) -> None:
        self.calls.append(f"start {slug}")
        self.state = "started"
        async_fire_mqtt_message(self.hass, "zigbee2mqtt/bridge/state", '{"state":"online"}')


def _patches(addons: FakeAddons) -> Any:
    client = SimpleNamespace(addons=addons)
    return (
        patch("custom_components.azd.supervisor.is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_supervisor_client", return_value=client),
        patch("homeassistant.components.hassio.get_addons_list", return_value=ADDONS),
    )


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def _setup(hass: HomeAssistant) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()


async def test_supervisor_way_scans_and_restarts_the_add_on(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, socket_enabled: None
) -> None:
    coordinator = SimulatedCoordinator()
    await coordinator.start()
    addons = FakeAddons(hass)
    p1, p2, p3 = _patches(addons)
    with p1, p2, p3:
        await _setup(hass)
        core = hass.data[HUB_KEY].core
        core.energy_scan.time_scale = 0.05
        client = await hass_ws_client(hass)
        status = (await _command(client, "energy_scan/status"))["result"]
        assert status["ways"] == ["ha_supervisor"]
        assert status["instances"][0]["reason"] == "not_set_up"  # nothing built in
        settings = (await _command(client, "energy_scan/settings"))["result"]
        assert settings["candidates"]["ha_supervisor"][0]["target"] == SLUG
        setup = {"service": {"kind": "ha_supervisor", "addon": SLUG}, "coordinator": None}
        changed = await _command(
            client, "energy_scan/settings/update", instances={INSTANCE_ID: setup}
        )
        assert changed["ok"], changed
        info = {
            "coordinator": {"type": "zStack3x0"},
            "network": {"channel": 20},
            "config": {"serial": {"port": coordinator.address}},
        }
        async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/info", json.dumps(info))
        async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", '{"state":"online"}')
        await hass.async_block_till_done()
        started = await _command(
            client, "energy_scan/start", instance_id=INSTANCE_ID, confirm=True, name="Test"
        )
        assert started["ok"], started
        task_id = started["result"]["task"]["id"]
        async with asyncio.timeout(10):
            while True:
                task = (await _command(client, "task/get", id=task_id))["result"]
                if task["state"] not in ("waiting", "running"):
                    break
                await asyncio.sleep(0.05)
        assert task["state"] == "succeeded", task
        assert addons.calls.index(f"stop {SLUG}") < addons.calls.index(f"start {SLUG}")
        listed = (await _command(client, "energy_scan/list", instance_id=INSTANCE_ID))["result"]
        assert listed["scans"][0]["name"] == "Test"
        assert listed["scans"][0]["channel"] == 20
        # no Home Assistant action starts an energy scan.
        assert set(hass.services.async_services().get(DOMAIN, {})) == {
            "evaluate",
            "export",
            "test_device",
            "test_network",
            "confirm_missing",
        }
        await async_stop_hub(hass)
    await coordinator.stop()


def _write_interrupted(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    entry = {
        "task_id": "t1",
        "service": {"kind": "ha_supervisor", "addon": SLUG},
        "original_state": "running",
        "planned": "stop_start",
        "stage": "stopped",
        "created_at": 1,
        "stopped_at": 2,
    }
    (folder / STATE_FILE).write_text(
        json.dumps(
            {
                "version": 1,
                "installation_id": "abcdef0123456789",
                "scans": [],
                "interventions": {INSTANCE_ID: entry},
                "last_interruption": {},
            }
        )
    )


async def test_restart_of_home_assistant_during_a_scan_brings_the_add_on_back(
    hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any]
) -> None:
    """The state file says AZD stopped the add-on; the next start starts it again."""
    folder = Path(hass.config.path("azd"))
    await hass.async_add_executor_job(_write_interrupted, folder)
    addons = FakeAddons(hass, state="stopped")
    p1, p2, p3 = _patches(addons)
    with p1, p2, p3:
        await _setup(hass)
        core = hass.data[HUB_KEY].core
        core.energy_scan.time_scale = 0.05
        # The recovery starts during setup and may fire "online" before AZD has
        # subscribed. Zigbee2MQTT publishes bridge/state retained, so the broker
        # delivers it again after subscribing; repeat it here like the broker would.
        async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", '{"state":"online"}', retain=True)
        await core.energy_scan.settle()
        await hass.async_block_till_done()
        assert f"start {SLUG}" in addons.calls
        text = await hass.async_add_executor_job((folder / STATE_FILE).read_text)
        assert json.loads(text)["interventions"] == {}
        await async_stop_hub(hass)


async def test_without_supervisor_no_way_is_offered(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_storage: dict[str, Any]
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    status = (await _command(client, "energy_scan/status"))["result"]
    assert status["ways"] == []
    instance = status["instances"][0]
    assert (instance["state"], instance["reason"]) == ("unsupported", "no_way")
    changed = await _command(client, "energy_scan/settings/update", recommend_min_scans=4)
    assert changed["ok"], changed
    assert hass_storage["azd.settings"]["data"]["energy_scan"]["recommend_min_scans"] == 4
    await async_stop_hub(hass)


async def test_every_supervisor_function_is_marked_without_supervisor(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    """HA without Supervisor (no hassio): each function that needs it says so.

    Supervisor functions: add-on detection (capability ``management``), energy scan
    (only way ``ha_supervisor``) and the disk wear of the host.
    """
    assert not is_hassio(hass)
    await _setup(hass)
    client = await hass_ws_client(hass)
    system = (await _command(client, "system/status"))["result"]
    instance = system["instances"][0]
    caps = {c["name"]: c for c in instance["capabilities"]}
    assert (caps["management"]["state"], caps["management"]["reason"]) == (
        "unsupported",
        "no Home Assistant Supervisor",
    )
    assert instance["self_diagnosis"]["interfaces"]["management"] == {
        "state": "unsupported",
        "reason": "no_way",
    }
    # Disk wear: no source; the system view says "not reported" for null.
    assert system["self_diagnosis"]["disk_life"] is None
    scan = (await _command(client, "energy_scan/status"))["result"]
    assert scan["ways"] == []
    assert scan["instances"][0]["state"] == "unsupported"
    settings = (await _command(client, "energy_scan/settings"))["result"]
    assert settings["candidates"] == {}
    # Starting is refused before anything is touched.
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "energy_scan/start",
            "params": {"instance_id": INSTANCE_ID, "confirm": True},
        }
    )
    message = await client.receive_json()
    assert message["success"], message
    assert message["result"]["ok"] is False
    assert message["result"]["error"]["code"] == "unavailable"
    assert "unsupported: no_way" in message["result"]["error"]["message"]
    await async_stop_hub(hass)
