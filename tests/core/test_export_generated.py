"""Generated edge cases for the pseudonymized export (docs/EXPORTFORMAT.md).

Deterministic generators (fixed seeds, no extra test dependency) build networks whose
names, IEEE and network addresses, IP addresses, host names and credentials are planted
wherever a Zigbee2MQTT or collector message can carry them: nested in device payloads,
in unknown fields, in free texts and log lines, in collector events and in stored
events and observations. None of these values may reach the export, neither the JSON
of the API nor the gzip file nor the export of a recorded stream.

A second group pins every field of the bridge mirror and of the collector contract to
an export decision: a new field fails these tests until someone decides how the export
treats it (and extends the positive list in ``export/`` if it is to be exported).
"""

from __future__ import annotations

import asyncio
import base64
import dataclasses
import gzip
import json
import random
import re
import string
import typing
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from typing import Any

import jsonschema
import pytest

from azd_core.api import ApiRequest
from azd_core.bridge import BridgeMirror
from azd_core.export import builder as export_builder
from azd_core.export import messages as export_messages
from azd_core.export.builder import ExportOptions, ExportSource
from azd_core.ingest import contract
from azd_core.model import (
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    Observation,
    ObservationKind,
)
from azd_core.model.common import Provenance, Quality, Unit
from azd_core.ports import InboundMessage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, WRITER, CoreFactory
from .test_export import ROOT, SCHEMA

VALIDATOR = jsonschema.validators.validator_for(SCHEMA)(SCHEMA)
#: Number of generated networks; each one is exported three times (JSON, gzip, stream).
SEEDS = 12
SPAN = 3_600_000
BASE = "zigbee2mqtt"

ROOMS = (
    "Wohnzimmer",
    "Küche",
    "Schlafzimmer",
    "Kinderzimmer",
    "Badezimmer",
    "Flur oben",
    "Keller",
    "Dachboden",
    "Arbeitszimmer",
    "Gästezimmer",
    "Terrasse",
    "Garage",
)
THINGS = (
    "Deckenlampe",
    "Stehlampe",
    "Thermostat",
    "Fensterkontakt",
    "Steckdose",
    "Bewegungsmelder",
    "Rollladen",
    "Heizkörper",
    "Kaffeemaschine",
    "Fernbedienung",
)
OWNERS = ("Annas", "Jonas'", "Oma Hildes", "Familie Schmidts", "Leas", "Murats", "Zoës")
FIRST_NAMES = ("anna", "jonas", "hilde", "lea", "murat", "zoe", "pascal")
DOMAINS = ("fritz.box", "local", "home.arpa", "lan", "example.net")
HOSTS = ("nas", "raspberrypi", "homeserver", "mqtt", "hass", "zigbee-gw")

#: (manufacturer, model_id, model, vendor, description, type, power source, in, out).
CATALOG: tuple[tuple[Any, ...], ...] = (
    (
        "LUMI",
        "lumi.weather",
        "WSDCGQ11LM",
        "Aqara",
        "Temperature, humidity and pressure sensor",
        "EndDevice",
        "Battery",
        ["genBasic", "msTemperatureMeasurement", "msRelativeHumidity"],
        [],
    ),
    (
        "LUMI",
        "lumi.sensor_motion.aq2",
        "RTCGQ11LM",
        "Aqara",
        "Motion sensor",
        "EndDevice",
        "Battery",
        ["genBasic", "msOccupancySensing"],
        [],
    ),
    (
        "IKEA of Sweden",
        "TRADFRI bulb E27 WS opal 980lm",
        "LED1545G12",
        "IKEA",
        "TRADFRI bulb E26/E27, white spectrum, globe, opal, 980 lm",
        "Router",
        "Mains (single phase)",
        ["genBasic", "genOnOff", "genLevelCtrl", "lightingColorCtrl"],
        [],
    ),
    (
        "_TZ3000_okaz9tjs",
        "TS011F",
        "TS011F_plug_1",
        "Tuya",
        "Smart plug (with power monitoring)",
        "Router",
        "Mains (single phase)",
        ["genBasic", "genOnOff", "haElectricalMeasurement"],
        [],
    ),
    (
        "Philips",
        "RWL021",
        "324131092621",
        "Philips",
        "Hue dimmer switch",
        "EndDevice",
        "Battery",
        ["genBasic"],
        ["genOnOff", "genLevelCtrl"],
    ),
    (
        "Danfoss",
        "eTRV0100",
        "014G2461",
        "Danfoss",
        "Ally thermostat",
        "EndDevice",
        "Battery",
        ["genBasic", "hvacThermostat"],
        [],
    ),
    (
        "SONOFF",
        "ZBMINIL2",
        "ZBMINIL2",
        "SONOFF",
        "Zigbee smart switch (no neutral)",
        "Router",
        "Mains (single phase)",
        ["genBasic", "genOnOff"],
        [],
    ),
)
#: Keys under which the generators hide values in unknown or nested fields.
NESTED_KEYS = (
    "password",
    "token",
    "auth_token",
    "host",
    "ip",
    "friendly_name",
    "ieee_address",
    "network_address",
    "url",
    "note",
    "message",
    "description",
    "user",
    "mqtt",
)
#: Keys whose integer values are network addresses in the export.
NWK_KEYS = frozenset(
    {"nwk", "network_address", "last_hop", "parent", "from_nwk", "to_nwk", "relays"}
)


@dataclass
class _Device:
    ieee: str
    nwk: int
    name: str
    type: str
    catalog: tuple[Any, ...] | None


@dataclass
class _Plant:
    """One generated network with every planted value, grouped by payload kind."""

    seed: int
    rng: random.Random = field(init=False)
    #: payload kind -> planted text values (names, hosts, IPs, credentials, log lines)
    texts: dict[str, set[str]] = field(default_factory=dict)
    ieees: set[str] = field(default_factory=set)
    nwks: set[int] = field(default_factory=set)
    devices: list[_Device] = field(default_factory=list)
    groups: list[int] = field(default_factory=list)
    #: payload kind -> one IEEE or network address planted there in text form
    addresses: dict[str, set[str]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.rng = random.Random(f"azd-export-{self.seed}")

    # -- values ---------------------------------------------------------------------------

    def _tag(self, length: int = 6) -> str:
        return "".join(
            self.rng.choice(string.ascii_lowercase + string.digits) for _ in range(length)
        )

    def _keep(self, kind: str, value: str) -> str:
        self.texts.setdefault(kind, set()).add(value)
        return value

    def name(self, kind: str) -> str:
        """A real-looking friendly name, sometimes with a topic hierarchy."""
        while True:
            room, thing = self.rng.choice(ROOMS), self.rng.choice(THINGS)
            owner = self.rng.choice(OWNERS)
            value = self.rng.choice(
                (
                    f"{owner} {room} {thing}",
                    f"{room}/{thing} ({owner})",
                    f"EG/{room}/{thing} {owner}",
                    f"{owner} {thing}",
                )
            )
            if not any(value in values for values in self.texts.values()):
                return self._keep(kind, value)

    def host(self, kind: str) -> str:
        host = f"{self.rng.choice(HOSTS)}-{self._tag()}.{self.rng.choice(DOMAINS)}"
        return self._keep(kind, host)

    def ip(self, kind: str) -> str:
        r = self.rng.randint
        value = self.rng.choice(
            (
                f"192.168.{r(10, 250)}.{r(10, 250)}",
                f"10.{r(10, 250)}.{r(10, 250)}.{r(10, 250)}",
                f"fd{self._tag(2)}:{r(4096, 65535):x}::{r(4096, 65535):x}",
            )
        )
        return self._keep(kind, value)

    def token(self, kind: str) -> str:
        alphabet = string.ascii_letters + string.digits
        return self._keep(kind, "".join(self.rng.choice(alphabet) for _ in range(24)))

    def password(self, kind: str) -> str:
        return self._keep(kind, f"Pw!{self._tag(8)}{self.rng.choice('#$%&')}")

    def user(self, kind: str) -> str:
        return self._keep(kind, f"{self.rng.choice(FIRST_NAMES)}_{self._tag()}")

    def email(self, kind: str) -> str:
        return self._keep(kind, f"{self.rng.choice(FIRST_NAMES)}.{self._tag()}@example.org")

    def new_ieee(self) -> str:
        while True:
            value = "0x" + "".join(self.rng.choice("0123456789abcdef") for _ in range(16))
            if not value.startswith("0xa2d") and value not in self.ieees:
                self.ieees.add(value)
                return value

    def new_nwk(self) -> int:
        while True:
            value = self.rng.randint(0x0400, 0xFFF0)
            if value not in self.nwks:
                self.nwks.add(value)
                return value

    def address_text(self, kind: str) -> str:
        """An IEEE or network address as text, in one of the usual spellings."""
        # The coordinator keeps 0x0000 in the export; its IEEE address is planted.
        device = self.rng.choice(self.devices[1:] or self.devices)
        ieee = device.ieee
        value = self.rng.choice(
            (
                ieee,
                ieee.upper().replace("0X", "0x"),
                ":".join(ieee[i : i + 2] for i in range(2, 18, 2)),
                f"0x{device.nwk:04x}",
                f"0x{device.nwk:04X}",
            )
        )
        self.addresses.setdefault(kind, set()).add(value)
        return value

    def free_text(self, kind: str) -> str:
        """A Zigbee2MQTT or collector log line with names, addresses and credentials."""
        device = self.rng.choice(self.devices)
        templates = (
            lambda: (
                f"MQTT publish: topic '{BASE}/{self.name(kind)}', payload "
                f'\'{{"linkquality":87,"ip":"{self.ip(kind)}"}}\''
            ),
            lambda: (
                f"Device '{device.name}' ({self.address_text(kind)}) joined via "
                f"{self.address_text(kind)}"
            ),
            lambda: (
                f"Connecting to MQTT server at mqtt://{self.user(kind)}:"
                f"{self.password(kind)}@{self.host(kind)}:1883"
            ),
            lambda: f"connect ECONNREFUSED {self.ip(kind)}:1883 (token={self.token(kind)})",
            lambda: (
                f"zh:zstack:znp: SREQ: --> AF - dataRequest - "
                f'{{"dstaddr":{self.address_text(kind)},"host":"{self.host(kind)}"}}'
            ),
            lambda: f"Interview of '{self.name(kind)}' failed, contact {self.email(kind)}",
        )
        line = self.rng.choice(templates)()
        return self._keep(kind, line)

    def secret(self, kind: str, *, user: bool = True) -> str:
        """Any planted text value; ``user=False`` leaves out user names like ``anna_x1``.

        A lowercase user name has the shape of an AZD reason code (``slow``,
        ``no_answer``); event details accept such codes by shape, see ``_stored``.
        """
        makers = [
            self.name,
            self.host,
            self.ip,
            self.token,
            self.password,
            self.email,
            self.free_text,
        ]
        if user:
            makers.append(self.user)
        return self.rng.choice(makers)(kind)

    def nested(self, kind: str, depth: int = 0) -> Any:
        """A nested JSON value with planted values at every level."""
        roll = self.rng.random()
        if depth >= 3 or roll < 0.3:
            return self.rng.choice(
                (
                    self.secret(kind),
                    self.address_text(kind),
                    self.rng.choice(self.devices).nwk,
                )
            )
        if roll < 0.55:
            return [self.nested(kind, depth + 1) for _ in range(self.rng.randint(1, 3))]
        keys = self.rng.sample(NESTED_KEYS, self.rng.randint(1, 4))
        value: dict[str, Any] = {key: self.nested(kind, depth + 1) for key in keys}
        # An unknown key may itself be a planted value.
        value[self.secret(kind)] = self.nested(kind, depth + 1)
        return value

    # -- detection ------------------------------------------------------------------------

    def planted(self) -> Iterator[tuple[str, str]]:
        """(payload kind, value) of every planted value that must not be exported."""
        for kind, values in self.texts.items():
            for value in values:
                yield kind, value
        for kind, values in self.addresses.items():
            for value in values:
                yield kind, value
        for ieee in self.ieees:
            yield "ieee", ieee

    def leaks(self, text: str) -> list[str]:
        """Planted values found in ``text``; names, hosts and addresses, any case."""
        lowered = text.lower()
        found = [value for _kind, value in self.planted() if _spellings(value, lowered)]
        for nwk in self.nwks:
            if f"0x{nwk:04x}" in lowered:
                found.append(f"0x{nwk:04x}")
        return found


def _spellings(value: str, lowered: str) -> bool:
    """Whether ``value`` or, for an IEEE address, its bare or colon form is in the text."""
    needle = value.lower()
    if needle in lowered:
        return True
    hex_digits = needle.removeprefix("0x").replace(":", "")
    if len(hex_digits) == 16 and all(c in string.hexdigits for c in hex_digits):
        colon = ":".join(hex_digits[i : i + 2] for i in range(0, 16, 2))
        return hex_digits in lowered or colon in lowered
    return False


# ---------------------------------------------------------------- generated network


def _network(plant: _Plant) -> None:
    rng = plant.rng
    coordinator = _Device(plant.new_ieee(), 0, "Coordinator", "Coordinator", None)
    plant.devices.append(coordinator)
    for _ in range(rng.randint(4, 9)):
        ieee = plant.new_ieee()
        catalog = rng.choice(CATALOG)
        # Zigbee2MQTT names a device by its IEEE address until it is renamed.
        name = ieee if rng.random() < 0.2 else plant.name("bridge/devices")
        plant.devices.append(_Device(ieee, plant.new_nwk(), name, catalog[5], catalog))
    plant.groups = rng.sample(range(1, 60_000), rng.randint(1, 3))


def _endpoints(plant: _Plant, device: _Device) -> dict[str, Any]:
    kind, rng = "bridge/devices", plant.rng
    catalog = device.catalog
    other = rng.choice(plant.devices)
    endpoint: dict[str, Any] = {
        "clusters": {
            "input": list(catalog[7]) if catalog else ["genBasic"],
            "output": [*(catalog[8] if catalog else []), "genOta"],
        },
        "bindings": [
            {
                "cluster": "genOnOff",
                "target": {"type": "endpoint", "ieee_address": other.ieee, "endpoint": 1},
            },
            {"cluster": "genOnOff", "target": {"type": "group", "id": rng.choice(plant.groups)}},
            # A target that is no address: dropped by the mirror.
            {
                "cluster": "genLevelCtrl",
                "target": {"type": "endpoint", "ieee_address": plant.host(kind)},
            },
        ],
        "configured_reportings": [
            {
                "cluster": "genBasic",
                "attribute": "zclVersion",
                "minimum_report_interval": 10,
                "maximum_report_interval": 3600,
                "reportable_change": 1,
                "note": plant.secret(kind),
            }
        ],
        "scenes": [{"id": rng.randint(1, 20), "name": plant.name(kind)}],
        "name": plant.name(kind),
    }
    return {"1": endpoint, plant.name(kind): {"clusters": {"input": [plant.secret(kind)]}}}


def _inventory(plant: _Plant) -> list[dict[str, Any]]:
    kind = "bridge/devices"
    items = []
    for device in plant.devices:
        catalog = device.catalog
        entry: dict[str, Any] = {
            "ieee_address": device.ieee,
            "friendly_name": device.name,
            "network_address": device.nwk,
            "type": device.type,
            "supported": True,
            "disabled": False,
            "interview_state": "SUCCESSFUL",
            "interview_completed": True,
            # The user's own description in Zigbee2MQTT (not the model description).
            "description": plant.free_text(kind),
            "endpoints": _endpoints(plant, device),
            "options": plant.nested(kind),
            f"x_{plant._tag()}": plant.nested(kind),
        }
        if catalog is None:
            entry["definition"] = None
        else:
            entry.update(
                {
                    "manufacturer": catalog[0],
                    "model_id": catalog[1],
                    "power_source": catalog[6],
                    "software_build_id": "2.1.3",
                    "date_code": "20230512",
                    "definition": {
                        "model": catalog[2],
                        "vendor": catalog[3],
                        "description": catalog[4],
                        "exposes": [
                            {
                                "type": "numeric",
                                "name": "linkquality",
                                "property": "linkquality",
                                "access": 1,
                                "label": plant.name(kind),
                            }
                        ],
                        "options": [{"name": plant.host(kind), "description": plant.token(kind)}],
                        "icon": f"https://{plant.host(kind)}/icon.png",
                        "source": "native",
                    },
                }
            )
        items.append(entry)
    return items


def _groups(plant: _Plant) -> list[dict[str, Any]]:
    kind = "bridge/groups"
    return [
        {
            "id": group,
            "friendly_name": plant.name(kind),
            "description": plant.free_text(kind),
            "members": [
                {"ieee_address": d.ieee, "endpoint": 1}
                for d in plant.rng.sample(plant.devices[1:], 2)
            ]
            + [{"ieee_address": plant.host(kind), "endpoint": 1}],
            "scenes": [{"id": 1, "name": plant.name(kind)}],
            "options": plant.nested(kind),
        }
        for group in plant.groups
    ]


def _info(plant: _Plant) -> dict[str, Any]:
    kind = "bridge/info"
    coordinator = plant.devices[0]
    return {
        "version": "2.6.1",
        "commit": plant.token(kind),
        "coordinator": {
            "type": "zStack3x0",
            "ieee_address": coordinator.ieee,
            "meta": {"revision": 20240710, "transportrev": 2, "serial": plant.host(kind)},
        },
        "network": {
            "channel": 15,
            "pan_id": plant.rng.randint(0x1000, 0xFFFE),
            "extended_pan_id": plant.address_text(kind),
        },
        "log_level": "info",
        "permit_join": False,
        "restart_required": False,
        "os": {"hostname": plant.host(kind), "ip": plant.ip(kind), "node": "v20"},
        "config": {
            "mqtt": {
                "server": f"mqtt://{plant.host(kind)}:1883",
                "user": plant.user(kind),
                "password": plant.password(kind),
                "base_topic": BASE,
            },
            "serial": {"port": f"tcp://{plant.ip(kind)}:6638"},
            "frontend": {"auth_token": plant.token(kind), "url": f"http://{plant.host(kind)}"},
            "advanced": {
                "network_key": [plant.rng.randint(100, 255) for _ in range(16)],
                "last_seen": "ISO_8601",
            },
            "availability": {"enabled": True},
            "devices": {d.ieee: {"friendly_name": d.name} for d in plant.devices},
            "unknown": plant.nested(kind),
        },
        plant.secret(kind): plant.nested(kind),
    }


def _batch(
    run: str,
    version: str,
    seq: int,
    sent_at: int,
    events: list[Any],
    envelope: dict[str, Any] | None = None,
    **extra: Any,
) -> bytes:
    return json.dumps(
        {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": run, "version": version, **(envelope or {})},
            "seq": seq,
            "sent_at": sent_at,
            "events": events,
            **extra,
        }
    ).encode()


def _collector_events(plant: _Plant, t: int) -> list[Any]:
    """Every event type of the contract, each with planted unknown fields."""
    kind = "collector_batch"
    rng = plant.rng
    devices = plant.devices[1:]

    def extra() -> dict[str, Any]:
        return {plant.secret(kind): plant.nested(kind), "note": plant.free_text(kind)}

    events: list[Any] = []
    for offset, device in enumerate(devices):
        at = t + 100 + offset * 10
        parent = rng.choice(plant.devices)
        events += [
            {"type": "address_seen", "t": at, "ieee": device.ieee, "nwk": device.nwk, **extra()},
            {
                "type": "frame_rx",
                "t": at + 1,
                "nwk": device.nwk,
                "ieee": device.ieee,
                "lqi": rng.randint(40, 255),
                "rssi": rng.randint(-90, -30),
                "last_hop": parent.nwk,
                "radius": 30,
                "src_ep": 1,
                "zcl_tsn": rng.randint(0, 255),
                **extra(),
            },
            {
                "type": "request_done",
                "t": at + 2,
                "ieee": device.ieee,
                "outcome": rng.choice(("ok", "timeout", "other")),
                "rtt_ms": 40.5,
                "confirms": [{"ms": 12.5, "status": 0, "host": plant.host(kind)}],
                **extra(),
            },
            {
                "type": "route_record",
                "t": at + 3,
                "nwk": device.nwk,
                "relays": [parent.nwk],
                "last_hop_lqi": 100,
                "last_hop_rssi": rng.randint(-90, -30),
                **extra(),
            },
            {
                "type": "device_join",
                "t": at + 4,
                "ieee": device.ieee,
                "nwk": device.nwk,
                "parent": parent.nwk,
                "source": plant.free_text(kind),
                **extra(),
            },
            {
                "type": "state_published",
                "t": at + 5,
                "ieee": device.ieee,
                "proc_ms": 3.5,
                **extra(),
            },
            {
                "type": "message_sent",
                "t": at + 6,
                "nwk": device.nwk,
                "ieee": device.ieee,
                "status": 0,
                **extra(),
            },
            {
                "type": "network_status",
                "t": at + 7,
                "nwk": device.nwk,
                "ieee": device.ieee,
                "code": 1,
                **extra(),
            },
        ]
    events += [
        {
            "type": "capabilities",
            "t": t + 900,
            "caps": {"rssi": "available", plant.host(kind): "available"},
            "reasons": {"rssi": plant.free_text(kind), plant.token(kind): plant.secret(kind)},
            **extra(),
        },
        {"type": "coordinator_reset", "t": t + 901, "reason": 2, "expected": False, **extra()},
        {"type": "transport_errors", "t": t + 902, "fcs": 1, "length": 0, **extra()},
        {"type": "ash_errors", "t": t + 903, "counts": {plant.host(kind): 3}},
        {"type": "ncp_error", "t": t + 904, "source": "ash", "status": 1, **extra()},
        {"type": "stack_status", "t": t + 905, "status": 0x90, **extra()},
        {"type": "zs_link", "t": t + 906, "data": plant.nested(kind), **extra()},
        # Unknown and broken events carry only planted values.
        {"type": plant.host(kind), "t": t + 907, **extra()},
        {"type": "attribute_report", "t": t + 908, "ieee": devices[0].ieee, **extra()},
        {"type": "frame_rx", "t": t + 909, "nwk": plant.secret(kind), **extra()},
        plant.free_text(kind),
    ]
    return events


def _messages(plant: _Plant, t: int) -> list[InboundMessage]:
    """The generated network as MQTT messages, in order, with planted values everywhere."""
    rng = plant.rng

    def msg(topic: str, payload: Any, at: int, retained: bool = False) -> InboundMessage:
        raw = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        return InboundMessage(f"{BASE}/{topic}", raw, retained, at)

    def log(topic: str, kind: str, at: int) -> InboundMessage:
        return msg(topic, {"level": "info", "message": plant.free_text(kind)}, at)

    devices = plant.devices[1:]
    out = [
        msg("bridge/state", {"state": "online", "host": plant.host("bridge/state")}, t, True),
        msg("bridge/info", _info(plant), t + 1, True),
        msg("bridge/devices", _inventory(plant), t + 2, True),
        msg("bridge/groups", _groups(plant), t + 3, True),
    ]
    for offset, device in enumerate(devices):
        at = t + 10 + offset
        availability = {"state": "online", "host": plant.host("availability")}
        out.append(msg(f"{device.name}/availability", availability, at, True))
        state = {
            "linkquality": rng.randint(10, 255),
            "battery": rng.randint(30, 100),
            "last_seen": at,
            "temperature": 21.4,
            "update": {"state": "idle", "url": f"https://{plant.host('device_state')}/ota"},
            "action": plant.name("device_state"),
            "deep": plant.nested("device_state"),
        }
        out.append(msg(device.name, state, at + 500))
        command = {"state": "ON", "password": plant.password("device_command")}
        out.append(msg(f"{device.name}/set", command, at + 600))
        out.append(msg(f"{device.name}/get", plant.nested("device_command"), at + 601))
    out += [
        log("bridge/logging", "bridge/logging", t + 700),
        log("bridge/log", "bridge/logging", t + 701),
        msg(
            "bridge/event",
            {
                "type": "device_joined",
                "data": {
                    "friendly_name": plant.name("bridge/event"),
                    "ieee_address": devices[0].ieee,
                },
            },
            t + 702,
        ),
        msg(
            "bridge/response/device/rename",
            {
                "data": {"from": devices[0].name, "to": plant.name("bridge/response")},
                "status": "ok",
            },
            t + 703,
        ),
        msg(
            "bridge/request/device/options",
            {"id": devices[0].name, "options": plant.nested("bridge/request")},
            t + 704,
        ),
        msg(
            "bridge/extensions",
            [{"name": "x.js", "code": plant.free_text("bridge/extensions")}],
            t + 705,
            True,
        ),
        # Payloads that are not JSON at all, and a name that is no device.
        msg(f"{devices[0].name}/availability", plant.free_text("availability").encode(), t + 706),
        msg(devices[0].name, b"\xff\xfe" + plant.password("device_state").encode(), t + 707),
        msg(
            plant.name("device_state"),
            {"linkquality": 99, "note": plant.secret("device_state")},
            t + 708,
        ),
        # Foreign topics: Home Assistant discovery and a second Zigbee2MQTT.
        InboundMessage(
            f"homeassistant/sensor/{devices[0].ieee}/config",
            json.dumps(
                {"name": plant.name("foreign_topic"), "url": plant.host("foreign_topic")}
            ).encode(),
            True,
            t + 709,
        ),
        InboundMessage(
            f"{BASE}_{plant._tag()}/{plant.name('foreign_topic')}",
            json.dumps({"linkquality": 12, "ip": plant.ip("foreign_topic")}).encode(),
            False,
            t + 710,
        ),
    ]
    first_run = plant.host("collector_batch")
    second_run = plant.token("collector_batch")
    version = f"0.0.43+{plant.host('collector_batch')}"
    out += [
        msg(
            contract.EVENTS_TOPIC,
            _batch(
                first_run,
                "0.0.43",
                0,
                t + 1000,
                _collector_events(plant, t),
                envelope={"host": plant.host("collector_batch")},
                note=plant.free_text("collector_batch"),
            ),
            t + 1000,
        ),
        msg(contract.EVENTS_TOPIC, _batch(second_run, version, 0, t + 2000, []), t + 2000),
        # A retained batch and one of a broken schema are never taken over.
        msg(
            contract.EVENTS_TOPIC,
            _batch(plant.host("collector_batch"), "0.0.43", 5, t + 2100, []),
            t + 2100,
            True,
        ),
        msg(
            contract.EVENTS_TOPIC,
            json.dumps(
                {"schema": plant.host("collector_batch"), "x": plant.nested("collector_batch")}
            ).encode(),
            t + 2200,
        ),
    ]
    return out


def _stored(plant: _Plant, t: int) -> tuple[list[DiagnosticEvent], list[Observation]]:
    """Events of every type and observations with planted texts, as a storage holds them."""
    kind = "stored_event"
    rng = plant.rng
    keys = (
        "source",
        "previous",
        "current",
        "capability",
        "state",
        "reason",
        "reason_name",
        "status_name",
        "flags",
        "facts",
        "kind",
        "cause",
        "test",
        "operation",
        "action",
        "trigger",
        "from_nwk",
        "note",
    )
    events = []
    for offset, event_type in enumerate(EventType):
        device = rng.choice(plant.devices[1:])
        # Reason codes (flags, facts, suspicions, reason) pass by their shape: they are
        # written by AZD's own rules, never by users or Zigbee2MQTT.
        details: dict[str, Any] = {
            key: plant.secret(kind, user=False) for key in rng.sample(keys, 6)
        }
        details["from_nwk"] = device.nwk
        details[plant.host(kind)] = plant.free_text(kind)
        events.append(
            DiagnosticEvent(
                instance_id=INSTANCE_ID,
                type=event_type,
                at=t + 3000 + offset,
                certainty=Certainty.OBSERVED,
                summary=plant.free_text(kind),
                devices=(device.ieee,),
                details=details,
                correlation_id=plant.host(kind),
                id=plant.token(kind),
            )
        )
    kind = "observation"
    observations = []
    texts: dict[ObservationKind, Callable[[], str]] = {
        ObservationKind.LAST_HOP: lambda: plant.name(kind),
        ObservationKind.ROUTE_RECORD: lambda: f"{plant.devices[0].ieee},{plant.host(kind)}",
        ObservationKind.JOIN_PARENT: lambda: plant.address_text(kind) + " " + plant.ip(kind),
        ObservationKind.REQUEST_OUTCOME: lambda: plant.password(kind),
        ObservationKind.SEND_STATUS: lambda: plant.host(kind),
        ObservationKind.REPORT_SEQUENCE: lambda: plant.token(kind),
        ObservationKind.LINK_QUALITY: lambda: plant.email(kind),
    }
    for offset, (obs_kind, value) in enumerate(texts.items()):
        device = rng.choice(plant.devices[1:])
        key = DeviceKey(INSTANCE_ID, device.ieee)
        observations += [
            Observation(
                device=key,
                kind=obs_kind,
                at=t + 4000 + offset,
                value=value(),
                unit=Unit.RAW,
                provenance=Provenance.MEASURED,
                method=plant.secret(kind),
            ),
            Observation(
                device=key,
                kind=obs_kind,
                at=t + 4100 + offset,
                value=None,
                unit=Unit.RAW,
                provenance=Provenance.MEASURED,
                method="azd",
                quality=Quality.LIMITED,
                unavailable_reason=plant.free_text(kind),
            ),
        ]
    return events, observations


# ---------------------------------------------------------------- running the export


def _exports(
    make_core: CoreFactory, plant: _Plant, params: dict[str, Any]
) -> dict[str, dict[str, Any]]:
    """The export of the API as JSON and gzip, and of the recorded stream."""
    core = make_core()
    clock = core.services.clock
    assert isinstance(clock, ManualClock)
    # Generated before the core runs, so its calls do not shift the generator.
    area = plant.name("area")
    core.set_area_resolver(lambda _instance, _ieee: area)

    async def run() -> dict[str, dict[str, Any]]:
        await core.start()
        first = clock.now_ms()
        messages = _messages(plant, first)
        for message in messages:
            clock.advance(max(0, message.received_at - clock.now_ms()))
            if message.topic == f"{BASE}/{contract.EVENTS_TOPIC}":
                await core.ingest(INSTANCE_ID, message)
            else:
                core.ingest_bridge(INSTANCE_ID, message)
        events, observations = _stored(plant, first)
        await core.services.storage.append_events(events)
        await core.services.storage.append_observations(observations)
        clock.advance(10_000)
        start = first - 10_000
        request = {"instance_id": INSTANCE_ID, "from": start, "to": start + SPAN, **params}
        docs: dict[str, dict[str, Any]] = {}
        for encoding in ("json", "gzip_base64"):
            response = await core.api.handle(
                ApiRequest("1", "export/create", {**request, "format": encoding}), WRITER
            )
            assert response.ok, response.error
            if encoding == "json":
                docs["json"] = response.result
            else:
                data = base64.b64decode(response.result["data"])
                docs["gzip"] = json.loads(gzip.decompress(data))
        source = ExportSource(
            INSTANCE_ID,
            core.bridge_mirror(INSTANCE_ID),
            core.identities,
            core.services.storage,
            origin="recording",
            stream=messages,
        )
        options = ExportOptions(
            INSTANCE_ID,
            start,
            start + SPAN,
            include_presence=params.get("include_presence", False),
            include_switching=params.get("include_switching", False),
            relative_time=params.get("time", "relative") == "relative",
        )
        docs["stream"] = await export_builder.build_export(source, options)
        await core.stop()
        return docs

    return asyncio.run(run())


def _text(doc: Any) -> str:
    """The JSON of a document plus every key and text unescaped (quotes stay quotes)."""
    texts = [json.dumps(doc, ensure_ascii=False)]

    def collect(value: Any) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                texts.append(str(key))
                collect(item)
        elif isinstance(value, list):
            for item in value:
                collect(item)
        elif isinstance(value, str):
            texts.append(value)

    collect(doc)
    return "\n".join(texts)


def _walk(value: Any, key: str | None = None) -> Iterator[tuple[str | None, Any]]:
    if isinstance(value, dict):
        for name, item in value.items():
            yield from _walk(item, name)
    elif isinstance(value, list):
        for item in value:
            yield from _walk(item, key)
    else:
        yield key, value


@pytest.mark.parametrize("seed", range(SEEDS))
def test_planted_values_never_reach_the_export(make_core: CoreFactory, seed: int) -> None:
    plant = _Plant(seed)
    _network(plant)
    params = {
        "include_presence": seed % 2 == 0,
        "include_switching": seed % 3 != 1,
        "time": "absolute" if seed % 4 == 3 else "relative",
    }
    docs = _exports(make_core, plant, params)
    for label, doc in docs.items():
        VALIDATOR.validate(doc)
        leaked = plant.leaks(_text(doc))
        assert not leaked, f"{label}: planted values in the export: {leaked}"
        # Every network address is renumbered: 0x0000, 1..n or a broadcast address.
        limit = len(plant.nwks) + 1
        for key, value in _walk(doc):
            if key in NWK_KEYS and isinstance(value, int):
                assert value == 0 or value <= limit or value >= 0xFFF8, (label, key, value)
        # The export still holds the network: the planted data did not just empty it.
        assert len(doc["devices"]) >= len(plant.devices), label
        assert doc["messages"]["items"], label


def test_detector_finds_a_planted_value_of_every_payload_kind(make_core: CoreFactory) -> None:
    """Each payload kind really carries planted values, and the check would see them."""
    plant = _Plant(1000)
    _network(plant)
    docs = _exports(make_core, plant, {"include_presence": True, "include_switching": True})
    kinds = {kind for kind, _value in plant.planted()}
    expected = {
        "area",
        "availability",
        "bridge/devices",
        "bridge/event",
        "bridge/extensions",
        "bridge/groups",
        "bridge/info",
        "bridge/logging",
        "bridge/request",
        "bridge/response",
        "bridge/state",
        "collector_batch",
        "device_command",
        "device_state",
        "foreign_topic",
        "ieee",
        "observation",
        "stored_event",
    }
    assert expected <= kinds, f"payload kinds without planted values: {expected - kinds}"
    clean = _text(docs["json"])
    assert not plant.leaks(clean)
    for kind in sorted(expected):
        for value in sorted(v for k, v in plant.planted() if k == kind)[:3]:
            # Written into a free text of the export, the value must be found.
            assert value in plant.leaks(f"{clean}\nSensor {value} v2"), (kind, value)


@pytest.mark.parametrize(
    "value",
    [
        "0x00124b0001abcdef",
        "00:12:4b:00:01:ab:cd:ef",
        "Router 00124B0001ABCDEF",
        "ieee 0x00124b0001abcdef",
    ],
)
def test_firmware_texts_with_an_ieee_address_are_dropped(value: str) -> None:
    """Device firmware may put its own address into a model or build text."""
    assert export_messages.safe_text(value) is None
    assert export_messages.safe_token(value) is None
    assert export_messages.safe_text("TRADFRI bulb E26/E27, 980 lm") is not None
    assert export_messages.safe_token("20240710") == "20240710"


# ---------------------------------------------------------------- field decisions

#: Every field of the bridge mirror and how the export treats it. ``token`` and
#: ``firmware_text`` pass only the checks of ``export/messages.py``; ``pseudonymized``
#: values get artificial IDs; ``time`` follows the time mode; ``dropped`` never leaves.
BRIDGE_FIELDS = {
    "info.version": "token",
    "info.coordinator.type": "token",
    "info.coordinator.ieee": "pseudonymized",
    "info.coordinator.revision": "token",
    "info.network.channel": "exported",
    "info.network.pan_id": "dropped",
    "info.network.extended_pan_id": "dropped",
    "info.log_level": "token",
    "info.permit_join": "exported",
    "info.permit_join_end": "time",
    "info.restart_required": "exported",
    "info.availability_enabled": "exported",
    "info.last_seen_enabled": "exported",
    "device.ieee": "pseudonymized",
    "device.name": "dropped",
    "device.nwk": "pseudonymized",
    "device.type": "token",
    "device.power_source": "firmware_text",
    "device.manufacturer": "firmware_text",
    "device.model_id": "firmware_text",
    "device.model": "firmware_text",
    "device.vendor": "firmware_text",
    "device.description": "firmware_text",
    "device.supported": "exported",
    "device.disabled": "exported",
    "device.interview_state": "token",
    "device.software_build_id": "firmware_text",
    "device.date_code": "firmware_text",
    "device.endpoints[].endpoint": "exported",
    "device.endpoints[].input[]": "token",
    "device.endpoints[].output[]": "token",
    "device.endpoints[].bindings[].cluster": "token",
    "device.endpoints[].bindings[].group": "pseudonymized",
    "device.endpoints[].bindings[].ieee": "pseudonymized",
    "device.endpoints[].bindings[].endpoint": "exported",
    "device.endpoints[].reportings[].cluster": "token",
    "device.endpoints[].reportings[].attribute": "token",
    "device.endpoints[].reportings[].min_interval_s": "exported",
    "device.endpoints[].reportings[].max_interval_s": "exported",
    "device.endpoints[].reportings[].reportable_change": "exported",
    "device.endpoints[].scenes[].id": "exported",
    "device.endpoints[].scenes[].name": "dropped",
    "group.id": "pseudonymized",
    "group.name": "dropped",
    "group.members[].ieee": "pseudonymized",
    "group.members[].endpoint": "exported",
    "group.scenes[].id": "exported",
    "group.scenes[].name": "dropped",
    "state.linkquality": "exported",
    "state.battery": "reduced",  # only the flag battery_low
    "state.battery_low": "exported",
    "state.last_seen": "time",
}

#: Every field of the collector contract and how the export treats it.
CONTRACT_FIELDS = {
    "CollectorBatch.collector_id": "pseudonymized",
    "CollectorBatch.collector_version": "version",
    "CollectorBatch.seq": "exported",
    "CollectorBatch.sent_at": "time",
    "CollectorBatch.dropped": "exported",
    "CollectorBatch.events": "per_event",
    "CollectorBatch.invalid_events": "counted",
    "Confirm.ms": "exported",
    "Confirm.status": "exported",
    "Confirm.failure": "exported",
    "Confirm.srsp_status": "exported",
    "FrameReceived.t": "time",
    "FrameReceived.nwk": "pseudonymized",
    "FrameReceived.ieee": "pseudonymized",
    "FrameReceived.lqi": "exported",
    "FrameReceived.rssi": "exported",
    "FrameReceived.last_hop": "pseudonymized",
    "FrameReceived.radius": "exported",
    "FrameReceived.broadcast": "exported",
    "FrameReceived.src_ep": "exported",
    "FrameReceived.zcl_tsn": "exported",
    "RequestDone.t": "time",
    "RequestDone.ieee": "pseudonymized",
    "RequestDone.outcome": "exported",
    "RequestDone.rtt_ms": "exported",
    "RequestDone.queue_ms": "exported",
    "RequestDone.retries": "exported",
    "RequestDone.confirms": "exported",
    "RequestDone.last_hop": "pseudonymized",
    "RequestDone.radius": "exported",
    "RouteRecord.t": "time",
    "RouteRecord.nwk": "pseudonymized",
    "RouteRecord.relays": "pseudonymized",
    "RouteRecord.last_hop_lqi": "exported",
    "RouteRecord.last_hop_rssi": "exported",
    "AddressSeen.t": "time",
    "AddressSeen.ieee": "pseudonymized",
    "AddressSeen.nwk": "pseudonymized",
    "CapabilitiesReport.t": "time",
    "CapabilitiesReport.states": "contract_names",
    "CapabilitiesReport.reasons": "dropped",
    "CoordinatorReset.t": "time",
    "CoordinatorReset.reason": "exported",
    "CoordinatorReset.transport_rev": "exported",
    "CoordinatorReset.product_id": "exported",
    "CoordinatorReset.major_rel": "exported",
    "CoordinatorReset.minor_rel": "exported",
    "CoordinatorReset.hw_rev": "exported",
    "CoordinatorReset.expected": "exported",
    "DeviceJoin.t": "time",
    "DeviceJoin.ieee": "pseudonymized",
    "DeviceJoin.nwk": "pseudonymized",
    "DeviceJoin.parent": "pseudonymized",
    "DeviceJoin.source": "dropped",
    "StatePublished.t": "time",
    "StatePublished.ieee": "pseudonymized",
    "StatePublished.proc_ms": "exported",
    "TransportErrors.t": "time",
    "TransportErrors.fcs": "exported",
    "TransportErrors.length": "exported",
    # EmberZNet, ZeroStack and unknown events are not part of export format v1.
    "MessageSent.t": "dropped",
    "MessageSent.nwk": "dropped",
    "MessageSent.ieee": "dropped",
    "MessageSent.status": "dropped",
    "MessageSent.ms": "dropped",
    "AshErrors.t": "dropped",
    "AshErrors.counts": "dropped",
    "NcpError.t": "dropped",
    "NcpError.source": "dropped",
    "NcpError.status": "dropped",
    "StackStatus.t": "dropped",
    "StackStatus.status": "dropped",
    "NetworkStatus.t": "dropped",
    "NetworkStatus.nwk": "dropped",
    "NetworkStatus.ieee": "dropped",
    "NetworkStatus.code": "dropped",
    "ZeroStackEvent.kind": "dropped",
    "ZeroStackEvent.t": "dropped",
    "ZeroStackEvent.data": "dropped",
    "UnknownEvent.type": "dropped",
}
DECISIONS = frozenset(
    {
        "exported",
        "token",
        "firmware_text",
        "version",
        "pseudonymized",
        "time",
        "reduced",
        "contract_names",
        "per_event",
        "counted",
        "dropped",
    }
)
#: Event types the export renders; the others are counted as unknown and dropped.
RENDERED_EVENTS = frozenset(
    {
        "FrameReceived",
        "RequestDone",
        "RouteRecord",
        "AddressSeen",
        "CapabilitiesReport",
        "CoordinatorReset",
        "DeviceJoin",
        "StatePublished",
        "TransportErrors",
    }
)


def _paths(value: Any, prefix: str) -> Iterator[str]:
    """Dotted paths of every leaf field; list items as ``[]``."""
    if isinstance(value, dict):
        for key, item in value.items():
            yield from _paths(item, f"{prefix}.{key}")
    elif isinstance(value, list):
        for item in value:
            yield from _paths(item, f"{prefix}[]")
    else:
        yield prefix


def _full_mirror() -> BridgeMirror:
    """A mirror fed with every field Zigbee2MQTT sends, plus many it does not."""
    plant = _Plant(7)
    _network(plant)
    mirror = BridgeMirror(INSTANCE_ID, BASE)
    for message in _messages(plant, 1_700_000_000_000):
        if message.topic != f"{BASE}/{contract.EVENTS_TOPIC}":
            mirror.handle(message.topic, message.payload, message.retained, message.received_at)
    full_state = {
        "linkquality": 80,
        "battery": 55,
        "battery_low": False,
        "last_seen": 1_700_000_000_000,
        "voltage": 2900,
        "temperature": 21.5,
        "humidity": 40,
        "pressure": 1000,
        "occupancy": True,
        "contact": True,
        "state": "ON",
        "brightness": 100,
        "power": 5,
        "energy": 1.5,
        "action": "single",
        "update": {"state": "idle"},
        "update_available": False,
        "device": {"friendly_name": "x"},
    }
    name = plant.devices[1].name
    mirror.handle(f"{BASE}/{name}", json.dumps(full_state).encode(), False, 1_700_000_000_001)
    return mirror


def test_every_bridge_mirror_field_has_an_export_decision() -> None:
    mirror = _full_mirror()
    assert mirror.info is not None
    found = set(_paths(mirror.info, "info"))
    for device in mirror.devices.values():
        found.update(_paths(device, "device"))
    for group in mirror.groups:
        found.update(_paths(group, "group"))
    for ieee in mirror.devices:
        found.update(_paths(mirror.state_of(ieee)["values"], "state"))
    unknown = found - set(BRIDGE_FIELDS)
    assert not unknown, (
        f"new bridge mirror fields without export decision: {sorted(unknown)}; "
        "add them to BRIDGE_FIELDS (and to the positive list in export/ if exported)"
    )
    missing = set(BRIDGE_FIELDS) - found
    assert not missing, f"fields gone from the bridge mirror: {sorted(missing)}"
    assert set(BRIDGE_FIELDS.values()) <= DECISIONS


def _contract_classes() -> list[type]:
    classes: list[type] = [contract.CollectorBatch, contract.Confirm]
    for member in typing.get_args(contract.CollectorEvent.__value__):
        classes.append(member)
    return classes


def test_every_collector_contract_field_has_an_export_decision() -> None:
    found = {
        f"{cls.__name__}.{f.name}" for cls in _contract_classes() for f in dataclasses.fields(cls)
    }
    unknown = found - set(CONTRACT_FIELDS)
    assert not unknown, (
        f"new collector contract fields without export decision: {sorted(unknown)}; "
        "add them to CONTRACT_FIELDS (and to export/messages.py if exported)"
    )
    missing = set(CONTRACT_FIELDS) - found
    assert not missing, f"fields gone from the collector contract: {sorted(missing)}"
    assert set(CONTRACT_FIELDS.values()) <= DECISIONS
    # An event type with exported fields must be rendered, and only those are.
    exporting = {
        name.split(".")[0]
        for name, decision in CONTRACT_FIELDS.items()
        if decision != "dropped" and not name.startswith(("CollectorBatch.", "Confirm."))
    }
    assert exporting == RENDERED_EVENTS


#: Capability names of the collector contract the export leaves out: their sources
#: (EmberZNet and ZeroStack events) are not part of export format v1.
CAPABILITIES_NOT_EXPORTED = frozenset(
    {"ash_errors", "ncp_errors", "stack_status", "network_status", "zerostack"}
)
#: Other words in backticks of the ``capabilities`` row of the contract.
_CAPABILITY_ROW_WORDS = frozenset(
    {"capabilities", "available", "limited", "unsupported", "unknown", "reasons"}
)


def _documented_capabilities(path: str) -> set[str]:
    text = (ROOT / path).read_text(encoding="utf-8")
    row = next(line for line in text.splitlines() if line.startswith("| `capabilities` |"))
    return set(re.findall(r"`([a-z0-9_]+)`", row)) - _CAPABILITY_ROW_WORDS


def test_every_documented_capability_has_an_export_decision() -> None:
    """A capability added to the collector contract fails until the export decides on it."""
    documented = _documented_capabilities("docs/SAMMLER_VERTRAG.md")
    # The German translation of the contract must name the same capabilities.
    assert _documented_capabilities("docs/SAMMLER_VERTRAG.de.md") == documented
    exported = set(export_messages.CAPABILITY_NAMES)
    assert not exported & CAPABILITIES_NOT_EXPORTED
    undecided = documented - exported - CAPABILITIES_NOT_EXPORTED
    assert not undecided, (
        f"capabilities without export decision: {sorted(undecided)}; add them to "
        "CAPABILITY_NAMES in export/messages.py or to CAPABILITIES_NOT_EXPORTED"
    )
    assert exported | CAPABILITIES_NOT_EXPORTED == documented
    assert "read_requests" in exported
    # A documented capability passes the export, an unknown name never does.
    assert export_messages.safe_capability("read_requests") == "read_requests"
    assert export_messages.safe_capability("nas-x1.example.com") is None
