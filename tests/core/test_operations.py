"""Operations framework (tasks, radio coordinator, journal, history).

Everything runs against a simulated Zigbee2MQTT (test transport) with a manual clock;
nothing reaches a network. Tests wait for pushed task events, never for fixed
times; the timeouts only bound a broken test.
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
from azd_core.api import ApiEvent, ApiRequest
from azd_core.config import CONFIG_SCHEMA_VERSION, ConfigError, CoreConfig, parse_config
from azd_core.model import (
    DeviceKey,
    Observation,
    ObservationKind,
    Provenance,
    Unit,
)
from azd_core.operations import (
    PRIORITY_BACKGROUND,
    PRIORITY_MANUAL,
    RadioCoordinator,
    TaskContext,
    TaskPlan,
    TaskRefused,
    TaskState,
)
from azd_core.ports import Principal
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, make_config
from .test_management import BASE, LAMP, SENSOR, SENSOR_VALUES, SWITCH, _inventory

#: Safety bound for waiting on an event; never a fixed wait.
BOUND_S = 5.0


def _core(path: Path | None = None, config: CoreConfig | None = None) -> Core:
    cfg = config or make_config()
    storage = MemoryStorage()
    if path is not None:
        storage.path = path  # type: ignore[attr-defined]  # journal next to the "database"
    services = CoreServices(
        clock=ManualClock(),
        storage=storage,
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


class H:
    """A started core with a simulated Zigbee2MQTT and a task event log."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M(BASE)
        core.attach_transport(INSTANCE_ID, self.z2m)
        self.tasks: list[dict[str, Any]] = []
        self._changed = asyncio.Event()
        core.subscribe_updates(self._on_event)
        core.management.time_scale = 0.01
        core.management.read_block_delay_s = 0.0
        core.management.read_answer_wait_s = 10.0
        self.z2m.get_answer = lambda name, keys: [(name, dict.fromkeys(keys, 21.437))]

    def _on_event(self, event: ApiEvent) -> None:
        if event.type == "task_changed":
            self.tasks.append(dict(event.data["task"]))
            self._changed.set()

    async def until(self, check: Callable[[], bool]) -> None:
        """Wait for pushed task changes until ``check`` holds."""
        async with asyncio.timeout(BOUND_S):
            while not check():
                self._changed.clear()
                await self._changed.wait()

    def last(self, task_id: str) -> dict[str, Any]:
        found: dict[str, Any] = next(t for t in reversed(self.tasks) if t["id"] == task_id)
        return found

    async def ended(self, task_id: str) -> dict[str, Any]:
        final = {"succeeded", "failed", "cancelled", "timed_out"}
        await self.until(
            lambda: any(t["id"] == task_id and t["state"] in final for t in self.tasks)
        )
        return self.last(task_id)

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)

    async def ok(self, command: str, **params: Any) -> Any:
        result, code = await self.call(command, **params)
        assert code is None, (command, code, result)
        return result

    async def read(self, ieee: str = LAMP, **params: Any) -> dict[str, Any]:
        return dict(await self.ok("device/read", instance_id=INSTANCE_ID, ieee=ieee, **params))


async def _start(core: Core) -> H:
    h = H(core)
    await core.start()
    await h.z2m.send("bridge/state", {"state": "online"}, retained=True)
    await h.z2m.send("bridge/devices", _inventory(), retained=True)
    return h


def _run(body: Callable[[H], Awaitable[None]], path: Path | None = None) -> None:
    async def main() -> None:
        h = await _start(_core(path))
        await body(h)
        await h.z2m.settle()
        await h.core.stop()

    asyncio.run(main())


def _asleep(task: dict[str, Any]) -> bool:
    return (task.get("wait") or {}).get("code") == "device_asleep"


def _plan(run: Callable[[TaskContext], Awaitable[None]], key: str = "k", **kw: Any) -> TaskPlan:
    return TaskPlan(
        type=kw.pop("type", "test_hold"),
        instance_id=INSTANCE_ID,
        impact="active",
        target={},
        run=run,
        key=key,
        max_duration_s=kw.pop("max_duration_s", 30.0),
        **kw,
    )


# -- registration and rights ------------------------------------------------------------


def test_commands_are_registered_with_rights_and_impact() -> None:
    async def body(h: H) -> None:
        info = await h.ok("system/info")
        commands = {c["name"]: c for c in info["commands"]}
        expected = {
            "task/list": ("query", "read", "none"),
            "task/get": ("query", "read", "none"),
            "task/history": ("query", "read", "none"),
            "task/cancel": ("action", "write", "none"),
            "operations/settings": ("query", "read", "none"),
            "operations/settings/update": ("action", "write", "none"),
            "device/read": ("action", "write", "active"),
        }
        for name, (kind, permission, impact) in expected.items():
            spec = commands[name]
            assert (spec["kind"], spec["permission"], spec["impact"]) == (kind, permission, impact)
        # Readers see tasks but may neither cancel nor change limits.
        assert (await h.call("task/list", READER))[1] is None
        assert (await h.call("task/cancel", READER, id="x"))[1] == "forbidden"
        assert (await h.call("operations/settings/update", READER, max_active_tasks=3))[1] == (
            "forbidden"
        )
        types = {t["name"]: t["impact"] for t in (await h.ok("task/list"))["types"]}
        assert types == {
            "device_read": "active",
            "network_map": "active",
            "energy_scan": "disruptive",
            "coordinator_check": "active",
            "device_test": "active",
            "network_test": "active",
            "wake_test": "active",
            "e2e_test": "active",
        }

    _run(body)


# -- tasks ------------------------------------------------------------------------------


def test_device_read_runs_as_task_and_lands_in_the_history() -> None:
    async def body(h: H) -> None:
        read = await h.read()
        task_id = read["task_id"]
        assert task_id
        listed = await h.ok("task/list")
        assert [t["id"] for t in listed["tasks"]] == [task_id]  # visible while it runs
        # A second start of the same read does not start a second task.
        again = await h.read()
        assert again["task_id"] == task_id
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        assert task["type"] == "device_read"
        assert task["target"] == {"ieee": LAMP}
        assert task["result"]["answered"] == 3
        assert task["result"]["failed"] == 0
        assert task["times"]["total_ms"] is not None
        # Without collector data the radio share is "not measured" with a reason.
        assert task["times"]["radio_ms"] is None
        assert task["times"]["radio_reason"] == "no_collector_data"
        listed = await h.ok("task/list")
        assert listed["tasks"] == []
        assert listed["recent"][0]["id"] == task_id
        history = await h.ok("task/history")
        assert [t["id"] for t in history["tasks"]] == [task_id]
        assert (await h.ok("task/get", id=task_id))["state"] == "succeeded"
        # No sensor values in any task data.
        text = json.dumps([h.tasks, listed, history])
        for value in SENSOR_VALUES:
            assert str(value) not in text

    _run(body)


def test_task_keeps_running_without_any_page_and_cancel_is_safe() -> None:
    async def body(h: H) -> None:
        h.z2m.get_answer = None
        read = await h.read(SENSOR)  # sleeps: waits for the device, holds no radio
        task_id = read["task_id"]
        await h.until(lambda: _asleep(h.last(task_id)))
        assert (await h.ok("task/list"))["radio"] == {}
        result = await h.ok("task/cancel", id=task_id)
        assert result["cancelled"] is True
        task = await h.ended(task_id)
        assert task["state"] == "cancelled"
        assert task["reason"]["code"] == "user"
        # Cancelling a task that does not run answers cancelled = false, no error.
        again = await h.ok("task/cancel", id=task_id)
        assert again["cancelled"] is False
        assert (await h.call("task/cancel", id="nope"))[1] == "not_found"
        assert len(h.z2m.gets) == 1  # the one question at the start

    _run(body)


# -- radio coordinator ---------------------------------------------------------


def test_read_waits_for_the_radio_and_queue_time_is_not_response_time() -> None:
    async def body(h: H) -> None:
        release = asyncio.Event()
        clock = h.core.services.clock
        assert isinstance(clock, ManualClock)

        async def hold(ctx: TaskContext) -> None:
            async with ctx.radio():
                await release.wait()

        holder = h.core.operations.submit(_plan(hold, type="test_hold"))
        await h.until(lambda: h.last(holder.id)["state"] == "running")
        read = await h.read()
        task_id = read["task_id"]
        await h.until(lambda: (h.last(task_id).get("wait") or {}).get("code") == "radio_busy")
        waiting = h.last(task_id)
        assert waiting["state"] == "waiting"
        assert waiting["wait"]["task_id"] == holder.id
        listed = await h.ok("task/list")
        assert listed["radio"][INSTANCE_ID]["task_id"] == holder.id
        assert listed["tasks"][1]["queue_position"] == 1
        assert h.z2m.gets == []  # nothing slips in while the radio is taken
        clock.advance(5000)  # 5 s in the radio queue
        release.set()
        task = await h.ended(task_id)
        assert task["state"] == "succeeded"
        assert task["times"]["queue_ms"] == 5000
        assert task["times"]["response_ms"] < 5000  # the queue is not counted
        assert (await h.ok("task/list"))["radio"] == {}

    _run(body)


def test_time_shares_assign_the_difference_to_zigbee2mqtt() -> None:
    async def body(h: H) -> None:
        clock = h.core.services.clock
        assert isinstance(clock, ManualClock)

        def slow(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            clock.advance(900)  # AZD sees the answer after 900 ms ...
            return [(name, dict.fromkeys(keys, 1))]

        h.z2m.get_answer = slow
        read = await h.read()
        task = await h.ended(read["task_id"])
        assert task["times"]["response_ms"] == 900
        # ... the collector reports 40 ms on the radio: the rest is Zigbee2MQTT/MQTT.
        rtt = Observation(
            DeviceKey(INSTANCE_ID, LAMP),
            ObservationKind.ROUND_TRIP_TIME,
            clock.now_ms(),
            40,
            Unit.MILLISECONDS,
            Provenance.MEASURED,
            "collector_request_timer",
        )
        h.core.management.on_collector([rtt])
        await h.until(lambda: h.last(read["task_id"])["times"].get("radio_ms") == 40)
        times = h.last(read["task_id"])["times"]
        assert times["z2m_ms"] == 860

    _run(body)


def test_radio_priority_manual_before_background() -> None:
    async def main() -> None:
        radio = RadioCoordinator(lambda: 0)
        await radio.acquire("i", "a", "scan")
        order: list[str] = []

        async def take(task_id: str, priority: int) -> None:
            await radio.acquire("i", task_id, "x", priority=priority)
            order.append(task_id)
            radio.release("i", task_id)

        background = asyncio.create_task(take("bg", PRIORITY_BACKGROUND))
        await asyncio.sleep(0)
        manual = asyncio.create_task(take("manual", PRIORITY_MANUAL))
        await asyncio.sleep(0)
        assert radio.queue_position("i", "manual") == 1
        radio.release("i", "a")
        await asyncio.gather(background, manual)
        assert order == ["manual", "bg"]
        # A waiter that gives up leaves the queue; the radio is free afterwards.
        await radio.acquire("i", "a", "scan")
        quitter = asyncio.create_task(radio.acquire("i", "q", "x"))
        await asyncio.sleep(0)
        quitter.cancel()
        with pytest.raises(asyncio.CancelledError):
            await quitter
        radio.release("i", "a")
        assert radio.holders() == {}

    asyncio.run(main())


def test_a_click_goes_between_two_devices_of_a_series() -> None:
    """A device read does not wait for the end of a network test or map scan."""

    async def body(h: H) -> None:
        turn = asyncio.Event()
        order: list[str] = []

        async def series(ctx: TaskContext) -> None:
            async with ctx.radio():
                await turn.wait()
                order.append("first device")
                await ctx.yield_radio()
                assert ctx.holds_radio
                order.append("second device")

        async def other(ctx: TaskContext) -> None:
            async with ctx.radio():
                order.append("other series")

        def answer(name: str, keys: list[str]) -> list[tuple[str, Any]]:
            order.append("read")
            return [(name, dict.fromkeys(keys, 1))]

        h.z2m.get_answer = answer
        scan = h.core.operations.submit(_plan(series, key="scan"))
        await h.until(lambda: h.last(scan.id)["state"] == "running")
        waiting = h.core.operations.submit(_plan(other, key="other"))
        read = await h.read()
        await h.until(lambda: (h.last(read["task_id"]).get("wait") or {}) != {})
        turn.set()
        await h.ended(waiting.id)
        assert order == ["first device", "read", "second device", "other series"]
        assert h.last(scan.id)["state"] == "succeeded"
        assert h.core.operations.radio.holders() == {}

    _run(body)


# -- reset in every ending ------------------------------------------------------------


def test_exception_during_a_task_frees_everything_and_a_new_one_starts() -> None:
    async def body(h: H) -> None:
        async def broken(ctx: TaskContext) -> None:
            async with ctx.radio():
                raise RuntimeError("boom")

        task = h.core.operations.submit(_plan(broken))
        ended = await h.ended(task.id)
        assert ended["state"] == "failed"
        assert ended["reason"]["code"] == "internal"
        assert h.core.operations.radio.holders() == {}
        assert not any(n.startswith("operation:") for n in h.core.services.tasks.running())
        # Exception inside the device read itself (regression "hanging device tests").
        original = h.core.management._send_reads

        async def failing(*args: Any) -> None:
            raise RuntimeError("boom")

        h.core.management._send_reads = failing  # type: ignore[method-assign,assignment]
        read = await h.read()
        ended = await h.ended(read["task_id"])
        assert ended["state"] == "failed"
        assert ended["reason"]["code"] == "internal"
        assert h.core.operations.radio.holders() == {}
        h.core.management._send_reads = original  # type: ignore[method-assign]
        read = await h.read()
        assert (await h.ended(read["task_id"]))["state"] == "succeeded"

    _run(body)


def test_timeout_ends_as_timed_out_and_frees_the_radio() -> None:
    async def body(h: H) -> None:
        async def stuck(ctx: TaskContext) -> None:
            async with ctx.radio():
                await asyncio.Event().wait()

        task = h.core.operations.submit(_plan(stuck, max_duration_s=0.05))
        ended = await h.ended(task.id)
        assert ended["state"] == "timed_out"
        assert ended["reason"]["code"] == "timeout"
        assert h.core.operations.radio.holders() == {}

    _run(body)


def test_cancel_from_the_device_page_while_waiting_for_the_radio_sends_nothing() -> None:
    async def body(h: H) -> None:
        release = asyncio.Event()

        async def hold(ctx: TaskContext) -> None:
            async with ctx.radio():
                await release.wait()

        holder = h.core.operations.submit(_plan(hold, type="test_hold"))
        await h.until(lambda: h.last(holder.id)["state"] == "running")
        read = await h.read()
        task_id = read["task_id"]
        await h.until(lambda: (h.last(task_id).get("wait") or {}).get("code") == "radio_busy")
        cancelled = await h.ok("device/read/cancel", instance_id=INSTANCE_ID, ieee=LAMP)
        assert cancelled["state"] == "cancelled"
        task = await h.ended(task_id)
        assert task["state"] == "cancelled"
        assert task["reason"]["code"] == "user"
        release.set()
        await h.ended(holder.id)
        await h.z2m.settle()
        assert h.z2m.gets == []  # the radio went free, but the cancelled read sent nothing
        result = await h.ok("device/read/result", instance_id=INSTANCE_ID, ieee=LAMP)
        assert result["state"] == "cancelled"

    _run(body)


def test_stop_while_a_read_waits_for_the_radio_sends_nothing(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"

    async def main() -> None:
        h = await _start(_core(db))

        async def hold(ctx: TaskContext) -> None:
            async with ctx.radio():
                await asyncio.Event().wait()

        holder = h.core.operations.submit(_plan(hold, type="test_hold"))
        await h.until(lambda: h.last(holder.id)["state"] == "running")
        read = await h.read()
        task_id = read["task_id"]
        await h.until(lambda: (h.last(task_id).get("wait") or {}).get("code") == "radio_busy")
        await h.core.stop()
        await h.z2m.settle()
        assert h.z2m.gets == []  # handing on the radio during the stop sends nothing
        for tid in (holder.id, task_id):
            pushed = [t["state"] for t in h.tasks if t["id"] == tid]
            assert pushed[-1] == "cancelled"
            assert "running" not in pushed[pushed.index("cancelled") :]
        journal = json.loads((tmp_path / "azd-operations.json").read_text())
        assert journal["active"] == []
        states = {t["id"]: (t["state"], t["reason"]["code"]) for t in journal["history"]}
        assert states[task_id] == ("cancelled", "restart")
        assert states[holder.id] == ("cancelled", "restart")

    asyncio.run(main())


def test_a_read_over_its_time_budget_is_shown_as_timeout() -> None:
    async def body(h: H) -> None:
        h.z2m.get_answer = lambda name, keys: []  # the device stays silent
        h.core.management.read_answer_wait_s = 10_000.0
        ops = h.core.operations
        submit = ops.submit

        def short(plan: TaskPlan) -> Any:
            plan.max_duration_s = 0.05  # the budget runs out while waiting for answers
            return submit(plan)

        ops.submit = short  # type: ignore[method-assign]
        read = await h.read()
        ended = await h.ended(read["task_id"])
        assert ended["state"] == "timed_out"
        assert ended["reason"]["code"] == "timeout"
        result = await h.ok("device/read/result", instance_id=INSTANCE_ID, ieee=LAMP)
        assert result["state"] == "failed"
        assert result["reason"]["code"] == "timeout"

    _run(body)


# -- limits ----------------------------------------------------------------------


def test_limits_refuse_with_a_reason() -> None:
    async def body(h: H) -> None:
        gate = asyncio.Event()

        async def wait(ctx: TaskContext) -> None:
            await gate.wait()

        ops = h.core.operations
        first = ops.submit(_plan(wait, key="same"))
        with pytest.raises(TaskRefused) as refused:
            ops.submit(_plan(wait, key="same"))
        assert refused.value.refusal.code == "already_running"
        assert refused.value.refusal.task is not None
        assert refused.value.refusal.task["id"] == first.id
        await h.ok("operations/settings/update", max_active_tasks=2)
        ops.submit(_plan(wait, key="other"))
        with pytest.raises(TaskRefused) as refused:
            ops.submit(_plan(wait, key="third"))
        assert refused.value.refusal.code == "too_many_tasks"
        gate.set()
        await h.until(lambda: not ops.active())
        # Frequency limit: just below the interval refused, at the interval allowed.
        clock = h.core.services.clock
        assert isinstance(clock, ManualClock)

        async def quick(ctx: TaskContext) -> None:
            return None

        done = ops.submit(_plan(quick, key="freq", min_interval_s=10))
        await h.ended(done.id)
        clock.advance(9_999)
        with pytest.raises(TaskRefused) as refused:
            ops.submit(_plan(quick, key="freq", min_interval_s=10))
        assert refused.value.refusal.code == "too_soon"
        clock.advance(1)
        await h.ended(ops.submit(_plan(quick, key="freq", min_interval_s=10)).id)

    _run(body)


def test_battery_wait_limit_and_read_interval_are_configurable() -> None:
    async def body(h: H) -> None:
        await h.ok("operations/settings/update", max_wake_waiting=1, device_read_min_interval_s=5)
        answer = h.z2m.get_answer
        h.z2m.get_answer = None
        first = (await h.read(SENSOR))["task_id"]
        await h.until(lambda: _asleep(h.last(first)))
        # A second battery device is asked too, but does not wait as the second one.
        await h.z2m.send("bridge/devices", _battery_inventory(), retained=True)
        second = await h.ended((await h.read(SWITCH))["task_id"])
        assert second["reason"]["code"] == "wake_limit"
        h.z2m.get_answer = answer
        read = await h.read(LAMP)
        await h.ended(read["task_id"])
        _, code = await h.call("device/read", instance_id=INSTANCE_ID, ieee=LAMP)
        assert code == "unavailable"  # read 0 s ago, limit 5 s

    _run(body)


def _battery_inventory() -> list[dict[str, Any]]:
    inventory = _inventory()
    for device in inventory:
        if device["ieee_address"] == SWITCH:
            device["power_source"] = "Battery"
            device["definition"] = {
                "model": "B",
                "vendor": "V",
                "exposes": [{"type": "numeric", "property": "x", "access": 5}],
            }
    return inventory


def test_settings_are_validated() -> None:
    base = {"schema_version": CONFIG_SCHEMA_VERSION, "instances": []}
    config = parse_config({**base, "operations": {"max_wake_waiting": 20}})
    assert config.operations.max_wake_waiting == 20
    assert config.to_dict()["operations"]["max_wake_waiting"] == 20
    for bad in (
        {"max_wake_waiting": 21},
        {"max_wake_waiting": 0},
        {"history_limit": 99},
        {"unknown": 1},
    ):
        with pytest.raises(ConfigError):
            parse_config({**base, "operations": bad})

    async def body(h: H) -> None:
        _, code = await h.call("operations/settings/update", max_active_tasks=201)
        assert code == "invalid_request"
        _, code = await h.call("operations/settings/update", nope=1)
        assert code == "invalid_request"
        result = await h.ok("operations/settings/update", max_active_tasks=200)
        assert result["settings"]["max_active_tasks"] == 200

    _run(body)


# -- journal and restart --------------------------------------------------------------


def test_crash_during_a_task_is_recovered_as_cancelled(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"

    async def main() -> None:
        h = await _start(_core(db))
        h.z2m.get_answer = None  # it sleeps
        read = await h.read(SENSOR)
        await h.until(lambda: _asleep(h.last(read["task_id"])))
        path = tmp_path / "azd-operations.json"
        await h.core.operations.save()  # what the collected write does a second later
        journal = json.loads(path.read_text())
        assert [t["id"] for t in journal["active"]] == [read["task_id"]]
        crashed = path.read_bytes()
        # Crash: the process dies, the file stays as it was; a new core starts on it.
        await h.core.services.tasks.shutdown(1.0)
        path.write_bytes(crashed)
        h2 = await _start(_core(db))
        listed = await h2.ok("task/list")
        assert listed["tasks"] == []
        assert [t["id"] for t in listed["recovered"]] == [read["task_id"]]
        task = listed["recovered"][0]
        assert task["state"] == "cancelled"
        assert task["reason"]["code"] == "restart"
        assert listed["persistent"] is True
        history = await h2.ok("task/history")
        assert history["tasks"][0]["id"] == read["task_id"]
        await h2.z2m.send("Bad Sensor", {"humidity": 1})  # the device wakes up ...
        await h2.z2m.settle()
        assert h2.z2m.gets == []  # ... and nothing restarts on its own
        await h2.core.stop()

    asyncio.run(main())


def test_stop_and_instance_removal_end_tasks_and_keep_the_history(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"

    async def main() -> None:
        h = await _start(_core(db))
        h.z2m.get_answer = None  # it sleeps
        read = await h.read(SENSOR)
        await h.until(lambda: _asleep(h.last(read["task_id"])))
        await h.core.remove_instance(INSTANCE_ID, persist=False)
        task = await h.ended(read["task_id"])
        assert task["state"] == "cancelled"
        assert task["reason"]["code"] == "instance_stopped"
        await h.core.stop()
        # Restart: the history survives.
        h2 = await _start(_core(db))
        history = await h2.ok("task/history")
        assert [t["id"] for t in history["tasks"]] == [read["task_id"]]
        h2.z2m.get_answer = None  # it sleeps
        read2 = await h2.read(SENSOR)
        await h2.until(lambda: _asleep(h2.last(read2["task_id"])))
        await h2.core.stop()  # graceful stop: cancelled (restart) right away
        h3 = await _start(_core(db))
        history = await h3.ok("task/history")
        assert history["tasks"][0]["id"] == read2["task_id"]
        assert history["tasks"][0]["reason"]["code"] == "restart"
        assert (await h3.ok("task/list"))["recovered"] == []
        await h3.core.stop()

    asyncio.run(main())


def test_broken_journal_is_set_aside(tmp_path: Path) -> None:
    (tmp_path / "azd-operations.json").write_text("{broken")

    async def main() -> None:
        h = await _start(_core(tmp_path / "azd.db"))
        listed = await h.ok("task/list")
        assert listed["journal_error"]
        assert (tmp_path / "azd-operations.json.broken").exists()
        await h.core.stop()

    asyncio.run(main())


# -- history -------------------------------------------------------------------------


def test_history_filters_pages_and_observed_network_map() -> None:
    async def body(h: H) -> None:
        ops = h.core.operations
        clock = h.core.services.clock
        assert isinstance(clock, ManualClock)

        async def fail(ctx: TaskContext) -> None:
            raise RuntimeError("x")

        async def fine(ctx: TaskContext) -> None:
            ctx.progress(1, 1)

        ids = []
        for n in range(5):
            run = fail if n % 2 else fine
            task = ops.submit(_plan(run, key=f"k{n}", type="test_a" if n < 3 else "test_b"))
            ids.append(task.id)
            await h.ended(task.id)
            clock.advance(1000)
        # A network map of the Zigbee2MQTT frontend (foreign transaction): only seen.
        await h.z2m.send(
            "bridge/response/networkmap",
            {
                "status": "ok",
                "transaction": "frontend-1",
                "data": {
                    "type": "raw",
                    "routes": False,
                    "value": {"nodes": [{"friendlyName": "x"}] * 3, "links": [{}] * 2},
                },
            },
        )
        page = await h.ok("task/history", limit=2)
        assert [t["id"] for t in page["tasks"]] == [ids[4], ids[3]]
        assert page["total"] == 5  # observed ones hidden by default
        page2 = await h.ok("task/history", limit=2, cursor=page["next_cursor"])
        assert [t["id"] for t in page2["tasks"]] == [ids[2], ids[1]]
        errors = await h.ok("task/history", only_errors=True)
        assert [t["id"] for t in errors["tasks"]] == [ids[3], ids[1]]
        typed = await h.ok("task/history", types=["test_b"])
        assert [t["id"] for t in typed["tasks"]] == [ids[4], ids[3]]
        since = await h.ok("task/history", since=clock.now_ms() - 1500)
        assert len(since["tasks"]) == 1
        observed = await h.ok("task/history", include_observed=True)
        seen = observed["tasks"][0]
        assert seen["origin"] == "observed"
        assert seen["type"] == "network_map"
        assert seen["result"] == {"format": "raw", "routes": False, "nodes": 3, "links": 2}
        assert "x" not in json.dumps(seen["result"])  # counts only, no names
        assert seen["times"]["total_ms"] is None  # the start is unknown
        # A second answer within a minute is not recorded (no flooding from the broker).
        await h.z2m.send(
            "bridge/response/networkmap",
            {"status": "ok", "transaction": "frontend-2", "data": {"type": "raw", "value": {}}},
        )
        await h.z2m.settle()
        again = await h.ok("task/history", include_observed=True, types=["network_map"])
        assert again["total"] == 1
        _, code = await h.call("task/history", cursor="gone")
        assert code == "invalid_request"

    _run(body)


def test_history_is_bounded() -> None:
    async def body(h: H) -> None:
        await h.ok("operations/settings/update", history_limit=100)

        async def quick(ctx: TaskContext) -> None:
            return None

        last = None
        for n in range(105):
            last = h.core.operations.submit(_plan(quick, key=f"q{n}"))
            await h.ended(last.id)
        history = h.core.operations.history()
        assert len(history) == 100
        assert last is not None
        assert history[0].id == last.id

    _run(body)


def test_replay_refuses_reads_but_lists_tasks() -> None:
    async def main() -> None:
        cfg = make_config()
        services = CoreServices(
            clock=ManualClock(),
            storage=MemoryStorage(),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        )
        core = Core(RuntimeMode.REPLAY, cfg, services)
        await core.start()
        response = await core.api.handle(
            ApiRequest("1", "device/read", {"instance_id": INSTANCE_ID, "ieee": LAMP}), WRITER
        )
        assert response.error is not None
        assert response.error.code.value in ("unavailable", "not_found")
        listed = await core.api.handle(ApiRequest("2", "task/list", {}), READER)
        assert listed.ok
        assert listed.result["tasks"] == []
        assert listed.result["persistent"] is False
        assert TaskState.SUCCEEDED.value == "succeeded"
        await core.stop()

    asyncio.run(main())
