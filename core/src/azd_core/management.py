"""Commands that send to Zigbee2MQTT and the shared request layer.

AZD is a diagnostic tool (REQUIREMENTS, Geräteverwaltung): no sensor values, no
control, no settings from exposes, no firmware updates. Renaming, removing,
reconfiguring and re-interviewing devices, bindings, reporting, groups and pairing are
left to Zigbee2MQTT (user decision of 2026-12-23). What remains: ask a
device on request ("Vom Gerät abrufen"), the Zigbee2MQTT log level and a
restart of Zigbee2MQTT. Every command here is an ``action`` with the ``write``
permission and an ``Impact`` from decision 3 of output/T006_VORSCHLAG.md; replay
runtimes and replay transports refuse all of them. The request layer and the
``/get`` correlation also serve the active tests, the network map, the infrastructure
checks and the collector installation.

Results of Zigbee2MQTT requests: ``confirmed`` after the answer of Zigbee2MQTT or
``rejected`` with the text of Zigbee2MQTT. Contract: docs/API.md, "Actions sent
to Zigbee2MQTT".
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from collections import OrderedDict
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from .api import (
    ApiEvent,
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    Impact,
    command,
)
from .bridge import MAX_TEXT, BridgeMirror, DirectRead
from .bridge_requests import (
    BridgeBusyError,
    BridgeClosedError,
    BridgeReply,
    BridgeRequester,
    decode_response,
)
from .model import ObservationKind
from .operations import (
    PRIORITY_URGENT,
    TYPE_NETWORK_MAP,
    TaskContext,
    TaskPlan,
    TaskRefused,
    TaskState,
    network_map_summary,
)
from .params import ieee_param, int_param, text_param
from .payload import json_object
from .ports import InboundMessage, SafetyError, TransportKind

if TYPE_CHECKING:
    from .runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Seconds AZD waits for the answer of Zigbee2MQTT per request path.
TIMEOUTS_S: Mapping[str, float] = {"options": 10, "restart": 10}
LOG_LEVELS = ("error", "warning", "info", "debug")

# -- "Vom Gerät abrufen" ---------------------------------------------

#: Attributes per ``/get`` message and pause between the messages.
READ_BLOCK = 8
READ_BLOCK_DELAY_S = 2.0
#: How long AZD waits for answers after the last block.
READ_ANSWER_WAIT_S = 10.0
#: Battery devices: bounds of the wait for the device to wake up; the default is the
#: wake-up test's ``wake_test_max_s``, the shared limit of waiting devices
#: ``max_wake_waiting`` and the reads at the same time ``max_active_reads`` (settings).
MIN_WAKE_WAIT_S = 60
#: A battery device woken up longer ago than this is pinged before all values are read.
WAKE_FRESH_MS = 3000.0
#: Codes that fit a sleeping device: AZD asks again when it wakes up.
ASLEEP_CODES = frozenset(
    {
        "timeout",
        "no_answer",
        "no_route",
        "mac_no_ack",
        "aps_no_ack",
        "transaction_expired",
        "delivery_failed",
    }
)
#: Options of a cluster read: once, without Zigbee2MQTT's repetitions and queue.
DIRECT_READ_OPTIONS = {"sendPolicy": "immediate", "disableRecovery": True, "timeout": 10_000}
MAX_WAKE_WAIT_S = 900
#: Task type of "Vom Gerät abrufen" in the operations framework.
TASK_DEVICE_READ = "device_read"
#: Longest wait for the radio behind other tasks before a read times out (s).
RADIO_WAIT_S = 1800.0
#: Collector round trip times this close to a read are taken as its radio time (ms).
RTT_MATCH_MS = 2000
#: Tolerated clock difference between collector and core when matching (ms).
RTT_SKEW_MS = 250
#: How long after its end a read still takes a late radio time from the collector (ms).
RTT_LATE_MS = 60_000
#: Last read results kept for ``device/read/result``.
MAX_READ_RESULTS = 2_000
#: Failed ``/get`` or ``/set`` as logged by Zigbee2MQTT on ``bridge/logging`` (level
#: ``error``, ``lib/extension/publish.ts``: ``Publish '<get|set>' '<key>' to '<name>'
#: failed: '<error>'``); only the reason is taken from the text, the text itself is never
#: stored, returned or logged. Zigbee2MQTT 2.x puts its log namespace in front
#: (``z2m: Publish 'get' ...``).
_PUBLISH_FAILED = re.compile(
    r"^(?:z2m(?::[\w.-]{1,32})?: )?Publish '(get|set)' '([^']{1,64})' to '(.{1,200})' "
    r"failed: '(.*)'$",
    re.S,
)
_STATUS = re.compile(r"\(0x([0-9a-fA-F]{2}): ?([A-Z_]{2,40})\)")
_REASONS = (
    ("no_route", re.compile(r"NWK_NO_ROUTE")),
    ("mac_no_ack", re.compile(r"MAC_NO_ACK")),
    ("aps_no_ack", re.compile(r"APS_NO_ACK")),
    ("transaction_expired", re.compile(r"MAC_TRANSACTION_EXPIRED")),
    ("channel_access_failure", re.compile(r"MAC_CHANNEL_ACCESS_FAILURE")),
    ("unsupported_attribute", re.compile(r"UNSUPPORTED_ATTRIBUTE")),
    ("delivery_failed", re.compile(r"delivery failed", re.I)),
    ("timeout", re.compile(r"timeout", re.I)),
)
READ_STATES_ACTIVE = ("waiting", "running")


def classify_failure(text: str) -> dict[str, Any]:
    """Reason code and Z-Stack status of a Zigbee2MQTT error text."""
    status = None
    if (match := _STATUS.search(text)) is not None:
        status = f"zstack:0x{match.group(1).lower()}"
    for code, pattern in _REASONS:
        if pattern.search(text):
            return {"code": code, "status": status}
    return {"code": "other", "status": status}


def parse_publish_failure(
    mirror: BridgeMirror, payload: bytes
) -> tuple[str, str, str | None, dict[str, Any]] | None:
    """``(get|set, key, device IEEE, reason)`` of a failed ``/get`` or ``/set`` on
    ``bridge/logging``.

    Only the reason is taken from the text; the text itself is never kept.
    """
    data = json_object(payload, 64 * 1024)
    if data is None or data.get("level") != "error":
        return None
    text = data.get("message")
    if not isinstance(text, str) or (match := _PUBLISH_FAILED.match(text)) is None:
        return None
    kind, key, name, error = match.groups()
    return kind, key, mirror.ieee_for_name(name), classify_failure(error)


@dataclass(slots=True)
class ReadJob:
    """One "Vom Gerät abrufen" of one device."""

    instance_id: str
    ieee: str
    battery: bool
    attributes: tuple[str, ...]
    requested_at: int
    state: str = "running"
    expires_at: int | None = None
    started_at: int | None = None
    finished_at: int | None = None
    response_ms: float | None = None
    first_sent: float | None = None
    sent: dict[str, float] = field(default_factory=dict)
    answered: dict[str, float] = field(default_factory=dict)
    failed: dict[str, dict[str, Any]] = field(default_factory=dict)
    reason: dict[str, Any] | None = None
    #: Cluster reads per attribute, for a device without anything readable over ``/get``.
    direct: Mapping[str, DirectRead] = field(default_factory=dict)
    #: Last ping ``{ok, ms, code}``; ``None``: not pinged.
    ping: dict[str, Any] | None = None
    #: Time spent waiting for the device to wake up.
    wake_ms: float = 0.0
    #: Task of the operations framework running this read.
    task_id: str | None = None
    #: Wall clock of the first ``/get`` and the radio time reported by the collector.
    first_sent_at: int | None = None
    radio_ms: float | None = None
    ctx: TaskContext | None = None
    woke: asyncio.Event = field(default_factory=asyncio.Event)
    complete: asyncio.Event = field(default_factory=asyncio.Event)

    def resolved(self) -> bool:
        return len(self.answered) + len(self.failed) >= len(self.attributes)

    def to_dict(self) -> dict[str, Any]:
        unanswered = [a for a in self.attributes if a not in self.answered and a not in self.failed]
        return {
            "instance_id": self.instance_id,
            "ieee": self.ieee,
            "state": self.state,
            "battery": self.battery,
            "requested_at": self.requested_at,
            "expires_at": self.expires_at,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "response_ms": round(self.response_ms) if self.response_ms is not None else None,
            "attributes": {
                "total": len(self.attributes),
                "sent": len(self.sent),
                "answered": len(self.answered),
                "failed": len(self.failed),
                "answered_names": [a for a in self.attributes if a in self.answered],
                "failed_names": [a for a in self.attributes if a in self.failed],
                "unanswered_names": unanswered,
            },
            "reason": self.reason,
            "ping": self.ping,
            "direct": bool(self.direct),
            "task_id": self.task_id,
        }

    def summary(self) -> dict[str, Any]:
        """Result of the task in the history: counts only, never values."""
        unanswered = len(self.attributes) - len(self.answered) - len(self.failed)
        return {
            "total": len(self.attributes),
            "answered": len(self.answered),
            "failed": len(self.failed),
            "unanswered": max(0, unanswered),
            "response_ms": round(self.response_ms) if self.response_ms is not None else None,
            "battery": self.battery,
            "read_state": self.state,
        }


class Management:
    """Write commands of all instances and their request layers."""

    def __init__(self, core: Core) -> None:
        self._core = core
        self._requesters: dict[str, BridgeRequester] = {}
        self._jobs: OrderedDict[tuple[str, str], ReadJob] = OrderedDict()
        #: Scale of all waiting times (tests make them short).
        self.time_scale = 1.0
        self.read_block_delay_s = READ_BLOCK_DELAY_S
        self.read_answer_wait_s = READ_ANSWER_WAIT_S

    # -- plumbing ---------------------------------------------------------------------

    def requester(self, instance_id: str) -> BridgeRequester:
        """Request layer of an instance (created on first use)."""
        mirror = self._core.bridge_mirror(instance_id)
        requester = self._requesters.get(instance_id)
        if requester is None or requester.base_topic != mirror.base_topic:
            if requester is not None:
                requester.close()
            requester = BridgeRequester(
                mirror.base_topic,
                lambda topic, payload: self._publish(instance_id, topic, payload),
                self._core.services.clock.monotonic_ms,
            )
            self._requesters[instance_id] = requester
        return requester

    def request_stats(self, instance_id: str) -> dict[str, int] | None:
        """Counters of the request layer of an instance, ``None`` before the first request."""
        requester = self._requesters.get(instance_id)
        return requester.stats.to_dict() if requester else None

    async def _publish(self, instance_id: str, topic: str, payload: bytes) -> None:
        transport = self._live_transport(instance_id)
        try:
            await transport.publish(topic, payload)
        except ApiUnavailableError, SafetyError, asyncio.CancelledError:
            raise
        except Exception as err:  # broker gone (ConnectionError, HA MQTT error, ...)
            _LOGGER.warning("instance %s: sending failed: %s", instance_id, type(err).__name__)
            raise ApiUnavailableError("sending over MQTT failed") from err

    def _live_transport(self, instance_id: str) -> Any:
        """The transport that may send, or ``unavailable`` (replay, no connection)."""
        if self._core.mode.value == "replay":
            raise ApiUnavailableError("replay: management actions are blocked")
        transport = self._core.transport_for(instance_id)
        if transport is None:
            raise ApiUnavailableError("the instance has no MQTT connection")
        if transport.kind is TransportKind.REPLAY:
            raise ApiUnavailableError("replay: management actions are blocked")
        if not transport.state().connected:
            raise ApiUnavailableError("the MQTT connection is down")
        return transport

    def forget(self, instance_id: str) -> None:
        """Instance removed: fail pending requests and stop its reads."""
        requester = self._requesters.pop(instance_id, None)
        if requester is not None:
            requester.close()
        for key, job in list(self._jobs.items()):
            if key[0] == instance_id and job.state in READ_STATES_ACTIVE:
                self._finish(job, "cancelled")

    def on_message(self, instance_id: str, mirror: BridgeMirror, message: InboundMessage) -> None:
        """Responses, read answers and read failures; called for every bridge message."""
        rest = mirror.subtopic(message.topic)
        if rest is None:
            return
        if rest.startswith("bridge/response/"):
            self._on_response(instance_id, rest[len("bridge/response/") :], message)
            return
        if not self._jobs:
            return
        if rest == "bridge/logging":
            self._on_logging(instance_id, mirror, message.payload)
            return
        if message.retained or rest.startswith("bridge/"):
            return
        ieee = mirror.ieee_for_name(rest)
        job = self._jobs.get((instance_id, ieee)) if ieee else None
        if job is None or job.state not in READ_STATES_ACTIVE:
            return
        if job.state == "waiting" or not job.sent:
            job.woke.set()
            return
        data = json_object(message.payload, 256 * 1024)
        if data is None:
            return
        self._on_answer(job, data)

    def _on_response(self, instance_id: str, path: str, message: InboundMessage) -> None:
        """A ``bridge/response/...``: ours, or a network map read along.

        The payload is decoded once and shared by the request layer, the map read along
        and the observed task. Decoding stays on the event loop: Python's JSON decoder
        holds the GIL, so a worker thread would stall the loop just as long.
        """
        requester = self._requesters.get(instance_id)
        if requester is None and path != "networkmap":
            return  # nothing asked and nothing to read along
        data = decode_response(path, message.payload)
        ours = requester.on_decoded(path, data) if requester is not None else False
        if ours or data is None or path != "networkmap" or message.retained:
            return
        size = len(message.payload)
        # Read the topology along; its tables are built off the event loop, rate-limited.
        self._core.network_map.on_z2m_map(instance_id, data, size)
        if self._core.operations.may_observe(instance_id):
            # A network map asked by the Zigbee2MQTT frontend: only seen.
            summary = network_map_summary(data, size)
            if summary is not None:
                self._core.operations.observe(instance_id, TYPE_NETWORK_MAP, "active", {}, summary)

    def _on_answer(self, job: ReadJob, data: Mapping[str, Any]) -> None:
        """Note the answered keys of a read job and wake it when resolved."""
        now = self._core.services.clock.monotonic_ms()
        # Only the keys are looked at; the values (sensor data) are dropped here.
        for key in data:
            sent = job.sent.get(key)
            if sent is None or key in job.answered or key in job.failed:
                continue
            job.answered[key] = now - sent
        if job.response_ms is None and job.answered and job.first_sent is not None:
            job.response_ms = now - job.first_sent
        _progress(job)
        if job.resolved():
            job.complete.set()

    def _on_logging(self, instance_id: str, mirror: BridgeMirror, payload: bytes) -> None:
        failure = parse_publish_failure(mirror, payload)
        if failure is None:
            return
        kind, attribute, ieee, reason = failure
        job = self._jobs.get((instance_id, ieee)) if ieee else None
        if job is None or job.state != "running":
            return
        if kind == "set":
            if attribute != "read" or not job.direct:
                return
            # The line does not name the cluster; Zigbee2MQTT asks one device in order.
            open_reads = (a for a in job.sent if a not in job.answered and a not in job.failed)
            attribute = next(open_reads, "")
        if attribute not in job.sent:
            return
        if attribute not in job.answered:
            job.failed[attribute] = reason
        _progress(job)
        if job.resolved():
            job.complete.set()

    async def close(self) -> None:
        """Core stopping: end pending requests (tasks are cancelled by the core)."""
        for requester in self._requesters.values():
            requester.close()

    def _push(self, job: ReadJob) -> None:
        self._core.push_update(
            ApiEvent(
                "device_read_changed",
                {"instance_id": job.instance_id, "ieee": job.ieee, "read": job.to_dict()},
            )
        )

    # -- parameters -------------------------------------------------------------------

    def _device(self, params: Mapping[str, Any]) -> tuple[str, str, BridgeMirror, dict[str, Any]]:
        instance_id = text_param(params, "instance_id")
        mirror = self._core.bridge_mirror(instance_id)
        ieee = ieee_param(params, "ieee")
        device = mirror.devices.get(ieee)
        if device is None:
            raise ApiNotFoundError(f"device {ieee} is not in the Zigbee2MQTT inventory")
        return instance_id, ieee, mirror, device

    def _ready(self, instance_id: str, mirror: BridgeMirror) -> BridgeRequester:
        self._live_transport(instance_id)
        if mirror.state == "offline":
            raise ApiUnavailableError("Zigbee2MQTT is offline")
        return self.requester(instance_id)

    # -- sending ----------------------------------------------------------------------

    async def _send(
        self,
        instance_id: str,
        mirror: BridgeMirror,
        path: str,
        payload: Mapping[str, Any],
        *,
        keep: tuple[str, ...] = (),
    ) -> dict[str, Any]:
        requester = self._ready(instance_id, mirror)
        timeout = TIMEOUTS_S[path] * self.time_scale
        _LOGGER.info("instance %s: sending bridge/request/%s", instance_id, path)
        try:
            reply = await requester.mutate(path, payload, timeout)
        except BridgeBusyError as err:
            raise ApiUnavailableError(
                "an earlier request of this kind is still running; try again"
            ) from err
        except BridgeClosedError as err:
            raise ApiUnavailableError("the instance was removed or AZD is stopping") from err
        except SafetyError as err:
            raise ApiUnavailableError(str(err)) from err
        return _outcome(reply, keep)

    # -- commands: Zigbee2MQTT --------------------------------------------------------

    async def set_log_level(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = text_param(params, "instance_id")
        mirror = self._core.bridge_mirror(instance_id)
        level = params.get("level")
        if level not in LOG_LEVELS:
            raise ApiInputError(f"level must be one of {', '.join(LOG_LEVELS)}")
        payload = {"options": {"advanced": {"log_level": level}}}
        result = await self._send(
            instance_id, mirror, "options", payload, keep=("restart_required",)
        )
        result["level"] = level
        return result

    async def restart(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = text_param(params, "instance_id")
        mirror = self._core.bridge_mirror(instance_id)
        return await self._send(instance_id, mirror, "restart", {})

    # -- commands: "Vom Gerät abrufen" ------------------------------------------------

    async def read_device(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id, ieee, mirror, device = self._device(params)
        _not_coordinator(device)
        running = self._jobs.get((instance_id, ieee))
        if running is not None and running.state in READ_STATES_ACTIVE:
            return running.to_dict()  # one read per device at a time
        self._ready(instance_id, mirror)
        battery = _battery(device)
        settings = self._core.config.operations
        # The wait for a battery device follows the wake-up test.
        wait_s = float(min(MAX_WAKE_WAIT_S, max(MIN_WAKE_WAIT_S, settings.wake_test_max_s)))
        if params.get("wait_s") is not None:
            wait_s = int_param(params, "wait_s", MIN_WAKE_WAIT_S, MAX_WAKE_WAIT_S)
        active = [j for j in self._jobs.values() if j.state in READ_STATES_ACTIVE]
        if len(active) >= settings.max_active_reads:
            raise ApiUnavailableError("too many device reads are running; try again later")
        now = self._core.services.clock.now_ms()
        direct = mirror.direct_reads_of(ieee)
        attributes = mirror.readable_of(ieee) or tuple(direct)
        job = ReadJob(instance_id, ieee, battery, attributes, now, direct=direct)
        self._remember(job)
        tests = self._core.active_tests
        if not attributes and tests.probe_for(instance_id, mirror, ieee) is None:
            job.reason = {"code": "not_readable", "status": None}
            self._finish(job, "not_readable")
            return job.to_dict()
        blocks = -(-len(job.attributes) // READ_BLOCK)
        budget = (wait_s if battery else 0) + RADIO_WAIT_S + self.read_answer_wait_s
        # The first try, and one that starts just before the wait ends.
        budget += 2 * (blocks * self.read_block_delay_s + tests.query_timeout_s(None) + 30)
        plan = TaskPlan(
            type=TASK_DEVICE_READ,
            instance_id=instance_id,
            impact="active",
            target={"ieee": ieee},
            run=lambda ctx: self._run_read(job, mirror, wait_s, ctx),
            key=f"{TASK_DEVICE_READ}:{instance_id}:{ieee}",
            max_duration_s=budget * self.time_scale,
            priority=PRIORITY_URGENT,
            min_interval_s=self._core.config.operations.device_read_min_interval_s,
        )
        try:
            task = self._core.operations.submit(plan)
        except TaskRefused as err:
            self._jobs.pop((instance_id, ieee), None)
            refusal = err.refusal
            if refusal.code == "too_soon":
                raise ApiUnavailableError(
                    "this device was read a moment ago; try again later (limit "
                    f"{plan.min_interval_s:g} s)"
                ) from err
            raise ApiUnavailableError(f"not started: {refusal.code}") from err
        except RuntimeError as err:  # the previous read of this device is still ending
            self._jobs.pop((instance_id, ieee), None)
            raise ApiUnavailableError("the previous read is still ending; try again") from err
        job.task_id = task.id
        return job.to_dict()

    def waiting_reads(self, instance_id: str | None = None) -> int:
        """Battery reads waiting for their device to wake up (shared wake limit)."""
        return sum(
            1
            for j in self._jobs.values()
            if j.state == "waiting" and instance_id in (None, j.instance_id)
        )

    async def read_result(self, params: Mapping[str, Any]) -> dict[str, Any] | None:
        instance_id = text_param(params, "instance_id")
        self._core.bridge_mirror(instance_id)
        ieee = ieee_param(params, "ieee")
        job = self._jobs.get((instance_id, ieee))
        return job.to_dict() if job else None

    async def cancel_read(self, params: Mapping[str, Any]) -> dict[str, Any] | None:
        instance_id = text_param(params, "instance_id")
        self._core.bridge_mirror(instance_id)
        ieee = ieee_param(params, "ieee")
        job = self._jobs.get((instance_id, ieee))
        if job is None:
            return None
        if job.state in READ_STATES_ACTIVE:
            self._finish(job, "cancelled")
            if job.task_id is not None:
                # Also while it waits for the radio: nothing is sent afterwards.
                self._core.operations.cancel(job.task_id)
        return job.to_dict()

    def _remember(self, job: ReadJob) -> None:
        key = (job.instance_id, job.ieee)
        self._jobs.pop(key, None)
        self._jobs[key] = job
        while len(self._jobs) > MAX_READ_RESULTS:
            oldest = next(iter(self._jobs))
            if self._jobs[oldest].state in READ_STATES_ACTIVE:
                break
            del self._jobs[oldest]

    def _finish(self, job: ReadJob, state: str) -> None:
        job.state = state
        job.finished_at = self._core.services.clock.now_ms()
        job.complete.set()
        job.woke.set()
        self._push(job)

    async def _run_read(
        self, job: ReadJob, mirror: BridgeMirror, wait_s: float, ctx: TaskContext
    ) -> None:
        """Ask at once; a sleeping battery device is asked again as soon as it wakes up.

        Many battery devices (e.g. thermostats) poll their parent every few seconds and
        answer right away. One that sleeps deeply cannot be woken over the radio.
        """
        job.ctx = ctx
        try:
            self._push(job)
            done = await self._attempt(job, mirror, ctx, ping=job.battery or not job.attributes)
            if not done:
                clock = self._core.services.clock
                deadline = clock.monotonic_ms() + wait_s * 1000 * self.time_scale
                job.expires_at = clock.now_ms() + int(wait_s * 1000)
                while not done:
                    if not await self._await_wake(job, deadline, ctx):
                        return
                    done = await self._attempt(job, mirror, ctx, ping=not job.attributes)
        except ApiUnavailableError, SafetyError:
            job.reason = {"code": "not_sent", "status": None}
            self._finish(job, "failed")
        except asyncio.CancelledError:
            if job.state in READ_STATES_ACTIVE:
                if ctx.cancel_reason() is None and not self._core.operations.stopping:
                    # Nobody cancelled: the task ran out of its time budget.
                    job.reason = {"code": "timeout", "status": None}
                    self._finish(job, "failed")
                else:
                    self._finish(job, "cancelled")
            raise
        except Exception:
            _LOGGER.exception("device read of %s failed", job.ieee)
            job.reason = {"code": "internal", "status": None}
            self._finish(job, "failed")
        finally:
            _task_outcome(job, ctx)
            job.ctx = None

    async def _await_wake(self, job: ReadJob, deadline: float, ctx: TaskContext) -> bool:
        """Wait for a battery device; holds no radio. ``False``: do not read."""
        if job.state not in READ_STATES_ACTIVE:
            return False  # cancelled meanwhile
        clock = self._core.services.clock
        limit = self._core.config.operations.max_wake_waiting
        # One limit for wake-up tests and waiting reads together.
        if self._core.active_tests.wake_slots_used() >= limit:
            job.reason = {"code": "wake_limit", "status": None}
            self._finish(job, "expired")
            return False
        job.state = "waiting"
        self._push(job)
        ctx.waiting("device_asleep", expires_at=job.expires_at)
        wake_start = clock.monotonic_ms()
        try:
            async with asyncio.timeout(max(0.0, deadline - wake_start) / 1000):
                await job.woke.wait()
        except TimeoutError:
            job.reason = {"code": "not_awake", "status": None}
            self._finish(job, "expired")
            return False
        finally:
            job.wake_ms += clock.monotonic_ms() - wake_start
            ctx.set_times(wake_ms=round(job.wake_ms))
        return job.state == "waiting"  # else cancelled meanwhile

    async def _attempt(
        self, job: ReadJob, mirror: BridgeMirror, ctx: TaskContext, *, ping: bool
    ) -> bool:
        """Ask once, holding the radio. ``False``: a battery device sleeps, ask again later."""
        clock = self._core.services.clock
        start = clock.monotonic_ms()
        async with ctx.radio():
            # Only now the requests go out: time in the radio queue is not counted
            # as response time of the device.
            if job.state not in READ_STATES_ACTIVE:
                return True  # cancelled while waiting for the radio: send nothing
            if job.battery and clock.monotonic_ms() - start > WAKE_FRESH_MS * self.time_scale:
                ping = True  # it may sleep again: one ping instead of all reads
            job.state = "running"
            job.reason = None
            job.started_at = job.started_at or clock.now_ms()
            job.woke.clear()
            self._push(job)
            ctx.progress(0, len(job.attributes))
            if ping and not await self._ping(job, mirror):
                return job.state not in READ_STATES_ACTIVE
            if job.state != "running":
                return True
            if not job.attributes:
                self._finish(job, "answered")
                return True
            await self._read_on_radio(job, mirror)
        return job.state not in READ_STATES_ACTIVE

    async def _ping(self, job: ReadJob, mirror: BridgeMirror) -> bool:
        """The fastest small query for this device; ``False``: no answer.

        Over the collector one read without repetitions; without it one readable property.
        """
        from .active_tests.probe import COLLECTOR_READ  # noqa: PLC0415 - import cycle

        tests = self._core.active_tests
        probe = tests.probe_for(job.instance_id, mirror, job.ieee)
        if probe is None or (job.direct and probe.query != COLLECTOR_READ):
            return True  # the reads themselves are the question
        answer = await tests.prober.query(
            mirror,
            job.instance_id,
            job.ieee,
            probe,
            tests.query_timeout_s(probe) * self.time_scale,
            read_timeout_ms=self._core.config.operations.test_answer_timeout_s * 1000,
        )
        result = answer.to_dict()
        job.ping = {key: result[key] for key in ("ok", "ms", "code")}
        if job.state != "running":
            return False
        if answer.ok:
            job.woke.clear()  # the answer itself is no wake-up
            if not job.attributes:
                job.response_ms, job.radio_ms = answer.response_ms, answer.radio_ms
            return True
        reason = dict(answer.error or {"code": "other", "status": None})
        if reason["code"] in ("channel_timeout", "channel_error") and job.attributes:
            return True  # says nothing about the device: read without the channel
        self._unanswered(job, "failed", reason)
        return False

    def _unanswered(self, job: ReadJob, state: str, reason: dict[str, Any]) -> None:
        """No answer: a battery device that may sleep stays active, anything else ends."""
        if job.battery and reason["code"] in ASLEEP_CODES:
            job.sent.clear()
            job.failed.clear()
            job.complete.clear()
            job.first_sent = job.first_sent_at = None
            return
        job.reason = reason
        self._finish(job, state)

    async def _read_on_radio(self, job: ReadJob, mirror: BridgeMirror) -> None:
        await self._send_reads(job, mirror)
        if job.state != "running":
            return
        try:
            async with asyncio.timeout(self.read_answer_wait_s * self.time_scale):
                await job.complete.wait()
        except TimeoutError:
            pass
        if job.state != "running":
            return
        if job.answered:
            self._finish(job, "answered")
        elif job.failed:
            self._unanswered(job, "failed", _main_reason(job.failed))
        else:
            self._unanswered(job, "no_answer", {"code": "no_answer", "status": None})

    def on_collector(self, observations: Any) -> None:
        """Radio round trip times of the collector for running or just finished reads."""
        if not self._jobs:
            return
        now = self._core.services.clock.now_ms()
        for observation in observations:
            if observation.kind is not ObservationKind.ROUND_TRIP_TIME:
                continue
            if observation.value is None:
                continue
            key = (observation.device.instance_id, observation.device.ieee)
            job = self._jobs.get(key)
            if job is None or job.first_sent_at is None or job.radio_ms is not None:
                continue
            end = job.finished_at if job.finished_at is not None else now
            if end < now - RTT_LATE_MS:
                continue
            # From the first request on (the collector clock may lag a little), so an
            # earlier request of someone else is not taken for ours.
            if not job.first_sent_at - RTT_SKEW_MS <= observation.at <= end + RTT_MATCH_MS:
                continue
            job.radio_ms = float(observation.value)
            times = _times(job)
            if job.ctx is not None:
                job.ctx.set_times(**times)
            elif job.task_id is not None:
                self._core.operations.patch_finished(job.task_id, times)

    async def _send_reads(self, job: ReadJob, mirror: BridgeMirror) -> None:
        names = list(job.attributes)
        for index in range(0, len(names), READ_BLOCK):
            if job.state != "running":
                return
            if index:
                await asyncio.sleep(self.read_block_delay_s * self.time_scale)
            name = mirror.name_of(job.ieee)
            if name is None:
                job.reason = {"code": "not_in_inventory", "status": None}
                self._finish(job, "failed")
                return
            if job.direct:
                await self._send_direct(job, mirror, name)
                return
            block = names[index : index + READ_BLOCK]
            now = self._core.services.clock.monotonic_ms()
            for attribute in block:
                job.sent[attribute] = now
            if job.first_sent is None:
                job.first_sent = now
                job.first_sent_at = self._core.services.clock.now_ms()
            payload = json.dumps(dict.fromkeys(block, ""), separators=(",", ":")).encode()
            await self._publish(job.instance_id, f"{mirror.base_topic}/{name}/get", payload)

    async def _send_direct(self, job: ReadJob, mirror: BridgeMirror, name: str) -> None:
        """Read each value from its cluster (Zigbee2MQTT's ``read``; it never writes)."""
        job.first_sent = self._core.services.clock.monotonic_ms()
        job.first_sent_at = self._core.services.clock.now_ms()
        job.sent.update(dict.fromkeys(job.attributes, job.first_sent))
        for read in job.direct.values():
            endpoint = "" if read.endpoint is None else f"/{read.endpoint}"
            body = {
                "read": {
                    "cluster": read.cluster,
                    "attributes": [read.attribute],
                    "options": DIRECT_READ_OPTIONS,
                }
            }
            payload = json.dumps(body, separators=(",", ":")).encode()
            await self._publish(
                job.instance_id, f"{mirror.base_topic}/{name}{endpoint}/set", payload
            )


def _progress(job: ReadJob) -> None:
    if job.ctx is not None:
        job.ctx.progress(len(job.answered) + len(job.failed), len(job.attributes))


def _times(job: ReadJob) -> dict[str, Any]:
    """Time shares of a read: device response seen by AZD, radio, the rest."""
    times: dict[str, Any] = {
        "response_ms": round(job.response_ms) if job.response_ms is not None else None,
        "radio_ms": round(job.radio_ms) if job.radio_ms is not None else None,
        "z2m_ms": None,
    }
    if job.radio_ms is None:
        times["radio_reason"] = "no_collector_data"
    elif job.response_ms is not None:
        # What AZD waited beyond the radio round trip went to MQTT and Zigbee2MQTT.
        times["z2m_ms"] = max(0, round(job.response_ms - job.radio_ms))
    return times


#: Final read states and their task outcome.
_OUTCOMES = {
    "answered": TaskState.SUCCEEDED,
    "failed": TaskState.FAILED,
    "no_answer": TaskState.FAILED,
    "expired": TaskState.TIMED_OUT,
    "cancelled": TaskState.CANCELLED,
}


def _task_outcome(job: ReadJob, ctx: TaskContext) -> None:
    ctx.set_times(**_times(job))
    outcome = _OUTCOMES.get(job.state)
    if outcome is None:
        return  # still active: the manager decides (cancelled, timed out)
    reason = job.reason
    if outcome is TaskState.CANCELLED:
        reason = {"code": "user", "status": None}
    ctx.finish(outcome, result=job.summary(), reason=reason)


def _main_reason(failed: Mapping[str, Mapping[str, Any]]) -> dict[str, Any]:
    counts: dict[str, int] = {}
    for reason in failed.values():
        counts[reason["code"]] = counts.get(reason["code"], 0) + 1
    code = max(counts, key=lambda c: counts[c])
    status = next((r["status"] for r in failed.values() if r["code"] == code and r["status"]), None)
    return {"code": code, "status": status}


def _outcome(reply: BridgeReply, keep: tuple[str, ...]) -> dict[str, Any]:
    data: dict[str, Any] = {}
    for key in keep:
        if key not in reply.data:
            continue
        value = reply.data[key]
        if isinstance(value, bool | int) or value is None:
            data[key] = value
        elif isinstance(value, str):
            data[key] = value[:MAX_TEXT]
    return {
        "status": "confirmed" if reply.ok else "rejected",
        "error": reply.error if not reply.ok else None,
        "data": data,
        "elapsed_ms": round(reply.elapsed_ms),
    }


def _battery(device: Mapping[str, Any]) -> bool:
    source = device.get("power_source")
    return isinstance(source, str) and source.lower() == "battery"


def _not_coordinator(device: Mapping[str, Any]) -> None:
    if device.get("type") == "Coordinator":
        raise ApiInputError("not possible for the coordinator")


#: Commands with their impact (decision 3 of output/T006_VORSCHLAG.md).
def register_management_commands(core: Core) -> Management:
    """Register "Vom Gerät abrufen", log level and restart of Zigbee2MQTT on ``core``."""
    m = Management(core)
    core.operations.register_type(TASK_DEVICE_READ, Impact.ACTIVE.value, "Vom Gerät abrufen.")

    act, none, gone = Impact.ACTIVE, Impact.NONE, Impact.DISRUPTIVE
    core.api.register_all(
        command(
            "device/read", "write", "Ask the device now (Vom Gerät abrufen).", m.read_device, act
        ),
        command("device/read/cancel", "write", "Stop a waiting or running read.", m.cancel_read),
        command("device/read/result", "read", "Last result of Vom Gerät abrufen.", m.read_result),
        command(
            "bridge/log_level", "write", "Set the Zigbee2MQTT log level.", m.set_log_level, none
        ),
        command("bridge/restart", "write", "Restart Zigbee2MQTT.", m.restart, gone),
    )
    return m
