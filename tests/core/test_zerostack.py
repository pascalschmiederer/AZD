"""ZeroStack check and opt-in coordinator telemetry in the core.

The collector side (SYS_PING, SYS_ZS_CAPS, masking, emergency reset) is tested against
a simulated ZNP in ``z2m_extension/test/zerostack.test.ts``. Here a simulated collector
answers the core's settings on ``bridge/azd/config`` the way the collector contract
describes it. Nothing reaches a network.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

from azd_core.api import ApiRequest
from azd_core.ingest.contract import parse_batch
from azd_core.ports import InboundMessage, Principal
from azd_core.replay_runner import REPLAY_INSTANCE_ID, build_replay
from azd_core.runtime import Core
from azd_core.zerostack.service import (
    CONFIG_TOPIC,
    OUTDATED_AFTER_MS,
    RESEND_S,
    STATE_FILE,
    ZeroStackService,
    rate,
)
from azd_core.zerostack.wire import ZeroStackEvent
from azd_testing.infrastructure_cases import CASES, write_jsonl
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

BASE = "zigbee2mqtt"
DEVICE = "0x00124b0000000001"
ROUTER = "0x00124b00000000aa"
# bridge/info of the user's coordinator (2026-12-23, read only from the broker), with a
# dummy IEEE: ZeroStack firmware, but majorrel 1 and no "zerostack" in the type text,
# so the passive suspicion does not fire; only the check (MT_CAP_ZS) can tell.
USER_BRIDGE_INFO = {
    "version": "2.14.4",
    "zigbee_herdsman": {"version": "11.3.0"},
    "coordinator": {
        "type": "ZStack3x0",
        "ieee_address": "0x00124b0000000000",
        "meta": {
            "majorrel": 1,
            "minorrel": 0,
            "maintrel": 4,
            "product": 1,
            "revision": 20261218,
            "transportrev": 2,
        },
    },
    "config": {"serial": {"adapter": "zstack"}},
}


class SimCollector(SimulatedZ2M):
    """Zigbee2MQTT with a collector that answers ``bridge/azd/config`` like the real one."""

    def __init__(self, clock: Any) -> None:
        super().__init__(BASE)
        self.clock = clock
        self.zerostack = True
        self.zstack = True
        self.run = "run-1"
        self.seq = 0
        self.telemetry = False
        self.topo_interval = 300
        self.detected = "unknown"
        self.checked_at: int | None = None
        self.zs_state = "off"
        self.configs: list[dict[str, Any]] = []
        #: The coordinator grants bits never asked for (emergency reset, "refused").
        self.refuse = False
        #: Publishing a config fails (broker refuses).
        self.fail_publish = False

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        if topic == f"{BASE}/{CONFIG_TOPIC}" and self.fail_publish:
            raise ConnectionError("publish refused")
        await super().publish(topic, payload, retain=retain)
        if topic != f"{BASE}/{CONFIG_TOPIC}":
            return
        assert retain is False
        body = json.loads(payload)
        self.configs.append(body)
        if body["action"] == "zerostack_check":
            self.checked_at = self.clock.now_ms()
            self.detected = "yes" if self.zerostack else "no"
        elif body["action"] == "zerostack_config":
            was = self.telemetry
            self.telemetry = body["telemetry"]
            self.topo_interval = body.get("topo_interval", self.topo_interval)
            if not self.telemetry:
                if self.zs_state != "refused":
                    self.zs_state = "off"
            elif not was and self.zs_state != "refused":
                # Like the collector: "starting" at once, the result after the negotiation.
                self.zs_state = "starting"
                self._later_batch([self.status()])
                self.checked_at = self.clock.now_ms()
                self.detected = "yes" if self.zerostack else "no"
                self.zs_state = (
                    "unsupported" if not self.zerostack else "refused" if self.refuse else "on"
                )
        self._later_batch([self.status()])

    def status(self) -> dict[str, Any]:
        event: dict[str, Any] = {
            "type": "zerostack",
            "t": self.clock.now_ms(),
            "detected": self.detected if self.zstack else "unavailable",
            "telemetry": self.telemetry,
            "topo_interval": self.topo_interval,
            "state": self.zs_state,
        }
        if self.checked_at is not None:
            event["checked_at"] = self.checked_at
        if self.zs_state == "on":
            event.update(have=0x2A, features=0x2A, nodes=3)
        return event

    def batch(self, events: list[dict[str, Any]]) -> bytes:
        body = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": self.run, "version": "0.0.72"},
            "seq": self.seq,
            "sent_at": self.clock.now_ms(),
            "events": events,
        }
        self.seq += 1
        return json.dumps(body).encode()

    async def events(self, events: list[dict[str, Any]]) -> None:
        now = self.clock.now_ms()
        await self.inject(
            InboundMessage(f"{BASE}/bridge/azd/events", self.batch(events), False, now)
        )

    def _later_batch(self, events: list[dict[str, Any]]) -> None:
        async def deliver() -> None:
            await asyncio.sleep(0)
            await self.events(events)

        task = asyncio.get_running_loop().create_task(deliver())
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def restart(self) -> None:
        """Zigbee2MQTT restarted: a new collector run with the default setting."""
        self.run = f"run-{int(self.run.split('-')[1]) + 1}"
        self.seq = 0
        self.telemetry = False
        self.zs_state = "off"
        self.refuse = False


class Harness:
    def __init__(self, core: Core) -> None:
        self.core = core
        self.clock: Any = core.services.clock  # the test clock of conftest (advance)
        self.z2m = SimCollector(self.clock)
        core.attach_transport(INSTANCE_ID, self.z2m)
        core.zerostack.time_scale = 0.05

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    async def flush(self) -> None:
        """Let the core's own sends and the simulated answers run."""
        for _ in range(5):
            await asyncio.sleep(0)
        await self.z2m.settle()

    def configs(self) -> list[dict[str, Any]]:
        return [json.loads(p) for t, p, _r in self.z2m.published if t.endswith(CONFIG_TOPIC)]


def _live(make_core: CoreFactory, body: Callable[[Harness], Awaitable[None]]) -> None:
    async def main() -> None:
        harness = Harness(make_core())
        await harness.core.start()
        await harness.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await harness.z2m.send("bridge/info", USER_BRIDGE_INFO, retained=True)
        await asyncio.sleep(0)
        try:
            await body(harness)
        finally:
            await harness.z2m.settle()
            await harness.core.stop()

    asyncio.run(main())


# -- detection by click -----------------------------------------------------------


def test_user_coordinator_is_suspected_and_confirmed_by_the_check(
    make_core: CoreFactory,
) -> None:
    async def body(h: Harness) -> None:
        info, _ = await h.call("coordinator/info", READER)
        assert info["zerostack"] == "suspected", "release 1.x is ZeroStack, TI reports 2.x"
        assert info["zerostack_telemetry"]["state"] == "unavailable"
        assert info["zerostack_telemetry"]["reason"] == "no_collector"
        await h.z2m.events([h.z2m.status()])
        info, _ = await h.call("coordinator/info", READER)
        telemetry = info["zerostack_telemetry"]
        assert telemetry["state"] == "not_checked"
        assert telemetry["can_check"] is True
        # Passive: nothing was sent before the click.
        h.clock.advance(30 * 60_000)
        await h.z2m.events([h.z2m.status()])
        assert h.configs() == []
        _r, err = await h.call("zerostack/check", READER)
        assert err == "forbidden"
        result, err = await h.call("zerostack/check")
        assert err is None
        assert result["answered"] is True
        assert result["detected"] == "yes"
        assert result["state"] == "off"
        assert h.configs() == [{"action": "zerostack_check"}]
        info, _ = await h.call("coordinator/info", READER)
        assert info["zerostack"] == "confirmed"

    _live(make_core, body)


def test_switching_on_needs_a_confirmed_zerostack(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.zerostack = False
        await h.z2m.events([h.z2m.status()])
        _r, err = await h.call("zerostack/settings/update", telemetry=True)
        assert err == "unavailable", "not checked yet"
        result, _ = await h.call("zerostack/check")
        assert result["detected"] == "no"
        assert result["state"] == "unavailable"
        assert result["reason"] == "not_zerostack"
        _r, err = await h.call("zerostack/settings/update", telemetry=True)
        assert err == "unavailable"
        assert [c["action"] for c in h.configs()] == ["zerostack_check"]
        info, _ = await h.call("coordinator/info", READER)
        assert info["zerostack"] == "not_zerostack"

    _live(make_core, body)


def test_switch_on_and_off(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([h.z2m.status()])
        await h.call("zerostack/check")
        _r, err = await h.call("zerostack/settings/update", READER, telemetry=True)
        assert err == "forbidden"
        result, err = await h.call("zerostack/settings/update", telemetry=True, topo_interval=120)
        assert err is None
        assert result["state"] == "on"
        assert result["wanted"] is True
        assert h.configs()[-1] == {
            "action": "zerostack_config",
            "telemetry": True,
            "topo_interval": 120,
        }
        _r, err = await h.call("zerostack/settings/update", telemetry=True, topo_interval=30)
        assert err == "invalid_request"
        result, _ = await h.call("zerostack/settings/update", telemetry=False)
        assert result["state"] == "off"
        assert result["wanted"] is False

    _live(make_core, body)


def test_a_check_right_after_another_is_refused(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([h.z2m.status()])
        _r, err = await h.call("zerostack/check")
        assert err is None
        _r, err = await h.call("zerostack/check")
        assert err == "unavailable", "the collector would ignore it; no 10 s wait for nothing"
        assert len(h.configs()) == 1
        h.clock.advance(10_001)
        _r, err = await h.call("zerostack/check")
        assert err is None

    _live(make_core, body)


def test_a_failed_send_keeps_the_stored_wish(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([h.z2m.status()])
        await h.call("zerostack/check")
        h.z2m.fail_publish = True
        _r, err = await h.call("zerostack/settings/update", telemetry=True)
        assert err is not None
        status, _ = await h.call("zerostack/status", READER)
        assert status["wanted"] is False, "F-569: the stored state stays"
        assert h.core.zerostack.stored[INSTANCE_ID]["telemetry"] is False

    _live(make_core, body)


def test_refused_switches_the_wish_off_and_is_not_repeated(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([h.z2m.status()])
        await h.call("zerostack/check")
        h.z2m.refuse = True
        _result, err = await h.call("zerostack/settings/update", telemetry=True)
        assert err is None
        await h.flush()
        status, _ = await h.call("zerostack/status", READER)
        assert status["state"] == "refused"
        assert status["wanted"] is False, "no emergency reset after every restart"
        sent = len(h.configs())
        h.z2m.restart()
        h.clock.advance(int(RESEND_S * 1000) + 1)
        await h.z2m.events([h.z2m.status()])
        await h.flush()
        assert all(not c.get("telemetry") for c in h.configs()[sent:])
        assert h.z2m.telemetry is False

    _live(make_core, body)


def test_another_adapter_cannot_be_checked(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        h.z2m.zstack = False
        await h.z2m.events([h.z2m.status()])
        status, _ = await h.call("zerostack/status", READER)
        assert (status["state"], status["reason"], status["can_check"]) == (
            "unavailable",
            "not_zstack",
            False,
        )
        _r, err = await h.call("zerostack/check")
        assert err == "unavailable"
        assert h.configs() == []

    _live(make_core, body)


def test_an_old_collector_is_named(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([])
        status, _ = await h.call("zerostack/status", READER)
        assert status["reason"] == "waiting"
        h.clock.advance(OUTDATED_AFTER_MS + 1000)
        await h.z2m.events([])
        status, _ = await h.call("zerostack/status", READER)
        assert status["reason"] == "collector_outdated"

    _live(make_core, body)


# -- restore after a restart of Zigbee2MQTT ---------------------------------


def test_setting_is_restored_after_a_restart_within_a_minute(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.events([h.z2m.status()])
        await h.call("zerostack/check")
        await h.call("zerostack/settings/update", telemetry=True)
        sent = len(h.configs())
        h.z2m.restart()
        h.clock.advance(int(RESEND_S * 1000))
        # The new run reports its default (off) with its first batch: sent again at once.
        await h.z2m.events([h.z2m.status()])
        await h.flush()
        assert len(h.configs()) == sent + 1
        assert h.configs()[-1]["telemetry"] is True
        assert h.z2m.telemetry is True
        status, _ = await h.call("zerostack/status", READER)
        assert status["state"] == "on"
        # Throttled: a differing echo within 30 s is not answered again.
        h.z2m.restart()
        h.clock.advance(1000)
        await h.z2m.events([h.z2m.status()])
        await h.flush()
        assert len(h.configs()) == sent + 1
        h.clock.advance(int(RESEND_S * 1000))
        await h.z2m.events([h.z2m.status()])
        await h.flush()
        assert len(h.configs()) == sent + 2

    _live(make_core, body)


def test_nothing_is_restored_without_a_wish(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        for _ in range(3):
            h.z2m.restart()
            h.clock.advance(60_000)
            await h.z2m.events([h.z2m.status()])
            await h.flush()
        assert h.configs() == []

    _live(make_core, body)


def test_stored_wish_survives_a_core_restart(tmp_path: Path, make_core: CoreFactory) -> None:
    async def run() -> None:
        core = make_core()
        service = core.zerostack
        service._path = tmp_path / STATE_FILE
        service.stored[INSTANCE_ID] = {
            "telemetry": True,
            "topo_interval": 600,
            "detected": "yes",
            "checked_at": 5,
        }
        await service._save()
        again = ZeroStackService(make_core())
        again._loaded = False
        again.core.services.storage.path = tmp_path / "azd.db"  # type: ignore[attr-defined]
        await again.load()
        assert again.stored[INSTANCE_ID] == service.stored[INSTANCE_ID]

    asyncio.run(run())


# -- telemetry per device ---------------------------------------------------------


def test_device_values_and_their_source(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        now = h.clock.now_ms()
        link = {
            "type": "zs_link",
            "t": now,
            "ieee": ROUTER,
            "n": 12,
            "sent": 12,
            "fail": 1,
            "noack": 2,
            "aps": 3,
            "mac": [8, 2, 1, 1],
            "rssi_n": 10,
            "rssi_sum": -870,
            "rssi_min": -92,
            "rssi_last": -88,
        }
        topo = {
            "type": "zs_topology",
            "t": now,
            "generation": 7,
            "pages": 1,
            "entries": [
                {"ieee": ROUTER, "last_hop": "self", "rssi": -86, "lqi": 120, "hops": 1},
                {"ieee": DEVICE, "last_hop": ROUTER, "rssi": -60, "lqi": 200, "hops": 2},
            ],
        }
        dup = {
            "type": "zs_duplicates",
            "t": now,
            "overflow": 2,
            "entries": [{"ieee": DEVICE, "aps": 20, "nwk": 10}],
        }
        h.z2m.zs_state, h.z2m.telemetry = "on", True
        await h.z2m.events([h.z2m.status(), link, topo, dup])
        result, err = await h.call("zerostack/devices", READER)
        assert err is None
        assert result["source"] == "coordinator_zerostack"
        assert result["topo"]["n"] == 2
        assert result["topo_fresh"] is True, "read on schedule: RSSI may be shown"
        router = result["devices"][ROUTER]
        assert router["link"]["retried"] == 4
        assert router["link"]["retried_pct"] == 33.3
        assert router["link"]["rssi"] == {"n": 10, "mean": -87.0, "min": -92, "last": -88}
        assert router["topo"]["at"] == now, "coordinator view at reading time"
        assert router["direct"] is True
        assert router["notes"] == ["link_retries", "weak_signal"]
        device = result["devices"][DEVICE]
        assert device["direct"] is False
        assert device["notes"] == ["dup_repeats"], "behind a relay: no first-hop judgment"
        status, _ = await h.call("zerostack/status", READER)
        assert status["dup_overflow"] == 2
        one, _ = await h.call("zerostack/devices", READER, ieee=DEVICE)
        assert list(one["devices"]) == [DEVICE]
        # More than two read intervals (2 x 300 s) and a minute without a new table: not fresh.
        h.clock.advance(12 * 60_000)
        await h.z2m.events([h.z2m.status()])
        stale, _ = await h.call("zerostack/devices", READER)
        assert stale["topo_fresh"] is False
        # Older than the period: gone.
        h.clock.advance(25 * 3_600_000)
        result, _ = await h.call("zerostack/devices", READER, ieee=ROUTER)
        assert result["devices"][ROUTER]["link"] is None

    _live(make_core, body)


def _link(sent: int, retried: int, rssi_n: int = 0, mean: float = -50.0) -> dict[str, Any]:
    return {
        "sent": sent,
        "retried": retried,
        "rssi": {"n": rssi_n, "mean": mean} if rssi_n else None,
    }


def test_ratings_at_their_limits() -> None:
    direct = {"last_hop": "self", "rssi": None, "lqi": None}
    # link_retries: at least 10 sent and at least 30 % retried.
    assert rate(_link(10, 3), direct, None) == ["link_retries"]
    assert rate(_link(10, 2), direct, None) == []
    assert rate(_link(9, 9), direct, None) == []
    # weak_signal: RSSI <= -85 dBm or LQI < 55 from the topology ...
    assert rate(None, {**direct, "rssi": -85}, None) == ["weak_signal"]
    assert rate(None, {**direct, "rssi": -84}, None) == []
    assert rate(None, {**direct, "lqi": 54}, None) == ["weak_signal"]
    assert rate(None, {**direct, "lqi": 55}, None) == []
    # ... or the mean ACK signal of at least 5 acknowledgements.
    assert rate(_link(0, 0, 5, -85.0), direct, None) == ["weak_signal"]
    assert rate(_link(0, 0, 4, -95.0), direct, None) == []
    # Behind a relay neither applies; dup_repeats from 30 repeats.
    relay = {"last_hop": ROUTER, "rssi": -99, "lqi": 1}
    assert rate(_link(10, 10), relay, {"aps": 15, "nwk": 15}) == ["dup_repeats"]
    assert rate(None, None, {"aps": 29, "nwk": 0}) == []


def test_broken_zerostack_events_are_counted_not_used() -> None:
    def event(**fields: Any) -> dict[str, Any]:
        return {"t": 1_766_400_000_000, **fields}

    good_link = event(
        type="zs_link", ieee=DEVICE, n=1, sent=1, fail=0, noack=0, aps=0, mac=[1, 0, 0, 0]
    )
    good_link.update(rssi_n=1, rssi_sum=-60)
    events = [
        good_link,
        {**good_link, "mac": [1, 0, 0]},
        {**good_link, "rssi_sum": -500},
        # Counters that do not fit together: more retried than sent, a failure beyond
        # the confirmations, a signal without an acknowledged frame, a minimum above
        # the mean or the last value.
        {**good_link, "mac": [0, 1, 1, 0]},
        {**good_link, "fail": 2},
        {**good_link, "noack": 1},
        {**good_link, "rssi_n": 0, "rssi_sum": 0, "rssi_min": -60},
        {**good_link, "rssi_min": -50},
        {**good_link, "rssi_min": -60, "rssi_last": -70},
        event(type="zerostack", detected="maybe", telemetry=False, topo_interval=300, state="off"),
        event(type="zs_topology", generation=1, pages=1, entries=[{"ieee": "bad"}]),
        event(type="zs_duplicates", overflow=0, entries=[{"ieee": DEVICE, "aps": 300, "nwk": 0}]),
    ]
    body = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": "r", "version": "x"},
        "seq": 0,
        "sent_at": 1_766_400_000_000,
        "events": events,
    }
    batch = parse_batch(json.dumps(body).encode())
    assert batch.invalid_events == 11
    assert isinstance(batch.events[0], ZeroStackEvent)


# -- safety ---------------------------------------------------------------------------------


def test_nothing_is_sent_in_replay(tmp_path: Path) -> None:
    messages, _ids = CASES["nur_stille"]()
    path = write_jsonl(messages, tmp_path / "nur_stille.jsonl")
    admin = Principal("w", "w", WRITER.permissions)

    async def run() -> None:
        session = build_replay(path)
        await session.core.start()
        for command, params in (
            ("zerostack/check", {}),
            ("zerostack/settings/update", {"telemetry": False}),
        ):
            response = await session.core.api.handle(
                ApiRequest("t", command, {"instance_id": REPLAY_INSTANCE_ID, **params}), admin
            )
            assert response.error is not None
            assert response.error.code.value == "unavailable"
        assert session.transport.refused_publishes == 0
        await session.core.stop()

    asyncio.run(run())


def test_command_classification(make_core: CoreFactory) -> None:
    expected = {
        "zerostack/status": ("query", "read", "none"),
        "zerostack/devices": ("query", "read", "none"),
        "zerostack/check": ("action", "write", "passive"),
        "zerostack/settings/update": ("action", "write", "passive"),
    }

    async def body(h: Harness) -> None:
        info, _ = await h.call("system/info", READER)
        commands = {c["name"]: c for c in info["commands"]}
        for name, (kind, perm, impact) in expected.items():
            c = commands[name]
            assert (c["kind"], c["permission"], c["impact"]) == (kind, perm, impact), name

    _live(make_core, body)
