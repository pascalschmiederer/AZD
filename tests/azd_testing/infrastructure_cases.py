"""Replay cases of the infrastructure rules, built with the test data simulation.

Like :mod:`.diagnosis_cases` they are written as JSON lines replay files (the export
format keeps neither ``bridge/state`` changes nor availability messages) and replayed in
the normal replay runtime. Identities are invented (vendor ``AZD-Sim``).
"""

from __future__ import annotations

from collections.abc import Callable

from azd_testing.datasets import MINUTE, SIM_START, SimDevice, Simulation
from azd_testing.diagnosis_cases import Case, write_jsonl

__all__ = ["CASES", "START", "write_jsonl"]

START = SIM_START


def _network(sim: Simulation) -> tuple[list[SimDevice], list[SimDevice]]:
    routers = [sim.add_device("repeater", parent=0) for _ in range(4)]
    sensors = [
        sim.add_device("climate", parent=routers[i % 4].index, report_every=2 * MINUTE)
        for i in range(8)
    ]
    return routers, sensors


def _failed_request(sim: Simulation, at: int, device: SimDevice, *, srsp: bool) -> None:
    confirm = {"ms": 6_000, "failure": "srsp_timeout"} if srsp else {"ms": 900, "status": 0xE9}
    sim.emit(
        at,
        {
            "type": "request_done",
            "ieee": device.ieee,
            "outcome": "other" if srsp else "no_ack",
            "queue_ms": 1_500,
            "retries": 0,
            "confirms": [confirm],
        },
    )


def coordinator_hang(*, failing: bool = True) -> Case:
    """The coordinator hangs from 70 to 85 min: sends fail, hardly any frames.

    ``failing=False``: frames stop, but the sends keep working (no hang, control case).
    """
    sim = Simulation(9101, 110 * MINUTE)
    routers, sensors = _network(sim)
    devices = [*routers, *sensors]
    begin, end = SIM_START + 70 * MINUTE, SIM_START + 85 * MINUTE

    def tick(now: int) -> None:
        if now == begin:
            for device in devices:
                device.online = False  # no reports, no availability pings of the simulation
        if begin <= now < end and (now - begin) % 10_000 == 0:
            target = routers[(now // 10_000) % len(routers)]
            if failing:
                _failed_request(sim, now, target, srsp=(now // 10_000) % 3 == 0)
            else:
                sim.request(now, target)
        if now == end:
            for device in devices:
                device.online = True
                device.next_report = now + sim.rng.randrange(1_000, 60_000)

    sim.ticks.append(tick)
    return sim.run(), {"router": routers[0].ieee, "sensor": sensors[0].ieee}


def mass_outage(*, offline: int = 9) -> Case:
    """A silent coordinator: Zigbee2MQTT marks ``offline`` of the 10 mains powered devices
    (active availability) offline one by one over 400 s from 20 min, as its timeout
    runs out device by device; they come back at 70 min."""
    sim = Simulation(9102, 100 * MINUTE)
    routers = [sim.add_device("repeater", parent=0) for _ in range(4)]
    plugs = [sim.add_device("plug", parent=routers[i % 4].index) for i in range(6)]
    sensors = [
        sim.add_device("climate", parent=routers[i % 4].index, report_every=2 * MINUTE)
        for i in range(4)
    ]
    active = [*routers, *plugs]
    begin, back = SIM_START + 20 * MINUTE, SIM_START + 70 * MINUTE
    step = 50_000

    def tick(now: int) -> None:
        if begin <= now < begin + offline * step and (now - begin) % step == 0:
            sim.set_available(now, active[(now - begin) // step], False)
        if now == back:
            for device in active[:offline]:
                sim.set_available(now, device, True)
                device.next_report = now + sim.rng.randrange(1_000, 60_000)

    sim.ticks.append(tick)
    return sim.run(), {
        "offline": ",".join(d.ieee for d in active[:offline]),
        "online": sensors[-1].ieee,
    }


def capture_outage() -> Case:
    """No collector batch from 20 to 32 min while Zigbee2MQTT stays online."""
    sim = Simulation(9103, 60 * MINUTE)
    _routers, sensors = _network(sim)
    sim.down.append((SIM_START + 20 * MINUTE, SIM_START + 32 * MINUTE))
    return sim.run(), {"sensor": sensors[0].ieee}


def z2m_offline() -> Case:
    """``bridge/state`` offline from 10 to 15 min, then a new collector run."""
    sim = Simulation(9104, 45 * MINUTE)
    _network(sim)
    down, up = SIM_START + 10 * MINUTE, SIM_START + 15 * MINUTE

    def tick(now: int) -> None:
        if now == down:
            sim.publish(now, "bridge/state", {"state": "offline"})
        if now == up:
            sim.publish(now, "bridge/state", {"state": "online"})
            sim.start_collector(now + 400)

    sim.down.append((down + 1_000, up))
    sim.ticks.append(tick)
    return sim.run(), {}


def host_rejections() -> Case:
    """Piled-up INVALIDPARAMETER and APS duplicate rejections from 20 to 30 min."""
    sim = Simulation(9105, 50 * MINUTE)
    routers, _sensors = _network(sim)
    begin, end = SIM_START + 20 * MINUTE, SIM_START + 30 * MINUTE

    def tick(now: int) -> None:
        if begin <= now < end and (now - begin) % 15_000 == 0:
            target = routers[(now // 15_000) % len(routers)]
            status = 0xB8 if (now // 15_000) % 4 == 0 else 0x02
            sim.emit(
                now,
                {
                    "type": "request_done",
                    "ieee": target.ieee,
                    "outcome": "other",
                    "queue_ms": 5,
                    "retries": 0,
                    "confirms": [{"ms": 3, "failure": "srsp_rejected", "srsp_status": status}],
                },
            )

    sim.ticks.append(tick)
    return sim.run(), {"router": routers[0].ieee}


CASES: dict[str, Callable[[], Case]] = {
    "coordinator_haengt": coordinator_hang,
    "nur_stille": lambda: coordinator_hang(failing=False),
    "massenausfall": mass_outage,
    "wenige_offline": lambda: mass_outage(offline=4),
    "erfassung_gestoert": capture_outage,
    "z2m_offline": z2m_offline,
    "host_ablehnungen": host_rejections,
}
