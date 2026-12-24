"""Capability reports and ``capability_changed`` events: no burst at restarts.

Starts of Zigbee2MQTT report short-lived states (RSSI "unsupported" until the ZeroStack
telemetry is negotiated again, last hop "unknown" until the first frame), and a restart
of the core used to report every capability again. Neither may become an event; real
changes still do, with the time they began.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.ingest.capability_gate import START_GRACE_MS, CapabilityGate
from azd_core.model import EventType
from azd_core.ports import InboundMessage
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, make_config

BASE = "zigbee2mqtt"


class Collector:
    """Batches of one collector run with capability reports."""

    def __init__(self, core: Core, clock: ManualClock, run: str) -> None:
        self.core, self.clock, self.run, self.seq = core, clock, run, 0

    async def caps(self, caps: dict[str, str], reasons: dict[str, str] | None = None) -> None:
        report: dict[str, Any] = {"type": "capabilities", "t": self.clock.now_ms(), "caps": caps}
        if reasons:
            report["reasons"] = reasons
        await self.batch([report])

    async def batch(self, events: list[dict[str, Any]]) -> None:
        body = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": self.run, "version": "0.1.0"},
            "seq": self.seq,
            "sent_at": self.clock.now_ms(),
            "events": events,
        }
        self.seq += 1
        message = InboundMessage(
            f"{BASE}/bridge/azd/events", json.dumps(body).encode(), False, self.clock.now_ms()
        )
        await self.core.ingest(INSTANCE_ID, message)


def _core(storage: MemoryStorage, clock: ManualClock) -> Core:
    cfg = make_config()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


def _changes(storage: MemoryStorage) -> list[tuple[str, str, int]]:
    return [
        (str(e.details["capability"]), str(e.details["state"]), e.at)
        for e in storage.events
        if e.type is EventType.CAPABILITY_CHANGED
    ]


def test_restarts_report_no_capability_again() -> None:
    async def run() -> None:
        storage, clock = MemoryStorage(), ManualClock()
        core = _core(storage, clock)
        await core.start()
        z2m = Collector(core, clock, "run-1")
        # First run of a new installation: what is known is published once.
        await z2m.caps({"retries": "available", "rssi": "unsupported", "hops": "unknown"})
        clock.advance(1_000)
        await z2m.caps({"retries": "available", "rssi": "unsupported", "hops": "available"})
        assert {(n, s) for n, s, _ in _changes(storage)} == {
            ("retries", "available"),
            ("rssi", "unsupported"),
            ("hops", "available"),
        }, "first detection, without the empty 'unknown'"
        # Telemetry negotiated 7 s after the start: a change from a known state, held.
        clock.advance(6_000)
        started = clock.now_ms()
        await z2m.caps({"retries": "available", "rssi": "limited", "hops": "available"})
        assert len(_changes(storage)) == 3, "held during the start of the run"
        clock.advance(START_GRACE_MS)
        await z2m.batch([])
        assert _changes(storage)[-1] == ("rssi", "limited", started), "published with its start"

        # Zigbee2MQTT restarts: the same short phases, no event at all.
        before = len(_changes(storage))
        clock.advance(600_000)
        z2m = Collector(core, clock, "run-2")
        await z2m.caps({"retries": "available", "rssi": "unsupported", "hops": "unknown"})
        clock.advance(7_000)
        await z2m.caps({"retries": "available", "rssi": "limited", "hops": "available"})
        clock.advance(START_GRACE_MS)
        await z2m.batch([])
        assert len(_changes(storage)) == before

        # The core restarts with the stored events: the same states are no change.
        await core.stop()
        clock.advance(60_000)
        core = _core(storage, clock)
        await core.start()
        z2m = Collector(core, clock, "run-2")
        z2m.seq = 10
        await z2m.caps({"retries": "available", "rssi": "limited", "hops": "available"})
        clock.advance(START_GRACE_MS)
        await z2m.batch([])
        assert len(_changes(storage)) == before

        # A real change after the start phase is published at once.
        await z2m.caps(
            {"retries": "available", "rssi": "unknown", "hops": "available"},
            {"rssi": "the coordinator's device table cannot be read right now"},
        )
        assert _changes(storage)[-1][:2] == ("rssi", "unknown")
        await core.stop()

    asyncio.run(run())


def test_a_state_that_ends_where_it_began_is_no_event() -> None:
    gate = CapabilityGate()
    gate.set_baseline({"rssi": "limited"})
    gate.run_started(0)
    assert gate.report("rssi", "unsupported", 10, None) is None
    assert gate.report("rssi", "limited", 7_000, None) is None
    assert gate.settle(START_GRACE_MS + 1) == []
    # After the start phase a change is immediate, and a held one keeps its start time.
    gate.run_started(1_000_000)
    assert gate.report("rssi", "unsupported", 1_000_010, None) is None
    assert gate.report("rssi", "unsupported", 1_005_000, None) is None
    [change] = gate.settle(1_000_000 + START_GRACE_MS)
    assert (change.state, change.at) == ("unsupported", 1_000_010)
    change2 = gate.report("rssi", "limited", 2_000_000, None)
    assert change2 is not None
    assert change2.at == 2_000_000
