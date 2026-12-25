"""Read-only mirror of the Zigbee2MQTT bridge data (docs/API.md).

Fed through the test transport like a broker would; AZD must never publish anything.
One test uses the recording of the real network (89 devices) when it is present.
"""

from __future__ import annotations

import asyncio
import base64
import json
from pathlib import Path
from typing import Any

import pytest

from azd_core.api import ApiEvent, ApiRequest, CommandKind
from azd_core.bridge import MAX_DEVICES, BridgeMirror, battery_low, parse_last_seen
from azd_core.config import CONFIG_SCHEMA_VERSION, parse_config
from azd_core.model import DeviceKey
from azd_core.ports import InboundMessage
from azd_core.runtime import Core, _collector_state
from azd_testing import RecordingTransport

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory, make_config

ROOT = Path(__file__).resolve().parents[2]
RECORDING = ROOT / "realdaten" / "zigbee2mqtt-20261222T151043Z.jsonl"
BASE = "zigbee2mqtt"
SENSOR = "0x00124b0000000001"
ROUTER = "0x00124b0000000002"
COORD = "0x00124b00000000c0"
#: Keys that must never leave the core (sensor values and settings of devices).
SENSOR_KEYS = {"temperature", "humidity", "illuminance", "occupancy", "power", "energy", "state"}
#: Battery level, voltage and firmware update state stay out of the API (decision 2026-12-23).
HIDDEN_KEYS = {"battery", "voltage", "update", "update_available", "firmware", "firmware_status"}


def _device(ieee: str, name: str, kind: str, power: str | None, **extra: Any) -> dict[str, Any]:
    item: dict[str, Any] = {
        "ieee_address": ieee,
        "friendly_name": name,
        "type": kind,
        "network_address": 100,
        "supported": True,
        "disabled": False,
        "interview_state": "SUCCESSFUL",
        "definition": {
            "model": "M1",
            "vendor": "V",
            "description": "Temperature and humidity sensor",
            "supports_ota": True,
            "exposes": [{"name": "temperature"}],
        },
        "endpoints": {},
    }
    if power is not None:
        item["power_source"] = power
    item.update(extra)
    return item


def _inventory() -> list[dict[str, Any]]:
    return [
        _device(COORD, "Coordinator", "Coordinator", None),
        _device(SENSOR, "Bad Sensor", "EndDevice", "Battery", software_build_id="1.2"),
        _device(
            ROUTER,
            "Flur Lampe",
            "Router",
            "Mains (single phase)",
            endpoints={
                "10": {"bindings": [], "clusters": {"input": [], "output": []}, "scenes": []},
                "2": {
                    "bindings": [],
                    "clusters": {"input": ["genScenes"], "output": []},
                    "scenes": [{"id": 3, "name": "Abend"}],
                },
                "1": {
                    "bindings": [
                        {
                            "cluster": "genOnOff",
                            "target": {"type": "endpoint", "ieee_address": COORD, "endpoint": 1},
                        },
                        {
                            "cluster": "genLevelCtrl",
                            "target": {
                                "type": "endpoint",
                                "ieee_address": "0x00124b00000000ff",
                                "endpoint": 1,
                            },
                        },
                        {"cluster": "genOnOff", "target": {"type": "group", "id": 7}},
                        {
                            "cluster": "genOnOff",
                            "target": {"type": "endpoint", "ieee_address": SENSOR, "endpoint": 1},
                        },
                    ],
                    "clusters": {"input": ["genOnOff"], "output": ["genOta"]},
                    "configured_reportings": [
                        {
                            "attribute": "onOff",
                            "cluster": "genOnOff",
                            "minimum_report_interval": 1,
                            "maximum_report_interval": 1800,
                            "reportable_change": 0,
                        }
                    ],
                },
            },
        ),
    ]


def _info() -> dict[str, Any]:
    return {
        "version": "2.14.4",
        "coordinator": {"type": "ZStack3x0", "ieee_address": COORD, "meta": {"revision": 20261218}},
        "network": {"channel": 11, "pan_id": 4660, "extended_pan_id": "0x00000000c0ffee01"},
        "log_level": "error",
        "permit_join": False,
        "restart_required": False,
        "mqtt": {"server": "mqtt://broker.lan", "user": "z2m", "password": "secret-pw"},
        "config": {
            "advanced": {"network_key": [1, 2, 3], "last_seen": "ISO_8601"},
            "mqtt": {"password": "secret-pw", "server": "mqtt://broker.lan"},
            "availability": {"enabled": True},
        },
    }


def _message(topic: str, payload: object, retained: bool = False, at: int = 0) -> InboundMessage:
    data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
    return InboundMessage(f"{BASE}/{topic}", data, retained, at)


class Harness:
    """A started core with one test transport; collects pushed events."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.transport = RecordingTransport()
        self.events: list[ApiEvent] = []
        core.attach_transport(INSTANCE_ID, self.transport)
        core.subscribe_updates(self.events.append)

    async def send(self, topic: str, payload: object, retained: bool = False) -> None:
        await self.transport.inject(_message(topic, payload, retained))

    async def call(self, command: str, **params: Any) -> Any:
        response = await self.core.api.handle(ApiRequest("1", command, params), READER)
        assert response.error is None, response.error
        return response.result

    async def code(self, command: str, **params: Any) -> str | None:
        response = await self.core.api.handle(ApiRequest("1", command, params), READER)
        return response.error.code.value if response.error else None


def _run(make_core: CoreFactory, body: Any) -> None:
    async def main() -> None:
        harness = Harness(make_core())
        await harness.core.start()
        await harness.send("bridge/info", _info(), retained=True)
        await harness.send("bridge/state", {"state": "online"}, retained=True)
        await harness.send("bridge/devices", _inventory(), retained=True)
        await body(harness)
        assert harness.transport.published == []  # AZD never sends anything
        await harness.core.stop()

    asyncio.run(main())


def _keys(value: object) -> set[str]:
    if isinstance(value, dict):
        return set(value) | {k for v in value.values() for k in _keys(v)}
    if isinstance(value, list):
        return {k for v in value for k in _keys(v)}
    return set()


def test_summary_without_secrets(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        (summary,) = await h.call("bridge/summary", instance_id=INSTANCE_ID)
        assert summary["state"] == "online"
        assert summary["version"] == "2.14.4"
        assert summary["coordinator"] == {
            "type": "ZStack3x0",
            "ieee": COORD,
            "revision": "20261218",
        }
        assert summary["network"]["channel"] == 11
        assert (summary["devices"], summary["routers"], summary["end_devices"]) == (2, 1, 1)
        assert summary["offline"] is None  # no availability data yet
        assert summary["availability_enabled"] is True
        assert summary["last_seen_enabled"] is True
        assert summary["groups"] is None
        status = h.core.status()["instances"][0]["bridge"]
        assert status["devices"] == 2
        text = json.dumps([summary, status, await h.call("device/list", instance_id=INSTANCE_ID)])
        for secret in ("secret-pw", "network_key", "mqtt://", "password", "server"):
            assert secret not in text

    _run(make_core, body)


def test_bridge_state_text_form_and_events(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.events.clear()
        await h.send("bridge/state", b"offline")
        (summary,) = await h.call("bridge/summary", instance_id=INSTANCE_ID)
        assert summary["state"] == "offline"
        assert [e.to_dict()["data"] for e in h.events] == [
            {"instance_id": INSTANCE_ID, "part": "state"}
        ]

    _run(make_core, body)


def test_groups_change_reports_only_groups(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        groups = [
            {
                "id": 7,
                "friendly_name": "Flur",
                "members": [{"ieee_address": ROUTER, "endpoint": 1}],
                "scenes": [{"id": 1, "name": "Hell"}],
            }
        ]
        h.events.clear()
        await h.send("bridge/groups", groups, retained=True)
        await h.send("bridge/groups", groups, retained=True)  # unchanged: no event
        assert [(e.type, e.data["part"]) for e in h.events] == [("bridge_changed", "groups")]
        listed = await h.call("group/list", instance_id=INSTANCE_ID)
        assert listed == [
            {
                "id": 7,
                "name": "Flur",
                "members": [{"ieee": ROUTER, "endpoint": 1, "name": "Flur Lampe"}],
                "scenes": [{"id": 1, "name": "Hell"}],
            }
        ]
        scenes = await h.call("scene/list", instance_id=INSTANCE_ID)
        assert scenes["groups"] == [
            {"id": 7, "name": "Flur", "scenes": [{"id": 1, "name": "Hell"}]}
        ]
        assert scenes["devices"] == [
            {
                "ieee": ROUTER,
                "name": "Flur Lampe",
                "endpoints": [{"endpoint": 2, "scenes": [{"id": 3, "name": "Abend"}]}],
            }
        ]
        only = await h.call("scene/list", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert only == {"groups": [], "devices": []}
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=ROUTER)
        assert details["groups"] == [{"id": 7, "name": "Flur", "endpoint": 1}]

    _run(make_core, body)


def test_state_keeps_only_diagnostic_fields(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.events.clear()
        state = {
            "temperature": 21.437,
            "humidity": 55.913,
            "state": "ON",
            "linkquality": 87,
            "battery": 15,
            "battery_low": True,
            "voltage": 2950,
            "last_seen": "2026-12-22T15:00:00.000Z",
            "update": {"state": "idle", "installed_version": -1, "latest_version": -1},
        }
        await h.send("Bad Sensor", state)
        # Mains voltage of a router is a measurement, not a battery voltage.
        await h.send("Flur Lampe", {"voltage": 231.4, "power": 12.5, "linkquality": 200})
        answer = await h.call("device/state", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert answer["values"] == {
            "linkquality": 87,
            "battery_low": True,
            "last_seen": parse_last_seen("2026-12-22T15:00:00.000Z"),
        }
        router = await h.call("device/state", instance_id=INSTANCE_ID, ieee=ROUTER)
        assert router["values"] == {"linkquality": 200}
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert details["battery_low"] is True
        assert details["fields"]["software_build_id"]["value"] == "1.2"
        # No exposes with get access in the inventory: nothing to read on demand.
        assert details["readable"] == []
        everything = [e.to_dict() for e in h.events]
        for command in ("device/list", "device/get", "device/state"):
            params: dict[str, Any] = {"instance_id": INSTANCE_ID}
            if command in {"device/get", "device/state"}:
                params["ieee"] = SENSOR
            everything.append(await h.call(command, **params))
        text = json.dumps(everything)
        assert not _keys(everything) & ((SENSOR_KEYS - {"state"}) | HIDDEN_KEYS)
        for value in ("21.437", "55.913", '"ON"', "231.4", "12.5", "2950"):
            assert value not in text
        summary = (await h.call("bridge/summary", instance_id=INSTANCE_ID))[0]
        assert summary["last_device_message"]["name"] == "Flur Lampe"
        assert "voltage" not in json.dumps(summary)

    _run(make_core, body)


def test_availability_by_name_and_removal(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.send("Bad Sensor/availability", {"state": "offline"}, retained=True)
        await h.send("Flur Lampe/availability", b"online", retained=True)
        (summary,) = await h.call("bridge/summary", instance_id=INSTANCE_ID)
        assert summary["offline"] == 1
        devices = {d["ieee"]: d for d in await h.call("device/list", instance_id=INSTANCE_ID)}
        assert devices[SENSOR]["availability"] == "offline"
        assert devices[ROUTER]["availability"] == "online"
        await h.send("Bad Sensor/availability", b"")  # cleared
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert details["availability"] == {"value": None, "at": None, "source": None}

    _run(make_core, body)


def test_rename_keeps_identity_and_removed_device_disappears(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.send("Bad Sensor", {"linkquality": 50})
        renamed = _inventory()
        renamed[1]["friendly_name"] = "Bad Sensor neu"
        renamed[1]["network_address"] = 999
        await h.send("bridge/devices", renamed, retained=True)
        state = await h.call("device/state", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert state["values"] == {"linkquality": 50}
        await h.send("Bad Sensor neu", {"linkquality": 60})
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert details["fields"]["name"] == {"value": "Bad Sensor neu", "source": "inventory"}
        assert details["fields"]["nwk"]["value"] == 999
        assert details["diagnostics"]["linkquality"]["value"] == 60
        # Removed in Zigbee2MQTT: gone together with its state.
        await h.send("bridge/devices", [d for d in renamed if d["ieee_address"] != SENSOR])
        assert await h.code("device/get", instance_id=INSTANCE_ID, ieee=SENSOR) == "not_found"
        assert SENSOR not in {
            d["ieee"] for d in await h.call("device/list", instance_id=INSTANCE_ID)
        }
        assert await h.code("device/state", instance_id=INSTANCE_ID, ieee="nonsense") == (
            "invalid_request"
        )

    _run(make_core, body)


def test_bindings_sorted_orphaned_and_bound_by(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        bindings = await h.call("device/bindings", instance_id=INSTANCE_ID, ieee=ROUTER)
        assert [e["endpoint"] for e in bindings["endpoints"]] == [1, 2, 10]
        targets = [b["target"] for b in bindings["endpoints"][0]["bindings"]]
        assert targets[0]["is_coordinator"] is True  # "reports to Zigbee2MQTT"
        assert targets[1]["name"] is None  # orphaned: target not in the inventory
        assert targets[2] == {"type": "group", "id": 7, "name": None}
        assert bindings["endpoints"][0]["reportings"][0]["max_interval_s"] == 1800
        sensor = await h.call("device/bindings", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert sensor["bound_by"] == [
            {
                "ieee": ROUTER,
                "name": "Flur Lampe",
                "endpoint": 1,
                "cluster": "genOnOff",
                "target_endpoint": 1,
            }
        ]
        network = await h.call("binding/list", instance_id=INSTANCE_ID)
        assert len(network) == 4
        assert sum(b["orphaned"] for b in network) == 2

    _run(make_core, body)


def test_last_seen_ranking(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert details["last_seen"]["source"] is None  # 3. unknown
        z2m_at = parse_last_seen("2026-12-22T15:00:00Z")
        await h.send("Bad Sensor", {"last_seen": "2026-12-22T15:00:00Z"})
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert (details["last_seen"]["source"], details["last_seen"]["at"]) == ("z2m", z2m_at)
        # 1. collector observation wins.
        now = h.core.services.clock.now_ms()
        batch = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": "run", "version": "0.0.0"},
            "seq": 0,
            "sent_at": now,
            "events": [
                {"type": "address_seen", "t": now - 500, "ieee": SENSOR, "nwk": 100},
                {"type": "frame_rx", "t": now - 400, "nwk": 100, "lqi": 201, "rssi": -57},
            ],
        }
        await h.transport.inject(_message("bridge/azd/events", batch, at=now))
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=SENSOR)
        assert details["last_seen"]["source"] == "collector"
        assert details["last_seen"]["z2m_at"] == z2m_at
        collector = details["diagnostics"]["collector"]
        assert collector["link_quality"]["value"] == 201
        assert collector["signal_strength"]["unit"] == "dBm"

    _run(make_core, body)


def test_battery_low_flag() -> None:
    """Only the flag leaves the core: low below 20 % or when Zigbee2MQTT says so."""
    assert battery_low({}) is None
    assert battery_low({"battery": 19}) is True
    assert battery_low({"battery": 20}) is False
    assert battery_low({"battery": 80, "battery_low": True}) is True
    assert battery_low({"battery_low": False}) is False
    assert battery_low({"battery": 5, "battery_low": False}) is True


def test_firmware_is_not_offered(make_core: CoreFactory) -> None:
    """Firmware state and updates stay in Zigbee2MQTT; only the installed version is shown."""
    core = make_core()
    assert "firmware/list" not in {s["name"] for s in core.api.commands()}


def test_two_instances_with_the_same_names_stay_apart(make_core: CoreFactory) -> None:
    other = "00000000-0000-4000-8000-000000000002"
    config = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [
                {"id": INSTANCE_ID, "name": "A", "base_topic": "zigbee2mqtt"},
                {"id": other, "name": "B", "base_topic": "z2m_b"},
            ],
        }
    )

    async def main() -> None:
        core = make_core(config=config)
        a, b = RecordingTransport(), RecordingTransport()
        core.attach_transport(INSTANCE_ID, a)
        core.attach_transport(other, b)
        await core.start()
        inventory = json.dumps(_inventory()).encode()
        await a.inject(InboundMessage("zigbee2mqtt/bridge/devices", inventory, True, 0))
        await b.inject(InboundMessage("z2m_b/bridge/devices", inventory, True, 0))
        await a.inject(InboundMessage("zigbee2mqtt/Bad Sensor", b'{"battery": 10}', False, 0))
        await b.inject(InboundMessage("z2m_b/Bad Sensor", b'{"battery": 90}', False, 0))

        async def battery(instance: str) -> Any:
            response = await core.api.handle(
                ApiRequest("1", "device/state", {"instance_id": instance, "ieee": SENSOR}), READER
            )
            assert response.result is not None
            return response.result["values"]["battery_low"]

        assert (await battery(INSTANCE_ID), await battery(other)) == (True, False)
        await core.stop()

    asyncio.run(main())


def test_limits_and_foreign_topics() -> None:
    mirror = BridgeMirror(INSTANCE_ID, BASE)
    many = [_device(f"0x{i:016x}", f"d{i}", "EndDevice", "Battery") for i in range(MAX_DEVICES + 5)]
    mirror.handle(f"{BASE}/bridge/devices", json.dumps(many).encode(), True, 0)
    assert len(mirror.devices) == MAX_DEVICES
    assert mirror.dropped == 1
    assert mirror.handle("other/bridge/devices", b"[]", True, 0) == []
    assert mirror.handle(f"{BASE}/bridge/logging", b'{"message": "x"}', False, 0) == []
    assert mirror.handle(f"{BASE}/unknown device", b'{"battery": 1}', False, 0) == []
    huge = b'{"battery": 5, "x": "' + b"a" * 300_000 + b'"}'
    assert mirror.handle(f"{BASE}/d1", huge, False, 0) == []
    assert mirror.dropped == 2


def test_every_read_command_is_query_with_read_permission(make_core: CoreFactory) -> None:
    core = make_core()
    names = {"bridge/summary", "device/get", "device/state", "device/bindings"}
    names |= {"binding/list", "group/list", "scene/list"}
    specs = {s["name"]: s for s in core.api.commands()}
    for name in names:
        assert specs[name]["kind"] == CommandKind.QUERY.value
        assert specs[name]["permission"] == "read"
        assert specs[name]["impact"] == "none"


def _recorded() -> list[InboundMessage]:
    messages = []
    for line in RECORDING.read_text(encoding="utf-8").splitlines():
        item = json.loads(line)
        if "payload" in item:
            payload = json.dumps(item["payload"]).encode()
        elif "text" in item:
            payload = item["text"].encode()
        else:
            payload = base64.b64decode(item["base64"])
        messages.append(
            InboundMessage(item["topic"], payload, item["retained"], item["received_at"])
        )
    return messages


@pytest.mark.skipif(not RECORDING.exists(), reason="recording of the real network missing")
def test_real_network_recording(make_core: CoreFactory) -> None:
    async def main() -> None:
        h = Harness(make_core())
        await h.core.start()
        for message in _recorded():
            await h.transport.inject(message)
        assert h.transport.published == []
        (summary,) = await h.call("bridge/summary", instance_id=INSTANCE_ID)
        assert summary["state"] == "online"
        assert (summary["devices"], summary["routers"], summary["end_devices"]) == (88, 29, 59)
        devices = await h.call("device/list", instance_id=INSTANCE_ID)
        assert sum(d["in_inventory"] for d in devices) == 89
        assert sum(d["linkquality"] is not None for d in devices) > 40
        assert any(d["battery_low"] is not None for d in devices)
        answers: list[Any] = [summary, devices]
        for command in ("binding/list", "group/list", "scene/list"):
            answers.append(await h.call(command, instance_id=INSTANCE_ID))
        for device in devices:
            for command in ("device/get", "device/state", "device/bindings"):
                answers.append(await h.call(command, instance_id=INSTANCE_ID, ieee=device["ieee"]))
        answers += [e.to_dict() for e in h.events]
        keys = _keys(answers)
        assert not keys & {"temperature", "humidity", "illuminance", "presence", "occupancy"}
        assert not keys & {"power", "energy", "current", "brightness", "color_temp"}
        assert not keys & HIDDEN_KEYS
        text = json.dumps(answers)
        for secret in ("network_key", "password", "mqtt://", '"server"'):
            assert secret not in text
        await h.core.stop()

    asyncio.run(main())


def test_status_judges_the_collector_in_the_core(make_core: CoreFactory) -> None:
    """Review N3: active/quiet/none is decided by the core, not by the interface."""
    assert _collector_state(None, 1_000_000) == {"state": "none", "active_window_s": 300}
    assert _collector_state(1_000_000 - 300_000, 1_000_000)["state"] == "active"
    assert _collector_state(1_000_000 - 300_001, 1_000_000)["state"] == "quiet"
    core = make_core()
    status = core.status()
    assert all(i["collector"]["state"] == "none" for i in status["instances"])


def test_devices_outside_zigbee2mqtt_can_be_hidden_everywhere(make_core: CoreFactory) -> None:
    ghost = "0x00124b00000000aa"

    async def body(h: Harness) -> None:
        async def choose(value: str | None) -> None:
            response = await h.core.api.handle(
                ApiRequest(
                    "1", "diagnostics/engine/update", {"settings": {"outside_devices": value}}
                ),
                WRITER,
            )
            assert response.error is None, response.error

        async def seen() -> list[set[str]]:
            listed = await h.call("device/list", instance_id=INSTANCE_ID)
            rated = await h.call("diagnostics/evaluate", instance_id=INSTANCE_ID)
            stats = await h.call("stats/summary", instance_id=INSTANCE_ID)
            assert sum(rated["counts"].values()) == len(rated["devices"])
            return [
                {d["ieee"] for d in listed if d["type"] != "Coordinator"},
                {d["ieee"] for d in rated["devices"]},
                {d["ieee"] for d in stats["devices"]},
            ]

        async def status() -> dict[str, Any]:
            result: dict[str, Any] = (await h.call("system/status"))["instances"][0]
            return result

        await h.core.storage_ready()
        h.core.identities.ensure(DeviceKey(INSTANCE_ID, ghost))
        assert await seen() == [{SENSOR, ROUTER, ghost}] * 3
        shown = await status()
        assert shown["hidden_devices"] == 0
        await choose("hide")
        assert await seen() == [{SENSOR, ROUTER}] * 3
        hidden = await status()
        assert hidden["hidden_devices"] == 1
        assert hidden["devices"] == shown["devices"] - 1
        # Still recorded, and its page answers by address.
        assert DeviceKey(INSTANCE_ID, ghost) in h.core.identities.devices(INSTANCE_ID)
        details = await h.call("device/get", instance_id=INSTANCE_ID, ieee=ghost)
        assert details["in_inventory"] is False
        # Known to Zigbee2MQTT again: it is no outside device any more.
        await h.send("bridge/devices", [*_inventory(), _device(ghost, "Neu", "Router", None)])
        assert ghost in (await seen())[0]
        await h.send("bridge/devices", _inventory())
        await choose(None)
        assert ghost in (await seen())[0]

    _run(make_core, body)


def test_nothing_is_hidden_before_the_inventory_arrives(make_core: CoreFactory) -> None:
    async def main() -> None:
        raw = make_config().to_dict()
        raw["diagnostics"] = {"engine": {"outside_devices": "hide"}}
        h = Harness(make_core(config=parse_config(raw)))
        await h.core.start()
        h.core.identities.ensure(DeviceKey(INSTANCE_ID, SENSOR))
        assert h.core.hidden_devices(INSTANCE_ID) == set()
        await h.core.stop()

    asyncio.run(main())
