"""In Home Assistant: the map scan over Zigbee2MQTT ends with pushed events.

The view reads ``network_map/get`` again on ``network_map_changed``; the last event of a
scan must come after its end, and the map read then must show the finished scan;
otherwise the open map keeps showing a scan that has long ended.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry

COORD = "0x00124b00000000c0"
R1 = "0x00124b0000000a01"
NWK = {COORD: 0, R1: 0x1001}


def _inventory() -> list[dict[str, Any]]:
    return [
        {"ieee_address": i, "friendly_name": n, "type": t, "network_address": NWK[i]}
        for i, n, t in ((COORD, "Coordinator", "Coordinator"), (R1, "Router Flur", "Router"))
    ]


def _map() -> dict[str, Any]:
    nodes = [
        {"ieeeAddr": i, "type": t, "networkAddress": NWK[i], "failed": []}
        for i, t in ((COORD, "Coordinator"), (R1, "Router"))
    ]
    links = [
        {
            "source": {"ieeeAddr": a, "networkAddress": NWK[a]},
            "target": {"ieeeAddr": b, "networkAddress": NWK[b]},
            "linkquality": 200,
            "relationship": 2,
            "depth": 1,
            "routes": [],
        }
        for a, b in ((R1, COORD), (COORD, R1))
    ]
    return {"type": "raw", "routes": False, "value": {"nodes": nodes, "links": links}}


async def _setup(hass: HomeAssistant) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/state", json.dumps({"state": "online"}))
    async_fire_mqtt_message(
        hass,
        "zigbee2mqtt/bridge/info",
        json.dumps({"coordinator": {"ieee_address": COORD, "type": "zStack3x0"}}),
    )
    async_fire_mqtt_message(hass, "zigbee2mqtt/bridge/devices", json.dumps(_inventory()))
    await hass.async_block_till_done()


async def _request(mqtt: Any, topic: str) -> dict[str, Any]:
    for _ in range(200):
        calls = [c for c in mqtt.async_publish.call_args_list if c.args[0] == topic]
        if calls:
            body: dict[str, Any] = json.loads(calls[0].args[1])
            return body
        await asyncio.sleep(0.01)
    raise AssertionError(f"{topic} was not sent")


async def test_z2m_scan_pushes_its_end(hass: HomeAssistant, mqtt: Any, hass_ws_client: Any) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "azd/subscribe_events"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "network_map/scan",
            "params": {"instance_id": INSTANCE_ID},
        }
    )
    events: list[dict[str, Any]] = []
    started: dict[str, Any] | None = None
    while started is None:
        message = await client.receive_json()
        if message["type"] == "event":
            events.append(message["event"])
        else:
            assert message["success"], message
            started = message["result"]["result"]
    assert started["started"] is True
    assert started["mode"] == "not_streamed"
    body = await _request(mqtt, "zigbee2mqtt/bridge/request/networkmap")
    async_fire_mqtt_message(
        hass,
        "zigbee2mqtt/bridge/response/networkmap",
        json.dumps({"status": "ok", "data": _map(), "transaction": body["transaction"]}),
    )
    task_id = started["task"]["id"]

    def ended() -> bool:
        return any(
            e["type"] == "task_changed"
            and e["data"]["task"]["id"] == task_id
            and e["data"]["task"]["state"] == "succeeded"
            for e in events
        )

    async with asyncio.timeout(10):
        while not ended():
            message = await client.receive_json()
            if message["type"] == "event":
                events.append(message["event"])
        # Everything pushed at the end has arrived.
        await hass.async_block_till_done()
        await asyncio.sleep(0.1)
    reasons = [e["data"]["reason"] for e in events if e["type"] == "network_map_changed"]
    assert reasons, events
    assert reasons[-1] == "scan", reasons
    await client.send_json_auto_id(
        {
            "type": "azd/command",
            "command": "network_map/get",
            "params": {"instance_id": INSTANCE_ID},
        }
    )
    while True:
        message = await client.receive_json()
        if message["type"] == "result":
            break
    scan = message["result"]["result"]["scan"]
    assert scan["running"] is False
    assert scan["state"] == "succeeded"
