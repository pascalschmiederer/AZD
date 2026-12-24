"""Replay transport: feeds recorded MQTT messages and can never send anything.

Two file formats (docs/TESTDATENFORMAT.md):

* a test data set, i.e. an export ``azd.export`` v1 with the section ``messages``
  (plain JSON or gzip, docs/EXPORTFORMAT.md); relative times are moved to a fixed
  base (:data:`REPLAY_BASE_MS`) or to a chosen start, inside the payloads as well;
* the older JSON lines format (one MQTT message per line, docs/SAMMLER_VERTRAG.md).

The replay keeps its own clock (:class:`ReplayClock`): the core sees the time of the
message being delivered, never the wall clock, so the same file gives the same results
on every machine and in every runtime. Pace: as fast as possible, real time or
a factor, optionally one message at a time (``step``).
"""

from __future__ import annotations

import asyncio
import base64
import json
import zlib
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..ports import (
    InboundMessage,
    MessageHandler,
    SafetyError,
    TransportKind,
    TransportState,
)
from .replay_stored import StoredAggregate, StoredPoint, StoredSections, stored_sections

#: Where relative times of a test data set start: 2026-01-01T00:00:00Z. Fixed, so that a
#: replay gives the same timestamps everywhere; ``start`` moves it (e.g. to "now").
REPLAY_BASE_MS = 1_767_225_600_000
#: Largest test data set after decompression (the export bound, docs/EXPORTFORMAT.md).
MAX_DATASET_BYTES = 128 * 1024 * 1024
#: Latest replayable time (2200-01-01 UTC): later times would make a paced replay wait forever.
MAX_REPLAY_TIME_MS = 7_258_118_400_000
#: Messages delivered at full speed before the replay lets other tasks run.
_YIELD_EVERY = 200
#: Longest single sleep of a paced replay; the clock moves on between messages.
_SLICE_S = 0.5
_EXPORT_FORMAT = "azd.export"
_EXPORT_VERSION = 1
_EXPORT_MARK = '"azd.export"'


class ReplayFileError(ValueError):
    """A replay file cannot be read; the message names the line."""


@dataclass(frozen=True, slots=True)
class RecordedMessage:
    """One recorded MQTT message."""

    topic: str
    payload: bytes
    retained: bool
    received_at: int


@dataclass(frozen=True, slots=True)
class DatasetInfo:
    """What a replay file says about itself (``None`` fields for JSON lines)."""

    format: str
    #: ``dataset`` block of a generated test data set, else ``None``.
    dataset: dict[str, Any] | None
    time_mode: str | None
    #: Added to every time of the file (also inside payloads).
    offset_ms: int
    messages: int
    #: ``observations`` and ``statistics`` of an export of stored data (origin ``live``
    #: or ``database``), moved like the messages; ``None`` otherwise.
    stored: StoredSections | None = None


def load_jsonl(path: Path) -> list[RecordedMessage]:
    """Read a replay file: one JSON object per line.

    Line format: ``{"topic": str, "received_at": int, "retained": bool, "payload": obj}``.
    ``payload`` may be a JSON value (encoded as compact UTF-8) or
    ``{"base64": str}`` for raw bytes. Empty lines and lines starting with ``#``
    are skipped.
    """
    raw = _read_bounded(path)
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as err:
        raise ReplayFileError(f"{path}: not valid UTF-8 ({err.reason})") from err
    return _parse_jsonl(path, text)


def _read_bounded(path: Path) -> bytes:
    """The file's bytes; larger files than :data:`MAX_DATASET_BYTES` are refused."""
    try:
        with path.open("rb") as file:
            raw = file.read(MAX_DATASET_BYTES + 1)
    except OSError as err:
        raise ReplayFileError(f"{path}: cannot read ({err.strerror})") from err
    if len(raw) > MAX_DATASET_BYTES:
        raise ReplayFileError(f"{path}: larger than {MAX_DATASET_BYTES // 1048576} MiB")
    return raw


def _check_times(path: Path, messages: list[RecordedMessage]) -> None:
    """Refuse times a replay cannot use (before 1970 or after 2200 once moved)."""
    for message in messages:
        if not 0 <= message.received_at <= MAX_REPLAY_TIME_MS:
            raise ReplayFileError(
                f"{path}: time {message.received_at} of {message.topic} is outside "
                "1970..2200 (check --start and the file's times)"
            )


def _parse_jsonl(path: Path, text: str) -> list[RecordedMessage]:
    messages = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        try:
            item = json.loads(line)
            topic, received_at = item["topic"], item["received_at"]
            retained = item.get("retained", False)
            if not isinstance(topic, str) or isinstance(received_at, bool):
                raise TypeError("topic must be text")
            if not isinstance(received_at, int) or not isinstance(retained, bool):
                raise TypeError("received_at must be an integer, retained a boolean")
            payload = _encode_payload(item["payload"], 0, topic)
        except (ValueError, KeyError, TypeError, RecursionError) as err:
            raise ReplayFileError(f"{path}:{number}: invalid replay line ({err})") from err
        messages.append(RecordedMessage(topic, payload, retained, received_at))
    return messages


def load_replay(
    path: Path, *, start: int | None = None
) -> tuple[list[RecordedMessage], DatasetInfo]:
    """Read a test data set (``azd.export`` with ``messages``) or a JSON lines file.

    ``start``: UTC milliseconds at which the replayed data begin. Default: relative
    data sets begin at :data:`REPLAY_BASE_MS`, absolute ones and JSON lines files keep
    their times. The messages come back sorted by time (stable).
    """
    raw = _read_bounded(path)
    if raw[:2] == b"\x1f\x8b":
        raw = _gunzip(path, raw)
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as err:
        raise ReplayFileError(f"{path}: not valid UTF-8 ({err.reason})") from err
    document = _whole_json(text)
    if isinstance(document, dict) and "format" in document:
        messages, info = _from_export(path, document, start)
        _check_times(path, messages)
        return messages, info
    if document is None and _EXPORT_MARK in text[:4096] and "\n" in text.strip():
        # A test data set with a syntax error: report it as such, not as a bad JSON line.
        try:
            json.loads(text)
        except (ValueError, RecursionError) as err:
            raise ReplayFileError(f"{path}: damaged test data set ({err})") from err
    messages = _parse_jsonl(path, text)
    if not messages:
        raise ReplayFileError(f"{path}: contains no messages")
    offset = 0
    if start is not None and messages:
        offset = start - min(m.received_at for m in messages)
        messages = [_shift_message(m, offset) for m in messages]
    messages.sort(key=lambda m: m.received_at)
    _check_times(path, messages)
    return messages, DatasetInfo("jsonl", None, None, offset, len(messages))


def _gunzip(path: Path, raw: bytes) -> bytes:
    """Decompress with a size bound (a small file must not expand without limit)."""
    decompressor = zlib.decompressobj(wbits=16 + zlib.MAX_WBITS)
    try:
        data = decompressor.decompress(raw, MAX_DATASET_BYTES + 1)
    except zlib.error as err:
        raise ReplayFileError(f"{path}: damaged gzip file ({err})") from err
    if len(data) > MAX_DATASET_BYTES or decompressor.unconsumed_tail:
        raise ReplayFileError(f"{path}: larger than {MAX_DATASET_BYTES // 1048576} MiB unpacked")
    if not decompressor.eof:
        raise ReplayFileError(f"{path}: gzip file is cut off")
    if decompressor.unused_data:
        raise ReplayFileError(f"{path}: data after the end of the gzip stream")
    return data


def _whole_json(text: str) -> object:
    stripped = text.lstrip()
    if not stripped.startswith("{"):
        return None
    try:
        return json.loads(text)
    except ValueError, RecursionError:
        return None  # JSON lines (several objects) or damaged: read line by line


def _from_export(
    path: Path, document: dict[str, Any], start: int | None
) -> tuple[list[RecordedMessage], DatasetInfo]:
    if document.get("format") != _EXPORT_FORMAT or document.get("format_version") != (
        _EXPORT_VERSION
    ):
        raise ReplayFileError(
            f"{path}: unknown format {document.get('format')!r} "
            f"version {document.get('format_version')!r} (expected azd.export 1)"
        )
    time_info = document.get("time")
    section = document.get("messages")
    if (
        not isinstance(time_info, dict)
        or not isinstance(time_info.get("start"), int)
        or isinstance(time_info.get("start"), bool)
    ):
        raise ReplayFileError(f"{path}: section 'time' is missing or invalid")
    if not isinstance(section, dict) or not isinstance(section.get("items"), list):
        raise ReplayFileError(
            f"{path}: no section 'messages': export it with the data kind 'messages'"
        )
    mode = time_info.get("mode")
    if mode not in ("relative", "absolute"):
        raise ReplayFileError(f"{path}: time.mode must be relative or absolute")
    base_topic = section.get("base_topic")
    if not isinstance(base_topic, str) or not base_topic:
        raise ReplayFileError(f"{path}: messages.base_topic is missing")
    begin = REPLAY_BASE_MS if start is None and mode == "relative" else start
    offset = 0 if begin is None else begin - time_info["start"]
    messages = []
    for number, item in enumerate(section["items"]):
        try:
            if not isinstance(item, dict):
                raise TypeError("an item must be an object")
            topic, at, retained = item["topic"], item["at"], item.get("retained", False)
            if not isinstance(topic, str) or not topic.startswith(base_topic + "/"):
                raise TypeError("topic must be text below the base topic")
            if isinstance(at, bool) or not isinstance(at, int) or not isinstance(retained, bool):
                raise TypeError("at must be an integer, retained a boolean")
            payload = _encode_payload(item["payload"], offset, topic)
        except (ValueError, KeyError, TypeError, RecursionError) as err:
            raise ReplayFileError(f"{path}: messages.items[{number}]: invalid ({err})") from err
        messages.append(RecordedMessage(topic, payload, retained, at + offset))
    messages.sort(key=lambda m: m.received_at)
    dataset = document.get("dataset")
    stored = stored_sections(document, offset)
    if stored is not None:
        times = [v.at for v in (*stored.points[:1], *stored.points[-1:])]
        times += [v.at for v in (*stored.aggregates[:1], *stored.aggregates[-1:])]
        for at in times:
            if not 0 <= at <= MAX_REPLAY_TIME_MS:
                raise ReplayFileError(
                    f"{path}: time {at} of the stored data is outside 1970..2200 "
                    "(check --start and the file's times)"
                )
    info = DatasetInfo(
        _EXPORT_FORMAT,
        dict(dataset) if isinstance(dataset, dict) else None,
        mode,
        offset,
        len(messages),
        stored if stored is not None and not stored.empty else None,
    )
    return messages, info


def _encode_payload(value: object, offset: int, topic: str) -> bytes:
    """Wire bytes of a recorded payload.

    ``{"base64": …}`` stands for exact bytes (never changed), ``{"json": …}`` for a JSON
    value outside the positive lists of the export (test data sets with broken
    telemetry); its times are moved like those of any other payload.
    """
    if isinstance(value, dict) and set(value) == {"base64"}:
        return base64.b64decode(value["base64"], validate=True)
    if isinstance(value, dict) and set(value) == {"json"}:
        value = value["json"]
    if offset:
        value = shift_payload(topic, value, offset)
    return json.dumps(value, separators=(",", ":")).encode()


def _shift_message(message: RecordedMessage, offset: int) -> RecordedMessage:
    try:
        value = json.loads(message.payload)
    except ValueError, RecursionError, UnicodeDecodeError:
        payload = message.payload  # raw bytes: nothing to move
    else:
        payload = json.dumps(
            shift_payload(message.topic, value, offset), separators=(",", ":")
        ).encode()
    return RecordedMessage(message.topic, payload, message.retained, message.received_at + offset)


def _plus(value: object, offset: int) -> object:
    if isinstance(value, int) and not isinstance(value, bool):
        return value + offset
    return value


def shift_payload(topic: str, value: object, offset: int) -> object:
    """Move the times inside a payload by ``offset`` milliseconds.

    Collector batches (``sent_at``, ``t`` of every event), ``bridge/info``
    (``permit_join_end``) and device states (``last_seen`` in milliseconds); everything
    else carries no time. Values of the wrong type stay as they are, so a deliberately
    broken message stays broken.
    """
    if not isinstance(value, dict) or offset == 0:
        return value
    result = dict(value)
    if topic.endswith("/bridge/azd/events"):
        if "sent_at" in result:
            result["sent_at"] = _plus(result["sent_at"], offset)
        events = value.get("events")
        if isinstance(events, list):
            result["events"] = [
                {**e, "t": _plus(e["t"], offset)} if isinstance(e, dict) and "t" in e else e
                for e in events
            ]
    elif topic.endswith("/bridge/info"):
        if "permit_join_end" in result:
            result["permit_join_end"] = _plus(result["permit_join_end"], offset)
    elif "/bridge/" not in topic and "last_seen" in result:
        result["last_seen"] = _plus(result["last_seen"], offset)
    return result


def _matches(pattern: str, topic: str) -> bool:
    """MQTT topic filter match supporting ``+`` and a trailing ``#``."""
    p_parts, t_parts = pattern.split("/"), topic.split("/")
    for index, part in enumerate(p_parts):
        if part == "#":
            return True
        if index >= len(t_parts) or part not in ("+", t_parts[index]):
            return False
    return len(p_parts) == len(t_parts)


class ReplayClock:
    """Clock of a replay: the time of the replayed data, never the wall clock.

    It only moves forward. A replay at full speed sets it to each message's time; a
    paced replay also moves it between messages.
    """

    def __init__(self, now_ms: int = REPLAY_BASE_MS) -> None:
        self._now = now_ms

    def now_ms(self) -> int:
        """Current replay time (UTC ms)."""
        return self._now

    def monotonic_ms(self) -> float:
        """Replay time as a monotonic value."""
        return float(self._now)

    def advance_to(self, at: int) -> None:
        """Move to ``at``; an earlier time is ignored."""
        self._now = max(self._now, at)


#: Called before each message in single-step mode: ``(index, message)``; ``False`` stops.
type StepHandler = Callable[[int, RecordedMessage], Awaitable[bool]]


@dataclass(frozen=True, slots=True)
class StoredBatch:
    """Stored values of an export with the same time, delivered between the messages."""

    at: int
    points: tuple[StoredPoint, ...]
    aggregates: tuple[StoredAggregate, ...]


#: Stores one :class:`StoredBatch` (the replay runtime passes it to the core).
type StoredHandler = Callable[[StoredBatch], Awaitable[None]]


def stored_batches(sections: StoredSections | None) -> list[StoredBatch]:
    """Group the stored values of an export by time, oldest first."""
    if sections is None:
        return []
    points: dict[int, list[StoredPoint]] = {}
    aggregates: dict[int, list[StoredAggregate]] = {}
    for point in sections.points:
        points.setdefault(point.at, []).append(point)
    for aggregate in sections.aggregates:
        aggregates.setdefault(aggregate.at, []).append(aggregate)
    return [
        StoredBatch(at, tuple(points.get(at, ())), tuple(aggregates.get(at, ())))
        for at in sorted(points.keys() | aggregates.keys())
    ]


class ReplayTransport:
    """Delivers recorded messages in order; ``publish`` always raises.

    ``speed``: ``None`` delivers as fast as possible; a positive factor keeps the
    recorded spacing divided by it (``1.0`` = real time). ``step`` is awaited before
    each message (single step). ``clock`` follows the replayed time. ``stored`` are
    stored values of an export (:func:`stored_batches`): each batch goes to
    ``on_stored`` once the replay reaches its time, before a message of the same time.
    """

    kind = TransportKind.REPLAY

    def __init__(
        self,
        messages: list[RecordedMessage],
        *,
        clock: ReplayClock | None = None,
        speed: float | None = None,
        step: StepHandler | None = None,
        stored: list[StoredBatch] | None = None,
        on_stored: StoredHandler | None = None,
    ) -> None:
        if speed is not None and not speed > 0:
            raise ValueError("speed must be positive (or None for full speed)")
        self._messages = messages
        self._stored = stored or []
        self._on_stored = on_stored
        self._next_stored = 0
        self._previous: int | None = None
        self._subscriptions: list[tuple[str, MessageHandler]] = []
        self._clock = clock
        self._speed = speed
        self._step = step
        #: Handler calls made so far (one message can match several subscriptions).
        self.delivered = 0
        #: Messages taken from the file so far.
        self.position = 0
        #: Refused attempts to send (always refused; counted for tests and status).
        self.refused_publishes = 0
        #: Stored batches delivered so far.
        self.stored_delivered = 0
        self.finished = False

    @property
    def speed(self) -> float | None:
        """Factor of real time; ``None`` = as fast as possible."""
        return self._speed

    @property
    def total(self) -> int:
        """Number of messages in the file."""
        return len(self._messages)

    async def subscribe(self, topic: str, handler: MessageHandler) -> None:
        """Register a subscription."""
        self._subscriptions.append((topic, handler))

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Refuse: replay never sends commands to any network."""
        self.refused_publishes += 1
        raise SafetyError(f"replay transport refuses to send to {topic!r}")

    def state(self) -> TransportState:
        """A replay is always \"connected\" to its file."""
        return TransportState(connected=True)

    async def run(self) -> None:
        """Deliver every recorded message to the matching subscriptions."""
        for index, recorded in enumerate(self._messages):
            await self._deliver_stored(recorded.received_at)
            if self._speed is not None and self._previous is not None:
                await self._wait(self._previous, recorded.received_at)
            if self._step is not None and not await self._step(index, recorded):
                break
            if self._clock is not None:
                self._clock.advance_to(recorded.received_at)
            self._previous = recorded.received_at
            message = InboundMessage(
                recorded.topic, recorded.payload, recorded.retained, recorded.received_at
            )
            self.position = index + 1
            for pattern, handler in self._subscriptions:
                if _matches(pattern, recorded.topic):
                    await handler(message)
                    self.delivered += 1
            if self._speed is None and self.position % _YIELD_EVERY == 0:
                await asyncio.sleep(0)  # keep a server responsive during a long replay
        else:
            await self._deliver_stored(None)
        self.finished = True

    async def _deliver_stored(self, until: int | None) -> None:
        """Deliver the stored batches up to ``until`` (``None``: all that are left)."""
        while self._next_stored < len(self._stored):
            batch = self._stored[self._next_stored]
            if until is not None and batch.at > until:
                return
            if self._speed is not None and self._previous is not None:
                await self._wait(self._previous, batch.at)
            if self._clock is not None:
                self._clock.advance_to(batch.at)
            self._previous = batch.at if self._previous is None else max(self._previous, batch.at)
            self._next_stored += 1
            if self._on_stored is not None:
                await self._on_stored(batch)
            self.stored_delivered += 1
            if self._speed is None and self.stored_delivered % _YIELD_EVERY == 0:
                await asyncio.sleep(0)

    async def _wait(self, previous: int, target: int) -> None:
        """Sleep the recorded distance divided by the speed; move the clock meanwhile."""
        assert self._speed is not None
        distance = target - previous
        if distance <= 0:
            return
        loop = asyncio.get_running_loop()
        begin = loop.time()
        total_s = distance / 1000 / self._speed
        while True:
            elapsed = loop.time() - begin
            if elapsed >= total_s:
                return
            if self._clock is not None:
                self._clock.advance_to(previous + int(elapsed * self._speed * 1000))
            await asyncio.sleep(min(_SLICE_S, total_s - elapsed))
