"""Energy scan with management access, journal, restart and storage.

Everything runs against a simulated Zigbee2MQTT (test transport), a fake management
access that publishes ``bridge/state`` like a stopped and started Zigbee2MQTT, and a
simulated Z-Stack coordinator on a local TCP port. Nothing reaches a network or a
Supervisor. Tests wait for pushed task events, never fixed times.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest
from azd_core.config import CONFIG_SCHEMA_VERSION, parse_config
from azd_core.energy_scan import analysis, znp
from azd_core.energy_scan.service import (
    Backend,
    ServiceError,
    ServiceState,
)
from azd_core.energy_scan.settings import EnergyScanSettingsError, empty, validate
from azd_core.energy_scan.store import STATE_FILE, ScanStore
from azd_core.model import EventQuery, EventType
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock
from azd_testing.z2m_sim import SimulatedZ2M
from azd_testing.znp_sim import SimulatedCoordinator

from .conftest import INSTANCE_ID, READER, WRITER
from .test_operations import BOUND_S, H, _core

SETUP = {"service": {"kind": "ha_supervisor", "addon": "test_z2m"}, "coordinator": None}


class FakeService:
    """Management access double: stop/start publish bridge/state like Zigbee2MQTT."""

    def __init__(self, z2m: SimulatedZ2M, state: ServiceState = ServiceState.RUNNING) -> None:
        self.z2m = z2m
        self.current = state
        self.calls: list[str] = []
        self.comes_back = True
        self.fail_start = False
        self.on_stop: Callable[[], None] | None = None
        self.stopped = asyncio.Event()

    async def state(self) -> ServiceState:
        self.calls.append("state")
        return self.current

    async def stop(self) -> None:
        self.calls.append("stop")
        if self.on_stop is not None:
            self.on_stop()
        self.current = ServiceState.STOPPED
        await self.z2m.send("bridge/state", {"state": "offline"}, retained=True)
        self.stopped.set()

    async def start(self) -> None:
        self.calls.append("start")
        if self.fail_start:
            raise ServiceError("supervisor refused")
        self.current = ServiceState.RUNNING
        if self.comes_back:
            await self.z2m.send("bridge/state", {"state": "online"}, retained=True)


def _config(**section: Any) -> Any:
    energy = {"instances": {INSTANCE_ID: SETUP}, **section}
    return parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [{"id": INSTANCE_ID, "name": "Test", "base_topic": "zigbee2mqtt"}],
            "energy_scan": energy,
        }
    )


class E(H):
    """Started core with fake management access and simulated coordinator."""

    def __init__(self, core: Core, coordinator: SimulatedCoordinator) -> None:
        super().__init__(core)
        self.coordinator = coordinator
        self.service = FakeService(self.z2m)
        self.backend = Backend("ha_supervisor", lambda _settings: self.service)
        core.energy_scan.register_backend(self.backend)
        core.energy_scan.time_scale = 0.05

    async def info(self, ctype: str = "zStack3x0", port: str | None = None) -> None:
        await self.z2m.send(
            "bridge/info",
            {
                "version": "2.14.4",
                "coordinator": {"type": ctype, "ieee_address": "0x00124b00000000c0"},
                "network": {"channel": 15, "pan_id": 6754},
                "config": {"serial": {"port": port or self.coordinator.address}},
            },
            retained=True,
        )

    async def scan(self, **params: Any) -> dict[str, Any]:
        result = await self.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True, **params)
        task: dict[str, Any] = result["task"]
        return await self.ended(task["id"])


async def _energy(
    path: Path | None = None,
    coordinator: SimulatedCoordinator | None = None,
    service_state: ServiceState = ServiceState.RUNNING,
    **section: Any,
) -> E:
    coord = coordinator or SimulatedCoordinator()
    await coord.start()
    config = _config(**section)
    core = _core(path, config)
    h = E(core, coord)
    h.service.current = service_state
    await core.start()
    await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
    await h.info()
    return h


def _run(body: Callable[[E], Awaitable[None]], path: Path | None = None, **kw: Any) -> None:
    async def main() -> None:
        h = await _energy(path, **kw)
        try:
            await body(h)
        finally:
            await h.z2m.settle()
            await h.core.stop()
            await h.coordinator.stop()

    asyncio.run(main())


def _state_file(tmp_path: Path) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((tmp_path / STATE_FILE).read_text())
    return data


def _markers(h: E) -> list[bytes]:
    return [p for t, p, _r in h.z2m.published if t == "zigbee2mqtt/bridge/azd/operation"]


# -- registration, rights, replay -------------------------------------------------


def test_commands_rights_and_impact() -> None:
    async def body(h: E) -> None:
        commands = {c["name"]: c for c in (await h.ok("system/info"))["commands"]}
        start = commands["energy_scan/start"]
        assert (start["kind"], start["permission"], start["impact"]) == (
            "action",
            "write",
            "disruptive",
        )
        for name in ("energy_scan/rename", "energy_scan/delete", "energy_scan/settings/update"):
            assert commands[name]["permission"] == "write"
        for name in ("energy_scan/status", "energy_scan/list", "energy_scan/compare"):
            assert commands[name]["permission"] == "read"
        for name in ("energy_scan/start", "energy_scan/settings/update", "energy_scan/delete"):
            _result, code = await h.call(name, READER, instance_id=INSTANCE_ID, confirm=True)
            assert code == "forbidden"
        assert h.service.calls == []
        types = {t["name"]: t for t in (await h.ok("task/list"))["types"]}
        assert types["energy_scan"]["impact"] == "disruptive"

    _run(body)


def test_replay_runtime_refuses_the_scan() -> None:
    async def main() -> None:
        cfg = _config()
        services = CoreServices(
            clock=ManualClock(),
            storage=MemoryStorage(),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        )
        core = Core(RuntimeMode.REPLAY, cfg, services)
        service_calls: list[str] = []
        core.energy_scan.register_backend(Backend("ha_supervisor", lambda _s: service_calls))  # type: ignore[arg-type,return-value]
        await core.start()
        request = ApiRequest(
            "1", "energy_scan/start", {"instance_id": INSTANCE_ID, "confirm": True}
        )
        response = await core.api.handle(request, WRITER)
        assert response.error is not None
        assert response.error.code.value == "unavailable"
        status = await core.api.handle(ApiRequest("2", "energy_scan/status", {}), READER)
        assert status.result["instances"][0]["reason"] == "replay"
        assert service_calls == []
        await core.stop()

    asyncio.run(main())


# -- explicit setup, no fixed installation data ----------------------------------------


def test_without_setup_the_scan_is_not_available_and_nothing_is_built_in() -> None:
    assert empty()["instances"] == {}
    source = "".join(
        p.read_text() for p in Path(znp.__file__).parent.glob("*.py")
    )  # no add-on slug, host or coordinator address of an installation
    for fixed in ("45df7312", "192.168.", "socket://1", '_zigbee2mqtt"'):
        assert fixed not in source

    async def body(h: E) -> None:
        await h.ok("energy_scan/settings/update", instances={INSTANCE_ID: None})
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert (status["state"], status["reason"]) == ("unavailable", "not_set_up")
        _result, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"
        assert h.service.calls == []
        # The passive diagnosis keeps running.
        assert (await h.ok("device/list", instance_id=INSTANCE_ID)) is not None

    _run(body)


def test_way_not_offered_and_unsupported_coordinator() -> None:
    async def body(h: E) -> None:
        await h.info("ember")
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert (status["state"], status["reason"]) == ("unsupported", "coordinator_not_zstack")
        await h.info(port="mdns://slzb")
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert status["reason"] == "coordinator_address_unknown"
        # Another way than the one set up: this way is not offered here.
        h.core.energy_scan.backends.clear()
        h.core.energy_scan.register_backend(Backend("other", lambda _s: h.service))
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert status["reason"] == "way_not_offered"
        # No way at all (HA without Supervisor): not supported, nothing can be set up.
        h.core.energy_scan.backends.clear()
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert (status["state"], status["reason"]) == ("unsupported", "no_way")

    _run(body)


# -- scan flow, journal, restart --------------------------------


def test_scan_stops_measures_stores_and_restarts(tmp_path: Path) -> None:
    coordinator = SimulatedCoordinator(energy={c: 255 if c == 15 else 51 for c in range(11, 26)})

    async def body(h: E) -> None:
        journal: list[dict[str, Any]] = []
        h.service.on_stop = lambda: journal.append(_state_file(tmp_path))
        task = await h.scan(name="  Abend ")
        assert task["state"] == "succeeded", task
        assert h.service.calls == ["state", "stop", "start"]
        # original state and planned change were on disk before the stop.
        entry = journal[0]["interventions"][INSTANCE_ID]
        assert entry["original_state"] == "running"
        assert entry["planned"] == "stop_start"
        assert _state_file(tmp_path)["interventions"] == {}
        scans = (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"]
        assert len(scans) == 1
        scan = scans[0]
        assert scan["name"] == "Abend"
        assert scan["values"]["15"] == 100.0
        assert scan["values"]["11"] == 20.0
        assert scan["values"]["26"] is None  # missing channel stays missing
        assert scan["channel"] == 15
        assert scan["z2m_restored"] is True
        assert task["result"]["scan_id"] == scan["id"]
        assert coordinator.open_connections == 0
        # Marker set and cleared.
        markers = _markers(h)
        assert json.loads(markers[0])["operation"] == "energy_scan"
        assert markers[-1] == b""
        events = await h.core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.PLANNED_INTERRUPTION,))
        )
        assert events.events[0].details["restored"] is True
        # AZD's own restart is a recovery action in the same group.
        recovery = await h.core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RECOVERY_ACTION,))
        )
        (action,) = recovery.events
        assert action.details["action"] == "z2m_start"
        assert action.details["trigger"] == "after_scan"
        assert action.details["restored"] is True
        assert action.correlation_id is not None
        assert action.correlation_id == events.events[0].correlation_id
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert status["last_interruption_ms"] is not None
        history = (await h.ok("task/history"))["tasks"]
        assert history[0]["type"] == "energy_scan"

    _run(body, tmp_path / "azd.db", coordinator=coordinator)


@pytest.mark.parametrize(
    ("setup", "expected"),
    [
        ({"silent": True}, "no_answer"),
        ({"running": False, "bdb_status": 0x08}, "formation_failure"),
        ({"drop_notify": True}, "scan_timeout"),
        ({"notify_status": 0x80}, "scan_failed"),
    ],
)
def test_failed_scans_are_not_stored_and_z2m_comes_back(
    setup: dict[str, Any], expected: str
) -> None:
    async def body(h: E) -> None:
        task = await h.scan()
        assert task["state"] == "failed"
        assert task["reason"] == {"code": "coordinator_failed", "status": expected}
        assert h.service.calls[-1] == "start"
        assert task["result"]["z2m_restored"] is True
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        assert listed["scans"] == []
        assert (await h.ok("task/history"))["tasks"][0]["state"] == "failed"

    _run(body, coordinator=SimulatedCoordinator(**setup), radio_timeout_s=10)


def test_network_restored_counts_as_success() -> None:
    async def body(h: E) -> None:
        task = await h.scan()
        assert task["state"] == "succeeded"
        scan = (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"][0]
        assert scan["network"] == "restored"

    _run(body, coordinator=SimulatedCoordinator(running=False, bdb_status=0x0D))


def test_cancel_restarts_z2m_and_stores_nothing() -> None:
    async def body(h: E) -> None:
        h.coordinator.drop_notify = True
        result = await h.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        task_id = result["task"]["id"]
        await h.until(lambda: (h.last(task_id).get("progress") or {}).get("stage") == "scanning")
        await h.ok("task/cancel", id=task_id)
        task = await h.ended(task_id)
        assert task["state"] == "cancelled"
        assert h.service.calls[-1] == "start"
        assert (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"] == []

    _run(body)


def test_z2m_not_back_keeps_the_scan_and_reports_manual_steps(tmp_path: Path) -> None:
    async def body(h: E) -> None:
        h.service.comes_back = False
        task = await h.scan()
        assert task["state"] == "failed"
        assert task["reason"] == {"code": "z2m_not_back", "status": "start_z2m_manually"}
        scans = (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"]
        assert len(scans) == 1  # kept although Zigbee2MQTT stays down
        attention = (await h.ok("energy_scan/status"))["instances"][0]["attention"]
        assert attention["code"] == "restart_failed"
        assert attention["manual_steps"] == "start_z2m_manually"
        assert _state_file(tmp_path)["interventions"][INSTANCE_ID]["stage"] == "restart_failed"
        # No new scan while the old intervention is open: it would hide the problem.
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert (status["state"], status["reason"]) == ("unavailable", "intervention_open")
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"
        # Started by hand: the attention goes away.
        await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
        async with asyncio.timeout(BOUND_S):
            while (await h.ok("energy_scan/status"))["instances"][0]["attention"]:
                await asyncio.sleep(0)

    _run(body, tmp_path / "azd.db", restart_timeout_s=10)


def test_failed_stop_that_still_takes_effect_restarts_z2m() -> None:
    async def body(h: E) -> None:
        service = h.service
        original_stop = service.stop

        async def slow_stop() -> None:
            # The access gives up, the add-on stops a moment later without bridge/state.
            service.calls.append("stop")

            async def later() -> None:
                await asyncio.sleep(0.05)
                service.current = ServiceState.STOPPED

            asyncio.get_running_loop().create_task(later())
            raise ServiceError("supervisor timeout")

        service.stop = slow_stop  # type: ignore[method-assign]
        task = await h.scan()
        assert task["reason"]["code"] == "service_failed"
        assert service.calls.count("start") == 1
        assert service.current is ServiceState.RUNNING
        assert task["result"]["z2m_restored"] is True
        service.stop = original_stop  # type: ignore[method-assign]

    _run(body, stop_timeout_s=10)


def test_start_error_is_reported() -> None:
    async def body(h: E) -> None:
        h.service.fail_start = True
        task = await h.scan()
        assert task["state"] == "failed"
        assert task["result"]["z2m_restored"] is False

    _run(body, restart_timeout_s=10)


def test_already_stopped_z2m_is_not_started() -> None:
    async def body(h: E) -> None:
        h.service.current = ServiceState.STOPPED
        task = await h.scan()
        assert task["state"] == "succeeded"
        assert "stop" not in h.service.calls
        assert "start" not in h.service.calls
        assert task["result"]["stopped_by_azd"] is False

    _run(body)


# -- interruption of AZD ---------------------------------------------------------------


def _interrupted(tmp_path: Path, original: str = "running", stage: str = "stopped") -> None:
    entry = {
        "task_id": "t1",
        "service": {"kind": "ha_supervisor", "addon": "test_z2m"},
        "original_state": original,
        "planned": "stop_start",
        "stage": stage,
        "created_at": 1,
        "stopped_at": 2,
        "installation": "abcdef0123456789",
    }
    state = {
        "version": 1,
        "installation_id": "abcdef0123456789",
        "scans": [],
        "interventions": {INSTANCE_ID: entry},
        "last_interruption": {},
    }
    (tmp_path / STATE_FILE).write_text(json.dumps(state))


@pytest.mark.parametrize("stage", ["stopped", "restarting", "stopping"])
def test_crash_or_recreated_container_restarts_z2m(tmp_path: Path, stage: str) -> None:
    """A crash and a recreated container both start on the left state file."""
    _interrupted(tmp_path, stage=stage)

    async def main() -> None:
        # "stopping": AZD died before the stop took effect, Zigbee2MQTT still runs.
        state = ServiceState.RUNNING if stage == "stopping" else ServiceState.STOPPED
        h = await _energy(tmp_path / "azd.db", service_state=state)
        try:
            await h.core.energy_scan.settle()
            assert _state_file(tmp_path)["interventions"] == {}
            assert ("start" in h.service.calls) is (stage != "stopping")
            events = await h.core.services.storage.list_events(
                EventQuery(instance_id=INSTANCE_ID, types=(EventType.PLANNED_INTERRUPTION,))
            )
            assert events.events[0].details["recovered"] is True
            recovery = await h.core.services.storage.list_events(
                EventQuery(instance_id=INSTANCE_ID, types=(EventType.RECOVERY_ACTION,))
            )
            # Only an actual start is a recovery action; a running Z2M needs none.
            assert len(recovery.events) == (0 if stage == "stopping" else 1)
            if recovery.events:
                assert recovery.events[0].details["trigger"] == "after_interrupted_scan"
        finally:
            await h.core.stop()
            await h.coordinator.stop()

    asyncio.run(main())


def test_z2m_stopped_before_the_scan_is_not_started_after_a_crash(tmp_path: Path) -> None:
    _interrupted(tmp_path, original="stopped")

    async def body(h: E) -> None:
        await h.core.energy_scan.settle()
        assert "start" not in h.service.calls
        assert _state_file(tmp_path)["interventions"] == {}

    _run(body, tmp_path / "azd.db")


def test_access_registered_later_still_recovers(tmp_path: Path) -> None:
    """HA: the Supervisor way is registered after the core has started."""
    _interrupted(tmp_path)

    async def main() -> None:
        coordinator = SimulatedCoordinator()
        await coordinator.start()
        config = _config()
        core = _core(tmp_path / "azd.db", config)
        z2m = SimulatedZ2M("zigbee2mqtt")
        core.attach_transport(INSTANCE_ID, z2m)
        core.energy_scan.time_scale = 0.05
        await core.start()
        status = (await core.api.handle(ApiRequest("1", "energy_scan/status", {}), READER)).result
        assert status["instances"][0]["attention"]["code"] == "waiting_for_access"
        service = FakeService(z2m, ServiceState.STOPPED)
        core.energy_scan.register_backend(Backend("ha_supervisor", lambda _s: service))
        async with asyncio.timeout(BOUND_S):
            while "start" not in service.calls:
                await asyncio.sleep(0.01)
        await core.stop()
        await coordinator.stop()

    asyncio.run(main())


def test_stop_of_azd_during_a_scan_restarts_z2m(tmp_path: Path) -> None:
    """HA restart or entry reload: the running scan ends, Zigbee2MQTT comes back."""

    async def main() -> None:
        h = await _energy(tmp_path / "azd.db", SimulatedCoordinator(drop_notify=True))
        result = await h.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        await h.until(
            lambda: (h.last(result["task"]["id"]).get("progress") or {}).get("stage") == "scanning"
        )
        await h.core.stop()
        assert h.service.calls[-1] == "start"
        assert _state_file(tmp_path)["interventions"] == {}
        await h.coordinator.stop()

    asyncio.run(main())


def test_instance_reload_during_a_scan_restarts_z2m() -> None:
    async def body(h: E) -> None:
        h.coordinator.drop_notify = True
        result = await h.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        task_id = result["task"]["id"]
        await h.until(lambda: (h.last(task_id).get("progress") or {}).get("stage") == "scanning")
        h.core.operations.forget(INSTANCE_ID)  # what removing the HA entry does first
        task = await h.ended(task_id)
        assert task["state"] == "cancelled"
        assert h.service.calls[-1] == "start"

    _run(body)


# -- exclusivity and marker ------------------------------------------------------


def test_second_start_and_foreign_marker_are_refused() -> None:
    async def body(h: E) -> None:
        h.coordinator.drop_notify = True
        result = await h.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"
        await h.ok("task/cancel", id=result["task"]["id"])
        await h.ended(result["task"]["id"])
        now = h.core.services.clock.now_ms()
        foreign = {"installation": "other", "operation": "energy_scan", "expires_at": now + 1000}
        await h.z2m.send("bridge/azd/operation", foreign, retained=True)
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"
        status = (await h.ok("energy_scan/status"))["instances"][0]
        assert status["foreign_operation"]["operation"] == "energy_scan"
        # A crashed installation's marker expires and no longer blocks.
        h.core.services.clock.advance(2000)  # type: ignore[attr-defined]
        assert (await h.ok("energy_scan/status"))["instances"][0]["foreign_operation"] is None

    _run(body)


def test_own_leftover_marker_is_cleared_at_start() -> None:
    async def body(h: E) -> None:
        own = {"installation": h.core.energy_scan.store.installation_id, "expires_at": 1}
        await h.z2m.send("bridge/azd/operation", own, retained=True)
        async with asyncio.timeout(BOUND_S):
            while b"" not in _markers(h):
                await asyncio.sleep(0)

    _run(body)


# -- confirmation ---------------------------------------------------------------


def test_confirmation_is_required() -> None:
    async def body(h: E) -> None:
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID)
        assert code == "invalid_request"
        assert h.service.calls == []
        result = await h.ok("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        await h.ended(result["task"]["id"])

    _run(body)


# -- storage, rename, delete, limit ---------------------------------------------


def test_limit_removes_oldest_unnamed_and_refuses_when_all_are_named() -> None:
    async def body(h: E) -> None:
        for name in ("a", None, "b", None, "c"):
            assert (await h.scan(**({"name": name} if name else {})))["state"] == "succeeded"
            h.core.services.clock.advance(1000)  # type: ignore[attr-defined]
        scans = (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"]
        assert [s["name"] for s in scans] == ["c", None, "b", None, "a"]
        assert (await h.scan(name="d"))["state"] == "succeeded"
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        assert [s["name"] for s in listed["scans"]] == ["d", "c", None, "b", "a"]
        for scan in listed["scans"]:
            if scan["name"] is None:
                await h.ok("energy_scan/rename", id=scan["id"], name="x")
        assert (await h.scan(name="e"))["state"] == "succeeded"
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        assert len(listed["scans"]) == 6  # N + 1 when all are named
        assert listed["over_limit"] is True
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"
        await h.ok("energy_scan/delete", id=listed["scans"][-1]["id"])
        assert len((await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["scans"]) == 5
        _r, code = await h.call("energy_scan/delete", id="nope")
        assert code == "not_found"

    _run(body, max_scans=5)


def test_named_scans_and_one_unnamed_over_the_limit_refuse_the_next_start() -> None:
    async def body(h: E) -> None:
        for name in ("a", "b", "c", "d", "e"):
            await h.scan(name=name)
        assert (await h.scan())["state"] == "succeeded"
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        assert (len(listed["scans"]), listed["over_limit"]) == (6, True)
        _r, code = await h.call("energy_scan/start", instance_id=INSTANCE_ID, confirm=True)
        assert code == "unavailable"

    _run(body, max_scans=5)


def test_compare_and_recommendation() -> None:
    async def body(h: E) -> None:
        hours = iter([1, 2, 13])
        h.core.energy_scan.local_hour = lambda _ms: next(hours)
        first = await h.scan()
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        rec = listed["recommendation"]
        assert (rec["state"], rec["scans"], rec["required_scans"]) == ("insufficient", 1, 3)
        assert rec["channels"] == []
        h.coordinator.energy = {c: 51 if c == 20 else 120 for c in range(11, 27)}
        await h.scan()
        rec = (await h.ok("energy_scan/list", instance_id=INSTANCE_ID))["recommendation"]
        assert (rec["state"], rec["windows"]) == ("insufficient", 1)  # 1 and 2 h: one window
        await h.scan()
        listed = await h.ok("energy_scan/list", instance_id=INSTANCE_ID)
        rec = listed["recommendation"]
        assert rec["state"] == "available"
        assert rec["automatic_change"] is False
        assert rec["channels"][0]["channel"] == 20
        compare = await h.ok(
            "energy_scan/compare", a=listed["scans"][0]["id"], b=first["result"]["scan_id"]
        )
        assert compare["rows"][0]["diff"] == pytest.approx(19.6)
        assert compare["rows"][0]["channel"] != 20
        assert listed["wifi_overlap"][1] == {"wifi": 6, "channels": [16, 17, 18, 19]}

    _run(body)


# -- settings and adapters -------------------------------------------------------------------


def test_settings_are_validated_and_keep_the_old_state() -> None:
    with pytest.raises(EnergyScanSettingsError):
        validate({"day_windows": 5})
    # The Docker way belonged to the removed standalone server.
    with pytest.raises(EnergyScanSettingsError):
        validate({"instances": {"x": {"service": {"kind": "docker", "url": "http://p:2375"}}}})
    ok = validate(
        {
            # Stored by earlier versions; read and dropped.
            "allow_api_disruptive": False,
            "instances": {
                "x": {
                    "service": {"kind": "ha_supervisor", "addon": "test_z2m"},
                    "coordinator": "tcp://10.0.0.5:6638",
                }
            },
        }
    )
    assert ok["max_scans"] == 50
    assert "allow_api_disruptive" not in ok

    async def body(h: E) -> None:
        _r, code = await h.call("energy_scan/settings/update", max_scans=1)
        assert code == "invalid_request"
        settings = await h.ok("energy_scan/settings")
        assert settings["settings"]["max_scans"] == 50
        assert settings["limits"]["max_scans"] == {"min": 5, "max": 500}

    _run(body)


def test_analysis_never_fills_missing_channels() -> None:
    scan = {"at": 1, "values": {"11": 10.0, "12": None, "13": 5.0}}
    assert analysis.quietest(scan) == [13, 11]
    assert analysis.window(23, 4) == 3
    assert analysis.window(0, 4) == 0


def test_serial_link_closes_every_handle() -> None:
    """A serial coordinator is released completely; nothing keeps reading after the scan."""
    import os  # noqa: PLC0415

    async def main() -> None:
        primary, secondary = os.openpty()
        name = os.ttyname(secondary)
        before = set(os.listdir("/proc/self/fd"))
        link = await znp._open_serial(name)
        await link.close()
        await asyncio.sleep(0)
        assert set(os.listdir("/proc/self/fd")) <= before
        os.close(primary)
        os.close(secondary)

    asyncio.run(main())


def test_frames_and_checksums() -> None:
    frame = znp.Frame(0x21, 0x01, b"")
    raw = frame.encode()
    assert raw == bytes([0xFE, 0, 0x21, 0x01, 0x20])
    parser = znp.FrameParser()
    broken = bytes([0xFE, 0, 0x21, 0x01, 0x00])
    assert parser.feed(b"\xef" + broken + raw[:3]) == []
    assert parser.feed(raw[3:]) == [frame]


def test_unwritable_state_file_does_not_stop_the_start(tmp_path: Path) -> None:
    """A first start that cannot write the state file reports it and goes on."""
    folder = tmp_path / "ro"
    folder.mkdir()
    folder.chmod(0o500)
    try:
        store = ScanStore(folder / STATE_FILE)
        asyncio.run(store.load())
        assert store.load_error is not None
        assert store.load_error.startswith("PermissionError")
    finally:
        folder.chmod(0o700)
