"""SQLite history storage: buffered writes in one worker thread, never in the event loop.

Data flow: ``append_*`` only checks and fills bounded in-memory buffers (event loop,
O(1) per item). :meth:`SqliteStorage.run` flushes them every ``flush_interval_s``
seconds or when the buffer is half full, and runs retention in small steps. Every
database access goes through :meth:`SqliteStorage._call` into a single worker thread
that owns the connection. See docs/DATENMODELL.md, "Persistenter Speicher".

Writing and retention steps hold ``_lock``; :meth:`pause` sets the pause flag first and
then takes the lock, so after it returns nothing changes the file until :meth:`resume`.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import math
import sqlite3
from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from enum import StrEnum
from os import PathLike
from pathlib import Path
from typing import Any

from ..config import StorageSettings
from ..model import (
    Certainty,
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
    EpochMs,
    EventPage,
    EventQuery,
    EventType,
    Observation,
    ObservationValue,
    Resolution,
    StatsQuery,
    StatsResult,
)
from ..ports import Clock, EventHandler
from ..zerostack.history import ZsBucket, ZsQuery, ZsRows
from .aggregate import HOUR_MS, check_query
from .database import Database
from .schema import StorageError
from .ways_db import WayRows

_LOGGER = logging.getLogger(__name__)

DAY_MS = 24 * HOUR_MS
#: Events are rare; their buffer is fixed and separate from the observation buffer.
EVENT_BUFFER_LIMIT = 10_000
#: Closed ZeroStack buckets waiting to be written (one per device and 5 minutes).
ZS_BUFFER_LIMIT = 20_000
#: Buckets (per instance and 5 minutes) remembered as lost until the loss is written.
ZS_LOST_LIMIT = 10_000
#: Upper bound for one size-triggered flush.
MAX_FLUSH_SIZE = 5_000
#: Seconds between two retention runs.
MAINTENANCE_INTERVAL_S = 60.0
#: Longest retention run (checked before each step, so one step may exceed it); an
#: interrupted run continues after ``MAINTENANCE_RESUME_S``.
MAINTENANCE_BUDGET_S = 10.0
#: Pause before an interrupted retention run continues (writes may run in between).
MAINTENANCE_RESUME_S = 1.0
#: Log message (and throttling key) of a failed background step.
_MAINTENANCE_FAILED = "storage background step failed"
#: Rows per retention transaction; small enough that flushes run in between.
#: Load test at the size limit: 20 000 instead of 5 000 writes 16 % fewer bytes
#: and halves the retention time (longest step about 0.5 s on NVMe).
DELETE_CHUNK = 20_000
#: Devices per step when deleting expired rollups.
DEVICES_PER_STEP = 50
#: Free pages returned to the file system per retention run (4 KiB pages: 40 MB).
VACUUM_PAGES = 10_000
#: Free pages up to this share of the size limit stay in the file for the next writes
#: (1/64: 16 MiB at 1 GiB). Returning them every minute moved pages around and, at the
#: size limit of the load test, cost 16 % of the bytes written; the file may exceed the
#: limit by this reserve.
VACUUM_RESERVE_DIVISOR = 64
#: Waiting time after a failed write: doubles from the first to the last value.
BACKOFF_MIN_S = 1.0
BACKOFF_MAX_S = 60.0
#: Latest storable time stamp (9999-12-31T23:59:59.999Z).
MAX_AT = 253_402_300_799_999
_INT64 = 2**63
#: Errors caused by the data of one entry rather than by the database or the disk.
_DATA_ERRORS = (
    sqlite3.DataError,
    sqlite3.IntegrityError,
    sqlite3.InterfaceError,
    OverflowError,
    ValueError,
    TypeError,
)

type _Item = tuple[str, Any]


class StorageState(StrEnum):
    """Lifecycle of the storage."""

    NEW = "new"
    OPEN = "open"
    FAILED = "failed"
    CLOSED = "closed"


class _InterruptedError(Exception):
    """A retention run stops early (pause, close or time budget)."""


@dataclass(slots=True)
class _Drops:
    """Data of one instance dropped since the last flush (becomes a data gap event)."""

    observations: int = 0
    events: int = 0
    not_storable: int = 0
    first: EpochMs | None = None
    last: EpochMs | None = None

    def add(self, at: EpochMs, *, event: bool, invalid: bool = False) -> None:
        if event:
            self.events += 1
        else:
            self.observations += 1
        if invalid:
            self.not_storable += 1
        self.first = at if self.first is None else min(self.first, at)
        self.last = at if self.last is None else max(self.last, at)


def _is_gap(row: ZsBucket) -> bool:
    """A row that only records lost ZeroStack buckets (written by the storage itself)."""
    return row.instance_level and bool(row.values.get("dropped"))


def _storable_value(value: ObservationValue) -> bool:
    if isinstance(value, float):
        return math.isfinite(value)
    if isinstance(value, int):
        return -_INT64 <= value < _INT64
    return True


def _storable_at(at: EpochMs) -> bool:
    return 0 <= at <= MAX_AT


def observation_problem(obs: Observation) -> str | None:
    """Why ``obs`` cannot be stored, or ``None``."""
    if not _storable_at(obs.at):
        return "time stamp out of range"
    if not _storable_value(obs.value):
        return "value is not a finite 64-bit number"
    return None


def event_problem(event: DiagnosticEvent) -> str | None:
    """Why ``event`` cannot be stored, or ``None``."""
    if not _storable_at(event.at):
        return "time stamp out of range"
    try:
        json.dumps(dict(event.details), allow_nan=False)
    except TypeError, ValueError:
        return "details are not plain JSON"
    return None


def stored_schema_version(path: str | PathLike[str]) -> int | None:
    """Schema version of an existing database file, read without changing it.

    ``None`` when the file does not exist or cannot be read as a database (opening
    handles that case). Blocking: call it from a thread or before the event loop runs.
    """
    file = Path(path)
    if not file.is_file():
        return None
    try:
        db = sqlite3.connect(file.absolute().as_uri() + "?mode=ro", uri=True, timeout=5.0)
        try:
            return int(db.execute("PRAGMA user_version").fetchone()[0])
        finally:
            db.close()
    except sqlite3.Error:
        return None


class SqliteStorage:
    """Persistent implementation of the ``Storage`` port."""

    def __init__(
        self,
        path: str | PathLike[str],
        clock: Clock,
        settings: StorageSettings | None = None,
    ) -> None:
        self.path = Path(path)
        self._clock = clock
        self._settings = settings or StorageSettings()
        self._db = Database(self.path)
        self._executor: ThreadPoolExecutor | None = None
        self._lock: asyncio.Lock | None = None
        self.state = StorageState.NEW
        self._paused = False
        #: An :meth:`open` is running; it cleans up itself if closed meanwhile.
        self._opening = False
        #: Set while no :meth:`open` runs; :meth:`close` waits for it.
        self._open_done: asyncio.Event | None = None
        #: Worker threads told to stop; :meth:`close` waits until they have ended, so
        #: no thread of the storage outlives it.
        self._retired: list[ThreadPoolExecutor] = []
        self._observations: list[Observation] = []
        self._events: list[DiagnosticEvent] = []
        self._devices: dict[DeviceKey, DeviceSnapshot] = {}
        self._zs: list[ZsBucket] = []
        self.dropped_zerostack = 0
        #: Lost ZeroStack rows per ``(instance_id, bucket)``, written as ``dropped`` of
        #: the instance so that the history shows the gap.
        self._zs_lost: dict[tuple[str, int], int] = {}
        self._drops: dict[str, _Drops] = {}
        self._gap_ids: set[str] = set()
        self._to_publish: list[DiagnosticEvent] = []
        self._wake: asyncio.Event | None = None
        self.dropped_observations = 0
        self.dropped_events = 0
        self.not_storable = 0
        self.write_errors = 0
        self.maintenance_errors = 0
        self.last_error: str | None = None
        self._logged_errors: set[str] = set()
        self._backoff_s = 0.0
        self._retry_at: float | None = None
        self._last_write_loop: float | None = None
        self.set_aside: str | None = None
        self.set_aside_reason: str | None = None
        self.migrated_to: list[int] = []
        self._info: dict[str, Any] = {}
        self._last_flush_at: EpochMs | None = None
        self._last_rollup_at: EpochMs | None = None
        self._last_maintenance_at: EpochMs | None = None

    # -- lifecycle ----------------------------------------------------------------------

    def configure(self, settings: StorageSettings) -> None:
        """Apply new retention and buffer settings (takes effect at the next step)."""
        self._settings = settings

    async def open(self) -> list[DeviceSnapshot]:
        """Open the file in the worker thread and return the stored device identities.

        Raises :class:`StorageError` when the file cannot be used, for example when it
        was written by a newer AZD; the file is then left unchanged.
        """
        if self.state is StorageState.OPEN or self._opening:
            return []
        if self._executor is None:
            self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="azd-storage")
        executor = self._executor  # close() may run meanwhile; it leaves cleanup to us
        self._lock = asyncio.Lock()
        self._opening = True
        self._open_done = asyncio.Event()
        try:
            report = await self._call(self._db.open, self._clock.now_ms())
            devices = await self._call(self._db.load_devices)
            self._info = await self._call(self._db.info)
            if self.state is StorageState.CLOSED:
                raise StorageError("storage was closed while it was being opened")
        except asyncio.CancelledError:
            # The open job has finished (see _call); close it right after, in order.
            self._release(executor, close_db=True)
            self.state = StorageState.CLOSED
            raise
        except BaseException as err:
            closed = self.state is StorageState.CLOSED
            self._release(executor, close_db=closed)
            if not closed:
                self.state = StorageState.FAILED
                self.last_error = str(err)
            raise
        finally:
            self._opening = False
            self._open_done.set()
        self.set_aside = report.set_aside
        self.set_aside_reason = report.set_aside_reason
        self.migrated_to = report.migrated_to
        self.state = StorageState.OPEN
        return devices

    def set_protected(
        self, ranges: Sequence[tuple[int, int, frozenset[tuple[str, str]] | None]]
    ) -> None:
        """Spare raw observations of a full recording from retention and size limit."""
        self._db.protected = tuple(ranges)

    async def count_protected(self) -> int:
        """Raw observations kept by a full recording, counted in the database."""
        return await self._call(self._db.count_protected)

    def _release(self, executor: ThreadPoolExecutor, *, close_db: bool) -> None:
        """End the worker of a failed or abandoned open (closing the file first)."""
        if close_db:
            executor.submit(self._db.close)
        executor.shutdown(wait=False)
        self._retired.append(executor)
        if self._executor is executor:
            self._executor = None

    async def close(self) -> None:
        """Write the buffer (one last attempt), checkpoint and close.

        During a running :meth:`open` this marks the storage closed and waits until the
        open has closed the file itself, once its job in the worker thread has finished.
        Returns when the worker thread has ended.
        """
        if self._opening and self._open_done is not None:
            self.state = StorageState.CLOSED
            await self._open_done.wait()
            await self._join_workers()
            return
        if self.state is StorageState.OPEN:
            self._paused = False
            try:
                async with self._locked():
                    await self._write_buffer()
                    await self._write_open_rollups()
                    await self._call(self._db.close)
            finally:
                self.state = StorageState.CLOSED
                lost = len(self._observations) + len(self._events) + len(self._zs)
                if lost:
                    _LOGGER.error("%d buffered entries could not be written before closing", lost)
                    self.dropped_observations += len(self._observations)
                    self.dropped_events += len(self._events)
                    self.dropped_zerostack += sum(not _is_gap(row) for row in self._zs)
                    self._observations, self._events, self._zs = [], [], []
        if self._executor is not None:
            self._executor.shutdown(wait=False)
            self._retired.append(self._executor)
            self._executor = None
        if self.state is StorageState.NEW:
            self.state = StorageState.CLOSED
        await self._join_workers()

    async def _join_workers(self) -> None:
        """Wait, without blocking the loop, until the stopped worker threads have ended."""
        while self._retired:
            await asyncio.to_thread(self._retired.pop().shutdown, wait=True)

    async def pause(self) -> None:
        """Stop changing the file (for a backup); data keeps being buffered.

        Sets the pause flag first, waits for a running write or retention step, writes
        the buffer once more and checkpoints the WAL into the main file.

        The pause flag stays set even when this call fails or is cancelled (nothing is
        written then, the data stays buffered). Callers must therefore call
        :meth:`resume` in a ``finally`` block::

            try:
                await storage.pause()
                ...  # copy the file
            finally:
                await storage.resume()
        """
        if self.state is not StorageState.OPEN or self._paused:
            return
        self._paused = True
        async with self._locked():
            await self._write_buffer()
            await self._write_open_rollups()
            await self._call(self._db.checkpoint)

    async def resume(self) -> None:
        """Continue writing after :meth:`pause`."""
        self._paused = False
        if self._wake is not None:
            self._wake.set()

    @property
    def paused(self) -> bool:
        """Whether writing is paused."""
        return self._paused

    async def run(self, publish: EventHandler) -> None:
        """Background loop: flush by interval or size, retention every minute."""
        self._wake = asyncio.Event()
        if len(self._observations) >= self._flush_size:
            self._wake.set()
        loop = asyncio.get_running_loop()
        next_maintenance = loop.time() + MAINTENANCE_INTERVAL_S
        while True:
            timeout = float(self._settings.flush_interval_s)
            # Retention every minute, also with longer write intervals.
            timeout = min(timeout, max(0.05, next_maintenance - loop.time()))
            if self._retry_at is not None:  # retry right when the backoff ends
                timeout = min(timeout, max(0.05, self._retry_at - loop.time()))
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(self._wake.wait(), timeout)
            self._wake.clear()
            try:
                await self.flush()
                if loop.time() >= next_maintenance:
                    finished = await self.maintain()
                    pause = MAINTENANCE_INTERVAL_S if finished else MAINTENANCE_RESUME_S
                    next_maintenance = loop.time() + pause
                    self._log_recovered(_MAINTENANCE_FAILED)
            except Exception as err:
                self.maintenance_errors += 1
                self._log_error(_MAINTENANCE_FAILED, err)
            published, self._to_publish = self._to_publish, []
            for event in published:
                publish(event)

    async def _job[T](self, fn: Callable[..., T], *args: Any) -> tuple[asyncio.Future[T], bool]:
        """Run ``fn`` in the worker thread and wait until it has finished, even when the
        caller is cancelled meanwhile.

        Returns the finished future and whether a cancellation arrived while waiting;
        the caller decides what the outcome means and then passes the cancellation on.
        (Unlike ``asyncio.shield`` this logs no "exception in shielded future".)
        """
        if self._executor is None:
            raise StorageError("storage is not open")
        future = asyncio.get_running_loop().run_in_executor(self._executor, fn, *args)
        cancelled = False
        while not future.done():
            try:
                await asyncio.wait([future])
            except asyncio.CancelledError:
                cancelled = True
        return future, cancelled

    async def _call[T](self, fn: Callable[..., T], *args: Any) -> T:
        """Run ``fn`` in the worker thread and return its result.

        A cancelled caller waits until the job has finished before the cancellation
        continues, so a lock held around the call really covers the database work.
        """
        future, cancelled = await self._job(fn, *args)
        if cancelled:
            if not future.cancelled():
                future.exception()  # outcome is dropped with the cancellation
            raise asyncio.CancelledError
        return future.result()

    def _locked(self) -> asyncio.Lock:
        if self._lock is None:
            self._lock = asyncio.Lock()
        return self._lock

    def _log_error(self, message: str, err: BaseException) -> None:
        """Full traceback once per kind of error, afterwards only counted (status).

        :meth:`_log_recovered` re-arms the log once the failing step succeeds again,
        so a later, new outage is logged in full again.
        """
        self.last_error = f"{type(err).__name__}: {err}"
        kind = f"{message}:{type(err).__name__}"
        if kind in self._logged_errors:
            _LOGGER.debug("%s again: %s", message, err)
            return
        self._logged_errors.add(kind)
        _LOGGER.error("%s: %s (repeats are counted, not logged)", message, err, exc_info=err)

    def _log_recovered(self, message: str) -> None:
        """Forget the logged errors of ``message`` after the step succeeded again."""
        prefix = f"{message}:"
        if any(kind.startswith(prefix) for kind in self._logged_errors):
            self._logged_errors = {k for k in self._logged_errors if not k.startswith(prefix)}
            _LOGGER.info("%s: working again", message.removesuffix(" failed"))

    # -- writing ------------------------------------------------------------------------

    @property
    def _flush_size(self) -> int:
        return min(MAX_FLUSH_SIZE, self._settings.buffer_limit // 2)

    def _drop(self, instance_id: str, at: EpochMs, *, event: bool, invalid: bool) -> None:
        if event:
            self.dropped_events += 1
        else:
            self.dropped_observations += 1
        if invalid:
            self.not_storable += 1
        when = at if _storable_at(at) else self._clock.now_ms()
        self._drops.setdefault(instance_id, _Drops()).add(when, event=event, invalid=invalid)

    async def append_observations(self, observations: Sequence[Observation]) -> None:
        """Buffer storable observations; others and those beyond the limit are counted."""
        limit = 0 if self.state is StorageState.CLOSED else self._settings.buffer_limit
        buffer = self._observations
        for obs in observations:
            invalid = observation_problem(obs) is not None
            if invalid or len(buffer) >= limit:
                self._drop(obs.device.instance_id, obs.at, event=False, invalid=invalid)
            else:
                buffer.append(obs)
        if len(buffer) >= self._flush_size and self._wake is not None and not self._in_backoff():
            self._wake.set()

    async def append_events(self, events: Sequence[DiagnosticEvent]) -> None:
        """Buffer storable events; others and those beyond the limit are counted."""
        limit = 0 if self.state is StorageState.CLOSED else EVENT_BUFFER_LIMIT
        for event in events:
            invalid = event_problem(event) is not None
            if invalid or len(self._events) >= limit:
                self._drop(event.instance_id, event.at, event=True, invalid=invalid)
            else:
                self._events.append(event)

    def append_zerostack(self, rows: Sequence[ZsBucket]) -> None:
        """Buffer closed ZeroStack buckets; beyond the limit they are lost (counted, and
        written as a gap of the instance)."""
        room = 0 if self.state is StorageState.CLOSED else ZS_BUFFER_LIMIT - len(self._zs)
        room = max(0, room)
        self._zs.extend(rows[:room])
        self._lose_zs(rows[room:])

    def _lose_zs(self, rows: Sequence[ZsBucket]) -> None:
        """Count buckets that will not be written and remember them as a gap.

        A lost gap row itself is remembered again, not counted twice.
        """
        for row in rows:
            key = (row.instance_id, row.bucket)
            gap = row.values["dropped"] if _is_gap(row) else 0
            if not gap:
                self.dropped_zerostack += 1
                gap = 1
            if key in self._zs_lost or len(self._zs_lost) < ZS_LOST_LIMIT:
                self._zs_lost[key] = self._zs_lost.get(key, 0) + gap

    def _take_zs(self) -> list[ZsBucket]:
        """The buffered buckets and the remembered gaps, for one write."""
        gaps = [
            ZsBucket(instance_id, None, bucket, {"dropped": n}, instance_level=True)
            for (instance_id, bucket), n in self._zs_lost.items()
        ]
        self._zs_lost = {}
        rows, self._zs = self._zs, []
        return rows + gaps

    def _requeue_zs(self, rows: list[ZsBucket]) -> None:
        pending = rows + self._zs
        self._zs = pending[:ZS_BUFFER_LIMIT]
        self._lose_zs(pending[ZS_BUFFER_LIMIT:])

    def take_buffered_zerostack(self) -> list[ZsBucket]:
        """Hand over the buffered ZeroStack buckets (fallback after a failed open)."""
        rows, self._zs = self._zs, []
        return rows

    async def save_devices(self, devices: Sequence[DeviceSnapshot]) -> None:
        """Buffer the current state of devices; only the newest state per device is kept."""
        for snapshot in devices:
            self._devices[snapshot.key] = snapshot

    def _gap_events(self) -> list[DiagnosticEvent]:
        """Turn dropped data into ``data_gap`` events, one per instance."""
        events = []
        for instance_id, drops in self._drops.items():
            event = DiagnosticEvent(
                instance_id=instance_id,
                type=EventType.DATA_GAP,
                at=drops.first if drops.first is not None else self._clock.now_ms(),
                certainty=Certainty.OBSERVED,
                summary=(
                    f"{drops.observations} observation(s) and {drops.events} event(s) were "
                    "dropped by the storage (buffer full or value not storable); history "
                    "is incomplete."
                ),
                details={
                    "source": "storage_buffer",
                    "dropped_observations": drops.observations,
                    "dropped_events": drops.events,
                    "not_storable": drops.not_storable,
                    "from": drops.first,
                    "to": drops.last,
                },
            )
            events.append(event)
            self._gap_ids.add(event.id)
        self._drops.clear()
        return events

    def _in_backoff(self) -> bool:
        return self._retry_at is not None and asyncio.get_running_loop().time() < self._retry_at

    async def flush(self) -> None:
        """Write everything buffered (no-op while paused, closed or waiting after errors)."""
        if self.state is not StorageState.OPEN or self._paused or self._in_backoff():
            return
        async with self._locked():
            if not self._paused and self.state is StorageState.OPEN:
                await self._write_buffer()

    async def write_open_intervals(self) -> None:
        """Write the buffer and every open 5-minute and hourly interval now.

        For a component that stops using the storage while it stays open (unloading a
        config entry in HA); a no-op while paused or not open.
        """
        if self.state is not StorageState.OPEN or self._paused:
            return
        async with self._locked():
            if not self._paused and self.state is StorageState.OPEN:
                await self._write_buffer()
                await self._write_open_rollups()

    async def count_instance(self, instance_id: str) -> dict[str, int]:
        """Rows :meth:`delete_instance` would delete (devices, events, raw values roughly)."""
        self._require_open()
        async with self._locked():
            return await self._call(self._db.count_instance, instance_id)

    async def instance_ids(self) -> set[str]:
        """Instances with stored devices or events."""
        self._require_open()
        async with self._locked():
            return await self._call(self._db.instance_ids)

    async def delete_instance(self, instance_id: str) -> dict[str, int]:
        """Delete every stored row of an instance in one transaction (on request only).

        The instance must no longer deliver data. Refused while paused for a backup.
        Under the write lock: the rows go first; only after the commit is what is still
        buffered for the instance dropped (a failed deletion keeps it), then the WAL is
        copied into the main file, so the deletion does not stay in a large WAL. Returns
        the deleted rows per table.
        """
        self._require_open()
        if self._paused:
            raise StorageError("the history is paused for a backup")
        async with self._locked():
            if self._paused:
                raise StorageError("the history is paused for a backup")
            self._require_open()
            deleted = await self._call(self._db.delete_instance, instance_id)
            self._observations = [
                o for o in self._observations if o.device.instance_id != instance_id
            ]
            self._events = [e for e in self._events if e.instance_id != instance_id]
            self._devices = {k: v for k, v in self._devices.items() if k.instance_id != instance_id}
            self._zs = [row for row in self._zs if row.instance_id != instance_id]
            self._zs_lost = {k: n for k, n in self._zs_lost.items() if k[0] != instance_id}
            self._drops.pop(instance_id, None)
            if not self._paused:
                try:
                    await self._call(self._db.checkpoint)
                except Exception as err:  # the deletion is committed; the WAL waits
                    _LOGGER.warning("WAL checkpoint after deleting an instance failed: %s", err)
            with contextlib.suppress(Exception):
                self._info = await self._call(self._db.info)
        return deleted

    @property
    def _write_failed(self) -> str:
        return f"writing to {self.path} failed"

    async def _write_buffer(self) -> None:
        """Write the whole buffer; the caller holds the lock.

        A cancellation (for example of :meth:`pause` or of the background task) puts
        everything not yet written back into the buffer and is passed on; the next
        flush or :meth:`close` writes it.
        """
        gaps = self._gap_events()
        observations, self._observations = self._observations, []
        events, self._events = self._events + gaps, []
        devices, self._devices = list(self._devices.values()), {}
        zs = self._take_zs()
        if not (observations or events or devices or zs or self._rollups_due()):
            return
        loop = asyncio.get_running_loop()
        self._last_write_loop = loop.time()
        try:
            info = await self._write_isolating(devices, events, observations, zs)
        except Exception as err:
            self.write_errors += 1
            self._backoff_s = min(BACKOFF_MAX_S, max(BACKOFF_MIN_S, self._backoff_s * 2))
            self._retry_at = loop.time() + self._backoff_s
            self._log_error(self._write_failed, err)
            return
        self._backoff_s, self._retry_at = 0.0, None
        self._log_recovered(self._write_failed)
        if info:
            self._info = info
        now = self._clock.now_ms()
        self._last_flush_at = now
        if observations:
            self._last_rollup_at = now
        written_gaps = [e for e in events if e.id in self._gap_ids]
        self._gap_ids.difference_update(e.id for e in written_gaps)
        self._to_publish.extend(written_gaps)

    def _rollups_due(self) -> bool:
        """Whether an open interval is due to be written (figures of the last write)."""
        due = (self._info.get("open_rollups") or {}).get("next_close_at")
        return due is not None and self._clock.now_ms() >= due

    async def _write_open_rollups(self) -> None:
        """Write the open intervals (closing, backup); the caller holds the lock.

        A failure is logged only: the raw observations are written, and the next start
        rebuilds the intervals from them (``Database._recover_open_rollups``).
        """
        try:
            info = await self._call(self._db.write_open_rollups)
        except Exception as err:
            self.write_errors += 1
            self._log_error("writing the open 5-minute and hourly values failed", err)
            return
        if info:
            self._info = info

    async def _write_isolating(
        self,
        devices: list[DeviceSnapshot],
        events: list[DiagnosticEvent],
        observations: list[Observation],
        zerostack: list[ZsBucket],
    ) -> dict[str, Any]:
        """Write a batch in one transaction; a batch failing because of its data is split
        until the culprit is isolated and dropped (counted, reported as data gap).

        ZeroStack buckets add to stored rows, so a part is never written twice: after a
        cancellation a part goes back only if its job did not finish.

        Other errors (disk, I/O) and cancellation put everything not yet written back
        into the buffer and are raised.
        """
        items: list[_Item] = [("d", d) for d in devices]
        items += [("e", e) for e in events] + [("o", o) for o in observations]
        items += [("z", z) for z in zerostack]
        pending = [items]  # a stack: the next part to write is at the end
        info: dict[str, Any] = {}
        while pending:
            part = pending.pop()
            obs, evs, devs, zs = self._unpack(part)
            now = self._clock.now_ms()
            future, cancelled = await self._job(self._db.write, obs, evs, devs, now, zs)
            if cancelled:
                written = not future.cancelled() and future.exception() is None
                rest = pending if written else [*pending, part]
                self._requeue([item for chunk in reversed(rest) for item in chunk])
                raise asyncio.CancelledError
            try:
                info = future.result() or info
            except _DATA_ERRORS as err:
                if len(part) > 1:
                    middle = len(part) // 2
                    pending += [part[middle:], part[:middle]]
                    continue
                self._log_error("an entry could not be stored and was dropped", err)
                self._reject(part[0])
            except BaseException:
                self._requeue([item for chunk in [part, *reversed(pending)] for item in chunk])
                raise
        return info

    @staticmethod
    def _unpack(
        items: list[_Item],
    ) -> tuple[list[Observation], list[DiagnosticEvent], list[DeviceSnapshot], list[ZsBucket]]:
        return (
            [x for t, x in items if t == "o"],
            [x for t, x in items if t == "e"],
            [x for t, x in items if t == "d"],
            [x for t, x in items if t == "z"],
        )

    def _reject(self, item: _Item) -> None:
        kind, value = item
        if kind == "o":
            self._drop(value.device.instance_id, value.at, event=False, invalid=True)
        elif kind == "e":
            self._gap_ids.discard(value.id)
            self._drop(value.instance_id, value.at, event=True, invalid=True)
        elif kind == "z":
            self._lose_zs([value])
        else:
            self.not_storable += 1  # a device state; the next change stores it again

    def _requeue(self, items: list[_Item]) -> None:
        """Put a failed batch back in front of newer data, within the limits."""
        observations, events, devices, zerostack = self._unpack(items)
        self._requeue_zs(zerostack)
        for snapshot in devices:
            self._devices.setdefault(snapshot.key, snapshot)
        pending = observations + self._observations
        self._observations = pending[: self._settings.buffer_limit]
        for obs in pending[self._settings.buffer_limit :]:
            self._drop(obs.device.instance_id, obs.at, event=False, invalid=False)
        pending_events = events + self._events
        self._events = pending_events[:EVENT_BUFFER_LIMIT]
        for event in pending_events[EVENT_BUFFER_LIMIT:]:
            self._drop(event.instance_id, event.at, event=True, invalid=False)

    async def _flush_if_due(self) -> None:
        """Flush between retention steps when the interval or the size says so.

        Open intervals that are due are written first, so that retention never runs
        before them and an expired interval is not written again afterwards.
        """
        if self._rollups_due():
            await self.flush()
            return
        if not (self._observations or self._events or self._devices or self._zs):
            return
        last = self._last_write_loop
        due = last is None or (
            asyncio.get_running_loop().time() - last >= self._settings.flush_interval_s
        )
        if due or len(self._observations) >= self._flush_size:
            await self.flush()

    # -- retention ----------------------------------------------------------------------

    async def _step[T](self, deadline: float | None, fn: Callable[..., T], *args: Any) -> T:
        """One retention step under the lock; stops on pause, close or time budget."""
        if deadline is not None and asyncio.get_running_loop().time() > deadline:
            raise _InterruptedError
        await self._flush_if_due()
        async with self._locked():
            if self._paused or self.state is not StorageState.OPEN:
                raise _InterruptedError
            return await self._call(fn, *args)

    async def maintain(self, budget_s: float | None = MAINTENANCE_BUDGET_S) -> bool:
        """Delete expired data and enforce the size limit, in small transactions.

        Returns ``False`` if the run stopped early (pause, close, time budget); the
        background loop then continues after ``MAINTENANCE_RESUME_S`` instead of after
        a minute.
        """
        if self.state is not StorageState.OPEN or self._paused:
            return False
        loop = asyncio.get_running_loop()
        deadline = None if budget_s is None else loop.time() + budget_s
        s = self._settings
        now = self._clock.now_ms()
        try:
            raw_cutoff = now - s.raw_retention_hours * HOUR_MS
            while await self._step(deadline, self._db.delete_raw_before, raw_cutoff, DELETE_CHUNK):
                pass
            for resolution, days in (
                (Resolution.FIVE_MINUTES, s.rollup_5m_retention_days),
                (Resolution.HOUR, s.rollup_1h_retention_days),
            ):
                next_device: int | None = 0
                while next_device is not None:
                    _, next_device = await self._step(
                        deadline,
                        self._db.delete_rollups_before,
                        resolution,
                        now - days * DAY_MS,
                        next_device,
                        DEVICES_PER_STEP,
                    )
            # The ZeroStack history is kept as long as the 5-minute values.
            zs_cutoff = now - s.rollup_5m_retention_days * DAY_MS
            while await self._step(deadline, self._db.delete_zerostack_before, zs_cutoff):
                pass
            # So are the response times per way back.
            while await self._step(deadline, self._db.delete_ways_before, zs_cutoff):
                pass
            event_cutoff = now - s.event_retention_days * DAY_MS
            while await self._step(
                deadline, self._db.delete_events_before, event_cutoff, DELETE_CHUNK
            ):
                pass
            max_bytes = s.max_size_mb * 1024 * 1024
            while await self._step(deadline, self._db.shrink_step, max_bytes, DELETE_CHUNK, now):
                pass
            reserve = max_bytes // VACUUM_RESERVE_DIVISOR
            await self._step(deadline, self._db.vacuum_step, VACUUM_PAGES, reserve)
            self._info = await self._step(None, self._db.info)
        except _InterruptedError:
            return False
        self._last_maintenance_at = now
        return True

    # -- queries ------------------------------------------------------------------------

    async def recent_events(self, instance_id: str | None, limit: int) -> list[DiagnosticEvent]:
        """Return the newest events first, optionally of one instance."""
        page = await self.list_events(EventQuery(instance_id=instance_id, limit=max(0, limit)))
        return page.events

    async def list_events(self, query: EventQuery) -> EventPage:
        """One page of the event history (buffered events are written first)."""
        self._require_open()
        await self.flush()
        return await self._call(self._db.list_events, query)

    async def query_stats(self, query: StatsQuery) -> StatsResult:
        """Statistics of one instance (buffered observations are written first)."""
        check_query(query)
        self._require_open()
        await self.flush()
        return await self._call(self._db.query_stats, query)

    async def query_zerostack(self, query: ZsQuery) -> ZsRows:
        """Stored ZeroStack buckets (buffered ones are written first)."""
        self._require_open()
        await self.flush()
        return await self._call(self._db.query_zerostack, query)

    async def query_ways(self, instance_id: str, start: EpochMs, end: EpochMs) -> WayRows:
        """Response times per way back (buffered answers are written first)."""
        self._require_open()
        await self.flush()
        return await self._call(self._db.query_ways, instance_id, start, end)

    def redact(self, text: str | None) -> str | None:
        """``text`` without the folder of the database (``system/status`` is readable
        by every account; file names are enough there)."""
        if text is None:
            return None
        folder = str(self.path.absolute().parent)
        return text.replace(folder + "/", "").replace(folder, ".")

    def _require_open(self) -> None:
        if self.state is StorageState.NEW:
            raise StorageError("storage is not ready yet (the database is being opened)")
        if self.state is not StorageState.OPEN:
            raise StorageError("storage is not open")

    def take_buffered(self) -> tuple[list[Observation], list[DiagnosticEvent]]:
        """Hand over what was buffered but never written (fallback after a failed open)."""
        observations, self._observations = self._observations, []
        events, self._events = self._events, []
        self._devices = {}
        return observations, events

    def effective_retention(self) -> dict[str, float | None]:
        """Retention actually reached where the size limit cut below the setting.

        ``None`` per kind of data: the configured retention holds (or not enough data
        was deleted yet). Otherwise the hours (raw) or days back to the oldest data the
        size limit left, derived from ``purged_before`` (no I/O).
        """
        purged = self._info.get("purged_before") or {}
        now = self._clock.now_ms()
        s = self._settings
        result: dict[str, float | None] = {}
        for key, name, span, unit in (
            ("raw", "raw_hours", s.raw_retention_hours * HOUR_MS, HOUR_MS),
            ("5m", "rollup_5m_days", s.rollup_5m_retention_days * DAY_MS, DAY_MS),
            ("1h", "rollup_1h_days", s.rollup_1h_retention_days * DAY_MS, DAY_MS),
            ("events", "event_days", s.event_retention_days * DAY_MS, DAY_MS),
            ("zs", "zerostack_days", s.rollup_5m_retention_days * DAY_MS, DAY_MS),
        ):
            before = int(purged.get(key) or 0)
            shortened = before > now - span
            result[name] = round(max(0, now - before) / unit, 1) if shortened else None
        return result

    def stats(self) -> dict[str, Any]:
        """Storage state for ``system/status``; served from cached figures, no I/O."""
        info = self._info
        return {
            "backend": "sqlite",
            "path": self.path.name,
            "state": self.state.value,
            "paused": self._paused,
            "schema_version": info.get("schema_version"),
            "migrated_to": self.migrated_to,
            "size_bytes": info.get("size_bytes"),
            "used_bytes": info.get("used_bytes"),
            "max_size_bytes": self._settings.max_size_mb * 1024 * 1024,
            "rows": info.get("rows"),
            "purged_before": info.get("purged_before"),
            "effective_retention": self.effective_retention(),
            "oldest": info.get("oldest"),
            "open_rollups": info.get("open_rollups"),
            "buffered_observations": len(self._observations),
            "buffered_events": len(self._events),
            "buffered_devices": len(self._devices),
            "buffered_zerostack": len(self._zs),
            "dropped_zerostack": self.dropped_zerostack,
            "buffer_limit": self._settings.buffer_limit,
            "dropped_observations": self.dropped_observations,
            "dropped_events": self.dropped_events,
            "not_storable": self.not_storable,
            "write_errors": self.write_errors,
            "maintenance_errors": self.maintenance_errors,
            "last_error": self.redact(self.last_error),
            "write_backoff_s": self._backoff_s or None,
            "last_flush_at": self._last_flush_at,
            "last_rollup_at": self._last_rollup_at,
            "last_maintenance_at": self._last_maintenance_at,
            "set_aside": Path(self.set_aside).name if self.set_aside else None,
            "set_aside_reason": self.redact(self.set_aside_reason),
            "settings": {
                "raw_retention_hours": self._settings.raw_retention_hours,
                "rollup_5m_retention_days": self._settings.rollup_5m_retention_days,
                "rollup_1h_retention_days": self._settings.rollup_1h_retention_days,
                "event_retention_days": self._settings.event_retention_days,
                "flush_interval_s": self._settings.flush_interval_s,
            },
        }
