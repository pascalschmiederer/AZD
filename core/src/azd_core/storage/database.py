"""Synchronous SQLite access. Every method runs in the storage worker thread only.

:class:`~azd_core.storage.sqlite.SqliteStorage` owns one :class:`Database` and calls it
exclusively through its single worker thread, so the connection is never shared.
"""

from __future__ import annotations

import contextlib
import json
import logging
import os
import sqlite3
import time
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ..metrics.histogram import HISTOGRAM_UNITS
from ..model import (
    AddressAssignment,
    Certainty,
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
    EpochMs,
    EventPage,
    EventQuery,
    EventType,
    Observation,
    Quality,
    Resolution,
    StatsQuery,
    StatsResult,
    event_cursor,
    parse_event_cursor,
)
from ..zerostack.history import ZsBucket
from .aggregate import (
    ANSWER_KIND,
    BUCKET_LIMIT,
    GAP_LIMIT,
    LIFE_SIGN_KINDS,
    Aggregate,
    SeriesData,
    SeriesKey,
    aligned_range,
    bucket_start,
    build_result,
    choose_resolution,
    page_series,
    parse_series_cursor,
    series_cursor,
    slice_ms,
)
from .instance_db import InstanceTables
from .schema import DB_SCHEMA_VERSION, RAW_SLICE_MS, StorageError, check_version, migrate
from .ways_db import PURGED_WAYS, WayTables
from .zerostack_db import PURGED_ZS, ZeroStackTables

_LOGGER = logging.getLogger(__name__)

#: SQLite primary result codes that mean "this file is damaged", not "busy" or "locked".
_CORRUPT_CODES = (11, 26)  # SQLITE_CORRUPT, SQLITE_NOTADB
_ROLLUPS = (Resolution.FIVE_MINUTES, Resolution.HOUR)
_PURGED_KEYS = {
    Resolution.RAW: "purged_raw",
    Resolution.FIVE_MINUTES: "purged_5m",
    Resolution.HOUR: "purged_1h",
}
_FILE_MODE = 0o600
_HOUR_MS = 3_600_000
#: Order in which the size limit deletes data, oldest first within each stage:
#: ``(data, kept span in ms)``. Raw observations above the protected 6 hours go first,
#: then rollups beyond their own minimum (24 hours of 5-minute values for the 24-hour
#: view, 7 days of hourly values for the 7-day view), then the rest of the rollups and
#: the events. Only if all that is not enough, the last 6 hours of raw data are cut
#: (the limit always holds). The ZeroStack history (``zs``) keeps its last 24 hours as
#: long as rollups beyond their minimum can go, and goes before the events; so do the
#: response times per way back (``ways``).
SHRINK_ORDER: tuple[tuple[str, int], ...] = (
    ("raw", 6 * _HOUR_MS),
    ("5m", 24 * _HOUR_MS),
    ("1h", 7 * 24 * _HOUR_MS),
    ("zs", 24 * _HOUR_MS),
    ("ways", 48 * _HOUR_MS),
    ("5m", 0),
    ("1h", 0),
    ("zs", 0),
    ("ways", 0),
    ("events", 0),
    ("raw", 0),
)
#: Minimum of raw observations the size limit keeps as long as other data can go.
PROTECTED_RAW_HOURS = SHRINK_ORDER[0][1] // _HOUR_MS
#: How long to wait for a lock held by another process before giving up.
BUSY_TIMEOUT_S = 5.0
#: WAL pages before they are copied into the main file (SQLite default: 1000, 4 MB).
#: Pages changed in many transactions (rollups, index leaves) are copied once per
#: checkpoint, so a longer WAL writes less to the disk: the load test measured 38 %
#: fewer bytes at the load target (docs/ARCHITEKTUR.md, "Lastziel"). The WAL file then
#: keeps about 40 MB on disk, after large transactions more (measured: 66 MB); the size
#: limit counts only the database file.
WAL_AUTOCHECKPOINT_PAGES = 10_000

#: An open 5-minute or hourly interval is written once, this long after its end; the
#: collector sends every 5 s, so its batches for the interval have arrived by then. Values
#: arriving even later are added to the written row (docs/DATENMODELL.md).
ROLLUP_CLOSE_DELAY_MS = 60_000
#: A due interval waits this long for the following ones; they are then written
#: together. A write touches one page per device and table no matter how many intervals
#: it carries, so at the load target (time lapse at the size limit) this writes 37 %
#: fewer bytes; the price is up to three more 5-minute intervals in memory and a longer
#: write every 20 minutes (docs/DATENMODELL.md, "Verdichtung").
ROLLUP_CLOSE_BATCH_MS = 15 * 60_000
#: Most open rollup entries (series x interval) kept in memory. Above it all open entries
#: are written at once (counted as ``open_rollup_spills``); the load target needs up to
#: about 42 000 while due intervals wait for the following ones (docs/ARCHITEKTUR.md,
#: "Lastziel" and "Speicherbereinigung").
OPEN_ROLLUP_LIMIT = 100_000
#: ``meta`` keys marking the oldest open interval per resolution while open intervals
#: exist only in memory. Present at start: the last run ended without writing them
#: (crash, power loss); they are then rebuilt from the raw observations.
_OPEN_KEYS = {Resolution.FIVE_MINUTES: "open_5m", Resolution.HOUR: "open_1h"}

#: Statistics of one device: range scans of the primary key ``(resolution, device_id,
#: bucket, ...)``; tests check the plans with ``EXPLAIN QUERY PLAN``.
ROLLUP_SQL = (
    "SELECT kind_id, bucket, unit_id, count, missing, degraded, numeric, total, low, high "
    "FROM rollups WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_VALUES_SQL = (
    "SELECT kind_id, bucket, value_id, count FROM rollup_values "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_DELETE_SQL = "DELETE FROM rollups WHERE resolution = ? AND device_id = ? AND bucket < ?"
ROLLUP_VALUES_DELETE_SQL = (
    "DELETE FROM rollup_values WHERE resolution = ? AND device_id = ? AND bucket < ?"
)
ROLLUP_HIST_SQL = (
    "SELECT kind_id, bucket, class, count FROM rollup_hist "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_HIST_DELETE_SQL = (
    "DELETE FROM rollup_hist WHERE resolution = ? AND device_id = ? AND bucket < ?"
)
#: Summaries of one device over a range (``stats/summary``): the same range
#: scans as above, grouped per kind instead of returned per interval.
ROLLUP_SUM_SQL = (
    "SELECT kind_id, max(unit_id), sum(count), sum(missing), sum(degraded), sum(numeric), "
    "sum(total), min(low), max(high) FROM rollups "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_VALUES_SUM_SQL = (
    "SELECT kind_id, value_id, sum(count) FROM rollup_values "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_HIST_SUM_SQL = (
    "SELECT kind_id, class, sum(count) FROM rollup_hist "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
ROLLUP_BUCKETS_SQL = (
    "SELECT DISTINCT bucket FROM rollups "
    "WHERE resolution = ? AND device_id = ? AND bucket >= ? AND bucket < ?"
)
#: Intervals of all queried devices summed per time slice (``stats/series``):
#: ``{devices}`` is ``device_id = ?`` or ``device_id IN (SELECT ...)`` of the instance,
#: each device a range scan of the primary key as above. The slice of an interval is
#: ``start + (bucket - start) / width * width`` (integer division). The first four
#: parameters are ``start, start, width, width``.
_SLICE = "? + (bucket - ?) / ? * ?"
_SLICE_WHERE = "WHERE resolution = ? AND {devices} AND bucket >= ? AND bucket < ?"
SLICE_SQL = (
    f"SELECT kind_id, {_SLICE} AS slice, max(unit_id), sum(count), sum(missing), "
    "sum(degraded), sum(numeric), sum(total), min(low), max(high) FROM rollups "
    f"{_SLICE_WHERE}"
)
SLICE_VALUES_SQL = (
    f"SELECT kind_id, {_SLICE} AS slice, value_id, sum(count) FROM rollup_values {_SLICE_WHERE}"
)
SLICE_HIST_SQL = (
    f"SELECT kind_id, {_SLICE} AS slice, class, sum(count) FROM rollup_hist {_SLICE_WHERE}"
)
#: Devices with numeric values per kind (``devices`` of a sliced series).
SLICE_DEVICES_SQL = (
    f"SELECT DISTINCT kind_id, device_id FROM rollups {_SLICE_WHERE} AND numeric > 0"
)
_INSTANCE_DEVICES = "device_id IN (SELECT id FROM devices WHERE instance_id = ?)"

#: Raw values of one device: one lookup per time slice of the index ``observations_slice``
#: (schema version 5); ``{slices}`` is the list of placeholders for the slice numbers
#: (:func:`raw_slices`). ``INDEXED BY`` keeps the plan from falling back to the index on
#: ``at``, which would read every device of the range.
RAW_SQL = (
    "SELECT kind_id, at, num, text_id, unit_id, quality_id, reason_id FROM observations "
    "INDEXED BY observations_slice "
    f"WHERE at / {RAW_SLICE_MS} IN ({{slices}}) AND device_id = ? AND at >= ? AND at < ?"
)


def _checkpoint_after_migration(db: sqlite3.Connection) -> None:
    """Copy the WAL into the main file right after a migration.

    A migration may rebuild an index of the whole file; without this the WAL would keep
    that size until closing. The data is safe in the WAL either way, so a failure is
    only logged.
    """
    try:
        db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    except sqlite3.Error:
        _LOGGER.warning("WAL checkpoint after migration failed", exc_info=True)


def raw_slices(start: EpochMs, end: EpochMs) -> list[int]:
    """Numbers of the raw index slices that hold times in ``[start, end)``."""
    if end <= start:
        return []
    return list(range(start // RAW_SLICE_MS, (end - 1) // RAW_SLICE_MS + 1))


type _RollupKey = tuple[int, int, int, int]  # (bucket size, device id, kind id, bucket)


@dataclass(slots=True)
class _Entry(Aggregate):
    """Summary of one series in one interval with its unit: a contribution of one write
    or an open interval in memory (one object each, see ``Aggregate.values``)."""

    unit_id: int = 0


type _Rollups = dict[_RollupKey, _Entry]
#: Open intervals: bucket size -> bucket start -> device id -> kind id -> entry.
type _OpenRollups = dict[int, dict[int, dict[int, dict[int, _Entry]]]]


@dataclass(slots=True)
class _RollupPlan:
    """What one write does with the rollups; applied to memory only after COMMIT."""

    write: _Rollups = field(default_factory=dict)
    keep: _Rollups = field(default_factory=dict)
    close: list[tuple[int, int]] = field(default_factory=list)
    close_all: bool = False
    spilled: bool = False
    markers: dict[Resolution, int | None] = field(default_factory=dict)


@dataclass(slots=True)
class OpenReport:
    """Outcome of :meth:`Database.open`."""

    schema_version: int
    migrated_to: list[int] = field(default_factory=list)
    set_aside: str | None = None
    set_aside_reason: str | None = None


def _add_rollup(rollups: _Rollups, key: _RollupKey, entry: _Entry, *, lent: bool = False) -> None:
    """Add ``entry`` to ``rollups[key]`` (taking ``entry`` over if the key is new); the
    unit of ``entry`` wins.

    ``lent`` marks the entry of an open interval, which must stay unchanged until the
    write is committed. At most one lent entry exists per key, so on a collision the
    other one is a fresh contribution of this write and takes the sum.
    """
    known = rollups.get(key)
    if known is None:
        rollups[key] = entry
    elif lent:
        known.merge(entry)
        known.unit_id = entry.unit_id
    else:
        entry.merge(known)
        rollups[key] = entry


def _is_corruption(err: sqlite3.DatabaseError) -> bool:
    code = getattr(err, "sqlite_errorcode", None)
    if code is None:
        return "not a database" in str(err) or "malformed" in str(err)
    return (code & 0xFF) in _CORRUPT_CODES


class Database(ZeroStackTables, WayTables, InstanceTables):
    """One SQLite file with WAL, transactions and the AZD schema."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._db: sqlite3.Connection | None = None
        self._label_ids: dict[str, int] = {}
        self._label_text: dict[int, str] = {}
        self._device_ids: dict[tuple[str, str], int] = {}
        self._device_keys: dict[int, tuple[str, str]] = {}
        self._purged: dict[str, int] = {}
        self._counts: dict[str, int] | None = None
        self._rollup_cleanup: dict[Resolution, int] = {}
        #: Open intervals (see ``ROLLUP_CLOSE_DELAY_MS``); only this thread touches them.
        self._open: _OpenRollups = {r.bucket_ms: {} for r in _ROLLUPS}
        self._open_count = 0
        self._markers: dict[Resolution, int | None] = dict.fromkeys(_ROLLUPS)
        self._last_way: dict[int, int] = {}
        #: Times the open intervals exceeded ``OPEN_ROLLUP_LIMIT`` and were written early.
        self.open_rollup_spills = 0
        #: Rollup rows rebuilt from raw observations at the last start (after a crash).
        self.recovered_rollups = 0
        #: Markers whose recovery failed at the last start: kept until a later start
        #: rebuilds them (a write must never move them forward).
        self._recovery_floor: dict[Resolution, int] = {}
        #: Raw observations of a full recording that retention and the size
        #: limit leave alone: ``(start, end, devices)``, ``devices`` ``None`` = all,
        #: else ``(instance_id, ieee)`` pairs. Replaced as a whole by the event loop.
        self.protected: tuple[tuple[int, int, frozenset[tuple[str, str]] | None], ...] = ()

    # -- opening -----------------------------------------------------------------------

    def open(self, now_ms: EpochMs) -> OpenReport:
        """Open or create the file; check integrity, set a damaged file aside, migrate."""
        report = OpenReport(schema_version=0)
        self._counts = None
        self._rollup_cleanup.clear()
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            self._ensure_file()
            # Checks run on a read-only connection: it never changes the file and, unlike
            # a writable one, never deletes a -wal file next to a damaged database.
            check = self._connect(read_only=True)
            try:
                check_version(check, str(self.path))
                problem = self._integrity_problem(check)
            except sqlite3.DatabaseError as err:
                if not _is_corruption(err):
                    raise  # locked or unreadable: report, never set aside
                problem = str(err)
            finally:
                check.close()
            if problem is not None:
                report.set_aside = self._set_aside(now_ms)
                report.set_aside_reason = problem
                _LOGGER.error(
                    "AZD database %s is damaged (%s); moved to %s, starting with an empty one",
                    self.path,
                    problem,
                    report.set_aside,
                )
                self._ensure_file()
            db = self._connect()
            self._db = db
            self._configure(db)
            report.migrated_to = migrate(db)
            report.schema_version = DB_SCHEMA_VERSION
            if report.migrated_to:
                _checkpoint_after_migration(db)
            for suffix in ("", "-wal", "-shm"):
                target = Path(f"{self.path}{suffix}")
                if target.exists():
                    os.chmod(target, _FILE_MODE)
            self._load_caches()
            self._clear_open()
            self._recovery_floor = {}
            try:
                self._recover_open_rollups()
            except sqlite3.Error:
                # The history stays usable; the markers stay, the next start tries again.
                _LOGGER.exception(
                    "rebuilding the open 5-minute and hourly values failed; they are "
                    "rebuilt at the next start"
                )
                self._load_caches()
                self._recovery_floor = {r: m for r, m in self._markers.items() if m is not None}
        except StorageError:
            self.close()
            raise
        except (OSError, sqlite3.Error) as err:
            self.close()
            raise StorageError(f"{self.path}: database cannot be opened: {err}") from err
        return report

    def _ensure_file(self) -> None:
        if not self.path.exists():
            fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, _FILE_MODE)
            os.close(fd)
        os.chmod(self.path, _FILE_MODE)

    def _connect(self, *, read_only: bool = False) -> sqlite3.Connection:
        # autocommit=True: transactions are explicit (BEGIN/COMMIT), executescript never
        # commits implicitly; the connection is used by the worker thread only.
        if read_only:
            uri = self.path.absolute().as_uri() + "?mode=ro"
            return sqlite3.connect(uri, uri=True, autocommit=True, timeout=BUSY_TIMEOUT_S)
        return sqlite3.connect(self.path, autocommit=True, timeout=BUSY_TIMEOUT_S)

    @staticmethod
    def _integrity_problem(db: sqlite3.Connection) -> str | None:
        rows = db.execute("PRAGMA quick_check").fetchall()
        if [tuple(r) for r in rows] == [("ok",)]:
            return None
        return "; ".join(str(r[0]) for r in rows[:5])

    def _set_aside(self, now_ms: EpochMs) -> str:
        """Rename the damaged file and its ``-wal``/``-shm`` companions, all or nothing.

        The main file goes first. If a companion cannot be moved, everything already
        moved is moved back and a :class:`StorageError` names the files: an old WAL
        left next to a new, empty database would otherwise be applied to it.
        """
        stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime(now_ms / 1000))
        base = f"{self.path}.corrupt-{stamp}"
        target, number = base, 1
        while any(Path(f"{target}{s}").exists() for s in ("", "-wal", "-shm")):
            number += 1
            target = f"{base}-{number}"
        moves = [(self.path, Path(target))] + [
            (Path(f"{self.path}{s}"), Path(f"{target}{s}"))
            for s in ("-wal", "-shm")
            if Path(f"{self.path}{s}").exists()
        ]
        done: list[tuple[Path, Path]] = []
        try:
            for source, destination in moves:
                source.rename(destination)
                done.append((source, destination))
        except OSError as err:
            undo_failed = []
            for source, destination in reversed(done):
                try:
                    destination.rename(source)
                except OSError:
                    undo_failed.append(f"{source} is now {destination}")
            detail = "; ".join(undo_failed) or "all files are unchanged"
            raise StorageError(
                f"{self.path} is damaged and could not be set aside ({err}); {detail}"
            ) from err
        return target

    @staticmethod
    def _configure(db: sqlite3.Connection) -> None:
        tables = db.execute("SELECT count(*) FROM sqlite_master").fetchone()[0]
        if tables == 0:
            # Only effective before the first table exists; lets the file shrink again.
            db.execute("PRAGMA auto_vacuum = INCREMENTAL")
        mode = db.execute("PRAGMA journal_mode = WAL").fetchone()[0]
        if str(mode).lower() != "wal":
            raise StorageError(f"WAL mode is not available for this file system (got {mode})")
        db.execute("PRAGMA synchronous = NORMAL")
        db.execute(f"PRAGMA wal_autocheckpoint = {WAL_AUTOCHECKPOINT_PAGES}")
        db.execute("PRAGMA foreign_keys = ON")

    def _load_caches(self) -> None:
        db = self._conn()
        self._label_ids.clear()
        self._label_text.clear()
        for label_id, text in db.execute("SELECT id, text FROM labels"):
            self._label_ids[text] = label_id
            self._label_text[label_id] = text
        self._device_ids.clear()
        self._device_keys.clear()
        for device_id, instance_id, ieee in db.execute("SELECT id, instance_id, ieee FROM devices"):
            self._device_ids[(instance_id, ieee)] = device_id
            self._device_keys[device_id] = (instance_id, ieee)
        self._purged = {
            key: int(value)
            for key, value in db.execute("SELECT key, value FROM meta WHERE key LIKE 'purged_%'")
        }
        stored = dict(db.execute("SELECT key, value FROM meta WHERE key LIKE 'open_%'").fetchall())
        self._markers = {
            r: None if stored.get(key) is None else int(stored[key])
            for r, key in _OPEN_KEYS.items()
        }

    def _conn(self) -> sqlite3.Connection:
        if self._db is None:
            raise StorageError("database is not open")
        return self._db

    def close(self) -> None:
        """Checkpoint the WAL into the main file and close."""
        if self._db is None:
            return
        try:
            self._db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        except sqlite3.Error:
            _LOGGER.warning("WAL checkpoint on close failed", exc_info=True)
        self._db.close()
        self._db = None

    def checkpoint(self) -> None:
        """Write the WAL into the main file (before a backup copies the file)."""
        self._conn().execute("PRAGMA wal_checkpoint(TRUNCATE)")

    # -- dictionary and devices ----------------------------------------------------------

    def _label(self, text: str) -> int:
        label_id = self._label_ids.get(text)
        if label_id is None:
            db = self._conn()
            db.execute("INSERT OR IGNORE INTO labels (text) VALUES (?)", (text,))
            label_id = int(
                db.execute("SELECT id FROM labels WHERE text = ?", (text,)).fetchone()[0]
            )
            self._label_ids[text] = label_id
            self._label_text[label_id] = text
        return label_id

    def _device(self, instance_id: str, ieee: str) -> int:
        device_id = self._device_ids.get((instance_id, ieee))
        if device_id is None:
            db = self._conn()
            db.execute(
                "INSERT OR IGNORE INTO devices (instance_id, ieee) VALUES (?, ?)",
                (instance_id, ieee),
            )
            row = db.execute(
                "SELECT id FROM devices WHERE instance_id = ? AND ieee = ?", (instance_id, ieee)
            ).fetchone()
            device_id = int(row[0])
            self._device_ids[(instance_id, ieee)] = device_id
            self._device_keys[device_id] = (instance_id, ieee)
        return device_id

    def load_devices(self) -> list[DeviceSnapshot]:
        """Every stored device with name and address timeline."""
        db = self._conn()
        addresses: dict[int, list[AddressAssignment]] = {}
        for device_id, nwk, valid_from, valid_to in db.execute(
            "SELECT device_id, nwk, valid_from, valid_to FROM addresses "
            "ORDER BY device_id, valid_from"
        ):
            addresses.setdefault(device_id, []).append(AddressAssignment(nwk, valid_from, valid_to))
        return [
            DeviceSnapshot(DeviceKey(instance_id, ieee), name, tuple(addresses.get(device_id, ())))
            for device_id, instance_id, ieee, name in db.execute(
                "SELECT id, instance_id, ieee, name FROM devices ORDER BY id"
            )
        ]

    # -- writing ------------------------------------------------------------------------

    def write(
        self,
        observations: Sequence[Observation],
        events: Sequence[DiagnosticEvent],
        devices: Sequence[DeviceSnapshot],
        now: EpochMs | None = None,
        zerostack: Sequence[ZsBucket] = (),
    ) -> dict[str, Any]:
        """Store one batch in a single transaction.

        Raw observations are always written. Their 5-minute and hourly summaries go
        into the open intervals in memory; an interval is written once, in the first
        write at least ``ROLLUP_CLOSE_DELAY_MS`` after its end, together with the other
        due ones once the oldest has waited ``ROLLUP_CLOSE_BATCH_MS``. Values for an interval
        that is already written, or that lies in the future, are added to its row right
        away. Without ``now`` nothing is kept open (everything is written).

        Closed ZeroStack buckets go into the same transaction: one commit instead of two
        (measured: about 5.5 KB less WAL per closed bucket of 100 devices, DATENMODELL.md).
        """
        db = self._conn()
        db.execute("BEGIN IMMEDIATE")
        try:
            for snapshot in devices:
                self._write_device(snapshot)
            contributions = self._write_observations(observations)
            plan = self._plan_rollups(contributions, now)
            new_rollups = self._write_rollups(plan.write)
            self._write_markers(plan.markers)
            last_ways = self._write_ways(observations)
            new_events = self._write_events(events)
            if zerostack:
                self._write_zerostack(zerostack, now)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            # Cached ids may point to rows that were just rolled back.
            self._load_caches()
            raise
        self._apply_plan(plan)
        self._last_way.update(last_ways)
        # Committed: a failure from here on must not make the caller write the batch again.
        try:
            counts = self._counts
            if counts is not None:
                counts["observations"] += len(observations)
                counts["events"] += new_events
                for resolution, added in new_rollups.items():
                    counts[f"rollups_{resolution.value}"] += added
                counts["devices"] = len(self._device_ids)
            return self.info()
        except OSError, sqlite3.Error:
            _LOGGER.warning("status figures after a write could not be read", exc_info=True)
            return {}

    def write_open_rollups(self) -> dict[str, Any]:
        """Write every open interval now (closing, backup); later values add to the rows."""
        if self._open_count == 0 and not any(
            m is not None and m != self._recovery_floor.get(r) for r, m in self._markers.items()
        ):
            return {}
        return self.write([], [], [], None)

    def _write_device(self, snapshot: DeviceSnapshot) -> None:
        db = self._conn()
        key = snapshot.key
        device_id = self._device(key.instance_id, key.ieee)
        db.execute("UPDATE devices SET name = ? WHERE id = ?", (snapshot.name, device_id))
        db.execute("DELETE FROM addresses WHERE device_id = ?", (device_id,))
        db.executemany(
            "INSERT OR REPLACE INTO addresses (device_id, valid_from, nwk, valid_to) "
            "VALUES (?, ?, ?, ?)",
            [(device_id, a.valid_from, a.nwk, a.valid_to) for a in snapshot.addresses],
        )

    def _write_observations(self, observations: Sequence[Observation]) -> _Rollups:
        """Insert the raw rows; return their rollup contributions (not yet written).

        The rows are handed to SQLite one by one instead of as a list: thousands of
        tuples alive at once made the garbage collector of the host process run often.
        While SQLite reads the generator, ``_device`` and ``_label`` may insert new ids
        through other cursors of the same connection and transaction; a failed write
        rolls them back together with the rows, and the caller reloads the id caches.
        """
        rollups: _Rollups = {}

        def rows() -> Iterator[tuple[object, ...]]:
            for obs in observations:
                device_id = self._device(obs.device.instance_id, obs.device.ieee)
                kind_id = self._label(obs.kind.value)
                unit_id = self._label(obs.unit.value)
                value = obs.value
                text = value if isinstance(value, str) else None
                quality = obs.quality.value
                for resolution in _ROLLUPS:
                    size = resolution.bucket_ms
                    key = (size, device_id, kind_id, bucket_start(obs.at, size))
                    entry = rollups.get(key)
                    if entry is None:
                        entry = rollups[key] = _Entry(unit_id=unit_id)
                    entry.add(value, quality, obs.unit.value in HISTOGRAM_UNITS)
                yield (
                    device_id,
                    kind_id,
                    obs.at,
                    None if text is not None else value,
                    None if text is None else self._label(text),
                    unit_id,
                    self._label(obs.provenance.value),
                    self._label(obs.method),
                    self._label(quality),
                    None if obs.unavailable_reason is None else self._label(obs.unavailable_reason),
                )

        self._conn().executemany(
            "INSERT INTO observations (device_id, kind_id, at, num, text_id, unit_id, "
            "provenance_id, method_id, quality_id, reason_id) VALUES (?,?,?,?,?,?,?,?,?,?)",
            rows(),
        )
        return rollups

    # -- open intervals -----------------------------------------------------------------

    def _plan_rollups(self, contributions: _Rollups, now: EpochMs | None) -> _RollupPlan:
        """Decide what this write stores and what stays open; changes no state.

        Closed intervals (end + ``ROLLUP_CLOSE_DELAY_MS`` reached) are written, together
        with late values for them, once the oldest open one has been due for
        ``ROLLUP_CLOSE_BATCH_MS``; until then due intervals stay open and keep collecting
        their late values. Future intervals are written directly. Above
        ``OPEN_ROLLUP_LIMIT`` entries (or without ``now``) everything is written.
        """
        plan = _RollupPlan(close_all=now is None)
        bounds: dict[int, tuple[int, int]] = {}
        if now is not None:
            for resolution in _ROLLUPS:
                size = resolution.bucket_ms
                closed_before = bucket_start(now - ROLLUP_CLOSE_DELAY_MS, size)
                oldest = min(self._open[size], default=None)
                if (  # wait for the following intervals: keep everything from the oldest on
                    ROLLUP_CLOSE_BATCH_MS
                    and oldest is not None
                    and now < oldest + size + ROLLUP_CLOSE_DELAY_MS + ROLLUP_CLOSE_BATCH_MS
                ):
                    closed_before = min(closed_before, oldest)
                bounds[size] = (closed_before, bucket_start(now, size))
                for bucket in self._open[size]:
                    if bucket < closed_before:
                        plan.close.append((size, bucket))
                        self._copy_open(plan.write, size, bucket)
        new_entries = 0
        for key, entry in contributions.items():
            size, device_id, kind_id, bucket = key
            bound = bounds.get(size)
            if bound is not None and bound[0] <= bucket <= bound[1]:
                plan.keep[key] = entry
                new_entries += kind_id not in self._open[size].get(bucket, {}).get(device_id, {})
            else:
                _add_rollup(plan.write, key, entry)
        closing = sum(len(k) for size, b in plan.close for k in self._open[size][b].values())
        if not plan.close_all and self._open_count - closing + new_entries > OPEN_ROLLUP_LIMIT:
            plan.close_all = plan.spilled = True
        closed = set(plan.close)
        if plan.close_all:
            for size, by_bucket in self._open.items():
                for bucket in by_bucket:
                    if (size, bucket) not in closed:
                        self._copy_open(plan.write, size, bucket)
            for key, entry in plan.keep.items():
                _add_rollup(plan.write, key, entry)
            plan.keep.clear()
        for resolution in _ROLLUPS:
            size = resolution.bucket_ms
            remaining = [key[3] for key in plan.keep if key[0] == size]
            if not plan.close_all:
                remaining += [b for b in self._open[size] if (size, b) not in closed]
            floor = self._recovery_floor.get(resolution)
            if floor is not None:
                remaining.append(floor)
            plan.markers[resolution] = min(remaining, default=None)
        return plan

    def _copy_open(self, write: _Rollups, size: int, bucket: int) -> None:
        """Add the open entries of one interval to ``write``.

        Their aggregates are lent, not copied (closing an interval at the load target
        would copy tens of thousands of them at once): :func:`_add_rollup` never changes a
        lent aggregate, so a rolled back write leaves the open intervals as they were.
        """
        for device_id, kinds in self._open[size][bucket].items():
            for kind_id, entry in kinds.items():
                key = (size, device_id, kind_id, bucket)
                _add_rollup(write, key, entry, lent=True)

    def _apply_plan(self, plan: _RollupPlan) -> None:
        """Update the open intervals after the transaction of ``plan`` was committed."""
        if plan.spilled:
            self.open_rollup_spills += 1
            log = _LOGGER.warning if self.open_rollup_spills == 1 else _LOGGER.debug
            log("more than %d open rollup entries; all were written", OPEN_ROLLUP_LIMIT)
        if plan.close_all:
            self._clear_open()
        for size, bucket in plan.close:
            by_device = self._open[size].pop(bucket, {})
            self._open_count -= sum(len(kinds) for kinds in by_device.values())
        for (size, device_id, kind_id, bucket), entry in plan.keep.items():
            kinds = self._open[size].setdefault(bucket, {}).setdefault(device_id, {})
            known = kinds.get(kind_id)
            if known is None:
                kinds[kind_id] = entry  # the contribution becomes the open entry
                self._open_count += 1
            else:
                known.merge(entry)
                known.unit_id = entry.unit_id
        self._markers.update(plan.markers)

    def _clear_open(self) -> None:
        self._open = {r.bucket_ms: {} for r in _ROLLUPS}
        self._open_count = 0

    def _drop_open_devices(self, device_ids: set[int]) -> None:
        """Forget the open intervals of deleted devices (their rows are gone)."""
        for device_id in device_ids:
            self._last_way.pop(device_id, None)
        for by_bucket in self._open.values():
            for bucket in list(by_bucket):
                by_device = by_bucket[bucket]
                for device_id in device_ids & by_device.keys():
                    self._open_count -= len(by_device.pop(device_id))
                if not by_device:
                    del by_bucket[bucket]

    def _write_markers(self, markers: dict[Resolution, int | None]) -> None:
        """Store changed markers of the oldest open interval (inside the transaction)."""
        db = self._conn()
        for resolution, bucket in markers.items():
            if self._markers.get(resolution) == bucket:
                continue
            key = _OPEN_KEYS[resolution]
            if bucket is None:
                db.execute("DELETE FROM meta WHERE key = ?", (key,))
            else:
                db.execute(
                    "INSERT INTO meta (key, value) VALUES (?, ?) "
                    "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
                    (key, bucket),
                )

    def _write_rollups(self, rollups: _Rollups) -> dict[Resolution, int]:
        """Add summaries to their rollup rows; returns the number of new rows."""
        db = self._conn()
        added = dict.fromkeys(_ROLLUPS, 0)
        for (size, device_id, kind_id, bucket), agg in rollups.items():
            if self._merge_rollup(size, device_id, kind_id, bucket, agg.unit_id, agg):
                added[Resolution.FIVE_MINUTES if size == 300_000 else Resolution.HOUR] += 1
            if agg.values:
                db.executemany(
                    "INSERT INTO rollup_values (resolution, device_id, kind_id, bucket, "
                    "value_id, count) VALUES (?,?,?,?,?,?) ON CONFLICT (resolution, device_id, "
                    "kind_id, bucket, value_id) DO UPDATE SET count = count + excluded.count",
                    [
                        (size, device_id, kind_id, bucket, self._label(value), number)
                        for value, number in agg.values.items()
                    ],
                )
            if agg.hist:
                db.executemany(
                    "INSERT INTO rollup_hist (resolution, device_id, kind_id, bucket, "
                    "class, count) VALUES (?,?,?,?,?,?) ON CONFLICT (resolution, device_id, "
                    "bucket, kind_id, class) DO UPDATE SET count = count + excluded.count",
                    [
                        (size, device_id, kind_id, bucket, index, number)
                        for index, number in agg.hist.items()
                    ],
                )
        return added

    def _recover_open_rollups(self) -> None:
        """Rebuild the intervals that were open when the last run ended without writing
        them (crash, power loss, killed process) from the raw observations.

        For each resolution with a marker, the rollups from the marker on are deleted and
        computed again from all raw rows of that time (raw rows are committed every
        write, the open part of the summaries was only in memory). Rows whose raw data
        was already deleted (``purged_raw``) are left as they are.
        """
        markers = {r: m for r, m in self._markers.items() if m is not None}
        if not markers:
            return
        db = self._conn()
        purged_raw = self._purged.get(_PURGED_KEYS[Resolution.RAW], 0)
        text = self._label_text.get
        good = Quality.GOOD.value
        db.execute("BEGIN IMMEDIATE")
        try:
            rebuilt: _Rollups = {}
            device_ids = [row[0] for row in db.execute("SELECT id FROM devices")]
            starts: dict[int, int] = {}
            for resolution, marker in markers.items():
                size = resolution.bucket_ms
                start = max(marker, bucket_start(purged_raw + size - 1, size))
                starts[size] = start
                for device_id in device_ids:
                    args = (size, device_id, start)
                    db.execute(
                        "DELETE FROM rollups WHERE resolution = ? AND device_id = ? "
                        "AND bucket >= ?",
                        args,
                    )
                    db.execute(
                        "DELETE FROM rollup_values WHERE resolution = ? AND device_id = ? "
                        "AND bucket >= ?",
                        args,
                    )
                    db.execute(
                        "DELETE FROM rollup_hist WHERE resolution = ? AND device_id = ? "
                        "AND bucket >= ?",
                        args,
                    )
            rows = db.execute(
                "SELECT device_id, kind_id, at, num, text_id, unit_id, quality_id "
                "FROM observations WHERE at >= ? ORDER BY at",
                (min(starts.values()),),
            )
            for device_id, kind_id, at, num, text_id, unit_id, quality_id in rows:
                value = text(text_id) if text_id is not None else num
                quality = text(quality_id) or good
                hist = text(unit_id) in HISTOGRAM_UNITS
                for size, start in starts.items():
                    if at < start:
                        continue
                    key = (size, device_id, kind_id, bucket_start(at, size))
                    entry = rebuilt.get(key)
                    if entry is None:
                        entry = rebuilt[key] = _Entry(unit_id=unit_id)
                    entry.unit_id = unit_id
                    entry.add(value, quality, hist)
            self._write_rollups(rebuilt)
            self._write_markers(dict.fromkeys(markers))
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._markers.update(dict.fromkeys(markers))
        self._counts = None
        self.recovered_rollups = len(rebuilt)
        _LOGGER.warning(
            "AZD history was not closed properly; rebuilt %d open 5-minute and hourly "
            "values from the raw observations",
            len(rebuilt),
        )

    def _merge_open(
        self,
        series: dict[SeriesKey, SeriesData],
        ieee: str,
        device_id: int,
        size: int,
        start: EpochMs,
        end: EpochMs,
        kind_id: int | None,
    ) -> None:
        """Add the open intervals of one device to rollups read from the database."""
        for bucket, by_device in self._open[size].items():
            if not start <= bucket < end:
                continue
            for kind, entry in by_device.get(device_id, {}).items():
                if kind_id is not None and kind != kind_id:
                    continue
                data = series.setdefault((ieee, self._label_text[kind]), SeriesData())
                data.unit = self._label_text.get(entry.unit_id)
                known = data.buckets.get(bucket)
                if known is None:
                    data.buckets[bucket] = entry.copy()
                else:
                    known.merge(entry)

    def _merge_rollup(
        self, size: int, device_id: int, kind_id: int, bucket: int, unit_id: int, agg: Aggregate
    ) -> bool:
        """Insert or add to one rollup row; ``True`` if the row is new."""
        db = self._conn()
        values = (
            size,
            device_id,
            kind_id,
            bucket,
            unit_id,
            agg.count,
            agg.missing,
            agg.degraded,
            agg.numeric,
            agg.total,
            agg.low,
            agg.high,
        )
        cursor = db.execute(
            "INSERT INTO rollups (resolution, device_id, kind_id, bucket, unit_id, count, "
            "missing, degraded, numeric, total, low, high) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT DO NOTHING",
            values,
        )
        if cursor.rowcount == 1:
            return True
        db.execute(
            "UPDATE rollups SET unit_id = ?, count = count + ?, missing = missing + ?, "
            "degraded = degraded + ?, numeric = numeric + ?, total = total + ?, "
            "low = coalesce(min(low, ?), low, ?), high = coalesce(max(high, ?), high, ?) "
            "WHERE resolution = ? AND device_id = ? AND kind_id = ? AND bucket = ?",
            (
                unit_id,
                agg.count,
                agg.missing,
                agg.degraded,
                agg.numeric,
                agg.total,
                agg.low,
                agg.low,
                agg.high,
                agg.high,
                size,
                device_id,
                kind_id,
                bucket,
            ),
        )
        return False

    def _write_events(self, events: Sequence[DiagnosticEvent]) -> int:
        db = self._conn()
        added = 0
        for event in events:
            cursor = db.execute(
                "INSERT OR IGNORE INTO events (id, instance_id, type, at, certainty, summary, "
                "devices, details, correlation_id) VALUES (?,?,?,?,?,?,?,?,?)",
                (
                    event.id,
                    event.instance_id,
                    event.type.value,
                    event.at,
                    event.certainty.value,
                    event.summary,
                    json.dumps(list(event.devices)),
                    json.dumps(dict(event.details)),
                    event.correlation_id,
                ),
            )
            if cursor.rowcount == 1:
                added += 1
                db.executemany(
                    "INSERT OR IGNORE INTO event_devices (ieee, event_id) VALUES (?, ?)",
                    [(ieee, event.id) for ieee in event.devices],
                )
        return added

    # -- retention ----------------------------------------------------------------------

    def _ensure_counts(self) -> dict[str, int]:
        if self._counts is None:
            db = self._conn()

            def count(sql: str, *args: object) -> int:
                return int(db.execute(sql, args).fetchone()[0])

            self._counts = {
                "observations": count("SELECT count(*) FROM observations"),
                "rollups_5m": count("SELECT count(*) FROM rollups WHERE resolution = 300000"),
                "rollups_1h": count("SELECT count(*) FROM rollups WHERE resolution = 3600000"),
                "events": count("SELECT count(*) FROM events"),
                "devices": count("SELECT count(*) FROM devices"),
            }
        return self._counts

    def _count(self, key: str, delta: int) -> None:
        if self._counts is not None:
            self._counts[key] += delta

    def _set_purged(self, resolution_key: str, before: EpochMs) -> None:
        if before > self._purged.get(resolution_key, 0):
            self._purged[resolution_key] = before
            self._conn().execute(
                "INSERT INTO meta (key, value) VALUES (?, ?) "
                "ON CONFLICT (key) DO UPDATE SET value = excluded.value",
                (resolution_key, before),
            )

    def delete_raw_before(self, cutoff: EpochMs, chunk: int) -> int:
        """Delete at most ``chunk`` raw observations older than ``cutoff``."""
        db = self._conn()
        db.execute("BEGIN IMMEDIATE")
        try:
            keep, keep_args = self._unprotected()
            deleted = db.execute(
                "DELETE FROM observations WHERE id IN "
                f"(SELECT id FROM observations WHERE at < ?{keep} ORDER BY at LIMIT ?)",
                (cutoff, *keep_args, chunk),
            ).rowcount
            if deleted:
                self._set_purged(_PURGED_KEYS[Resolution.RAW], self._raw_purge_mark(cutoff))
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._count("observations", -deleted)
        return deleted

    def delete_rollups_before(
        self, resolution: Resolution, cutoff: EpochMs, start_device: int, devices_per_step: int
    ) -> tuple[int, int | None]:
        """Delete rollups older than ``cutoff`` for a slice of devices.

        One range scan of the primary key ``(resolution, device_id, bucket)`` per device.
        Returns ``(deleted rows, next start device or None)``.
        """
        size = resolution.bucket_ms
        cutoff = bucket_start(cutoff, size)
        if start_device == 0 and self._rollup_cleanup.get(resolution) == cutoff:
            return 0, None  # nothing expired since the last complete pass
        db = self._conn()
        device_ids = [
            row[0]
            for row in db.execute(
                "SELECT id FROM devices WHERE id >= ? ORDER BY id LIMIT ?",
                (start_device, devices_per_step + 1),
            )
        ]
        more = len(device_ids) > devices_per_step
        device_ids = device_ids[:devices_per_step]
        db.execute("BEGIN IMMEDIATE")
        try:
            deleted = self._delete_rollup_range(resolution, device_ids, cutoff)
            if not more:
                self._set_purged(_PURGED_KEYS[resolution], cutoff)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._count(f"rollups_{resolution.value}", -deleted)
        if more:
            return deleted, device_ids[-1] + 1
        self._rollup_cleanup[resolution] = cutoff
        return deleted, None

    def _delete_rollup_range(
        self, resolution: Resolution, device_ids: Iterable[int], before: EpochMs
    ) -> int:
        """Delete rollups before ``before`` of the given devices (inside a transaction)."""
        db = self._conn()
        deleted = 0
        for device_id in device_ids:
            args = (resolution.bucket_ms, device_id, before)
            deleted += db.execute(ROLLUP_DELETE_SQL, args).rowcount
            db.execute(ROLLUP_VALUES_DELETE_SQL, args)
            db.execute(ROLLUP_HIST_DELETE_SQL, args)
        return deleted

    def delete_events_before(self, cutoff: EpochMs, chunk: int) -> int:
        """Delete at most ``chunk`` events older than ``cutoff`` (with their device links)."""
        db = self._conn()
        db.execute("BEGIN IMMEDIATE")
        try:
            deleted = db.execute(
                "DELETE FROM events WHERE seq IN "
                "(SELECT seq FROM events WHERE at < ? ORDER BY at LIMIT ?)",
                (cutoff, chunk),
            ).rowcount
            if deleted:
                self._set_purged("purged_events", cutoff)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._count("events", -deleted)
        return deleted

    def used_bytes(self) -> int:
        """Bytes in use inside the database (without free pages)."""
        db = self._conn()
        page_size = int(db.execute("PRAGMA page_size").fetchone()[0])
        pages = int(db.execute("PRAGMA page_count").fetchone()[0])
        free = int(db.execute("PRAGMA freelist_count").fetchone()[0])
        return (pages - free) * page_size

    def shrink_step(self, max_bytes: int, chunk: int, now: EpochMs) -> int:
        """Delete the oldest data once if the database is larger than ``max_bytes``.

        Order: see ``SHRINK_ORDER``. Raw values are deleted ``chunk`` rows at a time
        (rows with the same time stamp as the last one go too), 5-minute values one
        hour, hourly values one day and events one hour per step. Returns the number
        of deleted rows (0: within limit or nothing left).
        """
        if self.used_bytes() <= max_bytes:
            return 0
        for data, keep_ms in SHRINK_ORDER:
            bound = now - keep_ms if keep_ms else None
            deleted = self._shrink_oldest(data, bound, chunk)
            if deleted:
                return deleted
        return 0

    def _shrink_oldest(self, data: str, bound: EpochMs | None, chunk: int) -> int:
        """Delete the oldest slice of ``data`` older than ``bound`` (None: any age)."""
        db = self._conn()
        limit = bound if bound is not None else 2**62
        if data == "raw":
            keep, keep_args = self._unprotected()
            row = db.execute(
                f"SELECT max(at) FROM (SELECT at FROM observations WHERE at < ?{keep} "
                "ORDER BY at LIMIT ?)",
                (limit, *keep_args, chunk),
            ).fetchone()
            return 0 if row[0] is None else self._delete_raw_up_to(int(row[0]))
        if data == "zs":
            return self.delete_zerostack_before(limit)
        if data == "ways":
            return self.delete_ways_before(limit)
        if data == "events":
            oldest_event = db.execute("SELECT min(at) FROM events").fetchone()[0]
            if oldest_event is None or oldest_event >= limit:
                return 0
            return self.delete_events_before(min(int(oldest_event) + _HOUR_MS, limit), chunk)
        resolution = Resolution.FIVE_MINUTES if data == "5m" else Resolution.HOUR
        # Oldest bucket per device via the primary key, no table scan.
        oldest = db.execute(
            "SELECT min((SELECT min(bucket) FROM rollups r "
            "WHERE r.resolution = ? AND r.device_id = d.id)) FROM devices d",
            (resolution.bucket_ms,),
        ).fetchone()[0]
        if oldest is None or oldest >= limit:
            return 0
        # One hour of 5-minute values or one day of hourly values per step.
        width = _HOUR_MS if resolution is Resolution.FIVE_MINUTES else 24 * _HOUR_MS
        before = int(oldest) + width
        if bound is not None:
            before = min(before, bucket_start(bound, resolution.bucket_ms))
        if before <= oldest:
            return 0
        return self._delete_rollups_up_to(resolution, before)

    def _unprotected(self) -> tuple[str, list[object]]:
        """SQL condition that spares the raw rows of a full recording."""
        parts: list[str] = []
        args: list[object] = []
        for start, end, devices in self.protected:
            condition = "(at >= ? AND at < ?"
            values: list[object] = [start, end]
            if devices is not None:
                ids = sorted(self._device_ids[k] for k in devices if k in self._device_ids)
                if not ids:
                    continue
                condition += f" AND device_id IN ({','.join('?' * len(ids))})"
                values += ids
            parts.append(condition + ")")
            args += values
        if not parts:
            return "", []
        return " AND NOT (" + " OR ".join(parts) + ")", args

    def _raw_purge_mark(self, before: EpochMs) -> EpochMs:
        """``purged_raw`` stops at the oldest protected range: its raw rows still exist."""
        starts = [start for start, _end, _devices in self.protected if start < before]
        return min([before, *starts])

    def count_protected(self) -> int:
        """Raw observations inside the protected ranges of a full recording."""
        keep, keep_args = self._unprotected()
        if not keep:
            return 0
        # ``keep`` is " AND NOT (...)"; the ranges alone select the protected rows.
        condition = keep.removeprefix(" AND NOT ")
        row = (
            self._conn()
            .execute(f"SELECT count(*) FROM observations WHERE {condition}", keep_args)
            .fetchone()
        )
        return int(row[0])

    def _delete_raw_up_to(self, last_at: EpochMs) -> int:
        db = self._conn()
        db.execute("BEGIN IMMEDIATE")
        try:
            keep, keep_args = self._unprotected()
            deleted = db.execute(
                f"DELETE FROM observations WHERE at <= ?{keep}", (last_at, *keep_args)
            ).rowcount
            self._set_purged(_PURGED_KEYS[Resolution.RAW], self._raw_purge_mark(last_at + 1))
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._count("observations", -deleted)
        return deleted

    def _delete_rollups_up_to(self, resolution: Resolution, before: EpochMs) -> int:
        db = self._conn()
        device_ids = [row[0] for row in db.execute("SELECT id FROM devices")]
        db.execute("BEGIN IMMEDIATE")
        try:
            deleted = self._delete_rollup_range(resolution, device_ids, before)
            self._set_purged(_PURGED_KEYS[resolution], before)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        self._count(f"rollups_{resolution.value}", -deleted)
        return max(deleted, 1)

    def vacuum_step(self, pages: int, keep_bytes: int = 0) -> None:
        """Return up to ``pages`` free pages to the file system; free pages up to
        ``keep_bytes`` stay for the next writes."""
        db = self._conn()
        page_size = int(db.execute("PRAGMA page_size").fetchone()[0])
        free = int(db.execute("PRAGMA freelist_count").fetchone()[0])
        excess = min(int(pages), free - keep_bytes // page_size)
        if excess > 0:
            db.execute(f"PRAGMA incremental_vacuum({excess})").fetchall()

    def open_rollups(self) -> dict[str, Any]:
        """Open intervals in memory: entries, earliest close time, spills, recovery."""
        due = [
            bucket + size + ROLLUP_CLOSE_DELAY_MS + ROLLUP_CLOSE_BATCH_MS
            for size, by_bucket in self._open.items()
            for bucket in by_bucket
        ]
        return {
            "entries": self._open_count,
            "limit": OPEN_ROLLUP_LIMIT,
            "next_close_at": min(due, default=None),
            "spills": self.open_rollup_spills,
            "recovered": self.recovered_rollups,
        }

    def info(self) -> dict[str, Any]:
        """Cheap status figures (no table scans after the first call)."""
        counts = dict(self._ensure_counts())
        size = 0
        for suffix in ("", "-wal"):
            with contextlib.suppress(OSError):
                size += os.stat(f"{self.path}{suffix}").st_size
        db = self._conn()
        # Both use an index on ``at``: one lookup each, no scan.
        oldest_raw = db.execute("SELECT min(at) FROM observations").fetchone()[0]
        oldest_event = db.execute("SELECT min(at) FROM events").fetchone()[0]
        return {
            "schema_version": DB_SCHEMA_VERSION,
            "size_bytes": size,
            "used_bytes": self.used_bytes(),
            "rows": counts,
            "oldest": {
                "raw": oldest_raw,
                "events": oldest_event,
                "zs": self.oldest_zerostack(),
                "ways": self.oldest_ways(),
            },
            "open_rollups": self.open_rollups(),
            "purged_before": {
                "raw": self._purged.get("purged_raw", 0),
                "5m": self._purged.get("purged_5m", 0),
                "1h": self._purged.get("purged_1h", 0),
                "events": self._purged.get("purged_events", 0),
                "zs": self._purged.get(PURGED_ZS, 0),
                "ways": self._purged.get(PURGED_WAYS, 0),
            },
        }

    # -- queries ------------------------------------------------------------------------

    def list_events(self, query: EventQuery) -> EventPage:
        """One page of events, newest first, with a stable cursor."""
        sql = [
            "SELECT e.id, e.instance_id, e.type, e.at, e.certainty, e.summary, e.devices, "
            "e.details, e.correlation_id FROM events e"
        ]
        where: list[str] = []
        args: list[object] = []
        if query.ieee is not None:
            sql.append("JOIN event_devices d ON d.event_id = e.id AND d.ieee = ?")
            args.append(query.ieee)
        if query.instance_id is not None:
            where.append("e.instance_id = ?")
            args.append(query.instance_id)
        if query.types:
            where.append(f"e.type IN ({','.join('?' * len(query.types))})")
            args.extend(t.value for t in query.types)
        if query.start is not None:
            where.append("e.at >= ?")
            args.append(query.start)
        if query.end is not None:
            where.append("e.at < ?")
            args.append(query.end)
        if query.cursor is not None:
            at, event_id = parse_event_cursor(query.cursor)
            where.append("(e.at < ? OR (e.at = ? AND e.id < ?))")
            args.extend((at, at, event_id))
        if where:
            sql.append("WHERE " + " AND ".join(where))
        sql.append("ORDER BY e.at DESC, e.id DESC LIMIT ?")
        args.append(query.limit + 1)
        events = [self._event(row) for row in self._conn().execute(" ".join(sql), args)]
        more = len(events) > query.limit
        events = events[: query.limit]
        return EventPage(events, event_cursor(events[-1]) if more and events else None)

    @staticmethod
    def _event(row: Sequence[Any]) -> DiagnosticEvent:
        event_id, instance_id, kind, at, certainty, summary, devices, details, corr = row
        return DiagnosticEvent(
            id=event_id,
            instance_id=instance_id,
            type=EventType(kind),
            at=at,
            certainty=Certainty(certainty),
            summary=summary,
            devices=tuple(json.loads(devices)),
            details=json.loads(details),
            correlation_id=corr,
        )

    def query_stats(self, query: StatsQuery) -> StatsResult:
        """Statistics for one instance in the documented layout, one page at a time."""
        purged = {r: self._purged.get(key, 0) for r, key in _PURGED_KEYS.items()}
        resolution = choose_resolution(query, purged)
        start, end = aligned_range(query, resolution)
        intervals: dict[str, int] | None = None
        recorded: int | None = None
        slice_devices: dict[str, int] | None = None
        if query.summary_only:
            page, intervals, recorded = self._summaries(query, resolution, start, end)
            next_cursor = None
        elif query.max_slices is not None and resolution is not Resolution.RAW:
            page, slice_devices = self._slices(query, resolution, start, end)
            next_cursor = None
        elif resolution is Resolution.RAW:
            series: dict[SeriesKey, SeriesData] = {}
            self._raw_series(series, query, start, end)
            page, next_cursor = page_series(series, query.cursor, resolution)
        else:
            page, next_cursor = self._rollup_page(query, resolution, start, end)
        gap_rows = self._conn().execute(
            "SELECT id, instance_id, type, at, certainty, summary, devices, details, "
            "correlation_id FROM events WHERE instance_id = ? AND type = ? AND at < ? "
            "AND (at >= ? OR json_extract(details, '$.to') >= ?) ORDER BY at LIMIT ?",
            (query.instance_id, EventType.DATA_GAP.value, end, start, start, GAP_LIMIT),
        )
        gaps = [self._event(row) for row in gap_rows]
        return build_result(
            query,
            resolution,
            start,
            end,
            page,
            purged[resolution],
            gaps,
            next_cursor,
            intervals,
            recorded,
            slice_devices,
        )

    def _slices(
        self, query: StatsQuery, resolution: Resolution, start: EpochMs, end: EpochMs
    ) -> tuple[dict[SeriesKey, SeriesData], dict[str, int]]:
        """Intervals of all queried devices summed per time slice (``max_slices``).

        Grouped in SQL over the primary key range scans of every device, plus the open
        intervals in memory; Python only sees one row per kind and slice, not one per
        device and interval. Same result as :func:`~.aggregate.group_slices`.
        """
        size = resolution.bucket_ms
        width = slice_ms(start, end, size, query.max_slices or 1)
        kind_id = self._kind_filter(query)
        devices = self._devices_of(query)
        where = _INSTANCE_DEVICES if query.ieee is None else "device_id = ?"
        target: object = query.instance_id
        if query.ieee is not None:
            target = devices[0][1] if devices else -1
        extra = " AND kind_id = ?" if kind_id is not None else ""
        args: list[object] = [size, target, start, end]
        if kind_id is not None:
            args.append(kind_id)
        sliced = [start, start, width, width, *args]
        group = " GROUP BY kind_id, slice"
        db = self._conn()
        out: dict[SeriesKey, SeriesData] = {}

        def bucket_of(kind: int, at: EpochMs) -> Aggregate:
            data = out.setdefault(("", self._label_text[kind]), SeriesData())
            return data.buckets.setdefault(at, Aggregate())

        for row in db.execute(SLICE_SQL.format(devices=where) + extra + group, sliced):
            kind, at, unit_id, count, missing, degraded, numeric, total, low, high = row
            out.setdefault(("", self._label_text[kind]), SeriesData()).unit = self._label_text.get(
                unit_id
            )
            bucket_of(kind, at).merge(
                Aggregate(count, missing, degraded, numeric, total or 0.0, low, high)
            )
        for kind, at, value_id, number in db.execute(
            SLICE_VALUES_SQL.format(devices=where) + extra + group + ", value_id", sliced
        ):
            bucket_of(kind, at).count_value(self._label_text.get(value_id, "?"), number)
        for kind, at, index, number in db.execute(
            SLICE_HIST_SQL.format(devices=where) + extra + group + ", class", sliced
        ):
            bucket_of(kind, at).count_class(index, number)
        found: dict[int, set[int]] = {}
        for kind, device_id in db.execute(SLICE_DEVICES_SQL.format(devices=where) + extra, args):
            found.setdefault(kind, set()).add(device_id)
        wanted = {device_id for _ieee, device_id in devices}
        for at, by_device in self._open[size].items():
            if not start <= at < end:
                continue
            low = start + (at - start) // width * width
            for device_id in wanted.intersection(by_device):
                for kind, entry in by_device[device_id].items():
                    if kind_id is not None and kind != kind_id:
                        continue
                    out.setdefault(
                        ("", self._label_text[kind]), SeriesData()
                    ).unit = self._label_text.get(entry.unit_id)
                    bucket_of(kind, low).merge(entry)
                    if entry.numeric:
                        found.setdefault(kind, set()).add(device_id)
        for data in out.values():
            for agg in data.buckets.values():
                data.summary.merge(agg)
        return out, {self._label_text[kind]: len(ids) for kind, ids in found.items()}

    def _summaries(
        self, query: StatsQuery, resolution: Resolution, start: EpochMs, end: EpochMs
    ) -> tuple[dict[SeriesKey, SeriesData], dict[str, int], int]:
        """Summaries per series and intervals with data per device (``summary_only``).

        Grouped in SQL over the same primary key range scans as :meth:`_rollup_page`,
        plus the open intervals in memory; no per-interval objects are built.
        """
        kind_id = self._kind_filter(query)
        extra = " AND kind_id = ?" if kind_id is not None else ""
        size = resolution.bucket_ms
        db = self._conn()
        out: dict[SeriesKey, SeriesData] = {}
        intervals: dict[str, int] = {}
        life_ids = sorted(self._label_ids[k] for k in LIFE_SIGN_KINDS if k in self._label_ids)
        answer_id = self._label_ids.get(ANSWER_KIND, -1)
        marks = ",".join("?" * len(life_ids))
        life_sql = (
            f"{ROLLUP_BUCKETS_SQL} AND (kind_id IN ({marks}) OR (kind_id = ? AND numeric > 0))"
        )
        for ieee, device_id in self._devices_of(query):
            args: list[object] = [size, device_id, start, end]
            if kind_id is not None:
                args.append(kind_id)
            series: dict[SeriesKey, SeriesData] = {}

            def data_of(
                kind: int, ieee: str = ieee, series: dict[SeriesKey, SeriesData] = series
            ) -> SeriesData:
                return series.setdefault((ieee, self._label_text[kind]), SeriesData())

            self._stored_summary(db, extra, args, data_of)
            alive = {row[0] for row in db.execute(life_sql, [*args[:4], *life_ids, answer_id])}
            self._open_summary(size, start, end, device_id, kind_id, answer_id, data_of, alive)
            if alive:
                intervals[ieee] = len(alive)
            out.update(series)
        return out, intervals, self._recorded(query.instance_id, size, start, end)

    def _stored_summary(
        self,
        db: sqlite3.Connection,
        extra: str,
        args: list[object],
        data_of: Callable[[int], SeriesData],
    ) -> None:
        """Merge the stored rollups of one device: aggregate, values, histogram."""
        for row in db.execute(ROLLUP_SUM_SQL + extra + " GROUP BY kind_id", args):
            data = data_of(row[0])
            data.unit = self._label_text.get(row[1])
            count, missing, degraded, numeric, total, low, high = row[2:]
            data.summary.merge(
                Aggregate(count, missing, degraded, numeric, total or 0.0, low, high)
            )
        for kind, value_id, number in db.execute(
            ROLLUP_VALUES_SUM_SQL + extra + " GROUP BY kind_id, value_id", args
        ):
            data_of(kind).summary.count_value(self._label_text.get(value_id, "?"), number)
        for kind, index, number in db.execute(
            ROLLUP_HIST_SUM_SQL + extra + " GROUP BY kind_id, class", args
        ):
            data_of(kind).summary.count_class(index, number)

    def _open_summary(
        self,
        size: int,
        start: EpochMs,
        end: EpochMs,
        device_id: int,
        kind_id: int | None,
        answer_id: int,
        data_of: Callable[[int], SeriesData],
        alive: set[EpochMs],
    ) -> None:
        """Merge the open (not yet written) intervals of one device; mark live ones."""
        for bucket, by_device in self._open[size].items():
            if not start <= bucket < end:
                continue
            kinds = by_device.get(device_id, {})
            if any(
                self._label_text[k] in LIFE_SIGN_KINDS or (k == answer_id and e.numeric > 0)
                for k, e in kinds.items()
            ):
                alive.add(bucket)
            for kind, entry in kinds.items():
                if kind_id is not None and kind != kind_id:
                    continue
                data = data_of(kind)
                data.unit = self._label_text.get(entry.unit_id)
                data.summary.merge(entry)

    def _recorded(self, instance_id: str, size: int, start: EpochMs, end: EpochMs) -> int:
        """Recorded intervals: any data of any device of the instance (AZD was running)."""
        db = self._conn()
        recorded: set[EpochMs] = set()
        for _ieee, device_id in self._devices_of(StatsQuery(instance_id, start, end)):
            recorded.update(
                row[0] for row in db.execute(ROLLUP_BUCKETS_SQL, (size, device_id, start, end))
            )
            for bucket, by_device in self._open[size].items():
                if start <= bucket < end and by_device.get(device_id):
                    recorded.add(bucket)
        return len(recorded)

    def _devices_of(self, query: StatsQuery) -> list[tuple[str, int]]:
        """``(ieee, device id)`` of the queried devices, sorted by IEEE."""
        return sorted(
            (ieee, device_id)
            for (instance_id, ieee), device_id in self._device_ids.items()
            if instance_id == query.instance_id and query.ieee in (None, ieee)
        )

    def _kind_filter(self, query: StatsQuery) -> int | None:
        if query.kind is None:
            return None
        return self._label_ids.get(query.kind.value, -1)

    def _raw_series(
        self, series: dict[SeriesKey, SeriesData], query: StatsQuery, start: EpochMs, end: EpochMs
    ) -> None:
        text = self._label_text.get
        kind_id = self._kind_filter(query)
        slices = raw_slices(start, end)
        sql = RAW_SQL.format(slices=",".join("?" * len(slices)))
        sql += (" AND kind_id = ?" if kind_id is not None else "") + " ORDER BY at, id"
        for ieee, device_id in self._devices_of(query):
            args: list[object] = [*slices, device_id, start, end]
            if kind_id is not None:
                args.append(kind_id)
            rows: Iterable[Sequence[Any]] = self._conn().execute(sql, args)
            for kind, at, num, text_id, unit_id, quality_id, reason_id in rows:
                key = (ieee, self._label_text[kind])
                data = series.setdefault(key, SeriesData())
                value = text(text_id) if text_id is not None else num
                quality = text(quality_id) or "good"
                data.unit = text(unit_id)
                data.summary.add(value, quality, data.unit in HISTOGRAM_UNITS)
                reason = text(reason_id) if reason_id is not None else None
                data.add_point(at, value, quality, reason)

    def _rollup_page(
        self, query: StatsQuery, resolution: Resolution, start: EpochMs, end: EpochMs
    ) -> tuple[dict[SeriesKey, SeriesData], str | None]:
        """Read device by device (primary key range scans) until the page is full."""
        after = parse_series_cursor(query.cursor) if query.cursor is not None else None
        kind_id = self._kind_filter(query)
        extra = " AND kind_id = ?" if kind_id is not None else ""
        db = self._conn()
        page: dict[SeriesKey, SeriesData] = {}
        used = 0
        for ieee, device_id in self._devices_of(query):
            if after is not None and ieee < after[0]:
                continue
            args: list[object] = [resolution.bucket_ms, device_id, start, end]
            if kind_id is not None:
                args.append(kind_id)
            series: dict[SeriesKey, SeriesData] = {}
            for row in db.execute(ROLLUP_SQL + extra, args):
                kind, bucket, unit_id = row[:3]
                data = series.setdefault((ieee, self._label_text[kind]), SeriesData())
                data.unit = self._label_text.get(unit_id)
                data.buckets[bucket] = Aggregate(*row[3:])
            for kind, bucket, value_id, number in db.execute(ROLLUP_VALUES_SQL + extra, args):
                data = series.setdefault((ieee, self._label_text[kind]), SeriesData())
                agg = data.buckets.setdefault(bucket, Aggregate())
                value = self._label_text.get(value_id, "?")
                agg.count_value(value, number)
            for kind, bucket, index, number in db.execute(ROLLUP_HIST_SQL + extra, args):
                data = series.setdefault((ieee, self._label_text[kind]), SeriesData())
                agg = data.buckets.setdefault(bucket, Aggregate())
                agg.count_class(index, number)
            self._merge_open(series, ieee, device_id, resolution.bucket_ms, start, end, kind_id)
            for key in sorted(series):
                if after is not None and key < after:
                    continue
                data = series[key]
                if page and used + len(data.buckets) > BUCKET_LIMIT:
                    return page, series_cursor(key)
                for agg in data.buckets.values():
                    data.summary.merge(agg)
                page[key] = data
                used += len(data.buckets)
        return page, None
