"""In-process implementations of clock, event bus, permissions and task lifecycle."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Callable, Coroutine
from typing import Any

from ..model import DiagnosticEvent, EpochMs
from ..ports import EventHandler, Permission, Principal

_LOGGER = logging.getLogger(__name__)


class SystemClock:
    """Real time."""

    def now_ms(self) -> EpochMs:
        """UTC milliseconds since the epoch."""
        return time.time_ns() // 1_000_000

    def monotonic_ms(self) -> float:
        """Monotonic milliseconds."""
        return time.monotonic_ns() / 1_000_000


class LocalEventBus:
    """Synchronous fan-out; a failing subscriber never affects others or the caller."""

    def __init__(self) -> None:
        self._handlers: list[EventHandler] = []

    def publish(self, event: DiagnosticEvent) -> None:
        """Deliver ``event`` to every subscriber."""
        for handler in list(self._handlers):
            try:
                handler(event)
            except Exception:
                _LOGGER.exception("event subscriber failed")

    def subscribe(self, handler: EventHandler) -> Callable[[], None]:
        """Register ``handler``; return an unsubscribe callable."""
        self._handlers.append(handler)

        def unsubscribe() -> None:
            if handler in self._handlers:
                self._handlers.remove(handler)

        return unsubscribe


class PermissionAuthorizer:
    """Grants exactly the permissions a principal carries; WRITE implies READ."""

    def is_allowed(self, principal: Principal, permission: Permission) -> bool:
        """Whether ``principal`` holds ``permission``."""
        if permission is Permission.READ:
            return bool(principal.permissions & {Permission.READ, Permission.WRITE})
        return permission in principal.permissions


class AsyncioTaskRunner:
    """Background tasks on the running asyncio loop with guaranteed cleanup."""

    def __init__(self) -> None:
        self._tasks: dict[str, asyncio.Task[None]] = {}

    def start(self, name: str, coro: Coroutine[Any, Any, None]) -> None:
        """Run ``coro`` under ``name``; a name may only run once at a time."""
        if name in self._tasks and not self._tasks[name].done():
            coro.close()
            raise RuntimeError(f"task {name!r} is already running")
        task = asyncio.get_running_loop().create_task(coro, name=name)
        self._tasks[name] = task
        task.add_done_callback(self._finished)

    def _finished(self, task: asyncio.Task[None]) -> None:
        if self._tasks.get(task.get_name()) is task:
            del self._tasks[task.get_name()]
        if not task.cancelled() and task.exception() is not None:
            _LOGGER.error("background task %s failed", task.get_name(), exc_info=task.exception())

    def running(self) -> list[str]:
        """Names of tasks still running."""
        return sorted(name for name, task in self._tasks.items() if not task.done())

    async def shutdown(self, timeout_s: float) -> None:
        """Cancel every task and wait at most ``timeout_s`` seconds."""
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.wait(tasks, timeout=timeout_s)
