"""Replay cases of the diagnosis engine, built with the test data simulation.

The test data sets (``tests/testdaten``) pass the export format v1, which keeps neither
``bridge/event`` nor ``bridge/health``. The cases here are therefore written as JSON
lines replay files (``adapters.replay.load_jsonl``) and keep the simulated, invented
identities (vendor ``AZD-Sim``). The tests write them into ``tmp/`` and replay them in
the normal replay runtime (``replay_runner.build_replay``).
"""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

from azd_core.ports import InboundMessage
from azd_testing.datasets import MINUTE, SIM_START, SimDevice, Simulation

#: Start of every case (replay time of the first message).
START = SIM_START

type Case = tuple[list[InboundMessage], dict[str, str]]


def write_jsonl(messages: list[InboundMessage], path: Path) -> Path:
    """Write ``messages`` as a JSON lines replay file."""
    lines = [
        json.dumps(
            {
                "topic": m.topic,
                "received_at": m.received_at,
                "retained": m.retained,
                "payload": json.loads(m.payload),
            },
            separators=(",", ":"),
        )
        for m in messages
    ]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


def _timeout(sim: Simulation, at: int, device: SimDevice) -> None:
    sim.emit(
        at,
        {
            "type": "request_done",
            "ieee": device.ieee,
            "outcome": "timeout",
            "queue_ms": 5,
            "retries": 0,
            "confirms": [{"ms": 400, "status": 0xE9}],
        },
    )


def disturbance(*, long: bool) -> Case:
    """A router with request timeouts every 10 s: 3 min (short) or 45 min (long).

    The short case also has a rejoin of an end device and two route changes, the
    normal events that must not lead to a warning.
    """
    duration = 60 * MINUTE if long else 40 * MINUTE
    sim = Simulation(7001, duration)
    routers = [sim.add_device("repeater", parent=0) for _ in range(3)]
    sensors = [sim.add_device("climate", parent=routers[1].index) for _ in range(3)]
    target = routers[0]
    begin, end = (5 * MINUTE, 50 * MINUTE) if long else (10 * MINUTE, 13 * MINUTE)

    def tick(now: int) -> None:
        offset = now - SIM_START
        if begin <= offset < end and offset % 10_000 == 0:
            _timeout(sim, now, target)
        if not long and offset == 20 * MINUTE:
            sim.emit(
                now,
                {
                    "type": "device_join",
                    "ieee": sensors[0].ieee,
                    "nwk": sensors[0].nwk,
                    "parent": routers[2].nwk,
                },
            )
            sensors[0].parent = routers[2].index
        if not long and offset == 26 * MINUTE:
            sensors[0].parent = routers[1].index

    sim.ticks.append(tick)
    return sim.run(), {"target": target.ieee, "sensor": sensors[0].ieee}


def weak_and_retrying_routers() -> Case:
    """A router with a weak link and no retries, one with a strong link and retries."""
    sim = Simulation(7002, 40 * MINUTE)
    weak = sim.add_device("repeater", parent=0, link=40)
    strong = sim.add_device("repeater", parent=0, link=225, flags={"retries"})
    sim.add_device("repeater", parent=0, link=200)
    sim.add_device("climate", parent=0)
    return sim.run(), {"weak": weak.ieee, "strong": strong.ieee}


def route_search() -> Case:
    """Requests to one router of which every third needs a route search over 6 s."""
    sim = Simulation(7003, 40 * MINUTE)
    router = sim.add_device("repeater", parent=0)
    sim.add_device("repeater", parent=0)
    sim.add_device("climate", parent=0)
    count = {"n": 0}

    def tick(now: int) -> None:
        if (now - SIM_START) % 20_000 or now - SIM_START < MINUTE:
            return
        count["n"] += 1
        searching = count["n"] % 3 == 0
        confirms: list[dict[str, Any]] = []
        rtt = 40
        if searching:
            confirms.append({"ms": 6_500, "status": 0xCD})
            rtt += 6_500
        confirms.append({"ms": 20, "status": 0})
        sim.emit(
            now,
            {
                "type": "request_done",
                "ieee": router.ieee,
                "outcome": "ok",
                "queue_ms": 3,
                "retries": 1 if searching else 0,
                "confirms": confirms,
                "rtt_ms": rtt,
            },
        )

    sim.ticks.append(tick)
    return sim.run(), {"router": router.ieee}


def pairing() -> Case:
    """Joins with a leave 15 s and 60 s later (``bridge/event``)."""
    sim = Simulation(7004, 20 * MINUTE)
    sim.add_device("repeater", parent=0)
    sim.add_device("climate", parent=0)
    failed, fine = "0x5a1d0000000000f1", "0x5a1d0000000000f2"

    def event(at: int, kind: str, ieee: str) -> None:
        data = {"ieee_address": ieee, "friendly_name": ieee}
        sim.publish(at, "bridge/event", {"type": kind, "data": data})

    def tick(now: int) -> None:
        if now == SIM_START + 5 * MINUTE:
            event(now, "device_joined", failed)
            event(now + 1_000, "device_interview", failed)
            event(now + 15_000, "device_leave", failed)
        if now == SIM_START + 10 * MINUTE:
            event(now, "device_joined", fine)
            event(now + 60_000, "device_leave", fine)

    sim.ticks.append(tick)
    return sim.run(), {"failed": failed, "fine": fine}


def health() -> Case:
    """``bridge/health`` with a rejoin, an address change and a silent router."""
    sim = Simulation(7005, 30 * MINUTE)
    rejoiner = sim.add_device("repeater", parent=0)
    mover = sim.add_device("climate", parent=0)
    silent = sim.add_device("repeater", parent=0)
    calm = sim.add_device("repeater", parent=0)

    def counters(messages: int, leaves: int, changes: int) -> dict[str, int]:
        return {
            "messages": messages,
            "messages_per_sec": 0,
            "leave_count": leaves,
            "network_address_changes": changes,
        }

    def tick(now: int) -> None:
        offset = now - SIM_START
        if offset % (5 * MINUTE):
            return
        step = offset // (5 * MINUTE)
        devices = {
            rejoiner.ieee: counters(50 + step, min(step, 2), 0),
            mover.ieee: counters(20 + step, 0, 1 if step >= 2 else 0),
            silent.ieee: counters(0, 0, 0),
            calm.ieee: counters(40 + step, 0, 0),
        }
        sim.publish(
            now,
            "bridge/health",
            {
                "healthy": True,
                "response_time": now,
                "process": {"uptime_sec": 1},
                "devices": devices,
            },
        )

    sim.ticks.append(tick)
    return sim.run(), {
        "rejoiner": rejoiner.ieee,
        "mover": mover.ieee,
        "silent": silent.ieee,
        "calm": calm.ieee,
    }


def quiet_sensor() -> Case:
    """A battery sensor that reports at the start and then stays quiet for 4 hours."""
    sim = Simulation(7006, 4 * 60 * MINUTE)
    sim.add_device("repeater", parent=0)
    sensor = sim.add_device("climate", parent=0, report_every=10 * 60 * MINUTE)
    sensor.next_report = SIM_START + 30_000
    return sim.run(), {"sensor": sensor.ieee}


def restart(*, z2m: bool) -> Case:
    """A new collector run after 20 min with 30 s without recording.

    ``z2m``: Zigbee2MQTT restarts with it (``bridge/state`` offline, then online),
    otherwise only the collector restarts (reinstalled extension) and Zigbee2MQTT stays
    online. The network itself stays healthy.
    """
    sim = Simulation(7007 if z2m else 7008, 45 * MINUTE)
    routers = [sim.add_device("repeater", parent=0) for _ in range(3)]
    sim.add_device("climate", parent=routers[0].index)
    stop, back = SIM_START + 20 * MINUTE, SIM_START + 20 * MINUTE + 30_000

    def tick(now: int) -> None:
        if z2m and now == stop:
            sim.publish(now, "bridge/state", {"state": "offline"})
        if now == back:
            if z2m:
                sim.publish_inventory(now)
            sim.start_collector(now + 400)

    sim.down.append((stop, back))
    sim.ticks.append(tick)
    return sim.run(), {"router": routers[0].ieee}


#: Every case by name (for tests and manual replays).
CASES: dict[str, Callable[[], Case]] = {
    "kurze_stoerung": lambda: disturbance(long=False),
    "lange_stoerung": lambda: disturbance(long=True),
    "schwach_und_wiederholend": weak_and_retrying_routers,
    "routensuche": route_search,
    "pairing": pairing,
    "netzzustand": health,
    "ruhiger_sensor": quiet_sensor,
    "sammler_neustart": lambda: restart(z2m=False),
    "z2m_neustart": lambda: restart(z2m=True),
}
