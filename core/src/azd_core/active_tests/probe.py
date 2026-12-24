"""One small read query to a device and the wait for a device to wake up.

Query kind ``collector_read`` (the collector's read channel, used whenever the
collector reports the capability ``read_requests``): AZD publishes a request with a
unique id on ``<base>/bridge/azd/request``; the collector reads ``genBasic``/
``zclVersion`` of the device itself (the read of Zigbee2MQTT's availability ping, nothing
else is possible) and answers on ``<base>/bridge/azd/response`` with the same id: the
outcome of that very read call, its failure or ``timeout``. Device messages, the
availability ping, other requests of the collector and cached states of Zigbee2MQTT
never answer such a query, and a late answer can never land on the next one. The
collector's time of the read call is the radio time. No answer at all from the
collector within the time limit plus :data:`CHANNEL_MARGIN_S` is ``channel_timeout``
(no failure of the device).

The two kinds below are the fallback without such a collector (an old one or none);
results name their query kind, so the fallback stays visible.

Fallback A, query kind ``property``: Zigbee2MQTT's own ``<device>/get`` with
one readable property. It reads, it never writes. The answer is the next device message
that carries the property; a failure is the ``Publish 'get' ... failed`` line on
``bridge/logging`` (classified like "Vom Gerät abrufen"); no answer within the
time limit is the failure ``timeout``. Values of the answer are never looked at, only
its keys. When the collector reports a round trip time of the device inside the
query window, it is the radio time of the query.

Limits of this fallback, documented in docs/ARCHITEKTUR.md: a report the device sends by
itself during the query also carries the property and counts as answer; Zigbee2MQTT
with ``cache_state`` publishes all cached keys with every message.

Query kind ``basic_read`` for a device without a readable property (a plain repeater):
``<device>/set`` with exactly :data:`BASIC_READ_PAYLOAD`, the generic ``read`` converter
of zigbee-herdsman-converters, which every definition has (also generated ones). It reads
``genBasic``/``zclVersion`` like Zigbee2MQTT's own availability ping. Zigbee2MQTT
publishes no device message for it, so the answer is the collector's ``request_done`` of
this device inside the query window: its round trip time is answer and radio time, a
failed request gives its failure; a failure is also the ``Publish 'set' 'read' ...
failed`` line on ``bridge/logging``. Without an active collector this kind is not used.
Any other request to the device in the window (e.g. the availability ping) counts too.

The wake watch tells when a sleeping battery device sends something by itself (a
non-retained message on its topic). It serves the wake-up test; "Vom Gerät abrufen"
still has its own wake detection and shares only the limit of waiting devices.
"""

from __future__ import annotations

import asyncio
import json
import math
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from ..management import parse_publish_failure
from ..model import ObservationKind
from ..payload import json_object

if TYPE_CHECKING:
    from ..bridge import BridgeMirror
    from ..ports import InboundMessage

#: Largest device message looked at (bytes).
MAX_MESSAGE_BYTES = 256 * 1024
#: Tolerated clock difference between the Zigbee2MQTT host (times of the collector) and the
#: core (ms). A round trip of the collector belongs to a query only if the request began
#: after the query was sent: ``at - rtt_ms >= sent_at - CLOCK_SKEW_MS`` (``at`` is the end
#: of the request on the collector's clock). Two seconds cover hosts kept in step by NTP and
#: a Zigbee2MQTT add-on on the same machine (both usually well below 100 ms) with room to
#: spare; a request that began earlier, e.g. the availability ping or a late request of a
#: previous query, began seconds before the send and does not match.
CLOCK_SKEW_MS = 2_000
#: How long an answer waits for the radio time of the collector after the query: the
#: collector sends its batches every 5 s (z2m_extension ``BATCH_INTERVAL_MS``).
COLLECTOR_SETTLE_S = 7.0
#: Answers older than this get no radio time any more (ms).
LATE_RADIO_MS = 60_000
#: Without radio times for this long the collector counts as absent (ms).
COLLECTOR_ACTIVE_MS = 15 * 60_000
#: Properties asked first when a device has them: cheap and present on most routers.
#: Measured values (power, voltage ...) are left out: devices report them by themselves,
#: and such a report would count as answer (with ``cache_state`` it carries every key).
PREFERRED = ("state", "brightness", "color_temp")
#: Query kinds: the collector's read channel; as fallback one readable property over
#: ``/get``, or the basic read over ``/set``.
COLLECTOR_READ = "collector_read"
PROPERTY = "property"
BASIC_READ = "basic_read"
#: Topics of the collector's read channel, relative to the base topic.
REQUEST_TOPIC = "bridge/azd/request"
RESPONSE_TOPIC = "bridge/azd/response"
#: The only action of the read channel (genBasic/zclVersion).
READ_ACTION = "read_zcl_version"
RESPONSE_SCHEMA = "azd.collector.response"
RESPONSE_VERSION = 1
#: Largest answer of the collector looked at (bytes).
MAX_RESPONSE_BYTES = 4096
#: The collector answers ``timeout`` at its read limit plus 2 s; AZD waits this much
#: longer than the read limit before it gives up on the channel (s).
CHANNEL_MARGIN_S = 5.0
#: Capability of the collector that offers the read channel.
READ_CAPABILITY = "read_requests"
#: Failure codes of the read channel as test codes. A code of the device's read keeps its
#: meaning; ``channel_busy``, ``rejected`` and unknown codes say nothing about the
#: device (``channel_error``).
_CHANNEL_CODES = {
    "timeout": "timeout",
    "no_route": "no_route",
    "no_ack": "mac_no_ack",
    "expired": "transaction_expired",
    "busy": "busy",
    "other": "other",
    "unknown_device": "not_in_inventory",
    "no_endpoint": "not_readable",
    # The collector's read did not end in time inside herdsman: no statement about the device.
    "no_result": "channel_error",
}
#: Largest radio time taken from an answer (ms); anything above is not a time.
MAX_RADIO_MS = 600_000.0
#: The only message the basic read sends; it reads, it never writes.
BASIC_READ_PAYLOAD = {"read": {"cluster": "genBasic", "attributes": ["zclVersion"]}}
BASIC_READ_ATTRIBUTE = "zclVersion"
#: Collector outcomes of ``request_done`` (and the core's ``coordinator_timeout``) as
#: failure codes of the tests; others are ``other``. ``coordinator_timeout`` (the
#: coordinator never took the data request) and ``busy`` (the coordinator had no free
#: slot) keep their own codes: they are no failure of the device and are not rated.
_OUTCOME_CODES = {
    "timeout": "timeout",
    "no_route": "no_route",
    "no_ack": "mac_no_ack",
    "expired": "transaction_expired",
    "coordinator_timeout": "coordinator_timeout",
    "busy": "busy",
}
#: Failure codes of a query that say nothing about the device (coordinator side).
COORDINATOR_CODES = frozenset({"coordinator_timeout", "busy"})


def probe_attribute(readable: tuple[str, ...]) -> str | None:
    """The property a test asks for: a preferred one, else the first readable one."""
    for name in PREFERRED:
        if name in readable:
            return name
    return readable[0] if readable else None


@dataclass(frozen=True, slots=True)
class Probe:
    """What a test asks a device: its query kind and the value read."""

    query: str
    attribute: str

    def to_dict(self) -> dict[str, str]:
        return {"query": self.query, "attribute": self.attribute}


BASIC_PROBE = Probe(BASIC_READ, BASIC_READ_ATTRIBUTE)
COLLECTOR_PROBE = Probe(COLLECTOR_READ, BASIC_READ_ATTRIBUTE)


def choose_probe(readable: tuple[str, ...], collector: bool, channel: bool = False) -> Probe | None:
    """The collector's read channel; as fallback a readable property, without one the
    basic read, which needs the collector.

    ``None``: nothing readable and no active collector (code ``needs_collector``).
    """
    if channel:
        return COLLECTOR_PROBE
    attribute = probe_attribute(readable)
    if attribute is not None:
        return Probe(PROPERTY, attribute)
    return BASIC_PROBE if collector else None


@dataclass(slots=True)
class Answer:
    """Outcome of one query; ``ok`` with a time, or a classified failure."""

    ok: bool
    #: AZD publish to the answer seen by AZD (ms); ``None`` without answer.
    response_ms: float | None = None
    #: Radio round trip of the collector (ms); ``None`` without collector data.
    radio_ms: float | None = None
    #: ``{"code": ..., "status": "zstack:0xcd" | None}`` when not ok.
    error: dict[str, Any] | None = None
    #: Wall time the query was sent.
    at: int = 0
    #: Time from receiving the answer over MQTT to its handling in AZD (ms).
    azd_ms: float | None = None
    #: Query kind that produced this answer (``None`` when nothing was sent).
    query: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "ms": round(self.response_ms, 1) if self.response_ms is not None else None,
            "radio_ms": round(self.radio_ms, 1) if self.radio_ms is not None else None,
            "code": self.error["code"] if self.error else None,
            "status": self.error.get("status") if self.error else None,
            "at": self.at,
            "azd_ms": round(self.azd_ms, 1) if self.azd_ms is not None else None,
            "query": self.query,
        }


@dataclass(slots=True)
class _Pending:
    probe: Probe
    sent_mono: float
    sent_at: int
    future: asyncio.Future[Answer]
    radio_ms: float | None = None
    #: Id of the request on the collector's read channel.
    request_id: str | None = None


@dataclass(slots=True)
class _Wake:
    event: asyncio.Event = field(default_factory=asyncio.Event)
    #: Messages before this monotonic time do not count (the answer to our own query).
    quiet_until: float = 0.0
    at: int | None = None


class Prober:
    """Pending queries and wake watches of all instances."""

    def __init__(
        self,
        now_ms: Callable[[], int],
        monotonic_ms: Callable[[], float],
        publish: Callable[[str, str, bytes], Any],
    ) -> None:
        self._now_ms = now_ms
        self._monotonic_ms = monotonic_ms
        self._publish = publish
        self._pending: dict[tuple[str, str], _Pending] = {}
        #: Open requests of the read channel: request id -> (instance, IEEE).
        self._by_id: dict[str, tuple[str, str]] = {}
        self._wakes: dict[tuple[str, str], list[_Wake]] = {}
        #: Answered queries still waiting for the radio time of the collector.
        self._late: dict[tuple[str, str], list[Answer]] = {}
        #: Monotonic time of the last radio time per instance.
        self._radio_seen: dict[str, float] = {}

    @property
    def idle(self) -> bool:
        return not self._pending and not self._wakes

    def busy(self, instance_id: str, ieee: str) -> bool:
        return (instance_id, ieee) in self._pending

    async def query(
        self,
        mirror: BridgeMirror,
        instance_id: str,
        ieee: str,
        probe: Probe,
        timeout_s: float,
        *,
        drain_s: float = 0.0,
        read_timeout_ms: int = 10_000,
    ) -> Answer:
        """Send one query and wait for its answer, its failure or the time limit.

        ``drain_s``: after the time limit the query stays open this long, so that a late
        answer or the late failure of Zigbee2MQTT (an unreachable router is reported
        only after about 25 s) is never taken for the next query. A late failure gives
        its code; a late answer stays ``timeout``. The caller adds the collector's batch
        delay to ``timeout_s`` for the basic read.

        ``collector_read``: ``read_timeout_ms`` is the collector's limit of the read;
        ``timeout_s`` (the caller adds :data:`CHANNEL_MARGIN_S`) is how long AZD waits for
        the answer with the request's id. A late answer has no open id any more.
        """
        key = (instance_id, ieee)
        if key in self._pending:
            raise RuntimeError(f"a query to {ieee} is already open")
        name = mirror.name_of(ieee)
        at = self._now_ms()
        if name is None:
            return Answer(False, error={"code": "not_in_inventory", "status": None}, at=at)
        pending = _Pending(
            probe, self._monotonic_ms(), at, asyncio.get_running_loop().create_future()
        )
        self._pending[key] = pending
        if probe.query == COLLECTOR_READ:
            return await self._channel_query(
                mirror, instance_id, ieee, key, pending, timeout_s, read_timeout_ms
            )
        try:
            if probe.query == BASIC_READ:
                topic = f"{mirror.base_topic}/{name}/set"
                body: dict[str, Any] = BASIC_READ_PAYLOAD
            else:
                topic = f"{mirror.base_topic}/{name}/get"
                body = {probe.attribute: ""}
            payload = json.dumps(body, separators=(",", ":")).encode()
            await self._publish(instance_id, topic, payload)
            try:
                async with asyncio.timeout(timeout_s):
                    answer = await asyncio.shield(pending.future)
            except TimeoutError:
                answer = Answer(False, error={"code": "timeout", "status": None}, at=at)
                late = await _wait_for(pending.future, drain_s)
                if late is not None and not late.ok:
                    answer = late
            answer.radio_ms = pending.radio_ms
            if pending.radio_ms is not None:
                _no_faster_than_radio(answer)
            elif answer.ok:
                self._late.setdefault(key, []).append(answer)
            answer.query = probe.query
            return answer
        finally:
            self._pending.pop(key, None)
            if not pending.future.done():
                pending.future.cancel()

    async def _channel_query(
        self,
        mirror: BridgeMirror,
        instance_id: str,
        ieee: str,
        key: tuple[str, str],
        pending: _Pending,
        timeout_s: float,
        read_timeout_ms: int,
    ) -> Answer:
        """One read over the collector's channel, answered only by its own id."""
        request_id = uuid.uuid4().hex
        pending.request_id = request_id
        self._by_id[request_id] = key
        try:
            body = {
                "id": request_id,
                "action": READ_ACTION,
                "ieee": ieee,
                "timeout_ms": int(read_timeout_ms),
            }
            payload = json.dumps(body, separators=(",", ":")).encode()
            await self._publish(instance_id, f"{mirror.base_topic}/{REQUEST_TOPIC}", payload)
            try:
                async with asyncio.timeout(timeout_s):
                    answer = await asyncio.shield(pending.future)
            except TimeoutError:
                answer = Answer(
                    False, error={"code": "channel_timeout", "status": None}, at=pending.sent_at
                )
            _no_faster_than_radio(answer)
            answer.query = COLLECTOR_READ
            return answer
        finally:
            self._by_id.pop(request_id, None)
            self._pending.pop(key, None)
            if not pending.future.done():
                pending.future.cancel()

    def on_response(self, instance_id: str, message: InboundMessage) -> None:
        """An answer of the collector's read channel; only an open id of this instance
        for the same device counts, anything else is dropped."""
        if message.retained or not self._by_id:
            return
        data = json_object(message.payload, MAX_RESPONSE_BYTES)
        if (
            data is None
            or data.get("schema") != RESPONSE_SCHEMA
            or data.get("version") != RESPONSE_VERSION
        ):
            return
        request_id = data.get("id")
        key = self._by_id.get(request_id) if isinstance(request_id, str) else None
        if key is None or key[0] != instance_id or data.get("ieee") != key[1]:
            return
        pending = self._pending.get(key)
        if pending is None or pending.request_id != request_id or pending.future.done():
            return
        ok = data.get("ok")
        if ok is True:
            radio = _radio_ms(data.get("ms"))
            azd_ms = None
            if message.received_at > 0:
                azd_ms = float(max(0, self._now_ms() - message.received_at))
            pending.future.set_result(
                Answer(
                    True,
                    response_ms=self._monotonic_ms() - pending.sent_mono,
                    radio_ms=radio,
                    at=pending.sent_at,
                    azd_ms=azd_ms,
                )
            )
        elif ok is False:
            raw = data.get("code")
            code = _CHANNEL_CODES.get(raw, "channel_error") if isinstance(raw, str) else None
            pending.future.set_result(
                Answer(
                    False,
                    error={"code": code or "channel_error", "status": None},
                    at=pending.sent_at,
                )
            )

    def on_message(self, instance_id: str, mirror: BridgeMirror, message: InboundMessage) -> None:
        """Answers, failures and wake-ups; called for every bridge message."""
        if self.idle:
            return
        rest = mirror.subtopic(message.topic)
        if rest is None:
            return
        if rest == "bridge/logging":
            self._on_logging(instance_id, mirror, message.payload)
            return
        if message.retained or rest.startswith("bridge/"):
            return
        ieee = mirror.ieee_for_name(rest)
        if ieee is None:
            return
        key = (instance_id, ieee)
        now = self._monotonic_ms()
        pending = self._pending.get(key)
        if (
            pending is not None
            and pending.probe.query == PROPERTY
            and not pending.future.done()
            and pending.probe.attribute in (json_object(message.payload, MAX_MESSAGE_BYTES) or {})
        ):
            azd_ms = None
            if message.received_at > 0:
                azd_ms = float(max(0, self._now_ms() - message.received_at))
            pending.future.set_result(
                Answer(
                    True,
                    response_ms=now - pending.sent_mono,
                    at=pending.sent_at,
                    azd_ms=azd_ms,
                )
            )
            return
        for wake in self._wakes.get(key, ()):
            if now >= wake.quiet_until and not wake.event.is_set():
                wake.at = self._now_ms()
                wake.event.set()

    def _on_logging(self, instance_id: str, mirror: BridgeMirror, payload: bytes) -> None:
        if not self._pending:
            return
        failure = parse_publish_failure(mirror, payload)
        if failure is None:
            return
        kind, key, ieee, reason = failure
        pending = self._pending.get((instance_id, ieee)) if ieee else None
        if pending is None or pending.future.done() or pending.probe.query == COLLECTOR_READ:
            return
        expected = ("set", "read") if pending.probe.query == BASIC_READ else ("get", None)
        if kind != expected[0] or key != (expected[1] or pending.probe.attribute):
            return
        pending.future.set_result(Answer(False, error=reason, at=pending.sent_at))

    def on_collector(self, observations: Any) -> None:
        """Radio round trip times of the collector for open and answered queries.

        Zigbee2MQTT publishes the whole cached state with every message of a device, so
        a message right after the query may carry the asked property without being the
        answer (a device that just woke up sends several). The radio time of the
        collector belongs to the real read; the answer can never be faster than it.
        """
        for observation in observations:
            if observation.kind is ObservationKind.REQUEST_OUTCOME:
                self._on_outcome(observation)
                continue
            if observation.kind is not ObservationKind.ROUND_TRIP_TIME or observation.value is None:
                continue
            instance_id = observation.device.instance_id
            self._radio_seen[instance_id] = self._monotonic_ms()
            key = (instance_id, observation.device.ieee)
            radio = float(observation.value)
            pending = self._pending.get(key)
            if pending is not None and pending.probe.query == COLLECTOR_READ:
                continue  # its radio time comes with the channel's answer
            if (
                pending is not None
                and pending.radio_ms is None
                and _began_after(observation.at, radio, pending.sent_at)
            ):
                pending.radio_ms = radio
                if pending.probe.query == BASIC_READ and not pending.future.done():
                    # The round trip of the read is the answer: no device message follows.
                    pending.future.set_result(
                        Answer(True, response_ms=radio, radio_ms=radio, at=pending.sent_at)
                    )
                continue
            late = self._late.get(key)
            if not late:
                continue
            for answer in late:
                if (
                    _began_after(observation.at, radio, answer.at)
                    and observation.at <= answer.at + LATE_RADIO_MS
                ):
                    answer.radio_ms = radio
                    _no_faster_than_radio(answer)
                    late.remove(answer)
                    break
            if not late:
                del self._late[key]

    def _on_outcome(self, observation: Any) -> None:
        """A failed request of the collector ends an open basic read with its code.

        A failure carries no round trip, so its begin is unknown: it counts only if it ended
        after the query was sent on the core's clock, without tolerance. A failure that is
        missed this way still arrives as the failure line of Zigbee2MQTT or as ``timeout``.
        """
        outcome = observation.value
        if not isinstance(outcome, str) or outcome == "ok":
            return
        pending = self._pending.get((observation.device.instance_id, observation.device.ieee))
        if (
            pending is None
            or pending.probe.query != BASIC_READ
            or pending.future.done()
            or observation.at < pending.sent_at
        ):
            return
        code = _OUTCOME_CODES.get(outcome, "other")
        pending.future.set_result(
            Answer(False, error={"code": code, "status": None}, at=pending.sent_at)
        )

    def collector_active(self, instance_id: str) -> bool:
        """Radio times of the collector arrived recently for this instance."""
        seen = self._radio_seen.get(instance_id)
        return seen is not None and self._monotonic_ms() - seen <= COLLECTOR_ACTIVE_MS

    async def settle(self, instance_id: str, time_scale: float = 1.0) -> None:
        """Wait for the radio times of answered queries (one collector batch), then forget.

        Without an active collector there is nothing to wait for.
        """
        keys = [k for k in self._late if k[0] == instance_id]
        if keys and self.collector_active(instance_id):
            step = 0.1 * time_scale
            for _ in range(int(COLLECTOR_SETTLE_S / 0.1)):
                if not any(self._late.get(k) for k in keys):
                    break
                await asyncio.sleep(step)
        for key in keys:
            self._late.pop(key, None)

    # -- wake watch ------------------------------------------------------------------------

    async def wait_wake(
        self, instance_id: str, ieee: str, timeout_s: float, *, quiet_ms: float = 0.0
    ) -> int | None:
        """Wait until the device sends something by itself; its wall time or ``None``.

        ``quiet_ms``: messages in this time from now are ignored (the answer to the
        query just made must not trigger the next one).
        """
        key = (instance_id, ieee)
        wake = _Wake(quiet_until=self._monotonic_ms() + quiet_ms)
        self._wakes.setdefault(key, []).append(wake)
        try:
            async with asyncio.timeout(timeout_s):
                await wake.event.wait()
            return wake.at
        except TimeoutError:
            return None
        finally:
            waiters = self._wakes.get(key)
            if waiters is not None:
                if wake in waiters:
                    waiters.remove(wake)
                if not waiters:
                    del self._wakes[key]


async def _wait_for(future: asyncio.Future[Answer], timeout_s: float) -> Answer | None:
    if timeout_s <= 0:
        return None
    try:
        async with asyncio.timeout(timeout_s):
            return await asyncio.shield(future)
    except TimeoutError:
        return None


def _radio_ms(value: Any) -> float | None:
    """The collector's time of the read: a number within 0..MAX_RADIO_MS, else ``None``."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    try:
        number = float(value)
    except OverflowError:  # an integer beyond the float range
        return None
    if not math.isfinite(number) or not 0 <= number <= MAX_RADIO_MS:
        return None
    return number


def _began_after(end_at: int, rtt_ms: float, sent_at: int) -> bool:
    """A request ending at ``end_at`` after ``rtt_ms`` began after the send (with skew)."""
    return end_at - rtt_ms >= sent_at - CLOCK_SKEW_MS


def _no_faster_than_radio(answer: Answer) -> None:
    """The answer over MQTT includes the radio round trip: never below it."""
    if answer.radio_ms is not None and answer.response_ms is not None:
        answer.response_ms = max(answer.response_ms, answer.radio_ms)
