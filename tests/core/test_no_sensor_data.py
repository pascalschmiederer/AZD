"""Nr. 14: sensor values never reach the interface; diagnostic values do.

A device reports temperature, humidity and more, both in a Zigbee2MQTT state message
(read by the bridge mirror) and smuggled into the collector stream. No read
command of the API may return any of these values or names; the collector's diagnostic
fields (link quality, signal, response time) still arrive. Every read command is
called, so a new command that leaks sensor data fails here as well.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

from azd_core.api import ApiRequest, CommandKind
from azd_core.ports import InboundMessage
from azd_core.runtime import Core

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

IEEE = "0x00124b0000000001"
#: Distinct values that cannot appear by chance in counters or timestamps.
SENSOR_VALUES = {"temperature": 21.437, "humidity": 55.913, "pressure": 1013.77, "co2": 612.5}
SENSOR_NAMES = (*SENSOR_VALUES, "illuminance", "occupancy", "contact")


def _sensor_fields() -> dict[str, Any]:
    return {**SENSOR_VALUES, "illuminance": 321, "occupancy": True, "contact": False}


async def _feed(core: Core) -> None:
    now = core.services.clock.now_ms()
    events = [
        {"type": "address_seen", "t": now - 500, "ieee": IEEE, "nwk": 6699},
        # Sensor fields added to a valid event and as an unknown event type.
        {
            "type": "frame_rx",
            "t": now - 400,
            "nwk": 6699,
            "ieee": IEEE,
            "lqi": 201,
            "rssi": -57,
            **_sensor_fields(),
        },
        {"type": "attribute_report", "t": now - 300, "ieee": IEEE, **_sensor_fields()},
        {
            "type": "request_done",
            "t": now - 200,
            "ieee": IEEE,
            "outcome": "ok",
            "rtt_ms": 47.25,
            "retries": 0,
        },
    ]
    batch = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": "run", "version": "0.0.0"},
        "seq": 0,
        "sent_at": now,
        "events": events,
    }
    await core.ingest(
        INSTANCE_ID,
        InboundMessage("zigbee2mqtt/bridge/azd/events", json.dumps(batch).encode(), False, now),
    )
    # A plain Zigbee2MQTT state message of the same device, to the collector path and
    # to the bridge mirror, which knows the device from the inventory.
    state = {
        "linkquality": 201,
        "battery": 87,
        "voltage": 2950,
        "update": {"state": "available", "installed_version": 4353, "latest_version": 4609},
        **_sensor_fields(),
    }
    message = InboundMessage(
        "zigbee2mqtt/Wohnzimmer Sensor", json.dumps(state).encode(), False, now
    )
    await core.ingest(INSTANCE_ID, message)
    inventory = [
        {
            "ieee_address": IEEE,
            "friendly_name": "Wohnzimmer Sensor",
            "type": "EndDevice",
            "power_source": "Battery",
            "software_build_id": "2.1.7",
            "definition": {"model": "S1", "exposes": [{"name": "temperature"}]},
        }
    ]
    devices = InboundMessage(
        "zigbee2mqtt/bridge/devices", json.dumps(inventory).encode(), True, now
    )
    core.ingest_bridge(INSTANCE_ID, devices)
    availability = InboundMessage(
        "zigbee2mqtt/Wohnzimmer Sensor/availability", b'{"state":"online"}', True, now
    )
    core.ingest_bridge(INSTANCE_ID, availability)
    core.ingest_bridge(INSTANCE_ID, message)
    # bridge/health and bridge/event with sensor fields smuggled in: only the
    # counters and the join/leave times may be used.
    health = {
        "devices": {IEEE: {"messages": 3, "leave_count": 1, **_sensor_fields()}},
        **_sensor_fields(),
    }
    core.ingest_bridge(
        INSTANCE_ID,
        InboundMessage("zigbee2mqtt/bridge/health", json.dumps(health).encode(), False, now),
    )
    event = {"type": "device_joined", "data": {"ieee_address": IEEE, **_sensor_fields()}}
    core.ingest_bridge(
        INSTANCE_ID,
        InboundMessage("zigbee2mqtt/bridge/event", json.dumps(event).encode(), False, now),
    )


def _read_params(command: str) -> list[dict[str, Any]]:
    if command in {"device/get", "device/state", "device/bindings", "scene/list"}:
        return [{"instance_id": INSTANCE_ID, "ieee": IEEE}]
    if command in {"binding/list", "group/list", "bridge/summary"}:
        return [{"instance_id": INSTANCE_ID}]
    # profiles, assignment, suggestions; diagnosis: ratings, test rating, engine.
    if command.startswith("diagnostics/"):
        return [{"instance_id": INSTANCE_ID}, {"instance_id": INSTANCE_ID, "ieee": IEEE}]
    # router usage and the path of one device.
    if command in {"routing/routers", "routing/performance"}:
        return [{"instance_id": INSTANCE_ID}]
    if command == "routing/device":
        return [{"instance_id": INSTANCE_ID, "ieee": IEEE}]
    if command == "export/create":  # the export holds no sensor value either
        return [{"instance_id": INSTANCE_ID, "include_presence": True}]
    if command in {"device/list", "stats/query", "stats/summary", "stats/series"}:
        variants: list[dict[str, Any]] = [{"instance_id": INSTANCE_ID}]
        if command == "stats/query":
            variants.append(
                {"instance_id": INSTANCE_ID, "ieee": IEEE, "resolution": "raw", "period": "1h"}
            )
        return variants
    return [{}]


def test_no_sensor_value_in_any_read_answer(make_core: CoreFactory) -> None:
    core = make_core()

    pushed: list[str] = []

    async def run() -> list[str]:
        await core.start()
        # Push events (bridge_changed, device_changed) are checked as well.
        stop = core.subscribe_updates(lambda event: pushed.append(json.dumps(event.to_dict())))
        await _feed(core)
        stop()
        answers = []
        for spec in core.api.commands():
            if spec["kind"] != CommandKind.QUERY.value:
                continue
            for params in _read_params(spec["name"]):
                # export/create needs write; it is checked like every read answer.
                user = WRITER if spec["permission"] == "write" else READER
                response = await core.api.handle(ApiRequest("1", spec["name"], params), user)
                answers.append(json.dumps(response.to_dict()))
        await core.stop()
        return answers

    answers = asyncio.run(run())
    assert any('"device_changed"' in p for p in pushed)
    text = "\n".join(answers + pushed)
    for name in SENSOR_NAMES:
        assert name not in text, f"sensor field {name!r} reached the API"
    for value in SENSOR_VALUES.values():
        assert str(value) not in text, f"sensor value {value!r} reached the API"
    # Diagnostic values still arrive: link quality and response time of the device.
    assert '"generated_at"' in text
    routing = [a for a in answers if '"last_hop"' in a and '"segments"' in a]
    assert routing
    assert all('"ok": true' in a for a in routing)
    stats = next(a for a in answers if '"resolution": "raw"' in a)
    assert "201" in stats
    assert "47.25" in stats
    # The bridge mirror keeps the diagnostic fields of the device message; the battery
    # level becomes the flag battery_low (87 % is not low).
    state = next(a for a in answers if '"values"' in a)
    assert '"battery_low": false' in state
    assert '"linkquality": 201' in state
    # Positive part: availability, battery flag and installed firmware reach the device page.
    details = next(a for a in answers if '"diagnostics"' in a)
    assert '"value": "online"' in details
    assert '"battery_low": false' in details
    assert '"value": "2.1.7"' in details
    # Battery level, voltage and the firmware update state stay in the core.
    for hidden in ('"battery":', '"voltage"', "2950", '"update"', "4353", "4609"):
        assert hidden not in text, f"{hidden!r} reached the API"
