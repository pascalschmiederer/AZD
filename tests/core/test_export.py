"""Pseudonymized export (docs/EXPORTFORMAT.md).

A core is fed with Zigbee2MQTT messages and collector batches whose names, addresses,
bridge configuration, free texts and host names carry recognizable secrets. The
export must contain none of them, keep every relation and diagnostic value, keep time
distances, honour the selection and match the JSON schema (positive list). The same
checks run on the versioned real recording ``realdaten/zigbee2mqtt-20261222T151043Z.jsonl``.
"""

from __future__ import annotations

import asyncio
import base64
import gzip
import hashlib
import json
import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import jsonschema
import pytest

from azd_core.adapters.replay import load_replay
from azd_core.api import ApiRequest
from azd_core.export import builder as export_builder
from azd_core.export.__main__ import main as export_main
from azd_core.export.__main__ import read_recording
from azd_core.export.builder import ExportOptions, ExportSource
from azd_core.export.presence import is_presence_sensitive
from azd_core.ingest.contract import RouteRecord, parse_batch
from azd_core.model import Certainty, DiagnosticEvent, EventType
from azd_core.ports import InboundMessage
from azd_core.runtime import Core
from azd_core.storage import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = json.loads((ROOT / "core/src/azd_core/schemas/export_v1.json").read_text())
#: The versioned recording; the larger local one must never be used in tests.
RECORDING = ROOT / "realdaten" / "zigbee2mqtt-20261222T151043Z.jsonl"
#: The recording is internal and missing from the public repository.
needs_recording = pytest.mark.skipif(
    not RECORDING.exists(), reason="recording of the real network missing"
)
SPAN = 3_600_000

COORD = "0x00124b0000c0ffee"
ROUTER = "0x00124b00000000aa"
SENSOR = "0x00158d0000000b01"
MOTION = "0x00158d0000000b02"
PLUG = "0x00124b00000000bb"
NWK = {COORD: 0, ROUTER: 0x1A2B, SENSOR: 0x3C4D, MOTION: 0x5E6F, PLUG: 0x2468}
NEW_SENSOR_NWK = 0x7A8B
NAMES = {
    ROUTER: "Keller Router nas.example.home",
    SENSOR: "Wohnzimmer Temp",
    MOTION: "Werkstatt Bewegung",
    PLUG: "Kueche Kaffeemaschine",
    COORD: "Coordinator Haus Schmidt",
}
SECRETS = (
    *NAMES.values(),
    "Wohnzimmer Lampen",
    "Abendessen",
    "Kinderzimmer-Geheim",
    "broker.secret.lan",
    "z2muser",
    "pw-SECRET-1",
    "tok-SECRET-2",
    "tok-SECRET-3",
    "nas.example.home",
    "run-secret-host",
    "geheimhost",
    "dddddddddddddddd",
    "192.0.2.44",
)
#: Sensor fields as JSON keys and sensor values ("Temperature sensor" as a model text is fine).
SENSOR_TEXTS = (
    '"temperature"',
    '"humidity"',
    '"occupancy"',
    "21.437",
    "55.913",
    '"voltage"',
    "2950",
)


def _number(text: str, value: int) -> bool:
    return re.search(rf"(?<![\d.]){value}(?![\d.])", text) is not None


def _inventory() -> list[dict[str, Any]]:
    def device(ieee: str, kind: str, description: str | None, **extra: Any) -> dict[str, Any]:
        return {
            "ieee_address": ieee,
            "friendly_name": NAMES[ieee],
            "network_address": NWK[ieee],
            "type": kind,
            "power_source": "Battery" if kind == "EndDevice" else "Mains (single phase)",
            "manufacturer": "LUMI",
            "model_id": "lumi.test",
            "supported": True,
            "interview_state": "SUCCESSFUL",
            "software_build_id": "3.0.1",
            "definition": {
                "model": "M1",
                "vendor": "Aqara",
                "description": description,
                "exposes": [{"name": "temperature"}],
            },
            "endpoints": extra.get("endpoints", {}),
        }

    sensor_endpoints = {
        "1": {
            "clusters": {"input": ["genBasic", "msTemperatureMeasurement"], "output": []},
            "bindings": [
                {
                    "cluster": "genOnOff",
                    "target": {"type": "endpoint", "ieee_address": ROUTER, "endpoint": 1},
                },
                {"cluster": "genOnOff", "target": {"type": "group", "id": 7}},
            ],
            "configured_reportings": [
                {
                    "cluster": "msTemperatureMeasurement",
                    "attribute": "measuredValue",
                    "minimum_report_interval": 10,
                    "maximum_report_interval": 3600,
                    "reportable_change": 100,
                }
            ],
            "scenes": [{"id": 3, "name": "Abendessen"}],
        }
    }
    plug_endpoints = {
        "1": {"clusters": {"input": ["genBasic", "genOnOff"], "output": []}, "bindings": []}
    }
    return [
        device(COORD, "Coordinator", None),
        device(ROUTER, "Router", "Range extender"),
        device(SENSOR, "EndDevice", "Temperature sensor", endpoints=sensor_endpoints),
        device(MOTION, "EndDevice", "Motion sensor"),
        device(PLUG, "Router", "Smart plug", endpoints=plug_endpoints),
    ]


def _info() -> dict[str, Any]:
    return {
        "version": "2.14.4",
        "coordinator": {"type": "zStack3x0", "ieee_address": COORD, "meta": {"revision": 20240710}},
        "network": {"channel": 15, "pan_id": 6754, "extended_pan_id": "0xdddddddddddddddd"},
        "log_level": "info",
        "permit_join": False,
        "config": {
            "mqtt": {
                "server": "mqtt://broker.secret.lan",
                "user": "z2muser",
                "password": "pw-SECRET-1",
            },
            "serial": {"port": "tcp://192.0.2.44:6638"},
            "advanced": {"network_key": [1, 2, 3, 4], "pan_id": 6754, "last_seen": "ISO_8601"},
            "frontend": {"auth_token": "tok-SECRET-2"},
            "availability": {"enabled": True},
        },
    }


def _batch(
    collector: str,
    seq: int,
    sent_at: int,
    events: list[dict[str, Any]],
    version: str = "0.0.43",
) -> bytes:
    return json.dumps(
        {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": collector, "version": version},
            "seq": seq,
            "sent_at": sent_at,
            "events": events,
        }
    ).encode()


def _messages(t: int) -> list[InboundMessage]:
    """The test network as MQTT messages, in order."""

    def msg(topic: str, payload: Any, at: int, retained: bool = False) -> InboundMessage:
        return InboundMessage(f"zigbee2mqtt/{topic}", json.dumps(payload).encode(), retained, at)

    groups = [
        {
            "id": 7,
            "friendly_name": "Wohnzimmer Lampen",
            "members": [{"ieee_address": ROUTER, "endpoint": 1}],
            "scenes": [{"id": 3, "name": "Abendessen"}],
        }
    ]
    first = [
        {"type": "address_seen", "t": t + 100, "ieee": ROUTER, "nwk": NWK[ROUTER]},
        {"type": "address_seen", "t": t + 100, "ieee": SENSOR, "nwk": NWK[SENSOR]},
        {"type": "address_seen", "t": t + 100, "ieee": MOTION, "nwk": NWK[MOTION]},
        {
            "type": "frame_rx",
            "t": t + 200,
            "nwk": NWK[SENSOR],
            "ieee": SENSOR,
            "lqi": 201,
            "rssi": -57,
            "last_hop": NWK[ROUTER],
            "radius": 29,
            "temperature": 21.437,
        },
        {"type": "frame_rx", "t": t + 300, "nwk": NWK[MOTION], "lqi": 150, "rssi": -70},
        # The plug reports its switching: the time must not be exported by default.
        {"type": "address_seen", "t": t + 100, "ieee": PLUG, "nwk": NWK[PLUG]},
        {"type": "frame_rx", "t": t + 310, "nwk": NWK[PLUG], "ieee": PLUG, "lqi": 99, "rssi": -66},
        {"type": "request_done", "t": t + 320, "ieee": PLUG, "outcome": "ok", "rtt_ms": 20.5},
        {
            "type": "request_done",
            "t": t + 400,
            "ieee": SENSOR,
            "outcome": "ok",
            "rtt_ms": 47.25,
            "queue_ms": 3.5,
            "retries": 2,
        },
        {"type": "request_done", "t": t + 500, "ieee": ROUTER, "outcome": "timeout"},
        {
            "type": "route_record",
            "t": t + 600,
            "nwk": NWK[SENSOR],
            "relays": [NWK[ROUTER]],
            "last_hop_lqi": 87,
            "last_hop_rssi": -71,
        },
        {
            "type": "capabilities",
            "t": t + 700,
            "caps": {"rssi": "available", "geheimhost_token_abc": "available"},
            "reasons": {"rssi": "token=tok-SECRET-3 host nas.example.home"},
        },
        {"type": "attribute_report", "t": t + 800, "ieee": SENSOR, "humidity": 55.913},
        # report numbering, send confirms, join parent, Z2M time, coordinator.
        {
            "type": "frame_rx",
            "t": t + 810,
            "nwk": NWK[SENSOR],
            "ieee": SENSOR,
            "lqi": 200,
            "src_ep": 1,
            "zcl_tsn": 5,
        },
        {
            "type": "frame_rx",
            "t": t + 820,
            "nwk": NWK[SENSOR],
            "ieee": SENSOR,
            "lqi": 199,
            "src_ep": 1,
            "zcl_tsn": 8,
        },
        {
            "type": "request_done",
            "t": t + 830,
            "ieee": SENSOR,
            "outcome": "other",
            "rtt_ms": 3100.0,
            "confirms": [{"ms": 12.5, "status": 0xCD}, {"ms": 3000, "failure": "srsp_timeout"}],
        },
        {
            "type": "device_join",
            "t": t + 840,
            "ieee": SENSOR,
            "nwk": NWK[SENSOR],
            "parent": NWK[ROUTER],
        },
        {"type": "state_published", "t": t + 850, "ieee": SENSOR, "proc_ms": 35.5},
        {
            "type": "coordinator_reset",
            "t": t + 860,
            "reason": 2,
            "transport_rev": 2,
            "product_id": 1,
            "major_rel": 2,
            "minor_rel": 7,
            "hw_rev": 0,
            "expected": False,
        },
        {"type": "transport_errors", "t": t + 870, "fcs": 1, "length": 0},
    ]
    second = [
        {"type": "address_seen", "t": t + 61_000, "ieee": SENSOR, "nwk": NEW_SENSOR_NWK},
        {"type": "frame_rx", "t": t + 61_100, "nwk": NEW_SENSOR_NWK, "lqi": 190, "rssi": -60},
    ]
    # Only the motion sensor is active: outside the heartbeat this batch alone would
    # show its activity, so it goes with the hidden device.
    third = [{"type": "frame_rx", "t": t + 62_500, "nwk": NWK[MOTION], "lqi": 140, "rssi": -72}]
    sensor_state = {
        "temperature": 21.437,
        "humidity": 55.913,
        "battery": 12,
        "voltage": 2950,
        "linkquality": 88,
        "last_seen": t + 900,
        "update": {"state": "available"},
    }
    return [
        msg("bridge/state", {"state": "online"}, t, True),
        msg("bridge/info", _info(), t + 1, True),
        msg("bridge/devices", _inventory(), t + 2, True),
        msg("bridge/groups", groups, t + 3, True),
        *(msg(f"{NAMES[i]}/availability", {"state": "online"}, t + 4, True) for i in NAMES),
        msg(NAMES[SENSOR], sensor_state, t + 900),
        msg(NAMES[MOTION], {"occupancy": True, "linkquality": 70, "battery": 90}, t + 950),
        msg(NAMES[PLUG], {"state": "ON", "linkquality": 99, "last_seen": t + 955}, t + 955),
        msg(f"{NAMES[PLUG]}/availability", {"state": "offline"}, t + 980, True),
        msg(NAMES[SENSOR] + "/set", {"state": "ON", "password": "pw-SECRET-1"}, t + 960),
        msg("bridge/logging", {"message": "Wohnzimmer Temp pw-SECRET-1"}, t + 970),
        InboundMessage(
            "zigbee2mqtt/bridge/azd/events", _batch("run-1", 0, t + 1000, first), False, t + 1000
        ),
        InboundMessage(
            "zigbee2mqtt/bridge/azd/events",
            _batch("run-secret-host", 0, t + 62_000, second, "0.0.43+geheimhost"),
            False,
            t + 62_000,
        ),
        InboundMessage(
            "zigbee2mqtt/bridge/azd/events",
            _batch("run-secret-host", 1, t + 62_600, third),
            False,
            t + 62_600,
        ),
    ]


async def _feed(core: Core, clock: ManualClock) -> int:
    """Feed the test network; returns the time of the first message."""
    first = clock.now_ms()
    for message in _messages(first):
        clock.advance(message.received_at - clock.now_ms())
        if message.topic.endswith("/bridge/azd/events"):
            await core.ingest(INSTANCE_ID, message)
        else:
            core.ingest_bridge(INSTANCE_ID, message)
    # A stored event whose free texts carry names, addresses and secrets.
    await core.services.storage.append_events(
        [
            DiagnosticEvent(
                instance_id=INSTANCE_ID,
                type=EventType.DATA_GAP,
                at=first + 5_000,
                certainty=Certainty.OBSERVED,
                summary=f"Gap at {NAMES[SENSOR]} {SENSOR} password=pw-SECRET-1",
                devices=(SENSOR,),
                details={"source": "collector", "note": "nas.example.home", "missing_batches": 3},
            )
        ]
    )
    return first


def _core(make_core: CoreFactory) -> tuple[Core, ManualClock]:
    core = make_core()
    clock = core.services.clock
    assert isinstance(clock, ManualClock)
    core.set_area_resolver(lambda _instance, _ieee: "Kinderzimmer-Geheim")
    return core, clock


def _export(make_core: CoreFactory, **params: Any) -> tuple[Any, int, dict[str, Any]]:
    """Run ``export/create``; returns its result, the start time and a seeded mapping."""
    core, clock = _core(make_core)

    async def run() -> tuple[Any, int, dict[str, Any]]:
        await core.start()
        first = await _feed(core, clock)
        start = first - 10_000
        request = {"instance_id": INSTANCE_ID, "from": start, "to": start + SPAN, **params}
        response = await core.api.handle(ApiRequest("1", "export/create", request), WRITER)
        assert response.ok, response.error
        # The mapping real -> artificial of a second, identical export with a fixed seed.
        # The fed messages are its stream, as for a recording (collector batches included).
        builder = export_builder._Builder(
            ExportSource(
                INSTANCE_ID,
                core.bridge_mirror(INSTANCE_ID),
                core.identities,
                core.services.storage,
                origin="recording",
                stream=_messages(first),
            ),
            ExportOptions(
                INSTANCE_ID,
                start,
                start + SPAN,
                include_presence=params.get("include_presence", False),
                include_switching=params.get("include_switching", False),
                seed="map",
            ),
        )
        mapped = builder.render(await builder.gather())
        await core.stop()
        mapping = {
            "devices": {ieee: p.id for ieee, p in builder.pseudo.devices.items()},
            "doc": mapped,
            "nwk": builder.pseudo.nwk,
        }
        return response.result, start, mapping

    return asyncio.run(run())


def _walk(value: Any) -> Iterator[tuple[str, Any]]:
    if isinstance(value, dict):
        for key, item in value.items():
            yield key, item
            yield from _walk(item)
    elif isinstance(value, list):
        for item in value:
            yield from _walk(item)


def _assert_clean(text: str) -> None:
    lowered = text.lower()
    for secret in SECRETS:
        assert secret.lower() not in lowered, f"{secret!r} is in the export"
    for ieee in NAMES:
        assert ieee.removeprefix("0x") not in lowered, f"IEEE {ieee} is in the export"
    for nwk in (*NWK.values(), NEW_SENSOR_NWK):
        if nwk:
            assert f"{nwk:04x}" not in lowered, f"network address {nwk:#06x} is in the export"
            assert not _number(text, nwk), f"network address {nwk} is in the export"
    assert not _number(text, 6754), "the PAN id is in the export"
    for sensor in SENSOR_TEXTS:
        assert sensor not in lowered, f"sensor data {sensor!r} is in the export"
    for hidden in ('"battery":', '"update"', "update_available", "network_key", "password"):
        assert hidden not in lowered, f"{hidden!r} is in the export"


# ---------------------------------------------------------------- leaks and schema


def test_export_has_no_identifying_data_or_secrets(make_core: CoreFactory) -> None:
    for include_presence in (False, True):
        doc, _start, mapping = _export(make_core, include_presence=include_presence)
        jsonschema.validate(doc, SCHEMA)
        _assert_clean(json.dumps(doc, ensure_ascii=False))
        # The same from the message stream, with collector batches.
        jsonschema.validate(mapping["doc"], SCHEMA)
        _assert_clean(json.dumps(mapping["doc"], ensure_ascii=False))
        assert "keine vollständige Anonymität" in doc["notice"]
        assert "does not guarantee complete anonymity" in doc["notice"]


def test_free_texts_are_rewritten_not_copied(make_core: CoreFactory) -> None:
    doc, _start, _mapping = _export(make_core)
    gap = next(e for e in doc["events"] if e["type"] == "data_gap")
    assert gap["summary"] == "Data is incomplete (gap in the collected or stored data)."
    assert gap["details"] == {"source": "collector", "missing_batches": 3}
    assert len(gap["devices"]) == 1
    assert gap["devices"][0].startswith("E-")
    assert doc["omitted"]["events.detail_fields_dropped"] >= 1
    caps = sorted(
        (e["details"] for e in doc["events"] if e["type"] == "capability_changed"),
        key=lambda d: str(d["capability"]),
    )
    # A name outside the collector contract is not taken over.
    assert caps == [
        {"capability": None, "state": "available"},
        {"capability": "rssi", "state": "available"},
    ]
    restarted = next(e for e in doc["events"] if e["type"] == "collector_restarted")
    assert sorted(restarted["details"].values()) == ["S-001", "S-002"]
    assert all(re.fullmatch(r"EV-\d{3}", e["id"]) for e in doc["events"])


def test_gzip_file_carries_no_name_or_time(make_core: CoreFactory) -> None:
    result, _start, _mapping = _export(make_core, format="gzip_base64")
    data = base64.b64decode(result["data"])
    assert result["size"] == len(data)
    assert result["sha256"] == hashlib.sha256(data).hexdigest()
    assert result["file_name"] == "azd-export.json.gz"
    assert data[:3] == b"\x1f\x8b\x08"
    assert data[3] & 0x08 == 0, "gzip header holds a file name"
    assert data[3] & 0x10 == 0, "gzip header holds a comment"
    assert data[4:8] == b"\x00\x00\x00\x00", "gzip header holds a modification time"
    doc = json.loads(gzip.decompress(data))
    jsonschema.validate(doc, SCHEMA)
    _assert_clean(json.dumps(doc, ensure_ascii=False))


# ---------------------------------------------------------------- what is kept


def test_relations_stay_consistent(make_core: CoreFactory) -> None:
    _doc, _start, mapping = _export(make_core)
    doc, ids = mapping["doc"], mapping["devices"]
    router, sensor = ids[ROUTER], ids[SENSOR]
    assert ids[COORD] == "C-001"
    assert router.startswith("R-")
    assert sensor.startswith("E-")
    devices = {d["id"]: d for d in doc["devices"]}
    # The binding of the sensor points to the same router ID and to the group.
    targets = [b["target"] for b in devices[sensor]["endpoints"][0]["bindings"]]
    assert {"type": "device", "device": router, "endpoint": 1} in targets
    assert {"type": "group", "group": "G-001"} in targets
    assert doc["groups"][0]["members"] == [{"device": router, "endpoint": 1}]
    # The router is the last hop and the relay of the sensor everywhere.
    series = {(s["device"], s["kind"]): s for s in doc["observations"]}
    assert [p["value"] for p in series[(sensor, "last_hop")]["points"]] == [router]
    assert [p["value"] for p in series[(sensor, "route_record")]["points"]] == [router]
    stats = {(s["device"], s["kind"]): s for s in doc["statistics"]["series"]}
    assert stats[(sensor, "last_hop")]["summary"]["values"] == {router: 1}
    # Synthetic addresses: the same device has the same address in every section.
    router_nwk = devices[router]["nwk"]
    assert router_nwk == mapping["nwk"](NWK[ROUTER])
    items = doc["messages"]["items"]
    batches = [m["payload"] for m in items if m["topic"].endswith("azd/events")]
    frames = [e for b in batches for e in b["events"] if e["type"] == "frame_rx"]
    assert [f["last_hop"] for f in frames if "last_hop" in f] == [router_nwk]
    route = next(e for b in batches for e in b["events"] if e["type"] == "route_record")
    assert route["relays"] == [router_nwk]
    assert (route["last_hop_lqi"], route["last_hop_rssi"]) == (87, -71)
    inventory = next(m for m in items if m["topic"].endswith("bridge/devices"))
    by_name = {d["friendly_name"]: d for d in inventory["payload"]}
    assert by_name[router]["network_address"] == router_nwk
    assert by_name[router]["ieee_address"] == devices[router]["ieee"]
    # The address change of the sensor is kept as a change between two synthetic addresses.
    change = next(e for e in doc["events"] if e["type"] == "address_changed")
    assert change["devices"] == [sensor]
    assert change["details"] == {
        "from_nwk": mapping["nwk"](NWK[SENSOR]),
        "to_nwk": mapping["nwk"](NEW_SENSOR_NWK),
    }
    assert [a["nwk"] for a in devices[sensor]["addresses"]] == [
        change["details"]["from_nwk"],
        change["details"]["to_nwk"],
    ]


def test_diagnostic_values_are_kept(make_core: CoreFactory) -> None:
    _doc, _start, mapping = _export(make_core)
    doc, ids = mapping["doc"], mapping["devices"]
    series = {(s["device"], s["kind"]): s for s in doc["observations"]}
    sensor, router = ids[SENSOR], ids[ROUTER]

    def values(device: str, kind: str) -> list[Any]:
        return [p["value"] for p in series[(device, kind)]["points"]]

    assert values(sensor, "link_quality") == [201, 200, 199, 190]
    assert values(sensor, "signal_strength") == [-57, -60]
    assert values(sensor, "round_trip_time") == [47.25, None]  # second: coordinator timeout
    assert values(sensor, "retries") == [2]
    assert values(sensor, "queue_time") == [3.5]
    assert values(router, "request_outcome") == ["timeout"]
    point = series[(router, "round_trip_time")]["points"][0]
    assert point["value"] is None
    assert point["unavailable_reason"] == "request ended with timeout"
    stats = {(s["device"], s["kind"]): s for s in doc["statistics"]["series"]}
    assert stats[(sensor, "link_quality")]["summary"]["count"] == 4
    assert stats[(router, "request_outcome")]["summary"]["values"] == {"timeout": 1}
    state = {s["device"]: s for s in doc["state"]}
    assert state[sensor]["linkquality"] == 88
    assert state[sensor]["battery_low"] is True  # 12 % < 20 %
    availability = {a["device"]: a["state"] for a in doc["availability"]}
    assert availability[sensor] == "online"
    assert doc["network"]["channel"] == 15
    assert doc["network"]["coordinator"]["revision"] == "20240710"


def test_presence_devices_lose_their_timing_by_default(make_core: CoreFactory) -> None:
    _doc, _start, mapping = _export(make_core)
    doc, motion = mapping["doc"], mapping["devices"][MOTION]
    device = next(d for d in doc["devices"] if d["id"] == motion)
    assert device["presence_sensitive"] is True
    assert device["time_series"] == "removed"
    assert all(s["device"] != motion for s in doc["observations"])
    assert all(s["device"] != motion for s in doc["statistics"]["series"])
    assert all(s["device"] != motion for s in doc["state"])
    topics = [m["topic"] for m in doc["messages"]["items"]]
    assert f"zigbee2mqtt/{motion}" not in topics
    assert f"zigbee2mqtt/{motion}/availability" in topics  # availability stays
    # With include_presence the series are there.
    included, _start, _mapping = _export(make_core, include_presence=True)
    motion = next(
        d["id"] for d in included["devices"] if d["presence_sensitive"] and d["type"] == "EndDevice"
    )
    assert any(s["device"] == motion for s in included["observations"])
    assert included["selection"]["presence_sensitive"] == "included"


def test_relative_time_keeps_every_distance(make_core: CoreFactory) -> None:
    relative, start, _mapping = _export(make_core)
    absolute, start_abs, _mapping = _export(make_core, time="absolute")
    assert start == start_abs
    assert relative["time"] == {"mode": "relative", "unit": "ms", "start": 0, "end": SPAN}
    assert absolute["time"]["start"] == start

    def times(doc: dict[str, Any]) -> list[int]:
        found = [p["at"] for s in doc["observations"] for p in s["points"]]
        found += [e["at"] for e in doc["events"]]
        found += [m["at"] for m in doc["messages"]["items"]]
        found += [s["last_seen"] for s in doc["state"] if s["last_seen"] is not None]
        return sorted(found)

    rel, abs_ = times(relative), times(absolute)
    assert len(rel) == len(abs_) > 10
    assert [a - r for r, a in zip(rel, abs_, strict=True)] == [start] * len(rel)
    assert min(rel) >= 0
    assert max(rel) < SPAN


def test_selection_by_device_data_and_time(make_core: CoreFactory) -> None:
    doc, start, _mapping = _export(
        make_core, devices=[SENSOR], data=["devices", "observations", "events"]
    )
    assert set(doc) & {"network", "groups", "messages", "state", "statistics"} == set()
    assert sorted(d["type"] for d in doc["devices"]) == ["Coordinator", "EndDevice"]
    sensor = next(d["id"] for d in doc["devices"] if d["type"] == "EndDevice")
    assert {s["device"] for s in doc["observations"]} == {sensor}
    assert doc["omitted"]["devices.not_selected"] == 3
    # Only the time range: nothing of the second batch (61 s later) when the range ends before.
    short, _s, _m = _export(make_core, **{"from": start, "to": start + 40_000})
    assert all(e["type"] != "address_changed" for e in short["events"])
    assert all(p["at"] < 40_000 for s in short["observations"] for p in s["points"])
    assert short["observations"]


def test_api_rejects_bad_parameters(make_core: CoreFactory) -> None:
    core, _clock = _core(make_core)

    async def run() -> list[Any]:
        await core.start()
        answers = []
        for params in (
            {},
            {"instance_id": INSTANCE_ID, "data": ["names"]},
            {"instance_id": INSTANCE_ID, "time": "local"},
            {"instance_id": INSTANCE_ID, "devices": ["0x00158d000000ffff"]},
            {"instance_id": INSTANCE_ID, "from": 10, "to": 5},
            {"instance_id": INSTANCE_ID, "period": "1h", "from": 1},
            {"instance_id": INSTANCE_ID, "from": 0, "to": 40 * 86_400_000},
            {"instance_id": INSTANCE_ID, "format": "zip"},
            {"instance_id": "00000000-0000-4000-8000-00000000ffff"},
        ):
            response = await core.api.handle(ApiRequest("1", "export/create", params), WRITER)
            answers.append(response.error.code.value if response.error else "ok")
        spec = core.api.spec("export/create")
        await core.stop()
        return [*answers, spec.permission.value if spec else None]

    answers = asyncio.run(run())
    assert answers == [*(["invalid_request"] * 8), "not_found", "write"]


def test_reader_may_neither_export_nor_record(make_core: CoreFactory) -> None:
    """Export and recording only with write; status stays readable."""
    core, _clock = _core(make_core)

    async def run() -> dict[str, str]:
        await core.start()
        codes = {}
        for command, params in (
            ("export/create", {"instance_id": INSTANCE_ID}),
            ("recording/start", {}),
            ("recording/stop", {}),
            ("recording/discard", {}),
            ("recording/export", {"instance_id": INSTANCE_ID}),
            ("recording/status", {}),
        ):
            response = await core.api.handle(ApiRequest("1", command, params), READER)
            codes[command] = response.error.code.value if response.error else "ok"
        await core.stop()
        return codes

    codes = asyncio.run(run())
    assert codes.pop("recording/status") == "ok"
    assert set(codes.values()) == {"forbidden"}, codes


# ---------------------------------------------------------------- command line, real data


def _real_secrets() -> tuple[set[str], set[str], set[int]]:
    """Names, IEEE addresses and network addresses of the real recording."""
    names: set[str] = set()
    ieees: set[str] = set()
    nwks: set[int] = set()
    for message in read_recording(RECORDING):
        if not message.topic.endswith(("/bridge/devices", "/bridge/groups", "/bridge/info")):
            continue
        data = json.loads(message.payload)
        for key, value in _walk(data):
            if key == "friendly_name" and isinstance(value, str):
                names.add(value)
            if key == "scenes" and isinstance(value, list):
                names.update(str(s["name"]) for s in value if isinstance(s, dict) and s.get("name"))
            if key in ("ieee_address", "ieee") and isinstance(value, str):
                ieees.add(value.lower().removeprefix("0x"))
            if key == "network_address" and isinstance(value, int):
                nwks.add(value)
        if message.topic.endswith("/bridge/info"):
            names.update(str(v["friendly_name"]) for v in data["config"]["devices"].values())
            ieees.update(k.lower().removeprefix("0x") for k in data["config"]["devices"])
    return names, ieees, nwks


@needs_recording
def test_real_recording_export_via_command_line(tmp_path: Path) -> None:
    out = tmp_path / "export.json.gz"
    code = export_main(["--recording", str(RECORDING), "--output", str(out), "--seed", "t"])
    assert code == 0
    data = out.read_bytes()
    assert data[3] & 0x18 == 0
    assert data[4:8] == b"\x00\x00\x00\x00"
    doc = json.loads(gzip.decompress(data))
    jsonschema.validate(doc, SCHEMA)
    text = json.dumps(doc, ensure_ascii=False).lower()
    names, ieees, nwks = _real_secrets()
    assert len(names) > 80
    # "Coordinator" and "Scene <n>" are defaults of Zigbee2MQTT (and of the export).
    leaked = [
        name
        for name in names - {"Coordinator"}
        if not re.fullmatch(r"Scene \d+", name)
        and (f'"{name.lower()}"' in text or (len(name) >= 6 and name.lower() in text))
    ]
    assert not leaked, f"names in the export: {leaked}"
    for ieee in ieees:
        assert ieee not in text, f"IEEE {ieee} is in the export"
    exported = {v for k, v in _walk(doc) if k in ("nwk", "network_address") and isinstance(v, int)}
    assert max(exported) <= len(nwks), "network addresses are not renumbered"
    for nwk in nwks:
        if nwk > len(nwks):
            assert f"0x{nwk:04x}" not in text
    for real in ("5267", "ext_pan_id", "pan_id", "130,8,215", "/config/zigbee2mqtt"):
        assert real not in text, f"{real!r} is in the export"
    sensor_keys = ("temperature", "humidity", "occupancy", "contact", "battery", "voltage")
    found = [key for key in sensor_keys if f'"{key}":' in text]
    assert not found, f"sensor data in the export: {found}"
    # The network keeps its structure: 89 devices, 29 routers, 3 groups, messages.
    types = [d["type"] for d in doc["devices"]]
    assert len(types) == 89
    assert types.count("Router") == 29
    assert len(doc["groups"]) == 3
    assert any(m["topic"] == "zigbee2mqtt/bridge/devices" for m in doc["messages"]["items"])
    assert doc["selection"]["origin"] == "recording"
    # Refuses to overwrite.
    assert export_main(["--recording", str(RECORDING), "--output", str(out)]) == 2


def test_route_record_link_values_survive_a_replay(make_core: CoreFactory, tmp_path: Path) -> None:
    """A replayed export hands the core the same last-hop values of the route record."""
    _doc, _start, mapping = _export(make_core)
    path = tmp_path / "export.json"
    path.write_text(json.dumps(mapping["doc"]))
    messages, _info = load_replay(path)
    routes = [
        event
        for m in messages
        if m.topic.endswith("azd/events")
        for event in parse_batch(m.payload).events
        if isinstance(event, RouteRecord)
    ]
    assert [(r.last_hop_lqi, r.last_hop_rssi) for r in routes] == [(87, -71)]
    # A second export of the replayed stream carries the values unchanged.
    out = tmp_path / "second.json"
    lines = [
        json.dumps(
            {
                "topic": m.topic,
                "received_at": m.received_at,
                "retained": m.retained,
                "payload": json.loads(m.payload),
            }
        )
        for m in messages
    ]
    recording = tmp_path / "replay.jsonl"
    recording.write_text("\n".join(lines))
    args = ["--recording", str(recording), "--output", str(out), "--format", "json"]
    assert export_main([*args, "--include-switching"]) == 0
    second = json.loads(out.read_text())
    jsonschema.validate(second, SCHEMA)
    again = [
        e
        for m in second["messages"]["items"]
        if m["topic"].endswith("azd/events")
        for e in m["payload"]["events"]
        if e["type"] == "route_record"
    ]
    assert [(e["last_hop_lqi"], e["last_hop_rssi"]) for e in again] == [(87, -71)]


@needs_recording
def test_recording_export_replays_into_the_same_inventory(tmp_path: Path) -> None:
    """The messages of an export are a replayable recording (format of the test data sets)."""
    out = tmp_path / "first.json"
    args = ["--recording", str(RECORDING), "--output", str(out), "--format", "json"]
    assert export_main([*args, "--seed", "a", "--include-presence", "--include-switching"]) == 0
    first = json.loads(out.read_text())
    replay = tmp_path / "replay.jsonl"
    origin = 1_797_952_000_000
    lines = [
        json.dumps(
            {
                "topic": m["topic"],
                "received_at": m["at"] + origin,
                "retained": m["retained"],
                "payload": m["payload"],
            }
        )
        for m in first["messages"]["items"]
    ]
    replay.write_text("\n".join(lines))
    second_out = tmp_path / "second.json"
    args = ["--recording", str(replay), "--output", str(second_out), "--format", "json"]
    assert export_main([*args, "--seed", "a", "--include-presence", "--include-switching"]) == 0
    second = json.loads(second_out.read_text())
    assert sorted(d["type"] or "" for d in second["devices"]) == sorted(
        d["type"] or "" for d in first["devices"]
    )
    assert len(second["groups"]) == len(first["groups"])
    assert len(second["state"]) == len(first["state"])
    assert len(second["messages"]["items"]) == len(first["messages"]["items"])


def test_database_export_via_command_line(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"
    clock = ManualClock()

    async def fill() -> None:
        storage = SqliteStorage(db, clock)
        await storage.open()
        await storage.append_events(
            [
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.DATA_GAP,
                    at=clock.now_ms() - 1000,
                    certainty=Certainty.OBSERVED,
                    summary=f"secret {NAMES[SENSOR]}",
                    devices=(SENSOR,),
                    details={"missing_batches": 1},
                )
            ]
        )
        await storage.close()

    asyncio.run(fill())
    before = db.read_bytes()
    out = tmp_path / "db.json"
    start, end = str(clock.now_ms() - SPAN), str(clock.now_ms())
    args = ["--db", str(db), "--output", str(out), "--format", "json"]
    assert export_main([*args, "--from", start, "--to", end, "--instance", INSTANCE_ID]) == 0
    assert db.read_bytes() == before, "the database must stay untouched"
    doc = json.loads(out.read_text())
    jsonschema.validate(doc, SCHEMA)
    assert doc["selection"]["origin"] == "database"
    # Without inventory every device counts as presence sensitive: its events go too.
    assert doc["events"] == []
    assert doc["omitted"]["events.presence"] == 1
    out2 = tmp_path / "db2.json"
    args = ["--db", str(db), "--output", str(out2), "--format", "json", "--include-presence"]
    assert export_main([*args, "--from", start, "--to", end, "--instance", INSTANCE_ID]) == 0
    doc = json.loads(out2.read_text())
    assert [e["type"] for e in doc["events"]] == ["data_gap"]
    assert not [p for p in tmp_path.iterdir() if p.name.startswith(".azd-export-")]
    text = json.dumps(doc)
    assert NAMES[SENSOR] not in text
    assert SENSOR.removeprefix("0x") not in text
    assert export_main(["--db", str(tmp_path / "missing.db"), "--output", str(tmp_path / "x")]) == 3


@pytest.mark.parametrize("bad", ["--data=names", "--devices=nonsense", "--from=yesterday"])
def test_command_line_rejects_bad_arguments(tmp_path: Path, bad: str) -> None:
    out = tmp_path / "x.json.gz"
    recording = tmp_path / "klein.jsonl"
    info = {"topic": "zigbee2mqtt/bridge/info", "received_at": 1, "payload": {}}
    recording.write_text(json.dumps(info) + "\n", encoding="utf-8")
    assert export_main(["--recording", str(recording), "--output", str(out), bad]) == 2
    assert not out.exists()


def test_collector_texts_and_hidden_batches_stay_out(make_core: CoreFactory) -> None:
    _live, _start, mapping = _export(make_core)
    doc = mapping["doc"]  # built from the message stream, with collector batches
    batches = [m["payload"] for m in doc["messages"]["items"] if m["topic"].endswith("/events")]
    assert {b["collector"]["version"] for b in batches} == {"0.0.43", "unknown"}
    caps = [e["caps"] for b in batches for e in b["events"] if e["type"] == "capabilities"]
    assert caps == [{"rssi": "available"}]
    assert doc["omitted"]["messages.collector_batch_hidden"] == 1
    assert all(b["events"] for b in batches)
    _live, _start, mapping = _export(make_core, include_presence=True)
    assert "messages.collector_batch_hidden" not in mapping["doc"]["omitted"]


@pytest.mark.parametrize(
    ("device", "sensitive"),
    [
        ({"description": "Wireless mini switch", "type": "EndDevice"}, True),
        ({"description": "Alarm keypad"}, True),
        ({"description": "Tilt sensor"}, True),
        ({"description": "Water leak sensor", "endpoints": [{"input": ["ssIasZone"]}]}, True),
        (
            {
                "description": "Smart device",
                "type": "EndDevice",
                "endpoints": [{"input": ["genBasic"], "output": ["genOnOff"]}],
            },
            True,
        ),
        (
            {
                "description": "Smart plug",
                "type": "Router",
                "endpoints": [{"input": ["genOnOff"], "output": ["genOnOff"]}],
            },
            False,
        ),
        ({"description": "Temperature and humidity sensor", "type": "EndDevice"}, False),
        (None, True),
    ],
)
def test_presence_classification(device: dict[str, Any] | None, sensitive: bool) -> None:
    assert is_presence_sensitive(device) is sensitive


def test_collector_extensions_are_exported_with_relations(make_core: CoreFactory) -> None:
    """Data (send status, confirm time, join parent, report numbering, Z2M time,
    coordinator restart) are diagnostic data: exported, with artificial references."""
    live, _start, mapping = _export(make_core, include_presence=True)
    for doc in (live, mapping["doc"]):
        jsonschema.validate(doc, SCHEMA)
        _assert_clean(json.dumps(doc, ensure_ascii=False))
    doc = mapping["doc"]
    sensor, router = mapping["devices"][SENSOR], mapping["devices"][ROUTER]
    series = {(s["device"], s["kind"]): s for s in doc["observations"]}

    def values(kind: str) -> list[Any]:
        return [p["value"] for p in series[(sensor, kind)]["points"]]

    assert values("send_status") == ["zstack:0xcd", None]
    assert values("confirm_time") == [12.5, None]
    assert series[(sensor, "confirm_time")]["points"][1]["unavailable_reason"] == (
        "no AF_DATA_CONFIRM (srsp_timeout)"
    )
    assert "coordinator_timeout" in values("request_outcome")
    assert values("join_parent") == [router]  # the same router id as everywhere else
    assert values("report_sequence") == ["gap"]
    assert values("reports_missed") == [2]
    assert values("z2m_processing_time") == [35.5]
    reset = next(e for e in doc["events"] if e["type"] == "coordinator_reset")
    assert reset["summary"] == "The coordinator restarted (reason: watchdog)."
    assert reset["details"] == {
        "reason": 2,
        "reason_name": "watchdog",
        "expected": False,
        "transport_rev": 2,
        "product_id": 1,
        "major_rel": 2,
        "minor_rel": 7,
        "hw_rev": 0,
    }
    batch_events = [
        e
        for m in doc["messages"]["items"]
        if m["topic"].endswith("/events")
        for e in m["payload"]["events"]
    ]
    kinds = {e["type"] for e in batch_events}
    assert {"coordinator_reset", "device_join", "state_published", "transport_errors"} <= kinds
    join = next(e for e in batch_events if e["type"] == "device_join")
    router_nwk = mapping["nwk"](NWK[ROUTER])
    assert join["parent"] == router_nwk
    request = next(e for e in batch_events if e["type"] == "request_done" and "confirms" in e)
    assert request["confirms"] == [
        {"ms": 12.5, "status": 0xCD},
        {"ms": 3000, "failure": "srsp_timeout"},
    ]
    assert {e.get("zcl_tsn") for e in batch_events if e["type"] == "frame_rx"} >= {5, 8}


def test_switching_times_are_summarized_by_default(make_core: CoreFactory) -> None:
    """Lights, plugs and mains switches: summaries stay, the times of switching go."""
    live, _start, mapping = _export(make_core)
    for doc in (live, mapping["doc"]):
        jsonschema.validate(doc, SCHEMA)
        _assert_clean(json.dumps(doc, ensure_ascii=False))
        assert doc["selection"]["switching"] == "summary_only"
        # The live export has its own random ids: find the plug by its description.
        device = next(d for d in doc["devices"] if d["description"] == "Smart plug")
        plug = device["id"]
        assert device["switching"] is True
        assert device["presence_sensitive"] is False
        assert device["time_series"] == "summary_only"
        assert all(s["device"] != plug for s in doc["observations"])
        series = [s for s in doc["statistics"]["series"] if s["device"] == plug]
        assert series, "signal and response time stay as a summary"
        assert all(s["buckets"] == [] for s in series)
        kinds = {s["kind"]: s["summary"] for s in series}
        assert kinds["link_quality"]["mean"] == 99
        assert kinds["round_trip_time"]["mean"] == 20.5
        state = next(s for s in doc["state"] if s["device"] == plug)
        assert (state["at"], state["last_seen"], state["linkquality"]) == (None, None, 99)
        availability = next(a for a in doc["availability"] if a["device"] == plug)
        assert availability["at"] is None
    doc, plug = mapping["doc"], mapping["devices"][PLUG]
    items = doc["messages"]["items"]
    assert not [m for m in items if m["topic"] == f"zigbee2mqtt/{plug}"]
    plug_availability = [m for m in items if m["topic"] == f"zigbee2mqtt/{plug}/availability"]
    assert [(m["at"], m["payload"]["state"]) for m in plug_availability] == [(0, "online")]
    plug_ieee = next(d["ieee"] for d in doc["devices"] if d["id"] == plug)
    batch_events = [
        e
        for m in items
        if m["topic"].endswith("/events")
        for e in m["payload"]["events"]
        if e.get("ieee") == plug_ieee
    ]
    assert [e["type"] for e in batch_events] == ["address_seen"]
    # On request everything is there.
    _live, _start, mapping = _export(make_core, include_switching=True)
    doc = mapping["doc"]
    plug = mapping["devices"][PLUG]
    assert doc["selection"]["switching"] == "included"
    assert any(s["device"] == plug for s in doc["observations"])
    assert any(m["topic"] == f"zigbee2mqtt/{plug}" for m in doc["messages"]["items"])
