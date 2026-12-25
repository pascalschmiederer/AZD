"""Radio coordinator: at most one time-consuming radio operation per network.

Each Zigbee2MQTT instance is one network with one coordinator. A task that sends a
series of requests (device read, test, map scan) holds the radio of its instance for
the whole series, so nothing else (in particular no background check) slips in
between. Others wait in order: manual tasks before background tasks, otherwise first
come, first served. A click on one device (:data:`PRIORITY_URGENT`) goes first: a series
over many devices hands the radio over between two devices
(:meth:`TaskContext.yield_radio`) and gets it back right after. The time spent waiting
here is measured separately and never counted as response time of a device.
"""

from __future__ import annotations

import asyncio
import itertools
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

#: Priorities: lower runs first.
PRIORITY_URGENT = -1
PRIORITY_MANUAL = 0
PRIORITY_BACKGROUND = 1


@dataclass(slots=True)
class _Waiter:
    priority: int
    seq: int
    task_id: str
    task_type: str
    future: asyncio.Future[None]


@dataclass(slots=True)
class _Channel:
    holder: str | None = None
    holder_type: str | None = None
    since: int | None = None
    queue: list[_Waiter] = field(default_factory=list)


class RadioCoordinator:
    """Exclusive radio leases per instance."""

    def __init__(self, now_ms: Callable[[], int]) -> None:
        self._now_ms = now_ms
        self._channels: dict[str, _Channel] = {}
        self._seq = itertools.count()

    def holder(self, instance_id: str) -> dict[str, Any] | None:
        """Who holds the radio of an instance (``None`` when free)."""
        channel = self._channels.get(instance_id)
        if channel is None or channel.holder is None:
            return None
        return {
            "task_id": channel.holder,
            "type": channel.holder_type,
            "since": channel.since,
            "waiting": [w.task_id for w in sorted(channel.queue, key=_order)],
        }

    def holders(self) -> dict[str, dict[str, Any]]:
        """Holder of every instance whose radio is in use."""
        return {i: h for i in self._channels if (h := self.holder(i)) is not None}

    def queue_position(self, instance_id: str, task_id: str) -> int | None:
        """1-based place of a waiting task, ``None`` if it does not wait."""
        channel = self._channels.get(instance_id)
        if channel is None:
            return None
        for index, waiter in enumerate(sorted(channel.queue, key=_order)):
            if waiter.task_id == task_id:
                return index + 1
        return None

    def urgent_waiting(self, instance_id: str) -> bool:
        """A task for one device the user just asked for waits for this radio."""
        channel = self._channels.get(instance_id)
        return channel is not None and any(w.priority <= PRIORITY_URGENT for w in channel.queue)

    async def acquire(
        self,
        instance_id: str,
        task_id: str,
        task_type: str,
        *,
        priority: int = PRIORITY_MANUAL,
        on_wait: Callable[[dict[str, Any]], None] | None = None,
        resume: bool = False,
    ) -> None:
        """Wait for the radio of ``instance_id``; cancelling the caller leaves the queue.

        ``resume``: the caller just handed it to an urgent task and goes on before
        every other waiter of its priority.
        """
        channel = self._channels.setdefault(instance_id, _Channel())
        if channel.holder == task_id:
            raise RuntimeError(f"task {task_id} already holds the radio")
        if channel.holder is None and not channel.queue:
            self._grant(channel, task_id, task_type)
            return
        waiter = _Waiter(
            priority,
            -1 if resume else next(self._seq),
            task_id,
            task_type,
            asyncio.get_running_loop().create_future(),
        )
        channel.queue.append(waiter)
        if on_wait is not None and channel.holder is not None:
            on_wait({"task_id": channel.holder, "type": channel.holder_type})
        try:
            await waiter.future
        except asyncio.CancelledError:
            if waiter in channel.queue:
                channel.queue.remove(waiter)
            elif channel.holder == task_id:
                # Granted in the same turn as the cancellation: hand it on.
                self.release(instance_id, task_id)
            raise

    def release(self, instance_id: str, task_id: str) -> None:
        """Give the radio back (idempotent); the next waiter gets it."""
        channel = self._channels.get(instance_id)
        if channel is None:
            return
        if channel.holder != task_id:
            # Not the holder: it may still wait in the queue.
            for waiter in list(channel.queue):
                if waiter.task_id == task_id:
                    channel.queue.remove(waiter)
                    waiter.future.cancel()
            return
        channel.holder = channel.holder_type = channel.since = None
        while channel.queue:
            nxt = min(channel.queue, key=_order)
            channel.queue.remove(nxt)
            if nxt.future.done():
                continue
            self._grant(channel, nxt.task_id, nxt.task_type)
            nxt.future.set_result(None)
            return
        del self._channels[instance_id]

    def _grant(self, channel: _Channel, task_id: str, task_type: str) -> None:
        channel.holder = task_id
        channel.holder_type = task_type
        channel.since = self._now_ms()


def _order(waiter: _Waiter) -> tuple[int, int]:
    return (waiter.priority, waiter.seq)
