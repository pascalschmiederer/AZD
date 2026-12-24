"""Energy scan as a task with journal and safe restart.

See docs/API.md, section "Energy scan and channel analysis".

Flow of one scan (task type ``energy_scan``, impact ``disruptive``): hold the radio of
the instance, read the service state, write the intervention to the journal
and sync it, set the operation marker, stop Zigbee2MQTT, wait for
``bridge/state`` offline, measure channels 11-26 on the coordinator, store the scan
before anything else, and then, whatever happened, start Zigbee2MQTT again if
AZD stopped it and wait for ``bridge/state`` online. An interrupted scan is
found at the next start and Zigbee2MQTT is started again unless it was stopped
before. The interruption is stored as a planned event, not as an outage.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import secrets
import uuid
from collections.abc import Callable, Mapping
from datetime import datetime
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiEvent,
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    Impact,
    command,
)
from ..model import Certainty, DiagnosticEvent, EventType
from ..operations import TaskContext, TaskPlan, TaskRefused, TaskState
from ..payload import parse_json
from ..ports import InboundMessage, TransportKind
from ..statefile import state_path
from . import analysis, znp
from .service import Backend, ServiceControl, ServiceError, ServiceState
from .settings import (
    LIMITS,
    CoordinatorAddress,
    EnergyScanSettingsError,
    parse_coordinator,
    validate,
)
from .store import STATE_FILE, ScanStore

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)
#: Largest Zigbee2MQTT answer read.
MAX_PAYLOAD = 1024 * 1024

TASK_TYPE = "energy_scan"
MARKER_SUFFIX = "bridge/azd/operation"
MAX_NAME = 80
#: Coordinator types of Zigbee2MQTT that speak Z-Stack MT (Z-Stack only).
ZSTACK_PREFIX = "zstack"
#: Extra time of a task beyond stop, measuring and restart (seconds).
TASK_MARGIN_S = 60
#: Steps of the progress besides the sweeps: check, stop, save, restart.
FIXED_STEPS = 4
#: Manual steps named when Zigbee2MQTT did not come back.
MANUAL_STEPS = "start_z2m_manually"
#: How long stopping AZD waits for a restart of Zigbee2MQTT that is already on its way.
START_WAIT_S = 60.0


class EnergyScan:
    """Energy scans of all instances of one core."""

    def __init__(self, core: Core) -> None:
        self._core = core
        self.backends: dict[str, Backend] = {}
        self.store = ScanStore(None)
        #: Local hour of a time in ms; Home Assistant replaces it with its time zone.
        self.local_hour: Callable[[int], int] = lambda ms: datetime.fromtimestamp(ms / 1000).hour
        #: Tests shrink every wait with this factor.
        self.time_scale = 1.0
        self._info: dict[str, dict[str, Any]] = {}
        self._bridge_state: dict[str, str] = {}
        self._state_events: dict[str, asyncio.Event] = {}
        self._foreign: dict[str, dict[str, Any]] = {}
        self._running: dict[str, str] = {}
        #: Instances whose interrupted scan is being undone right now (never stored).
        self._recovering: set[str] = set()
        self._jobs: set[asyncio.Task[Any]] = set()
        #: Restarts of Zigbee2MQTT; never cancelled, ``close`` waits for them.
        self._starts: set[asyncio.Task[Any]] = set()
        self._loaded = False

    # -- setup -----------------------------------------------------------------------------

    @property
    def settings(self) -> dict[str, Any]:
        return self._core.config.energy_scan

    def register_backend(self, backend: Backend) -> None:
        """Offer a way to stop and start Zigbee2MQTT (Home Assistant: Supervisor)."""
        self.backends[backend.kind] = backend
        if self._loaded:
            self._spawn(self.recover())

    async def load(self) -> None:
        """Read the state file and restart what an interrupted scan left stopped."""
        if self._loaded:
            return
        self._loaded = True
        if (path := state_path(self._core.services.storage, STATE_FILE)) is not None:
            self.store = ScanStore(path)
        await self.store.load()
        if self.store.interventions:
            self._spawn(self.recover())

    def count_instance(self, instance_id: str) -> int:
        """Saved scans of an instance."""
        return len(self.store.of(instance_id))

    def instance_ids(self) -> set[str]:
        return {str(s["instance_id"]) for s in self.store.scans} | set(self.store.last_interruption)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the saved scans and the last interruption of a deleted instance.

        An open intervention stays: it is how AZD knows to start Zigbee2MQTT again
        should the instance come back.
        """
        removed = self.count_instance(instance_id)
        known = removed or instance_id in self.store.last_interruption
        self.store.scans = [s for s in self.store.scans if s["instance_id"] != instance_id]
        self.store.last_interruption.pop(instance_id, None)
        if known:
            await self.store.save()
        return removed

    async def close(self) -> None:
        for job in list(self._jobs):
            job.cancel()
        if self._jobs:
            await asyncio.wait(list(self._jobs), timeout=5)
        # A restart already sent is finished even while AZD stops.
        if self._starts:
            await asyncio.wait(list(self._starts), timeout=START_WAIT_S)

    async def _start_service(self, control: ServiceControl) -> None:
        """Start Zigbee2MQTT; a cancellation of the caller does not abort the request."""
        job = asyncio.get_running_loop().create_task(control.start())
        self._starts.add(job)
        job.add_done_callback(self._starts.discard)
        await asyncio.shield(job)

    def _busy(self, instance_id: str) -> bool:
        """A scan task of the instance is still active (a task cancelled before it ran is not)."""
        task_id = self._running.get(instance_id)
        if task_id is not None and not self._core.operations.is_active(task_id):
            self._running.pop(instance_id, None)
            return False
        return task_id is not None

    async def settle(self) -> None:
        """Wait until background work (recovery, marker cleanup) is done; for tests."""
        while self._jobs:
            await asyncio.wait(list(self._jobs))

    def _spawn(self, coro: Any) -> None:
        job = asyncio.get_running_loop().create_task(coro)
        self._jobs.add(job)
        job.add_done_callback(self._jobs.discard)

    def _changed(self, instance_id: str) -> None:
        self._core.push_update(ApiEvent("energy_scan_changed", {"instance_id": instance_id}))

    # -- Zigbee2MQTT messages ----------------------------------------------------------------

    def on_message(self, instance_id: str, base_topic: str, message: InboundMessage) -> None:
        """``bridge/info``, ``bridge/state`` and operation markers of other installations."""
        try:
            suffix = message.topic[len(base_topic) + 1 :]
            if not message.topic.startswith(base_topic + "/"):
                return
            if suffix == "bridge/info":
                self._on_info(instance_id, message.payload)
            elif suffix == "bridge/state":
                self._on_state(instance_id, message.payload)
            elif suffix == MARKER_SUFFIX:
                self._on_marker(instance_id, message.payload, message.retained)
        except Exception:
            _LOGGER.exception("energy scan: message of instance %s failed", instance_id)

    def _on_info(self, instance_id: str, payload: bytes) -> None:
        data = parse_json(payload, MAX_PAYLOAD)
        if not isinstance(data, Mapping):
            return
        coordinator = data.get("coordinator")
        config = data.get("config")
        network = data.get("network")
        serial = config.get("serial") if isinstance(config, Mapping) else None
        ctype = coordinator.get("type") if isinstance(coordinator, Mapping) else None
        channel = network.get("channel") if isinstance(network, Mapping) else None
        port = serial.get("port") if isinstance(serial, Mapping) else None
        info = {
            "coordinator_type": ctype[:64] if isinstance(ctype, str) else None,
            "channel": channel if isinstance(channel, int) and 11 <= channel <= 26 else None,
            "serial_port": port[:200] if isinstance(port, str) else None,
        }
        if info != self._info.get(instance_id):
            self._info[instance_id] = info
            self._changed(instance_id)

    def _on_state(self, instance_id: str, payload: bytes) -> None:
        data = parse_json(payload, MAX_PAYLOAD)
        state = data.get("state") if isinstance(data, Mapping) else payload.decode(errors="ignore")
        if state not in ("online", "offline"):
            return
        self._bridge_state[instance_id] = state
        self._state_events.setdefault(instance_id, asyncio.Event()).set()
        entry = self.store.interventions.get(instance_id)
        if state == "online" and entry is not None and not self._busy(instance_id):
            # Back (also when started by hand): the intervention is over.
            self._spawn(self._finish_recovery(instance_id, entry, restored=True, error=None))

    def _on_marker(self, instance_id: str, payload: bytes, retained: bool) -> None:
        data = parse_json(payload, MAX_PAYLOAD) if payload else None
        if not isinstance(data, Mapping):
            self._foreign.pop(instance_id, None)
            return
        if data.get("installation") == self.store.installation_id:
            if not self._busy(instance_id) and retained:
                # Left behind by this installation (crash): clean up at the start.
                self._spawn(self._clear_marker(instance_id))
            return
        expires = data.get("expires_at")
        self._foreign[instance_id] = {
            "operation": str(data.get("operation"))[:40],
            "expires_at": expires if isinstance(expires, int) else 0,
        }

    # -- availability ------------------------------------------------------------------------

    def _setup(self, instance_id: str) -> dict[str, Any] | None:
        setup = self.settings["instances"].get(instance_id)
        return setup if isinstance(setup, dict) else None

    def availability(self, instance_id: str) -> tuple[str, str | None]:
        """``("available" | "unavailable" | "unsupported", reason code)``."""
        if self._core.mode.value == "replay":
            return "unavailable", "replay"
        if not self.backends:
            # This installation has no way to stop Zigbee2MQTT (HA: no Supervisor).
            return "unsupported", "no_way"
        setup = self._setup(instance_id)
        if setup is None:
            return "unavailable", "not_set_up"
        if setup["service"]["kind"] not in self.backends:
            return "unavailable", "way_not_offered"
        if not self._busy(instance_id) and (
            instance_id in self.store.interventions or instance_id in self._recovering
        ):
            # Zigbee2MQTT of an earlier scan is not back yet.
            return "unavailable", "intervention_open"
        info = self._info.get(instance_id)
        if info is None or not info["coordinator_type"]:
            return "unavailable", "no_bridge_info"
        if not info["coordinator_type"].lower().startswith(ZSTACK_PREFIX):
            return "unsupported", "coordinator_not_zstack"
        address = self._address(instance_id)
        if address is None:
            return "unavailable", "coordinator_address_unknown"
        if address.device is not None and not os.access(address.device, os.R_OK | os.W_OK):
            # Typical in HA OS: the stick belongs to the add-on; do not stop Z2M in vain.
            return "unavailable", "coordinator_not_accessible"
        return "available", None

    def _address(self, instance_id: str) -> CoordinatorAddress | None:
        setup = self._setup(instance_id) or {}
        text = setup.get("coordinator") or (self._info.get(instance_id) or {}).get("serial_port")
        return parse_coordinator(text) if isinstance(text, str) else None

    def _foreign_marker(self, instance_id: str) -> dict[str, Any] | None:
        marker = self._foreign.get(instance_id)
        if marker is None or marker["expires_at"] <= self._core.services.clock.now_ms():
            return None  # expired markers of crashed installations do not block
        return marker

    # -- start -------------------------------------------------------------------------------

    def _check_start(self, params: Mapping[str, Any]) -> tuple[str, str | None]:
        instance_id = _text(params, "instance_id")
        if params.get("confirm") is not True:
            raise ApiInputError("confirm: true is required (Zigbee2MQTT is stopped)")
        self._core.bridge_mirror(instance_id)  # unknown instance -> not_found
        state, reason = self.availability(instance_id)
        if state != "available":
            raise ApiUnavailableError(f"energy scan {state}: {reason}")
        transport = self._core.transport_for(instance_id)
        if transport is None or transport.kind is TransportKind.REPLAY:
            raise ApiUnavailableError("the instance has no live MQTT connection")
        if not transport.state().connected:
            raise ApiUnavailableError("the MQTT connection is down")
        if self._foreign_marker(instance_id) is not None:
            raise ApiUnavailableError("another AZD installation runs a disruptive operation")
        scans = self.store.of(instance_id)
        if len(scans) > self.settings["max_scans"]:
            raise ApiUnavailableError("scan limit reached: delete or rename a stored scan")
        name = params.get("name")
        if name is not None and (not isinstance(name, str) or len(name.strip()) > MAX_NAME):
            raise ApiInputError(f"name must be text up to {MAX_NAME} characters")
        return instance_id, (name.strip() or None) if isinstance(name, str) else None

    async def start(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id, name = self._check_start(params)
        setup = self._setup(instance_id)
        address = self._address(instance_id)
        assert setup is not None
        assert address is not None
        control = self.backends[setup["service"]["kind"]].build(setup["service"])
        s = self.settings
        budget = (s["stop_timeout_s"] + s["radio_timeout_s"] + s["restart_timeout_s"]) * 2
        plan = TaskPlan(
            type=TASK_TYPE,
            instance_id=instance_id,
            impact=Impact.DISRUPTIVE.value,
            target={"name": name} if name else {},
            run=lambda ctx: self._run(ctx, instance_id, name, control, address, setup),
            key=f"{TASK_TYPE}:{instance_id}",
            max_duration_s=(budget + TASK_MARGIN_S) * self.time_scale,
        )
        try:
            task = self._core.operations.submit(plan)
        except TaskRefused as err:
            raise ApiUnavailableError(f"not started: {err.refusal.code}") from err
        self._running[instance_id] = task.id
        self._changed(instance_id)
        return {"started": True, "task": task.to_dict()}

    # -- the scan ----------------------------------------------------------------------------

    async def _run(
        self,
        ctx: TaskContext,
        instance_id: str,
        name: str | None,
        control: ServiceControl,
        address: CoordinatorAddress,
        setup: Mapping[str, Any],
    ) -> None:
        try:
            async with ctx.radio():
                await self._scan(ctx, instance_id, name, control, address, setup)
        finally:
            self._running.pop(instance_id, None)
            self._changed(instance_id)

    async def _scan(
        self,
        ctx: TaskContext,
        instance_id: str,
        name: str | None,
        control: ServiceControl,
        address: CoordinatorAddress,
        setup: Mapping[str, Any],
    ) -> None:
        s, scale = self.settings, self.time_scale
        total = FIXED_STEPS + s["sweeps"]
        ctx.progress(0, total, stage="checking")
        try:
            original = await control.state()
        except ServiceError as err:
            ctx.finish(TaskState.FAILED, reason={"code": "service_failed", "status": str(err)})
            return
        if original is ServiceState.UNKNOWN:
            ctx.finish(TaskState.FAILED, reason={"code": "service_state_unknown", "status": None})
            return
        now = ctx.now_ms()
        entry: dict[str, Any] = {
            "task_id": ctx.task.id,
            "service": dict(setup["service"]),
            "original_state": original.value,
            "planned": "stop_start" if original is ServiceState.RUNNING else "none",
            "stage": "stopping",
            "created_at": now,
            "installation": self.store.installation_id,
            # Joins the planned interruption and AZD's restart in the history.
            "correlation_id": str(uuid.uuid4()),
        }
        # written and synced before anything is stopped.
        self.store.interventions[instance_id] = entry
        await self.store.save()
        await self._set_marker(instance_id, ctx.task.id)
        stopped_at: int | None = None
        stop_sent = False
        record: dict[str, Any] | None = None
        failure: dict[str, Any] | None = None
        try:
            if original is ServiceState.RUNNING:
                ctx.progress(1, total, stage="stopping")
                stop_sent = True
                await control.stop()
                stopped_at = ctx.now_ms()
                entry.update(stage="stopped", stopped_at=stopped_at)
                await self.store.save()
                await self._await_stopped(instance_id, control, s["stop_timeout_s"] * scale)
                self._bridge_state[instance_id] = "offline"  # the restart waits for a new online
            ctx.progress(2, total, stage="scanning")
            reading = await znp.energy_scan(
                address,
                duration_exp=s["duration_exp"],
                sweeps=s["sweeps"],
                timeout_s=s["radio_timeout_s"] * scale,
                on_sweep=lambda done, n: ctx.progress(
                    2 + done, total, stage="scanning", sweep=done, sweeps=n
                ),
            )
            record = self._record(ctx, instance_id, name, reading)
            ctx.progress(total - 1, total, stage="saving")
            await self._save_scan(record)  # kept even if Zigbee2MQTT stays down
        except ServiceError as err:
            failure = {"code": "service_failed", "status": str(err)}
        except znp.ZnpError as err:
            failure = {"code": "coordinator_failed", "status": err.code}
        finally:
            restored = await self._end_intervention(
                ctx, instance_id, control, entry, stopped_at, record, stop_sent=stop_sent
            )
        result = {
            "scan_id": record["id"] if record else None,
            "stopped_by_azd": stopped_at is not None,
            "z2m_restored": restored,
            "offline_ms": record.get("offline_ms") if record else entry.get("offline_ms"),
        }
        if failure is None and restored is False:
            failure = {"code": "z2m_not_back", "status": MANUAL_STEPS}
        if failure is not None:
            ctx.finish(TaskState.FAILED, result=result, reason=failure)
        else:
            ctx.finish(TaskState.SUCCEEDED, result=result)

    async def _await_stopped(
        self, instance_id: str, control: ServiceControl, timeout_s: float
    ) -> None:
        """Wait for ``bridge/state`` offline; without it, the service must say stopped."""
        if await self._wait_bridge(instance_id, "offline", timeout_s):
            return
        if await control.state() is not ServiceState.STOPPED:
            raise ServiceError("Zigbee2MQTT did not stop in time")

    async def _settled_state(self, control: ServiceControl) -> ServiceState | None:
        """State after a failed stop, waiting up to the stop time; ``None`` if unreadable."""
        loop = asyncio.get_running_loop()
        deadline = loop.time() + self.settings["stop_timeout_s"] * self.time_scale
        try:
            while True:
                state = await control.state()
                if state is ServiceState.STOPPED or loop.time() >= deadline:
                    return state
                await asyncio.sleep(min(1.0, max(0.01, deadline - loop.time())))
        except ServiceError:
            return None

    async def _wait_bridge(self, instance_id: str, state: str, timeout_s: float) -> bool:
        event = self._state_events.setdefault(instance_id, asyncio.Event())
        try:
            async with asyncio.timeout(timeout_s):
                while self._bridge_state.get(instance_id) != state:
                    event.clear()
                    await event.wait()
        except TimeoutError:
            return False
        return True

    def _record(
        self, ctx: TaskContext, instance_id: str, name: str | None, reading: znp.ScanReading
    ) -> dict[str, Any]:
        at = ctx.now_ms()
        info = self._info.get(instance_id) or {}
        return {
            "id": f"s{at:x}{secrets.token_hex(3)}",
            "instance_id": instance_id,
            "name": name,
            "at": at,
            "local_hour": self.local_hour(at),
            "channel": info.get("channel"),
            "coordinator_type": info.get("coordinator_type"),
            # Relative energy 0-100 % per channel; a missing channel stays null.
            "values": {str(c): reading.energy.get(c) for c in analysis.CHANNELS},
            "sweeps": reading.sweeps,
            "duration_exp": self.settings["duration_exp"],
            "network": reading.network,
            "task_id": ctx.task.id,
            "offline_ms": None,
            "z2m_restored": None,
        }

    async def _save_scan(self, record: dict[str, Any]) -> None:
        store, limit = self.store, self.settings["max_scans"]
        store.scans.append(record)
        mine = [s for s in store.scans if s["instance_id"] == record["instance_id"]]
        # only unnamed scans leave, the oldest first, never the new one.
        for old in [s for s in mine if not s.get("name") and s is not record]:
            if len(mine) <= limit:
                break
            store.scans.remove(old)
            mine.remove(old)
        await store.save()
        self._changed(record["instance_id"])

    async def _end_intervention(
        self,
        ctx: TaskContext,
        instance_id: str,
        control: ServiceControl,
        entry: dict[str, Any],
        stopped_at: int | None,
        record: dict[str, Any] | None,
        *,
        stop_sent: bool,
    ) -> bool | None:
        """Start Zigbee2MQTT again if AZD stopped it; ``None`` if nothing was stopped."""
        if stopped_at is None and stop_sent:
            # The stop failed or was interrupted: it may still take effect.
            state = await self._settled_state(control)
            if state is None:
                await self._finish_recovery(
                    instance_id, entry, restored=False, error="state unknown after the stop"
                )
                return False
            if state is not ServiceState.RUNNING:
                stopped_at = entry.get("stopped_at") or ctx.now_ms()
                self._bridge_state[instance_id] = "offline"
        if stopped_at is None:
            self.store.interventions.pop(instance_id, None)
            await self._save_quietly()
            await self._clear_marker(instance_id)
            return None
        total = FIXED_STEPS + self.settings["sweeps"]
        ctx.progress(total, total, stage="restarting")
        error = None
        restored = False
        entry["stage"] = "restarting"
        await self._save_quietly()
        started_at = ctx.now_ms()
        try:
            await self._start_service(control)
            timeout = self.settings["restart_timeout_s"] * self.time_scale
            restored = await self._wait_bridge(instance_id, "online", timeout)
            if not restored:
                error = "no bridge/state online in time"
        except ServiceError as err:
            error = str(err)
        await self._recovery_event(instance_id, entry, "after_scan", started_at, restored)
        offline_ms = max(0, ctx.now_ms() - stopped_at) if restored else None
        entry["offline_ms"] = offline_ms
        if record is not None:
            record["offline_ms"], record["z2m_restored"] = offline_ms, restored
        if offline_ms is not None:
            self.store.last_interruption[instance_id] = offline_ms
        await self._finish_recovery(instance_id, entry, restored=restored, error=error)
        return restored

    async def _finish_recovery(
        self, instance_id: str, entry: dict[str, Any], *, restored: bool, error: str | None
    ) -> None:
        """Close an intervention (planned event) or keep it with the problem."""
        if self.store.interventions.get(instance_id) is not entry:
            return  # already closed
        now = self._core.services.clock.now_ms()
        if restored:
            self.store.interventions.pop(instance_id, None)
        else:
            entry.update(stage="restart_failed", error=error, manual_steps=MANUAL_STEPS)
        await self._save_quietly()
        await self._clear_marker(instance_id)
        since = entry.get("stopped_at") or entry.get("created_at") or now
        event = DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.PLANNED_INTERRUPTION,
            at=now,
            certainty=Certainty.OBSERVED,
            summary=(
                "Zigbee2MQTT was stopped for an energy scan and is back."
                if restored
                else "Zigbee2MQTT was stopped for an energy scan and did not come back."
            ),
            details={
                "operation": TASK_TYPE,
                "task_id": entry["task_id"],
                "from": since,
                "to": now,
                "duration_ms": max(0, now - since),
                "restored": restored,
                "recovered": bool(entry.get("recovered")),
            },
            correlation_id=entry.get("correlation_id"),
        )
        with contextlib.suppress(Exception):
            await self._core._publish_event(event)
        self._changed(instance_id)

    async def _save_quietly(self) -> None:
        try:
            await self.store.save()
        except OSError as err:
            _LOGGER.error("energy scan journal could not be written: %s", err)

    # -- recovery after a restart ----------------------------------------------------

    async def recover(self) -> None:
        """Restart Zigbee2MQTT where an interrupted scan of this installation stopped it."""
        for instance_id, entry in list(self.store.interventions.items()):
            if self._busy(instance_id) or instance_id in self._recovering:
                continue
            await self._recover(instance_id, entry)

    async def _recover(self, instance_id: str, entry: dict[str, Any]) -> None:
        entry["recovered"] = True
        if entry.get("original_state") != ServiceState.RUNNING.value:
            # Stopped before the scan: AZD does not start it.
            self.store.interventions.pop(instance_id, None)
            await self._save_quietly()
            self._changed(instance_id)
            return
        backend = self.backends.get(str(entry.get("service", {}).get("kind")))
        if backend is None:
            entry["stage"] = "waiting_for_access"
            self._changed(instance_id)
            return  # retried when the runtime registers the way
        _LOGGER.warning("scan %s was interrupted; starting Zigbee2MQTT again", entry["task_id"])
        self._recovering.add(instance_id)
        try:
            await self._recover_with(instance_id, entry, backend)
        finally:
            self._recovering.discard(instance_id)

    async def _recover_with(
        self, instance_id: str, entry: dict[str, Any], backend: Backend
    ) -> None:
        error = None
        restored = False
        started_at: int | None = None
        try:
            control = backend.build(entry["service"])
            if await control.state() is not ServiceState.RUNNING:
                started_at = self._core.services.clock.now_ms()
                await self._start_service(control)
            timeout = self.settings["restart_timeout_s"] * self.time_scale
            if self._core.config.instance(instance_id) is None:
                restored = await control.state() is ServiceState.RUNNING
            else:
                restored = await self._wait_bridge(instance_id, "online", timeout)
            if not restored:
                error = "no bridge/state online in time"
        except ServiceError as err:
            error = str(err)
        except Exception as err:
            _LOGGER.exception("restarting Zigbee2MQTT after an interrupted scan failed")
            error = type(err).__name__
        if started_at is not None:
            await self._recovery_event(
                instance_id, entry, "after_interrupted_scan", started_at, restored
            )
        await self._finish_recovery(instance_id, entry, restored=restored, error=error)

    async def _recovery_event(
        self,
        instance_id: str,
        entry: dict[str, Any],
        trigger: str,
        started_at: int,
        restored: bool,
    ) -> None:
        """Event ``recovery_action``: AZD started Zigbee2MQTT again."""
        now = self._core.services.clock.now_ms()
        event = DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.RECOVERY_ACTION,
            at=now,
            certainty=Certainty.OBSERVED,
            summary=(
                "AZD started Zigbee2MQTT again after the energy scan; it is back."
                if restored
                else "AZD started Zigbee2MQTT again after the energy scan; it did not come back."
            ),
            details={
                "action": "z2m_start",
                "operation": TASK_TYPE,
                "trigger": trigger,
                "from": started_at,
                "to": now,
                "restored": restored,
            },
            correlation_id=entry.get("correlation_id"),
        )
        with contextlib.suppress(Exception):
            await self._core._publish_event(event)

    # -- marker of disruptive operations -----------------------------------------------

    async def _set_marker(self, instance_id: str, task_id: str) -> None:
        s = self.settings
        ttl_ms = int((s["stop_timeout_s"] + s["radio_timeout_s"] + s["restart_timeout_s"]) * 2000)
        marker = {
            "installation": self.store.installation_id,
            "operation": TASK_TYPE,
            "task_id": task_id,
            "since": self._core.services.clock.now_ms(),
            "expires_at": self._core.services.clock.now_ms() + ttl_ms,
        }
        await self._publish_marker(instance_id, json.dumps(marker).encode())

    async def _clear_marker(self, instance_id: str) -> None:
        await self._publish_marker(instance_id, b"")

    async def _publish_marker(self, instance_id: str, payload: bytes) -> None:
        instance = self._core.config.instance(instance_id)
        transport = self._core.transport_for(instance_id)
        if instance is None or transport is None or transport.kind is TransportKind.REPLAY:
            return
        try:
            topic = f"{instance.base_topic}/{MARKER_SUFFIX}"
            await transport.publish(topic, payload, retain=True)
        except Exception as err:  # broker gone: the marker expires by itself
            _LOGGER.warning("energy scan marker of %s not sent: %s", instance_id, err)

    # -- commands ----------------------------------------------------------------------------

    def _instance_status(self, instance_id: str) -> dict[str, Any]:
        state, reason = self.availability(instance_id)
        setup = self._setup(instance_id)
        info = self._info.get(instance_id) or {}
        entry = self.store.interventions.get(instance_id)
        address = self._address(instance_id)
        attention = None
        if entry is not None and entry.get("stage") in ("restart_failed", "waiting_for_access"):
            attention = {
                "code": entry["stage"],
                "error": entry.get("error"),
                "manual_steps": MANUAL_STEPS,
                "service": _public_service(entry.get("service")),
                "since": entry.get("stopped_at") or entry.get("created_at"),
            }
        return {
            "instance_id": instance_id,
            "state": state,
            "reason": reason,
            "setup": None if setup is None else _public_setup(setup),
            "coordinator": {
                "type": info.get("coordinator_type"),
                "channel": info.get("channel"),
                "address": address.describe() if address else None,
                "address_source": "setup" if setup and setup.get("coordinator") else "z2m",
            },
            "running_task": self._running.get(instance_id) if self._busy(instance_id) else None,
            "last_interruption_ms": self.store.last_interruption.get(instance_id),
            "attention": attention,
            "foreign_operation": self._foreign_marker(instance_id),
            "scans": len(self.store.of(instance_id)),
        }

    async def status(self, params: Mapping[str, Any]) -> dict[str, Any]:
        wanted = params.get("instance_id")
        ids = [i.id for i in self._core.config.instances if wanted in (None, i.id)]
        return {
            "instances": [self._instance_status(i) for i in ids],
            "ways": sorted(self.backends),
            "persistent": self.store.persistent,
        }

    async def list_scans(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = _text(params, "instance_id")
        self._core.bridge_mirror(instance_id)
        s = self.settings
        scans = self.store.of(instance_id)
        return {
            "scans": [{**scan, "quietest": analysis.quietest(scan)} for scan in scans],
            "max_scans": s["max_scans"],
            "over_limit": len(scans) > s["max_scans"],
            "recommendation": analysis.recommendation(
                scans,
                min_scans=s["recommend_min_scans"],
                min_windows=s["recommend_min_windows"],
                day_windows=s["day_windows"],
            ),
            "channels": list(analysis.CHANNELS),
            "wifi_overlap": [dict(w) for w in analysis.WIFI_OVERLAP],
            "unit": "%",
        }

    def _stored(self, params: Mapping[str, Any], key: str = "id") -> dict[str, Any]:
        scan = self.store.find(_text(params, key))
        if scan is None:
            raise ApiNotFoundError("unknown scan")
        return scan

    async def compare(self, params: Mapping[str, Any]) -> dict[str, Any]:
        a, b = self._stored(params, "a"), self._stored(params, "b")
        if a["instance_id"] != b["instance_id"]:
            raise ApiInputError("both scans must belong to the same instance")
        rows = analysis.compare(a, b)
        return {"a": a["id"], "b": b["id"], "unit": "percentage_points", "rows": rows}

    async def rename(self, params: Mapping[str, Any]) -> dict[str, Any]:
        scan = self._stored(params)
        name = params.get("name")
        if name is not None and (not isinstance(name, str) or len(name.strip()) > MAX_NAME):
            raise ApiInputError(f"name must be text up to {MAX_NAME} characters or null")
        scan["name"] = (name.strip() or None) if isinstance(name, str) else None
        await self.store.save()
        self._changed(scan["instance_id"])
        return scan

    async def delete(self, params: Mapping[str, Any]) -> dict[str, Any]:
        scan = self._stored(params)
        self.store.scans.remove(scan)
        await self.store.save()
        self._changed(scan["instance_id"])
        return {"deleted": scan["id"]}

    async def settings_get(self, params: Mapping[str, Any]) -> dict[str, Any]:
        candidates: dict[str, list[dict[str, Any]]] = {}
        for kind, backend in self.backends.items():
            if backend.candidates is not None:
                try:
                    candidates[kind] = await backend.candidates()
                except Exception as err:
                    _LOGGER.warning("energy scan: candidates of %s failed: %s", kind, err)
                    candidates[kind] = []
        s = self.settings
        return {
            "settings": {k: v for k, v in s.items() if k != "instances"},
            "instances": {k: _public_setup(v) for k, v in s["instances"].items()},
            "limits": {k: {"min": lo, "max": hi} for k, (_d, lo, hi) in LIMITS.items()},
            "ways": sorted(self.backends),
            "candidates": candidates,
        }

    async def settings_update(self, params: Mapping[str, Any]) -> dict[str, Any]:
        if not params:
            raise ApiInputError("give at least one setting")
        changes = dict(params)
        instances = changes.pop("instances", None)
        if instances is not None and not isinstance(instances, Mapping):
            raise ApiInputError("instances must be an object")
        for instance_id in instances or {}:
            if self._core.config.instance(str(instance_id)) is None:
                raise ApiInputError(f"unknown instance {instance_id}")

        def change(current: Any) -> Any:
            merged = {**(current or {}), **changes}
            setups = dict(merged.get("instances") or {})
            for instance_id, setup in (instances or {}).items():
                if setup is None:
                    setups.pop(str(instance_id), None)
                else:
                    setups[str(instance_id)] = setup
            merged["instances"] = setups
            try:
                return validate(merged)
            except EnergyScanSettingsError as err:
                raise ApiInputError("; ".join(err.problems)) from err

        await self._core.update_config_section("energy_scan", change)
        for instance_id in instances or {}:
            self._changed(str(instance_id))
        return await self.settings_get({})


def _public_service(service: Any) -> dict[str, Any] | None:
    if not isinstance(service, Mapping):
        return None
    return {"kind": service.get("kind"), "target": service.get("addon")}


def _public_setup(setup: Mapping[str, Any]) -> dict[str, Any]:
    service = _public_service(setup.get("service"))
    return {"service": service, "coordinator": setup.get("coordinator")}


def _text(params: Mapping[str, Any], key: str) -> str:
    value = params.get(key)
    if not isinstance(value, str) or not value or len(value) > 64:
        raise ApiInputError(f"{key} is required")
    return value


def register_energy_scan_commands(core: Core) -> EnergyScan:
    """Register ``energy_scan/*`` on ``core`` and return the energy scan."""
    scan = EnergyScan(core)
    core.operations.register_type(TASK_TYPE, Impact.DISRUPTIVE.value, "Energy Scan.")
    core.api.register_all(
        command("energy_scan/status", "read", "Availability and state.", scan.status),
        command("energy_scan/list", "read", "Stored scans, recommendation.", scan.list_scans),
        command("energy_scan/compare", "read", "Differences of two scans.", scan.compare),
        command("energy_scan/settings", "read", "Settings and setup.", scan.settings_get),
        command(
            "energy_scan/start",
            "write",
            "Stop Zigbee2MQTT and scan.",
            scan.start,
            Impact.DISRUPTIVE,
        ),
        command("energy_scan/rename", "write", "Name a stored scan.", scan.rename),
        command("energy_scan/delete", "write", "Delete a stored scan.", scan.delete),
        command(
            "energy_scan/settings/update",
            "write",
            "Change settings and the management access.",
            scan.settings_update,
        ),
    )
    return scan
