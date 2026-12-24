"""Generator of the test data sets (docs/TESTDATENFORMAT.md).

Each scenario simulates a Zigbee2MQTT instance with the collector as a recorded MQTT
stream: retained inventory (``bridge/info``, ``state``, ``devices``, ``groups``),
availability, diagnostic device states (link quality, last seen, battery level; never
sensor values) and collector batches (contract v1 including its optional
extensions). The stream then passes the normal export (docs/EXPORTFORMAT.md) with a fixed
pseudonym seed, so a data set is an ``azd.export`` v1 file with the section
``messages``, deterministic down to the byte. Deliberately broken telemetry, which the
export would drop, is added to ``messages`` afterwards (scenario
``fehlerhafte_telemetrie``).

Every name, address and model is invented: vendor ``AZD-Sim``, models ``SIM-…``.
"""

from __future__ import annotations

import base64
import copy
import gzip
import json
import random
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from azd_core.export.__main__ import export_messages
from azd_core.export.builder import ExportOptions
from azd_core.ingest.contract import BATCH_SCHEMA, BATCH_VERSION
from azd_core.ports import InboundMessage

#: Version of the conventions of a test data set on top of ``azd.export`` v1.
TESTDATA_VERSION = 1
BASE_TOPIC = "zigbee2mqtt"
#: Recorded start of every simulation (shifted to 0 by the relative export).
SIM_START = 1_790_000_000_000
MINUTE = 60_000
#: Data kinds of a test data set: inventory for reading, ``messages`` for the replay.
DATASET_KINDS = frozenset({"network", "devices", "groups", "messages"})
COLLECTOR_VERSION = "0.0.52"
_BATCH_EVERY = 5_000
_HEARTBEAT_EVERY = 60_000
_RECEIVE_DELAY = 20
_RADIUS = 30

# -- device catalogue (invented) ------------------------------------------------------

_CATALOGUE: dict[str, dict[str, Any]] = {
    "repeater": {
        "type": "Router",
        "power": "Mains (single phase)",
        "model": "SIM-REP-1",
        "description": "Simulated Zigbee repeater",
        "input": ["genBasic", "genIdentify"],
        "output": ["genOta"],
    },
    "plug": {
        "type": "Router",
        "power": "Mains (single phase)",
        "model": "SIM-PLUG-1",
        "description": "Simulated smart plug",
        "input": ["genBasic", "genIdentify", "genOnOff"],
        "output": ["genOta"],
    },
    "bulb": {
        "type": "Router",
        "power": "Mains (single phase)",
        "model": "SIM-BULB-1",
        "description": "Simulated light bulb",
        "input": ["genBasic", "genIdentify", "genOnOff", "genLevelCtrl", "lightingColorCtrl"],
        "output": ["genOta"],
    },
    "climate": {
        "type": "EndDevice",
        "power": "Battery",
        "model": "SIM-CLIMATE-1",
        "description": "Simulated temperature and humidity sensor",
        "input": ["genBasic", "genPowerCfg", "msTemperatureMeasurement", "msRelativeHumidity"],
        "output": ["genOta"],
        "reporting": ("msTemperatureMeasurement", "measuredValue", 10, 3600, 10),
    },
    "motion": {
        "type": "EndDevice",
        "power": "Battery",
        "model": "SIM-MOTION-1",
        "description": "Simulated motion sensor",
        "input": ["genBasic", "genPowerCfg", "msOccupancySensing"],
        "output": ["genOta"],
    },
    "remote": {
        "type": "EndDevice",
        "power": "Battery",
        "model": "SIM-REMOTE-1",
        "description": "Simulated remote control",
        "input": ["genBasic", "genPowerCfg"],
        "output": ["genOnOff", "genLevelCtrl", "genOta"],
    },
}


@dataclass(slots=True)
class SimDevice:
    """One simulated device; ``parent`` is the index of its parent (``0`` = coordinator)."""

    index: int
    kind: str
    ieee: str
    name: str
    nwk: int
    parent: int
    #: Link quality of the link to the parent (0..255).
    link: int
    report_every: int
    next_report: int = 0
    tsn: int = 0
    online: bool = True
    battery: int | None = None
    last_seen: int | None = None
    #: Behaviour flags of the scenario (``retries``, ``tsn_repeat``, ``sleepy`` …).
    flags: set[str] = field(default_factory=set)
    #: Second parent used for a share of the frames (``alt_share``, routing data set).
    alt_parent: int | None = None
    alt_share: float = 0.0

    @property
    def is_router(self) -> bool:
        return self.kind in ("repeater", "plug", "bulb")


@dataclass(frozen=True, slots=True)
class Scenario:
    """A test data set: name, description and how to simulate it."""

    id: str
    title: str
    description: str
    cases: tuple[str, ...]
    seed: int
    duration: int
    build: Callable[[Simulation], None]
    compressed: bool = False


class Simulation:
    """Builds the recorded stream of one scenario (deterministic for a seed)."""

    def __init__(self, seed: int, duration: int) -> None:
        self.rng = random.Random(seed)
        self.duration = duration
        self.end = SIM_START + duration
        self.devices: list[SimDevice] = []
        self.groups: list[dict[str, Any]] = []
        self.messages: list[InboundMessage] = []
        self.events: list[dict[str, Any]] = []
        self.collector_run = 1
        self.seq = 0
        self.skip_seqs: set[int] = set()
        #: Events the collector dropped (buffer full), reported with the first batch
        #: after ``dropped_after`` that carries a frame of a visible (climate) device.
        self.dropped = 0
        self.dropped_after = 0
        #: Times at which Zigbee2MQTT (and with it the collector) is stopped.
        self.down: list[tuple[int, int]] = []
        self.ticks: list[Callable[[int], None]] = []
        self._nwk_used: set[int] = {0}
        self.add_device("coordinator", parent=0, link=255)

    # -- building --------------------------------------------------------------------

    def _new_nwk(self) -> int:
        while True:
            nwk = self.rng.randrange(0x0001, 0xFFF0)
            if nwk not in self._nwk_used:
                self._nwk_used.add(nwk)
                return nwk

    def add_device(
        self,
        kind: str,
        *,
        parent: int = 0,
        link: int | None = None,
        report_every: int | None = None,
        flags: set[str] | None = None,
    ) -> SimDevice:
        """Add a device below ``parent``; returns it."""
        index = len(self.devices)
        ieee = f"0x5a1d{index:012x}"
        nwk = 0 if kind == "coordinator" else self._new_nwk()
        if report_every is None:
            report_every = {
                "repeater": 5 * MINUTE,
                "plug": 2 * MINUTE,
                "bulb": 4 * MINUTE,
                "climate": 6 * MINUTE,
                "motion": 3 * MINUTE,
                "remote": 7 * MINUTE,
            }.get(kind, 10 * MINUTE)
        device = SimDevice(
            index=index,
            kind=kind,
            ieee=ieee,
            name="Coordinator" if kind == "coordinator" else f"sim-{kind}-{index:03d}",
            nwk=nwk,
            parent=parent,
            link=link if link is not None else self.rng.randint(150, 235),
            report_every=report_every,
            flags=set(flags or ()),
        )
        if kind != "coordinator":
            device.next_report = SIM_START + self.rng.randrange(1_000, report_every)
            device.tsn = self.rng.randrange(0, 256)
            if _CATALOGUE[kind]["power"] == "Battery":
                device.battery = self.rng.randint(55, 100)
        self.devices.append(device)
        return device

    def add_group(self, number: int, name: str, members: list[SimDevice]) -> None:
        """A Zigbee group with one scene."""
        self.groups.append(
            {
                "id": number,
                "friendly_name": name,
                "members": [{"ieee_address": d.ieee, "endpoint": 1} for d in members],
                "scenes": [{"id": 1, "name": "sim scene"}],
            }
        )

    def standard_network(
        self, *, repeaters: int, plugs: int, bulbs: int, climate: int, motion: int, remotes: int
    ) -> None:
        """A tree: routers below the coordinator or another router, end devices below."""
        routers: list[SimDevice] = []
        for kind, count in (("repeater", repeaters), ("plug", plugs), ("bulb", bulbs)):
            for _ in range(count):
                parent = 0
                if routers and self.rng.random() < 0.4:
                    parent = self.rng.choice(routers).index
                routers.append(self.add_device(kind, parent=parent))
        parents = [0, *(r.index for r in routers)]
        for kind, count in (("climate", climate), ("motion", motion), ("remote", remotes)):
            for _ in range(count):
                self.add_device(kind, parent=self.rng.choice(parents))
        bulbs_list = [d for d in self.devices if d.kind == "bulb"]
        if bulbs_list:
            self.add_group(1, "sim-group-1", bulbs_list[: max(1, len(bulbs_list) // 2)])
            self.add_group(2, "sim-group-2", bulbs_list[len(bulbs_list) // 2 :])

    # -- paths and radio ---------------------------------------------------------------

    def path(self, device: SimDevice, parent: int | None = None) -> list[SimDevice]:
        """Relays from the device towards the coordinator (nearest to the source first);
        ``parent`` replaces the device's own parent (alternative path)."""
        relays: list[SimDevice] = []
        current = device
        step = device.parent if parent is None else parent
        while step != 0 and len(relays) < 16:
            current = self.devices[step]
            relays.append(current)
            step = current.parent
        return relays

    def lqi_rssi(self, device: SimDevice, relays: list[SimDevice] | None = None) -> tuple[int, int]:
        """Link quality and RSSI as the coordinator sees them (the last hop's link)."""
        relays = self.path(device) if relays is None else relays
        link = relays[-1].link if relays else device.link
        lqi = max(0, min(255, link + self.rng.randint(-12, 12)))
        rssi = max(-100, min(-20, int(-100 + lqi * 0.27) + self.rng.randint(-2, 2)))
        return lqi, rssi

    def rtt(self, device: SimDevice) -> int:
        """Round trip in ms: per hop more with a weak link."""
        total = 0
        for hop in [device, *self.path(device)]:
            total += self.rng.randint(12, 35) + max(0, 150 - hop.link) * 3
        return total

    # -- events --------------------------------------------------------------------------

    def emit(self, at: int, event: dict[str, Any]) -> None:
        """A collector event at ``at`` (sent with the next batch)."""
        self.events.append({"t": at, **event})

    def publish(self, at: int, topic: str, payload: Any, *, retained: bool = False) -> None:
        """A Zigbee2MQTT message (JSON payload) on ``<base>/topic``."""
        raw = json.dumps(payload, separators=(",", ":")).encode()
        self.messages.append(InboundMessage(f"{BASE_TOPIC}/{topic}", raw, retained, at))

    def publish_inventory(self, at: int, *, retained: bool = False) -> None:
        """``bridge/state``, ``info``, ``devices`` and ``groups`` (retained at the start)."""
        coordinator = self.devices[0]
        self.publish(at, "bridge/state", {"state": "online"}, retained=retained)
        self.publish(
            at,
            "bridge/info",
            {
                "version": "2.7.1",
                "coordinator": {
                    "type": "zStack3x0",
                    "ieee_address": coordinator.ieee,
                    "meta": {"revision": 20250101},
                },
                "network": {"channel": 15, "pan_id": 4660, "extended_pan_id": "0x5a1d5a1d5a1d5a1d"},
                "log_level": "info",
                "permit_join": False,
                "permit_join_end": None,
                "restart_required": False,
                "config": {"availability": {"enabled": True}, "advanced": {"last_seen": "epoch"}},
            },
            retained=retained,
        )
        inventory = [self._inventory(d) for d in self.devices]
        self.publish(at, "bridge/devices", inventory, retained=retained)
        self.publish(at, "bridge/groups", self.groups, retained=retained)

    def _inventory(self, device: SimDevice) -> dict[str, Any]:
        if device.kind == "coordinator":
            return {
                "ieee_address": device.ieee,
                "friendly_name": device.name,
                "network_address": 0,
                "type": "Coordinator",
                "supported": True,
                "disabled": False,
                "interview_state": "SUCCESSFUL",
                "endpoints": {"1": {"bindings": [], "clusters": {"input": [], "output": []}}},
            }
        spec = _CATALOGUE[device.kind]
        bindings: list[dict[str, Any]] = []
        reportings: list[dict[str, Any]] = []
        if "reporting" in spec:
            cluster, attribute, low, high, change = spec["reporting"]
            bindings.append(
                {
                    "cluster": cluster,
                    "target": {
                        "type": "endpoint",
                        "ieee_address": self.devices[0].ieee,
                        "endpoint": 1,
                    },
                }
            )
            reportings.append(
                {
                    "cluster": cluster,
                    "attribute": attribute,
                    "minimum_report_interval": low,
                    "maximum_report_interval": high,
                    "reportable_change": change,
                }
            )
        if device.kind == "remote" and self.groups:
            group = self.groups[device.index % len(self.groups)]
            bindings += [
                {"cluster": c, "target": {"type": "group", "id": group["id"]}}
                for c in ("genOnOff", "genLevelCtrl")
            ]
        return {
            "ieee_address": device.ieee,
            "friendly_name": device.name,
            "network_address": device.nwk,
            "type": spec["type"],
            "power_source": spec["power"],
            "manufacturer": "AZD-Sim",
            "model_id": spec["model"],
            "supported": True,
            "disabled": False,
            "interview_state": "SUCCESSFUL",
            "software_build_id": "1.0.0",
            "date_code": "20260101",
            "definition": {
                "model": spec["model"],
                "vendor": "AZD-Sim",
                "description": spec["description"],
                "supports_ota": False,
                "exposes": [],
            },
            "endpoints": {
                "1": {
                    "bindings": bindings,
                    "clusters": {"input": spec["input"], "output": spec["output"]},
                    "configured_reportings": reportings,
                    "scenes": [],
                }
            },
        }

    def publish_state(self, at: int, device: SimDevice, lqi: int) -> None:
        """Diagnostic fields of a device message (no sensor values are simulated)."""
        device.last_seen = at
        payload: dict[str, Any] = {"linkquality": lqi, "last_seen": at}
        if device.battery is not None:
            payload["battery"] = device.battery
        self.publish(at + 3, device.name, payload)

    def set_available(self, at: int, device: SimDevice, online: bool) -> None:
        """Change and publish the availability of a device."""
        device.online = online
        state = "online" if online else "offline"
        self.publish(at, f"{device.name}/availability", {"state": state})

    def report(self, at: int, device: SimDevice) -> None:
        """A report frame of ``device`` as the collector sees it."""
        if device.alt_parent is not None:
            # Only devices with a second parent draw here, so other data sets stay equal.
            use_alt = self.rng.random() < device.alt_share
            relays = self.path(device, device.alt_parent if use_alt else None)
            lqi, rssi = self.lqi_rssi(device, relays)
        else:
            lqi, rssi = self.lqi_rssi(device)
            relays = self.path(device)
        step = 1
        if "tsn_gap" in device.flags and self.rng.random() < 0.15:
            step = self.rng.randint(2, 4)
        device.tsn = (device.tsn + step) % 256
        frame = {
            "type": "frame_rx",
            "nwk": device.nwk,
            "ieee": device.ieee,
            "lqi": lqi,
            "rssi": rssi,
            "last_hop": relays[-1].nwk if relays else device.nwk,
            "radius": _RADIUS - len(relays),
            "src_ep": 1,
            "zcl_tsn": device.tsn,
        }
        self.emit(at, frame)
        if "tsn_repeat" in device.flags and self.rng.random() < 0.2:
            self.emit(at + self.rng.randint(80, 400), dict(frame))
        if relays and self.rng.random() < 0.3:
            self.emit(
                at - 2,
                {"type": "route_record", "nwk": device.nwk, "relays": [r.nwk for r in relays]},
            )
        self.emit(
            at + 5,
            {"type": "state_published", "ieee": device.ieee, "proc_ms": self.rng.randint(2, 18)},
        )
        self.publish_state(at + 5, device, lqi)

    def request(self, at: int, device: SimDevice) -> None:
        """A request of Zigbee2MQTT to ``device`` (availability ping or read)."""
        retries = 0
        confirms: list[dict[str, Any]] = []
        outcome = "ok"
        weak = "weak" in device.flags or any("weak" in r.flags for r in self.path(device))
        if "sleepy" in device.flags:
            outcome = "expired"
            confirms.append({"ms": 7680 + self.rng.randint(0, 300), "status": 0xF0})
        elif "retries" in device.flags or weak:
            retries = self.rng.randint(1, 3)
            for _ in range(retries):
                status = 0xCD if self.rng.random() < 0.25 else 0xE9
                confirms.append({"ms": self.rng.randint(30, 900), "status": status})
            if weak and self.rng.random() < 0.3:
                outcome = "no_ack"
            else:
                confirms.append({"ms": self.rng.randint(15, 120), "status": 0})
        else:
            confirms.append({"ms": self.rng.randint(8, 60), "status": 0})
        event: dict[str, Any] = {
            "type": "request_done",
            "ieee": device.ieee,
            "outcome": outcome,
            "queue_ms": self.rng.randint(0, 40),
            "retries": retries,
            "confirms": confirms,
        }
        if outcome == "ok":
            event["rtt_ms"] = self.rtt(device) + sum(c["ms"] for c in confirms[:-1])
        self.emit(at, event)

    def start_collector(self, at: int) -> None:
        """A new collector run: capabilities and every known address."""
        self.seq = 0
        caps = {
            name: "available"
            for name in (
                "frames",
                "hops",
                "route_records",
                "round_trips",
                "retries",
                "rssi",
                "send_status",
                "confirm_time",
                "coordinator_reset",
                "join_parent",
                "sequence",
                "z2m_processing",
                "transport_errors",
            )
        }
        self.emit(at, {"type": "capabilities", "caps": caps})
        for device in self.devices[1:]:
            self.emit(at, {"type": "address_seen", "ieee": device.ieee, "nwk": device.nwk})

    # -- running -------------------------------------------------------------------------

    def is_down(self, at: int) -> bool:
        """Whether Zigbee2MQTT is stopped at ``at``."""
        return any(begin <= at < end for begin, end in self.down)

    def run(self) -> list[InboundMessage]:
        """Simulate the whole duration and return the recorded stream (sorted)."""
        self.publish_inventory(SIM_START, retained=True)
        for device in self.devices[1:]:
            self.publish(
                SIM_START, f"{device.name}/availability", {"state": "online"}, retained=True
            )
            device.last_seen = SIM_START - self.rng.randrange(MINUTE, 30 * MINUTE)
            payload: dict[str, Any] = {"linkquality": device.link, "last_seen": device.last_seen}
            if device.battery is not None:
                payload["battery"] = device.battery
            self.publish(SIM_START, device.name, payload, retained=True)
        self.start_collector(SIM_START + 500)
        next_ping = SIM_START + 30_000
        for now in range(SIM_START, self.end, 1_000):
            for tick in self.ticks:
                tick(now)
            if self.is_down(now):
                continue
            for device in self.devices[1:]:
                if not device.online or now < device.next_report:
                    continue
                self.report(device.next_report, device)
                jitter = self.rng.randint(-device.report_every // 10, device.report_every // 10)
                device.next_report += device.report_every + jitter
            if now >= next_ping:
                routers = [d for d in self.devices[1:] if d.is_router and d.online]
                sleepy = [d for d in self.devices[1:] if "sleepy" in d.flags]
                for device in self.rng.sample(routers, min(len(routers), 3)):
                    self.request(now + self.rng.randint(0, 900), device)
                if sleepy and self.rng.random() < 0.3:
                    self.request(now + 400, self.rng.choice(sleepy))
                next_ping += 30_000
        self._batches()
        self.messages.sort(key=lambda m: m.received_at)
        return self.messages

    def _batches(self) -> None:
        """Pack the collector events into batches every 5 s (heartbeat after 60 s)."""
        self.events.sort(key=lambda e: e["t"])
        pending = list(self.events)
        last_sent = SIM_START
        index = 0
        for now in range(SIM_START + _BATCH_EVERY, self.end + _BATCH_EVERY, _BATCH_EVERY):
            batch: list[dict[str, Any]] = []
            while index < len(pending) and pending[index]["t"] <= now:
                batch.append(pending[index])
                index += 1
            if self.is_down(now):
                continue
            restart = [e for e in batch if e["type"] == "capabilities"]
            if restart and now - _BATCH_EVERY > SIM_START + 1_000:
                self.collector_run += 1
                self.seq = 0
            if not batch and now - last_sent < _HEARTBEAT_EVERY:
                continue
            self._send(now, batch)
            last_sent = now

    def _take_dropped(self, now: int, events: list[dict[str, Any]]) -> int:
        climate = {d.ieee for d in self.devices if d.kind == "climate"}
        if not self.dropped or now < self.dropped_after:
            return 0
        if not any(e["type"] == "frame_rx" and e.get("ieee") in climate for e in events):
            return 0  # the export would leave this batch out (only hidden devices)
        dropped, self.dropped = self.dropped, 0
        return dropped

    def _send(self, now: int, events: list[dict[str, Any]]) -> None:
        seq = self.seq
        self.seq += 1
        if seq in self.skip_seqs and self.collector_run == 1:
            return  # lost on the way (data_gap in the core)
        payload = {
            "schema": BATCH_SCHEMA,
            "version": BATCH_VERSION,
            "collector": {"id": f"sim-run-{self.collector_run}", "version": COLLECTOR_VERSION},
            "seq": seq,
            "sent_at": now,
            "dropped": self._take_dropped(now, events),
            "events": events,
        }
        raw = json.dumps(payload, separators=(",", ":")).encode()
        topic = f"{BASE_TOPIC}/bridge/azd/events"
        self.messages.append(InboundMessage(topic, raw, False, now + _RECEIVE_DELAY))


# -- scenarios ---------------------------------------------------------------------------


def _stable_small(sim: Simulation) -> None:
    sim.standard_network(repeaters=3, plugs=2, bulbs=4, climate=8, motion=2, remotes=2)


def _unstable_small(sim: Simulation) -> None:
    sim.standard_network(repeaters=3, plugs=2, bulbs=4, climate=8, motion=2, remotes=2)
    repeaters = [d for d in sim.devices if d.kind == "repeater"]
    flapping = repeaters[0]
    flapping.link = 85
    climate = [d for d in sim.devices if d.kind == "climate"]
    rejoiner = climate[0]
    sim.skip_seqs.update({40, 41, 120})
    sim.dropped, sim.dropped_after = 37, SIM_START + 12 * MINUTE
    for device in climate[1:3]:
        device.flags.add("tsn_gap")

    def tick(now: int) -> None:
        minute = (now - SIM_START) // MINUTE
        second = (now - SIM_START) // 1_000
        if second % 60 == 0 and minute in (6, 14, 22):
            sim.set_available(now, flapping, online=False)
        if second % 60 == 30 and minute in (8, 15, 25):
            sim.set_available(now, flapping, online=True)
        if now == SIM_START + 18 * MINUTE:
            new_parent = repeaters[1]
            rejoiner.parent = new_parent.index
            rejoiner.nwk = sim._new_nwk()
            sim.emit(
                now,
                {
                    "type": "device_join",
                    "ieee": rejoiner.ieee,
                    "nwk": rejoiner.nwk,
                    "parent": new_parent.nwk,
                },
            )
            sim.publish_inventory(now + 2_000)
        if second % 300 == 120:
            # A request that times out on the flapping router.
            sim.emit(
                now,
                {
                    "type": "request_done",
                    "ieee": flapping.ieee,
                    "outcome": "timeout",
                    "queue_ms": 12,
                    "retries": 2,
                    "confirms": [{"ms": 420, "status": 0xE9}, {"ms": 610, "status": 0xE9}],
                },
            )

    sim.ticks.append(tick)


def _large(sim: Simulation) -> None:
    # 500 devices per instance, about 50/3 messages per second (load target, ARCHITEKTUR.md).
    sim.standard_network(repeaters=70, plugs=30, bulbs=20, climate=300, motion=50, remotes=29)
    for device in sim.devices[1:]:
        if device.kind in ("repeater", "climate"):
            device.report_every = sim.rng.randint(25_000, 35_000)
            device.next_report = SIM_START + sim.rng.randrange(1_000, device.report_every)


def _weak_routers(sim: Simulation) -> None:
    weak = sim.add_device("repeater", parent=0, link=45, flags={"weak"})
    medium = sim.add_device("repeater", parent=0, link=95)
    strong = sim.add_device("repeater", parent=0, link=210)
    for parent in (weak, weak, weak, weak, weak, weak, medium, medium, strong, strong):
        sim.add_device("climate", parent=parent.index)
    sim.add_device("repeater", parent=weak.index, link=170)
    sim.add_device("plug", parent=strong.index)
    sim.add_device("motion", parent=weak.index)


def _retries(sim: Simulation) -> None:
    sim.standard_network(repeaters=4, plugs=1, bulbs=2, climate=10, motion=1, remotes=1)
    for device in sim.devices[1:]:
        if device.kind in ("repeater", "climate") and device.index % 2 == 0:
            device.flags.add("retries")
        if device.kind == "climate":
            device.flags.add("tsn_repeat" if device.index % 3 else "tsn_gap")


def _sleepy(sim: Simulation) -> None:
    sim.add_device("repeater", parent=0)
    router = sim.add_device("repeater", parent=0)
    for number in range(14):
        device = sim.add_device(
            "climate",
            parent=router.index if number % 2 else 0,
            report_every=sim.rng.randint(20, 55) * MINUTE,
            flags={"sleepy"},
        )
        if number in (3, 9):
            device.battery = sim.rng.randint(5, 15)  # Z2M reports the flag "low"
    silent = sim.devices[-1]
    silent.next_report = sim.end + MINUTE  # never reports in the data set

    def tick(now: int) -> None:
        if now == SIM_START + 5 * MINUTE:
            sim.set_available(now, silent, online=False)

    sim.ticks.append(tick)


def _routing_change(sim: Simulation) -> None:
    left = sim.add_device("repeater", parent=0)
    right = sim.add_device("repeater", parent=0)
    far = sim.add_device("repeater", parent=left.index)
    children = [sim.add_device("climate", parent=left.index) for _ in range(4)]
    children += [sim.add_device("climate", parent=far.index) for _ in range(2)]
    for _ in range(3):
        sim.add_device("climate", parent=right.index)

    def tick(now: int) -> None:
        if now == SIM_START + 10 * MINUTE:
            sim.set_available(now, left, online=False)
            for child in children[:4]:
                child.parent = right.index
                sim.emit(
                    now + 15_000 + child.index * 1_000,
                    {
                        "type": "device_join",
                        "ieee": child.ieee,
                        "nwk": child.nwk,
                        "parent": right.nwk,
                    },
                )
            far.parent = right.index
        if now == SIM_START + 20 * MINUTE:
            sim.set_available(now, left, online=True)
            far.parent = left.index
            for child in children[:2]:
                child.parent = left.index
                sim.emit(
                    now + 20_000 + child.index * 1_000,
                    {
                        "type": "device_join",
                        "ieee": child.ieee,
                        "nwk": child.nwk,
                        "parent": left.nwk,
                    },
                )

    sim.ticks.append(tick)


def _router_usage(sim: Simulation) -> None:
    """Router usage and paths: split paths, a busy router, an idle router,
    a deep chain, flapping routes, a route record with firmware faults and an
    unresolvable relay."""
    left = sim.add_device("repeater", parent=0, link=200)
    right = sim.add_device("repeater", parent=0, link=190)
    busy = sim.add_device("repeater", parent=0, link=180)
    sim.add_device("plug", parent=0, link=210)  # idle router: nothing goes through it
    deep_1 = sim.add_device("repeater", parent=busy.index, link=170)
    deep_2 = sim.add_device("repeater", parent=deep_1.index, link=165)
    every = 150_000  # 24 reports per hour
    split = sim.add_device("climate", parent=left.index, report_every=every)
    split.alt_parent, split.alt_share = right.index, 0.3  # 70/30
    varies = sim.add_device("climate", parent=left.index, report_every=every)
    varies.alt_parent, varies.alt_share = right.index, 0.4  # 60/40
    for _ in range(5):
        sim.add_device("climate", parent=busy.index, report_every=every)
    # Climate sensors only: the export leaves motion and remote data out by default.
    sim.add_device("climate", parent=deep_2.index, report_every=every)  # 4 hops
    flapping = sim.add_device("climate", parent=left.index, report_every=every)
    calm = sim.add_device("climate", parent=left.index, report_every=every)
    faulty = sim.add_device("climate", parent=right.index, report_every=every)

    def flap(now: int, device: SimDevice, changes: int, begin: int) -> None:
        # ``changes`` route changes within 10 minutes, each with a frame on that path.
        offset = now - begin
        step = 9 * MINUTE // changes
        if 0 < offset <= changes * step and offset % step == 0:
            device.parent = right.index if device.parent == left.index else left.index
            relays = sim.path(device)
            sim.emit(
                now, {"type": "route_record", "nwk": device.nwk, "relays": [r.nwk for r in relays]}
            )
            sim.emit(
                now + 40,
                {
                    "type": "frame_rx",
                    "nwk": device.nwk,
                    "ieee": device.ieee,
                    "lqi": relays[-1].link,
                    "last_hop": relays[-1].nwk,
                    "radius": _RADIUS - len(relays),
                },
            )

    def tick(now: int) -> None:
        flap(now, flapping, 12, SIM_START + 20 * MINUTE)
        flap(now, calm, 11, SIM_START + 40 * MINUTE)
        if now == SIM_START + 5 * MINUTE:
            # Firmware faults: 0x0000 and a repeated relay in one route record,
            # then an address nobody announced (stays unresolved).
            sim.emit(
                now,
                {"type": "route_record", "nwk": faulty.nwk, "relays": [right.nwk, 0, right.nwk]},
            )
            sim.emit(now + 60_000, {"type": "route_record", "nwk": faulty.nwk, "relays": [0x7FF1]})

    sim.ticks.append(tick)


def _coordinator_outage(sim: Simulation) -> None:
    sim.standard_network(repeaters=4, plugs=1, bulbs=2, climate=8, motion=1, remotes=1)
    outage, back = SIM_START + 10 * MINUTE + 40_000, SIM_START + 13 * MINUTE
    routers = [d for d in sim.devices if d.kind == "repeater"]

    def tick(now: int) -> None:
        if now == SIM_START + 10 * MINUTE:
            for number, device in enumerate(routers[:3]):
                sim.emit(
                    now + number * 7_000,
                    {
                        "type": "request_done",
                        "ieee": device.ieee,
                        "outcome": "other",
                        "queue_ms": 2_400,
                        "retries": 0,
                        "confirms": [{"ms": 6_000, "failure": "srsp_timeout"}],
                    },
                )
            sim.emit(now + 30_000, {"type": "transport_errors", "fcs": 4, "length": 1})
            sim.emit(
                outage - 100,
                {
                    "type": "coordinator_reset",
                    "reason": 0x72,
                    "transport_rev": 2,
                    "product_id": 1,
                    "major_rel": 2,
                    "minor_rel": 7,
                    "hw_rev": 1,
                    "expected": False,
                },
            )
        if now == outage + 1_000:
            sim.publish(now, "bridge/state", {"state": "offline"})
        if now == back:
            sim.publish_inventory(now)
            sim.start_collector(now + 400)
            sim.emit(
                now + 300,
                {
                    "type": "coordinator_reset",
                    "reason": 0,
                    "transport_rev": 2,
                    "product_id": 1,
                    "major_rel": 2,
                    "minor_rel": 7,
                    "hw_rev": 1,
                    "expected": True,
                },
            )
            for device in sim.devices[1:]:
                device.next_report = max(
                    device.next_report, back + sim.rng.randrange(5_000, 90_000)
                )

    # The batch with the unexpected reset still goes out; then Zigbee2MQTT stops.
    sim.down.append((outage + 5_000, back))
    sim.ticks.append(tick)


def _broken_telemetry(sim: Simulation) -> None:
    sim.standard_network(repeaters=3, plugs=1, bulbs=2, climate=6, motion=1, remotes=1)
    sim.skip_seqs.add(30)  # sent again later as a late batch (see _add_broken)


SCENARIOS: tuple[Scenario, ...] = (
    Scenario(
        "stabil_klein",
        "Stable small network",
        "21 devices and the coordinator, all reachable, clean collector stream.",
        ("stable", "small"),
        1001,
        30 * MINUTE,
        _stable_small,
    ),
    Scenario(
        "instabil_klein",
        "Unstable small network",
        "21 devices and the coordinator: a flapping router, request timeouts, "
        "a rejoin with a new address, "
        "lost batches, events dropped by the collector, gaps in report numbers.",
        ("unstable", "small"),
        1002,
        30 * MINUTE,
        _unstable_small,
    ),
    Scenario(
        "gross",
        "Large network near the load target",
        "500 devices in one instance (load target: 500 per instance), about 17 frames "
        "per second for 10 minutes.",
        ("large", "stable"),
        1003,
        10 * MINUTE,
        _large,
        compressed=True,
    ),
    Scenario(
        "schwache_router",
        "Weak routers",
        "A router with a poor link to the coordinator carrying six end devices and a "
        "router; a medium and a strong router for comparison.",
        ("weak_routers",),
        1004,
        30 * MINUTE,
        _weak_routers,
    ),
    Scenario(
        "wiederholungen",
        "Frequent retries",
        "Requests with up to three retries (MAC no ack, no route), repeated and skipped "
        "report numbers.",
        ("retries",),
        1005,
        30 * MINUTE,
        _retries,
    ),
    Scenario(
        "schlafende_geraete",
        "Sleeping battery devices",
        "14 battery devices reporting every 20 to 55 minutes, expired requests, two "
        "with a low battery, one offline.",
        ("sleepy_battery_devices",),
        1006,
        60 * MINUTE,
        _sleepy,
    ),
    Scenario(
        "routing_wechsel",
        "Routing changes",
        "A router goes offline, its children rejoin through another router and "
        "partly return; routes and last hops change.",
        ("routing_changes",),
        1007,
        30 * MINUTE,
        _routing_change,
    ),
    Scenario(
        "router_nutzung",
        "Router usage and paths",
        "Split paths (70/30, 60/40), five devices behind one router, an idle router, a "
        "device four hops away, routes flapping 12 and 11 times in 10 minutes, a route "
        "record with 0x0000 and a repeated relay and an unresolvable relay.",
        ("router_usage", "paths"),
        1010,
        60 * MINUTE,
        _router_usage,
    ),
    Scenario(
        "coordinator_ausfall",
        "Coordinator failure",
        "Unacknowledged data requests, transport errors, an unexpected coordinator reset "
        "(watchdog), Zigbee2MQTT offline for two minutes and a new collector run.",
        ("coordinator_failure",),
        1008,
        30 * MINUTE,
        _coordinator_outage,
    ),
    Scenario(
        "fehlerhafte_telemetrie",
        "Faulty telemetry",
        "Broken and incomplete batches and messages: invalid JSON, wrong schema and "
        "version, NaN, retained, duplicate and late batches, a wrong collector clock, "
        "invalid, unknown, too old and unresolvable events, dropped events.",
        ("faulty_telemetry",),
        1009,
        20 * MINUTE,
        _broken_telemetry,
    ),
)


def scenario(name: str) -> Scenario:
    """The scenario ``name``."""
    for item in SCENARIOS:
        if item.id == name:
            return item
    raise KeyError(name)


def simulate(item: Scenario) -> list[InboundMessage]:
    """The recorded stream of a scenario."""
    sim = Simulation(item.seed, item.duration)
    item.build(sim)
    return sim.run()


async def generate(item: Scenario) -> dict[str, Any]:
    """The test data set of a scenario as an export document."""
    messages = simulate(item)

    def options(instance_id: str) -> ExportOptions:
        return ExportOptions(
            instance_id=instance_id,
            start=SIM_START,
            end=SIM_START + item.duration,
            data=DATASET_KINDS,
            seed=f"azd-testdaten-{item.id}",
        )

    document: dict[str, Any] = await export_messages(messages, BASE_TOPIC, options)
    if item.id == "fehlerhafte_telemetrie":
        _add_broken(document)
    document["dataset"] = {
        "testdata_version": TESTDATA_VERSION,
        "id": item.id,
        "title": item.title,
        "description": item.description,
        "cases": list(item.cases),
        "generator": {"script": "scripts/testdaten-erzeugen.py", "seed": item.seed},
    }
    return document


# -- broken telemetry -------------------------------------------------------------------


def _raw(text: str) -> dict[str, str]:
    """Raw bytes of a message (the replay sends them unchanged)."""
    return {"base64": base64.b64encode(text.encode()).decode()}


def _json(value: Any) -> dict[str, Any]:
    """A JSON value outside the positive lists of the format (times are still moved)."""
    return {"json": value}


def _add_broken(document: dict[str, Any]) -> None:
    """Add messages the export would never write (it keeps only valid batches)."""
    items: list[dict[str, Any]] = document["messages"]["items"]
    batches = [i for i in items if i["topic"].endswith("/bridge/azd/events")]
    template = next(b for b in batches if b["payload"]["events"])
    collector = template["payload"]["collector"]
    last = batches[-1]["payload"]["seq"]
    visible = [
        d for d in document["devices"] if d["time_series"] == "included" and d["nwk"] is not None
    ]
    device = next(d for d in visible if d["id"].startswith("E-"))
    topic = f"{BASE_TOPIC}/bridge/azd/events"
    added: list[dict[str, Any]] = []

    def add(at: int, payload: Any, *, retained: bool = False, item_topic: str = topic) -> None:
        added.append({"at": at, "topic": item_topic, "retained": retained, "payload": payload})

    def batch(
        seq: int, sent_at: int, events: list[dict[str, Any]], dropped: int = 0
    ) -> dict[str, Any]:
        return {
            "schema": BATCH_SCHEMA,
            "version": BATCH_VERSION,
            "collector": dict(collector),
            "seq": seq,
            "sent_at": sent_at,
            "dropped": dropped,
            "events": events,
        }

    at = 2 * MINUTE
    add(at + 1_000, _raw('{"schema":"azd.collector.batch","version":1,"collector":{"id"'))
    add(at + 2_000, _json({**batch(9_999, at + 2_000, []), "schema": "other.schema"}))
    add(at + 3_000, _json({**batch(9_999, at + 3_000, []), "version": 2}))
    nan = json.dumps(batch(9_999, at + 4_000, [])).replace('"dropped": 0', '"dropped": NaN')
    add(at + 4_000, _raw(nan))
    add(at + 5_000, _json([batch(9_999, at + 5_000, [])]))
    add(at + 6_000, batch(9_999, at + 6_000, []), retained=True)
    # Duplicate: a batch arrives twice.
    add(template["at"] + 1_500, copy.deepcopy(template["payload"]))
    # Late: the batch lost on the way (Simulation.skip_seqs; the export renumbers seq
    # around hidden batches, so look for the gap) arrives ten minutes late.
    seqs = {b["payload"]["seq"] for b in batches}
    lost = min(n for n in range(last) if n not in seqs)
    lost_at = next(b["at"] for b in batches if b["payload"]["seq"] == lost + 1)
    add(lost_at + 10 * MINUTE, batch(lost, lost_at - 5_000, []))
    # Collector clock two days behind.
    add(at + 8 * MINUTE, batch(last + 1, at + 8 * MINUTE - 2 * 86_400_000, []))
    # Invalid, unknown, too old and unresolvable events plus dropped events, after the
    # last regular batch (its seq follows on).
    end = batches[-1]["at"] + 1_000
    add(
        end,
        _json(
            batch(
                last + 1,
                end,
                [
                    {"type": "frame_rx", "t": end - 100, "nwk": device["nwk"], "lqi": 300},
                    {
                        "type": "request_done",
                        "t": end - 90,
                        "ieee": device["ieee"],
                        "outcome": "ok",
                        "confirms": [None],
                    },
                    {"type": "frame_tx_future", "t": end - 80, "nwk": device["nwk"]},
                    {
                        "type": "frame_rx",
                        "t": end - 2 * 86_400_000,
                        "nwk": device["nwk"],
                        "lqi": 120,
                    },
                    {"type": "frame_rx", "t": end - 70, "nwk": 0xFFF0 - 1, "lqi": 99},
                    {
                        "type": "frame_rx",
                        "t": end - 60,
                        "nwk": device["nwk"],
                        "ieee": device["ieee"],
                        "lqi": 140,
                        "rssi": -62,
                    },
                ],
                dropped=12,
            )
        ),
    )
    # Broken Zigbee2MQTT messages: cut-off inventory, non-object device state.
    add(at + 9_000, _raw('[{"ieee_address":"0xa2d0'), item_topic=f"{BASE_TOPIC}/bridge/devices")
    add(at + 9_500, _raw("garbage"), item_topic=f"{BASE_TOPIC}/{device['id']}")
    items.extend(added)
    items.sort(key=lambda i: i["at"])


# -- files -------------------------------------------------------------------------------


def file_name(item: Scenario) -> str:
    """File name of a data set: ``<id>.json`` or ``<id>.json.gz``."""
    return f"{item.id}.json.gz" if item.compressed else f"{item.id}.json"


def dump_dataset(document: dict[str, Any], *, compressed: bool) -> bytes:
    """Bytes of a data set: JSON with one message per line (readable diffs), or gzip.

    gzip without file name and with modification time 0, so equal content gives equal
    bytes.
    """
    head = dict(document)
    messages = head.pop("messages")
    marker = "\x00items\x00"
    head["messages"] = {"base_topic": messages["base_topic"], "items": marker}
    text = json.dumps(head, ensure_ascii=False, separators=(",", ":"))
    lines = ",\n".join(
        json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in messages["items"]
    )
    text = text.replace(json.dumps(marker), f"[\n{lines}\n]") + "\n"
    data = text.encode()
    return gzip.compress(data, compresslevel=9, mtime=0) if compressed else data


def comparable(document: dict[str, Any]) -> dict[str, Any]:
    """A data set without the AZD version (it changes with every release, not the data)."""
    result = dict(document)
    result["generator"] = {**document["generator"], "version": None}
    return result


def dump_summary(summary: dict[str, Any]) -> bytes:
    """Bytes of an expected summary (``erwartet/<id>.json``)."""
    return (json.dumps(summary, ensure_ascii=False, indent=1) + "\n").encode()
