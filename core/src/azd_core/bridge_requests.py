"""Requests to the Zigbee2MQTT bridge with transactions.

Every request carries its own ``transaction``; Zigbee2MQTT echoes it in
``<base>/bridge/response/<path>``. A response is accepted only for a pending request
with the same transaction and path; foreign and late responses are dropped and
counted. Identical read requests running at the same time share one request.
Write requests run one after the other per path (or per explicit lock key), each
with its own transaction and answer. Without an answer the caller gets
:class:`BridgeTimeoutError`.

Nothing here decides *whether* something may be sent: permissions and the replay
lock are checked by the commands (``management.py``) before a request is made.
"""

from __future__ import annotations

import asyncio
import json
import secrets
from collections import OrderedDict
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any

#: Longest error text of Zigbee2MQTT handed on (characters).
MAX_ERROR_TEXT = 500
#: Expired transactions remembered to tell late answers from foreign ones.
MAX_EXPIRED = 256
#: Lock table size before idle locks are dropped.
MAX_LOCKS = 1024
#: Largest response payload looked at.
MAX_RESPONSE_PAYLOAD = 256 * 1024
#: Larger limits per path: a raw network map of ~90 devices is ~280 KiB.
MAX_RESPONSE_PAYLOAD_BY_PATH: dict[str, int] = {"networkmap": 16 * 1024 * 1024}

type Publish = Callable[[str, bytes], Awaitable[None]]


#: Longest wait for an earlier write request with the same lock key (seconds).
MAX_LOCK_WAIT_S = 30.0


def decode_response(path: str, payload: bytes) -> Mapping[str, Any] | None:
    """Decoded ``bridge/response/<path>`` object; ``None`` if too large or no JSON object.

    Pure, so the caller can decode once and share the result.
    """
    if len(payload) > MAX_RESPONSE_PAYLOAD_BY_PATH.get(path, MAX_RESPONSE_PAYLOAD):
        return None
    try:
        data = json.loads(payload)
    except ValueError, RecursionError:
        return None
    return data if isinstance(data, Mapping) else None


class BridgeTimeoutError(TimeoutError):
    """Zigbee2MQTT did not answer in time (own error type)."""


class BridgeBusyError(RuntimeError):
    """An earlier request with the same lock key is still running; nothing was sent."""


class BridgeClosedError(RuntimeError):
    """The request layer was closed (instance removed or core stopping)."""


@dataclass(frozen=True, slots=True)
class BridgeReply:
    """Answer of Zigbee2MQTT to one request."""

    ok: bool
    data: Mapping[str, Any]
    error: str | None
    transaction: str
    elapsed_ms: float


@dataclass(slots=True)
class RequestStats:
    """Counters for the self-diagnosis."""

    sent: int = 0
    answered: int = 0
    coalesced: int = 0
    timeouts: int = 0
    foreign: int = 0
    late: int = 0
    invalid: int = 0

    def to_dict(self) -> dict[str, int]:
        """Serialize to plain data."""
        return {
            "sent": self.sent,
            "answered": self.answered,
            "coalesced": self.coalesced,
            "timeouts": self.timeouts,
            "foreign": self.foreign,
            "late": self.late,
            "invalid": self.invalid,
        }


@dataclass(slots=True)
class _Pending:
    path: str
    future: asyncio.Future[BridgeReply]
    started: float


class BridgeRequester:
    """Request layer of one Zigbee2MQTT instance."""

    def __init__(
        self, base_topic: str, publish: Publish, monotonic_ms: Callable[[], float]
    ) -> None:
        self.base_topic = base_topic
        self._publish = publish
        self._monotonic_ms = monotonic_ms
        self._pending: dict[str, _Pending] = {}
        self._expired: OrderedDict[str, None] = OrderedDict()
        self._reads: dict[str, asyncio.Task[BridgeReply]] = {}
        self._locks: dict[str, asyncio.Lock] = {}
        self._counter = 0
        self.stats = RequestStats()

    # -- requests ---------------------------------------------------------------------

    async def read(self, path: str, payload: Mapping[str, Any], timeout_s: float) -> BridgeReply:
        """Send a read request; identical requests in flight share one answer."""
        key = path + " " + json.dumps(payload, sort_keys=True, separators=(",", ":"))
        running = self._reads.get(key)
        if running is not None:
            self.stats.coalesced += 1
        else:
            # The request runs as its own task: a caller that gives up does not cancel
            # it for the others waiting on the same answer.
            running = asyncio.get_running_loop().create_task(self._send(path, payload, timeout_s))
            self._reads[key] = running
            running.add_done_callback(lambda done: self._forget_read(key, done))
        return await asyncio.shield(running)

    def _forget_read(self, key: str, done: asyncio.Task[BridgeReply]) -> None:
        if self._reads.get(key) is done:
            del self._reads[key]
        if not done.cancelled():
            done.exception()  # retrieved: no "never retrieved" warning

    async def mutate(
        self,
        path: str,
        payload: Mapping[str, Any],
        timeout_s: float,
        *,
        lock_key: str | None = None,
    ) -> BridgeReply:
        """Send a write request; requests with the same lock key run one after another."""
        key = lock_key or path
        lock = self._locks.get(key)
        if lock is None:
            if len(self._locks) >= MAX_LOCKS:
                # Keep the table small: idle locks are created again when needed.
                for name in [k for k, v in self._locks.items() if not v.locked()]:
                    del self._locks[name]
            lock = self._locks[key] = asyncio.Lock()
        try:
            # The wait for an earlier request is limited, so that waiting and answer
            # together stay within what the caller (UI) waits for.
            async with asyncio.timeout(min(timeout_s, MAX_LOCK_WAIT_S)):
                await lock.acquire()
        except TimeoutError as err:
            raise BridgeBusyError(f"an earlier request for {key} is still running") from err
        try:
            return await self._send(path, payload, timeout_s)
        finally:
            lock.release()

    async def _send(self, path: str, payload: Mapping[str, Any], timeout_s: float) -> BridgeReply:
        self._counter += 1
        transaction = f"azd-{secrets.token_hex(4)}-{self._counter}"
        loop = asyncio.get_running_loop()
        pending = _Pending(path, loop.create_future(), self._monotonic_ms())
        self._pending[transaction] = pending
        body = {**payload, "transaction": transaction}
        answered = False
        try:
            await self._publish(
                f"{self.base_topic}/bridge/request/{path}",
                json.dumps(body, separators=(",", ":")).encode(),
            )
            self.stats.sent += 1
            async with asyncio.timeout(timeout_s):
                reply = await pending.future
            answered = True
            return reply
        except TimeoutError as err:
            future = pending.future
            if future.done() and not future.cancelled() and future.exception() is None:
                answered = True  # the answer came in the same loop turn as the deadline
                return future.result()
            self.stats.timeouts += 1
            raise BridgeTimeoutError(f"no answer to {path} within {timeout_s:g} s") from err
        finally:
            self._pending.pop(transaction, None)
            if not pending.future.done():
                pending.future.cancel()
            if not answered:
                self._remember_expired(transaction)

    def _remember_expired(self, transaction: str) -> None:
        self._expired[transaction] = None
        while len(self._expired) > MAX_EXPIRED:
            self._expired.popitem(last=False)

    # -- responses --------------------------------------------------------------------

    def on_response(self, path: str, payload: bytes) -> bool:
        """Take ``bridge/response/<path>``; return whether it answered a pending request."""
        return self.on_decoded(path, decode_response(path, payload))

    def on_decoded(self, path: str, data: Mapping[str, Any] | None) -> bool:
        """Like :meth:`on_response` with the payload already decoded by :func:`decode_response`.

        Lets the caller decode an answer once and share it with other readers.
        """
        if data is None:
            self.stats.invalid += 1
            return False
        transaction = data.get("transaction")
        if not isinstance(transaction, str):
            # Answers to requests of others (frontend of Z2M, other tools): not ours.
            self.stats.foreign += 1
            return False
        pending = self._pending.get(transaction)
        if pending is None or pending.path != path or pending.future.done():
            if transaction in self._expired:
                self.stats.late += 1
            else:
                self.stats.foreign += 1
            return False
        status = data.get("status")
        error = data.get("error")
        body = data.get("data")
        reply = BridgeReply(
            ok=status == "ok",
            data=body if isinstance(body, Mapping) else {},
            error=error[:MAX_ERROR_TEXT] if isinstance(error, str) and status != "ok" else None,
            transaction=transaction,
            elapsed_ms=max(0.0, self._monotonic_ms() - pending.started),
        )
        if not reply.ok and reply.error is None:
            reply = BridgeReply(False, reply.data, "", transaction, reply.elapsed_ms)
        self.stats.answered += 1
        pending.future.set_result(reply)
        return True

    def close(self) -> None:
        """Fail every pending request (instance removed or core stopping)."""
        for pending in self._pending.values():
            if not pending.future.done():
                pending.future.set_exception(BridgeClosedError("request layer closed"))
        self._pending.clear()
        for task in list(self._reads.values()):
            task.cancel()
