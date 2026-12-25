"""Operations manager: starts, tracks, cancels and journals tasks.

Task types (device read now; tests, map scan, routing query, energy scan later) hand
in a :class:`TaskPlan` with a coroutine that receives a :class:`TaskContext`. The
manager runs it as a background task of the core, so it keeps running when no page is
open; it enforces the limits, gives the radio to one task per network at a
time, and frees everything in ``finally`` whatever the ending: radio
lease, waiting place, timers. Every state change is pushed as ``task_changed`` and
written to the journal; the history keeps finished tasks across restarts.
"""

from __future__ import annotations

import asyncio
import logging
import secrets
from collections.abc import Awaitable, Callable, Mapping
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..api import ApiEvent
from ..statefile import state_path
from .journal import JOURNAL_FILE, Journal
from .model import (
    FINAL_STATES,
    REASON_INSTANCE,
    REASON_INTERNAL,
    REASON_RESTART,
    REASON_TIMEOUT,
    REASON_USER,
    WAIT_RADIO,
    WAIT_STARTING,
    Origin,
    Task,
    TaskState,
)
from .radio import PRIORITY_MANUAL, RadioCoordinator

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Finished tasks shown as "recently finished" in ``task/list``.
RECENT = 5
#: Recovered (interrupted) task ids reported after a start.
MAX_RECOVERED = 100
#: Journal writes are collected for this long (one write for several changes).
JOURNAL_DELAY_S = 1.0
#: Observed operations (Zigbee2MQTT frontend): at most one per instance and interval, and
#: at most this many in the history, so a client on the broker cannot flood it.
OBSERVED_INTERVAL_MS = 60_000
MAX_OBSERVED = 100
#: How long :meth:`OperationsManager.stop` waits for task coroutines to end.
STOP_WAIT_S = 5.0


@dataclass(slots=True)
class TaskPlan:
    """What a task type hands to :meth:`OperationsManager.submit`."""

    type: str
    instance_id: str
    impact: str
    target: dict[str, Any]
    run: Callable[[TaskContext], Awaitable[None]]
    #: Tasks with the same key never run twice at the same time.
    key: str
    #: Upper bound of the whole task in seconds (waiting included); then ``timed_out``.
    max_duration_s: float
    priority: int = PRIORITY_MANUAL
    #: Lock time after the end of a task with the same key (frequency limit).
    min_interval_s: float = 0.0


@dataclass(frozen=True, slots=True)
class Refusal:
    """A start that was not made, with the reason."""

    code: str
    task: dict[str, Any] | None = None
    retry_at: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {"started": False, "reason": self.code, "task": self.task, "retry_at": self.retry_at}


class TaskRefused(Exception):  # noqa: N818 - a refusal, not an error
    """Raised by :meth:`OperationsManager.submit` when a limit refuses the start."""

    def __init__(self, refusal: Refusal) -> None:
        super().__init__(refusal.code)
        self.refusal = refusal


class TaskContext:
    """Handed to the coroutine of a task: state, progress, radio, result."""

    def __init__(self, manager: OperationsManager, task: Task, plan: TaskPlan) -> None:
        self._manager = manager
        self.task = task
        self._plan = plan
        self.holds_radio = False
        #: Final state the task chose itself (``None``: succeeded when it returns).
        self.outcome: TaskState | None = None

    def now_ms(self) -> int:
        return self._manager.now_ms()

    @property
    def ended(self) -> bool:
        """The task is over (cancelled, stopped): later changes are ignored."""
        return self.task.state in FINAL_STATES or not self._manager.is_active(self.task.id)

    def cancel_reason(self) -> str | None:
        """Why the task is being cancelled; ``None`` if nobody asked (timeout, shutdown)."""
        return self._manager.cancel_reason(self.task.id)

    def waiting(self, code: str, **details: Any) -> None:
        """The task waits (e.g. for a battery device to wake up); not on the radio."""
        if self.ended:
            return
        self.task.state = TaskState.WAITING
        self.task.wait = {"code": code, **details}
        self._manager.changed(self.task, persist=True)

    def running(self) -> None:
        """The task works now."""
        task = self.task
        if self.ended or (task.state is TaskState.RUNNING and task.wait is None):
            return
        task.state = TaskState.RUNNING
        task.wait = None
        if task.started_at is None:
            task.started_at = self.now_ms()
        self._manager.changed(task, persist=True)

    def progress(self, done: int, total: int, **details: Any) -> None:
        """Progress (pushed, journaled on the next state change)."""
        if self.ended:
            return
        self.task.progress = {"done": done, "total": total, **details}
        self._manager.changed(self.task, persist=False)

    def set_times(self, **times: Any) -> None:
        """Time shares in ms: ``queue_ms``, ``response_ms``, ``radio_ms`` ..."""
        self.task.times.update(times)

    def finish(
        self,
        outcome: TaskState,
        result: Mapping[str, Any] | None = None,
        reason: Mapping[str, Any] | None = None,
    ) -> None:
        """Set the ending the task chose; takes effect when its coroutine returns."""
        if outcome not in FINAL_STATES:
            raise ValueError(f"{outcome} is not a final state")
        self.outcome = outcome
        if result is not None:
            self.task.result = dict(result)
        if reason is not None:
            self.task.reason = dict(reason)

    @asynccontextmanager
    async def radio(self) -> AsyncIterator[None]:
        """Hold the radio of the instance for the block; waiting time is ``queue_ms``."""
        manager, task = self._manager, self.task
        await self._take_radio()
        try:
            yield
        finally:
            self.holds_radio = False
            manager.radio.release(task.instance_id, task.id)
            manager.changed_radio(task.instance_id)

    async def yield_radio(self) -> None:
        """Between two devices of a series: let a click on one device go first."""
        manager, task = self._manager, self.task
        while self.holds_radio and manager.radio.urgent_waiting(task.instance_id):
            self.holds_radio = False
            manager.radio.release(task.instance_id, task.id)
            await self._take_radio(resume=True)

    async def _take_radio(self, *, resume: bool = False) -> None:
        manager, task = self._manager, self.task
        start = manager.monotonic_ms()

        def on_wait(holder: dict[str, Any]) -> None:
            if self.ended:
                return
            task.state = TaskState.WAITING
            task.wait = {"code": WAIT_RADIO, "task_id": holder["task_id"], "type": holder["type"]}
            manager.changed(task, persist=True)

        await manager.radio.acquire(
            task.instance_id,
            task.id,
            task.type,
            priority=self._plan.priority,
            on_wait=on_wait,
            resume=resume,
        )
        if self.ended:
            # Cancelled or stopped while waiting: hand the radio on, send nothing.
            manager.radio.release(task.instance_id, task.id)
            raise asyncio.CancelledError
        self.holds_radio = True
        queued = manager.monotonic_ms() - start
        task.times["queue_ms"] = round(task.times.get("queue_ms", 0) + queued)
        self.running()
        manager.changed_radio(task.instance_id)


class OperationsManager:
    """All tasks of one core."""

    def __init__(self, core: Core) -> None:
        self._core = core
        self.radio = RadioCoordinator(self.now_ms)
        self._types: dict[str, Mapping[str, str]] = {}
        self._active: dict[str, Task] = {}
        self._plans: dict[str, TaskPlan] = {}
        self._runs: dict[str, asyncio.Task[Any]] = {}
        self._cancel_reasons: dict[str, str] = {}
        self._history: list[Task] = []
        self._last_end: dict[str, int] = {}
        self._recovered: list[str] = []
        self.journal = Journal(None)
        self._loaded = False
        self._stopping = False
        self._flush: asyncio.Task[None] | None = None
        self._last_observed: dict[str, int] = {}

    # -- plumbing ---------------------------------------------------------------------

    def now_ms(self) -> int:
        return int(self._core.services.clock.now_ms())

    def monotonic_ms(self) -> float:
        return self._core.services.clock.monotonic_ms()

    @property
    def stopping(self) -> bool:
        """The core stops: cancellations now mean "restart"."""
        return self._stopping

    def is_active(self, task_id: str) -> bool:
        return task_id in self._active

    def cancel_reason(self, task_id: str) -> str | None:
        return self._cancel_reasons.get(task_id)

    @property
    def settings(self) -> Any:
        return self._core.config.operations

    def register_type(self, name: str, impact: str, description: str) -> None:
        """Make a task type known (listed in ``task/list`` with its impact)."""
        self._types[name] = {"name": name, "impact": impact, "description": description}

    def types(self) -> list[Mapping[str, str]]:
        return [self._types[n] for n in sorted(self._types)]

    def changed(self, task: Task, *, persist: bool) -> None:
        """Push a change; journal it on state changes."""
        self._core.push_update(ApiEvent("task_changed", {"task": task.to_dict()}))
        if persist:
            self._save_soon()

    def changed_radio(self, instance_id: str) -> None:
        """Waiting places of the other tasks may have changed."""
        for task in self._active.values():
            if (
                task.instance_id == instance_id
                and task.wait
                and task.wait.get("code") == WAIT_RADIO
            ):
                holder = self.radio.holder(instance_id)
                if holder and task.wait.get("task_id") != holder["task_id"]:
                    task.wait = {
                        "code": WAIT_RADIO,
                        "task_id": holder["task_id"],
                        "type": holder["type"],
                    }
                    self.changed(task, persist=False)

    def _save_soon(self) -> None:
        """Write the journal shortly; changes in the meantime share one write."""
        if not self.journal.persistent or self._flush is not None or self._stopping:
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return
        self._flush = loop.create_task(self._flush_later())

    async def _flush_later(self) -> None:
        try:
            await asyncio.sleep(JOURNAL_DELAY_S)
        finally:
            self._flush = None
        await self.save()

    async def save(self) -> None:
        """Write the journal now."""
        await self.journal.save(list(self._active.values()), list(self._history))

    # -- start and recovery ---------------------------------------------------------------

    def journal_path(self) -> Path | None:
        return state_path(self._core.services.storage, JOURNAL_FILE)

    async def load(self) -> None:
        """Read the journal; interrupted tasks end as cancelled (restart), nothing reruns."""
        if self._loaded:
            return
        self._loaded = True
        self.journal = Journal(self.journal_path())
        active, history = await self.journal.load()
        self._history = history[: self.settings.history_limit]
        now = self.now_ms()
        for task in self._history:
            if task.state not in FINAL_STATES:  # written by an older, faulty stop
                task.state = TaskState.CANCELLED
                task.wait = None
                task.finished_at = task.finished_at or max(now, task.created_at)
                task.reason = {"code": REASON_RESTART, "status": None}
        recovered: list[Task] = []
        for task in active:
            if task.state in FINAL_STATES:
                self._add_history(task)  # ended just before the crash
                continue
            task.state = TaskState.CANCELLED
            task.wait = None
            task.finished_at = max(now, task.created_at)
            task.reason = {"code": REASON_RESTART, "status": None}
            recovered.append(task)
        if recovered:
            _LOGGER.warning(
                "%d task(s) were interrupted by a restart and end as cancelled: %s",
                len(recovered),
                ", ".join(f"{t.type} {t.id}" for t in recovered),
            )
            self._recovered = [t.id for t in recovered][:MAX_RECOVERED]
            for task in recovered:
                self._add_history(task)
            await self.save()

    def submit(self, plan: TaskPlan) -> Task:
        """Start a task; raises :class:`TaskRefused` when a limit says no."""
        settings = self.settings
        for task in self._active.values():
            if self._plans[task.id].key == plan.key:
                raise TaskRefused(Refusal("already_running", task.to_dict()))
        if len(self._active) >= settings.max_active_tasks:
            raise TaskRefused(Refusal("too_many_tasks"))
        now = self.now_ms()
        last = self._last_end.get(plan.key)
        if plan.min_interval_s > 0 and last is not None:
            retry_at = last + int(plan.min_interval_s * 1000)
            if now < retry_at:
                raise TaskRefused(Refusal("too_soon", retry_at=retry_at))
        task = Task(
            id=f"t{now:x}{secrets.token_hex(3)}",
            type=plan.type,
            instance_id=plan.instance_id,
            impact=plan.impact,
            created_at=now,
            target=dict(plan.target),
            wait={"code": WAIT_STARTING},
        )
        self._active[task.id] = task
        self._plans[task.id] = plan
        try:
            self._core.services.tasks.start(f"operation:{task.id}", self._run(task, plan))
        except RuntimeError:
            del self._active[task.id], self._plans[task.id]
            raise
        self.changed(task, persist=True)
        return task

    async def _run(self, task: Task, plan: TaskPlan) -> None:
        ctx = TaskContext(self, task, plan)
        current = asyncio.current_task()
        if current is not None:
            self._runs[task.id] = current
        shutdown = False
        try:
            if task.id in self._cancel_reasons:
                raise asyncio.CancelledError  # cancelled before it ran
            try:
                async with asyncio.timeout(plan.max_duration_s):
                    await plan.run(ctx)
            except TimeoutError:
                if task.state not in FINAL_STATES:
                    ctx.finish(TaskState.TIMED_OUT, reason={"code": REASON_TIMEOUT, "status": None})
            if ctx.outcome is None:
                ctx.outcome = TaskState.SUCCEEDED
        except asyncio.CancelledError:
            reason = self._cancel_reasons.pop(task.id, None)
            if reason is None:
                shutdown = True  # the core stops; the journal already says "restart"
                reason = REASON_RESTART
            ctx.outcome = TaskState.CANCELLED
            task.reason = {"code": reason, "status": None}
        except Exception:
            _LOGGER.exception("task %s (%s) failed", task.id, task.type)
            ctx.outcome = TaskState.FAILED
            task.reason = {"code": REASON_INTERNAL, "status": None}
        finally:
            # Whatever happened: radio, waiting place and bookkeeping are freed.
            self.radio.release(task.instance_id, task.id)
            self._runs.pop(task.id, None)
            self._cancel_reasons.pop(task.id, None)
            self._end(task, ctx.outcome or TaskState.FAILED)
        if shutdown:
            raise asyncio.CancelledError

    def _end(self, task: Task, outcome: TaskState) -> None:
        if task.id not in self._active:
            return  # ended already (stop)
        plan = self._plans.pop(task.id)
        del self._active[task.id]
        task.state = outcome
        task.wait = None
        task.finished_at = self.now_ms()
        if outcome is TaskState.FAILED and task.reason is None:
            task.reason = {"code": REASON_INTERNAL, "status": None}
        self._last_end[plan.key] = task.finished_at
        if len(self._last_end) > 10_000:
            self._last_end.clear()
        self._add_history(task)
        self.changed(task, persist=True)
        self.changed_radio(task.instance_id)

    def _add_history(self, task: Task) -> None:
        self._history.insert(0, task)
        del self._history[self.settings.history_limit :]
        if task.origin is Origin.OBSERVED:
            observed = [t for t in self._history if t.origin is Origin.OBSERVED]
            for old in observed[MAX_OBSERVED:]:
                self._history.remove(old)

    def may_observe(self, instance_id: str) -> bool:
        """At most one observed operation per instance and :data:`OBSERVED_INTERVAL_MS`."""
        last = self._last_observed.get(instance_id)
        return last is None or self.now_ms() - last >= OBSERVED_INTERVAL_MS

    # -- observed operations ---------------------------------------------------------------

    def observe(
        self,
        instance_id: str,
        task_type: str,
        impact: str,
        target: dict[str, Any],
        result: dict[str, Any] | None,
    ) -> Task:
        """Record an operation AZD only saw (Zigbee2MQTT frontend); start time unknown."""
        now = self.now_ms()
        self._last_observed[instance_id] = now
        task = Task(
            id=f"o{now:x}{secrets.token_hex(3)}",
            type=task_type,
            instance_id=instance_id,
            impact=impact,
            created_at=now,
            origin=Origin.OBSERVED,
            target=target,
            state=TaskState.SUCCEEDED,
            finished_at=now,
            result=result,
        )
        task.times["total_reason"] = "observed_end_only"
        self._add_history(task)
        self.changed(task, persist=True)
        return task

    def patch_finished(self, task_id: str, times: Mapping[str, Any]) -> bool:
        """Add late-arriving time shares (collector) to a finished task."""
        for task in self._history[:50]:
            if task.id == task_id:
                task.times.update(times)
                self.changed(task, persist=True)
                return True
        return False

    # -- cancelling and stopping -----------------------------------------------------------

    def cancel(self, task_id: str, reason: str = REASON_USER) -> bool:
        """Cancel a waiting or running task; ``False`` if it is not active."""
        if task_id not in self._active or task_id in self._cancel_reasons:
            return False
        self._cancel_reasons[task_id] = reason
        run = self._runs.get(task_id)
        if run is not None and not run.done():
            run.cancel()
        # Not yet running: it ends as cancelled as soon as it starts.
        return True

    def forget(self, instance_id: str) -> None:
        """Instance removed or reloaded: its tasks end as cancelled."""
        for task in list(self._active.values()):
            if task.instance_id == instance_id:
                self.cancel(task.id, REASON_INSTANCE)

    def count_instance(self, instance_id: str) -> int:
        """Tasks of an instance in the history."""
        return sum(task.instance_id == instance_id for task in self._history)

    def instance_ids(self) -> set[str]:
        return {task.instance_id for task in self._history}

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the history of a deleted instance and write the journal.

        Tasks still ending after :meth:`forget` are left alone (they end as cancelled).
        """
        removed = self.count_instance(instance_id)
        if removed:
            self._history = [t for t in self._history if t.instance_id != instance_id]
            await self.save()
        return removed

    async def stop(self) -> None:
        """Core stops: cancel every task (restart), let it clean up, write the journal."""
        self._stopping = True
        for task_id in list(self._active):
            self.cancel(task_id, REASON_RESTART)
        runs = [r for r in self._runs.values() if not r.done()]
        if runs:
            await asyncio.wait(runs, timeout=STOP_WAIT_S)
        for task in list(self._active.values()):  # did not end in time or never ran
            task.reason = {"code": REASON_RESTART, "status": None}
            self.radio.release(task.instance_id, task.id)
            self._end(task, TaskState.CANCELLED)
        if self._flush is not None:
            self._flush.cancel()
            self._flush = None
        await self.save()

    # -- queries ---------------------------------------------------------------------------

    def get(self, task_id: str) -> Task | None:
        task = self._active.get(task_id)
        if task is not None:
            return task
        return next((t for t in self._history if t.id == task_id), None)

    def active(self, instance_id: str | None = None) -> list[Task]:
        """Running first, then waiting in the order they will run."""
        tasks = [t for t in self._active.values() if instance_id in (None, t.instance_id)]

        def order(task: Task) -> tuple[int, int, int]:
            position = self.radio.queue_position(task.instance_id, task.id)
            running = 0 if task.state is TaskState.RUNNING else 1
            return (running, position if position is not None else 1_000_000, task.created_at)

        return sorted(tasks, key=order)

    def history(self) -> list[Task]:
        return self._history

    def queue_position(self, task: Task) -> int | None:
        return self.radio.queue_position(task.instance_id, task.id)

    @property
    def recovered(self) -> list[str]:
        return list(self._recovered)
