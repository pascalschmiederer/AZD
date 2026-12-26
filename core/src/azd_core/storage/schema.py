"""Versioned database schema with forward migrations (``PRAGMA user_version``).

Rules: a migration is never changed once released; every change of the schema adds
a new function to :data:`MIGRATIONS` and raises :data:`DB_SCHEMA_VERSION`. A database
newer than this code is refused and left untouched (see :class:`StorageError`).
"""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Callable

from ..metrics.histogram import class_index


class StorageError(RuntimeError):
    """The database cannot be used; the message is meant for the user."""


class StorageTooNewError(StorageError):
    """The database was written by a newer AZD; it is left unchanged."""


def _v1(db: sqlite3.Connection) -> None:
    """Base schema: dictionary, devices with address timeline, observations, rollups, events."""
    db.executescript(
        """
        CREATE TABLE meta (key TEXT PRIMARY KEY, value) WITHOUT ROWID;
        CREATE TABLE labels (id INTEGER PRIMARY KEY, text TEXT NOT NULL UNIQUE);
        CREATE TABLE devices (
            id INTEGER PRIMARY KEY,
            instance_id TEXT NOT NULL,
            ieee TEXT NOT NULL,
            name TEXT,
            UNIQUE (instance_id, ieee)
        );
        CREATE TABLE addresses (
            device_id INTEGER NOT NULL REFERENCES devices(id),
            valid_from INTEGER NOT NULL,
            nwk INTEGER NOT NULL,
            valid_to INTEGER,
            PRIMARY KEY (device_id, valid_from)
        ) WITHOUT ROWID;
        CREATE TABLE observations (
            id INTEGER PRIMARY KEY,
            device_id INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            at INTEGER NOT NULL,
            num,
            text_id INTEGER,
            unit_id INTEGER NOT NULL,
            provenance_id INTEGER NOT NULL,
            method_id INTEGER NOT NULL,
            quality_id INTEGER NOT NULL,
            reason_id INTEGER
        );
        CREATE INDEX observations_series ON observations (device_id, kind_id, at);
        CREATE INDEX observations_at ON observations (at);
        CREATE TABLE rollups (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            unit_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            missing INTEGER NOT NULL,
            degraded INTEGER NOT NULL,
            numeric INTEGER NOT NULL,
            total REAL NOT NULL,
            low,
            high,
            PRIMARY KEY (resolution, device_id, kind_id, bucket)
        ) WITHOUT ROWID;
        CREATE TABLE rollup_values (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            value_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (resolution, device_id, kind_id, bucket, value_id)
        ) WITHOUT ROWID;
        CREATE TABLE events (
            seq INTEGER PRIMARY KEY,
            id TEXT NOT NULL UNIQUE,
            instance_id TEXT NOT NULL,
            type TEXT NOT NULL,
            at INTEGER NOT NULL,
            certainty TEXT NOT NULL,
            summary TEXT NOT NULL,
            devices TEXT NOT NULL,
            details TEXT NOT NULL,
            correlation_id TEXT
        );
        CREATE INDEX events_at ON events (at, id);
        CREATE INDEX events_instance ON events (instance_id, at, id);
        """
    )


def _v2(db: sqlite3.Connection) -> None:
    """Index of affected devices per event, filled from the JSON column of v1."""
    db.executescript(
        """
        CREATE TABLE event_devices (
            ieee TEXT NOT NULL,
            event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            PRIMARY KEY (ieee, event_id)
        ) WITHOUT ROWID;
        CREATE INDEX event_devices_event ON event_devices (event_id);
        """
    )
    rows = db.execute("SELECT id, devices FROM events").fetchall()
    db.executemany(
        "INSERT OR IGNORE INTO event_devices (ieee, event_id) VALUES (?, ?)",
        [(ieee, event_id) for event_id, devices in rows for ieee in json.loads(devices)],
    )


def _v3(db: sqlite3.Connection) -> None:
    """Rollup keys ordered ``(resolution, device_id, bucket, ...)``.

    A time range of one device is then a single range scan of the primary key, for
    queries as well as for retention; v2 had ``kind_id`` before ``bucket``.
    """
    db.executescript(
        """
        CREATE TABLE rollups_v3 (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            unit_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            missing INTEGER NOT NULL,
            degraded INTEGER NOT NULL,
            numeric INTEGER NOT NULL,
            total REAL NOT NULL,
            low,
            high,
            PRIMARY KEY (resolution, device_id, bucket, kind_id)
        ) WITHOUT ROWID;
        INSERT INTO rollups_v3 (resolution, device_id, bucket, kind_id, unit_id, count,
            missing, degraded, numeric, total, low, high)
            SELECT resolution, device_id, bucket, kind_id, unit_id, count, missing, degraded,
            numeric, total, low, high FROM rollups;
        DROP TABLE rollups;
        ALTER TABLE rollups_v3 RENAME TO rollups;
        CREATE TABLE rollup_values_v3 (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            value_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (resolution, device_id, bucket, kind_id, value_id)
        ) WITHOUT ROWID;
        INSERT INTO rollup_values_v3 (resolution, device_id, bucket, kind_id, value_id, count)
            SELECT resolution, device_id, bucket, kind_id, value_id, count FROM rollup_values;
        DROP TABLE rollup_values;
        ALTER TABLE rollup_values_v3 RENAME TO rollup_values;
        """
    )


def _v4(db: sqlite3.Connection) -> None:
    """Duration histograms of the rollups: count per duration class.

    Same key order as ``rollup_values``. Written rollups whose raw values still exist
    in full (intervals starting at or after ``purged_raw``) get their histogram from
    the raw durations; older rollups get none, and percentiles over them are marked as
    incomplete (``histogram_count`` below ``numeric_count``).
    """
    db.executescript(
        """
        CREATE TABLE rollup_hist (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            class INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (resolution, device_id, bucket, kind_id, class)
        ) WITHOUT ROWID;
        """
    )
    unit = db.execute("SELECT id FROM labels WHERE text = 'ms'").fetchone()
    if unit is None:
        return
    row = db.execute("SELECT value FROM meta WHERE key = 'purged_raw'").fetchone()
    purged_raw = int(row[0]) if row is not None else 0
    counts: dict[tuple[int, int, int, int, int], int] = {}
    for size in (300_000, 3_600_000):
        first = -(-purged_raw // size) * size  # first interval with all raw values
        rows = db.execute(
            "SELECT device_id, kind_id, at, num FROM observations "
            "WHERE unit_id = ? AND num IS NOT NULL AND at >= ?",
            (unit[0], first),
        )
        for device_id, kind_id, at, num in rows:
            key = (size, device_id, at - at % size, kind_id, class_index(num))
            counts[key] = counts.get(key, 0) + 1
    db.executemany(
        "INSERT INTO rollup_hist (resolution, device_id, bucket, kind_id, class, count) "
        "SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM rollups WHERE resolution = ? "
        "AND device_id = ? AND bucket = ? AND kind_id = ?)",
        [(*key, n, *key[:4]) for key, n in counts.items()],
    )


#: Width of the time slices that lead the raw index of schema version 5. Part of the
#: schema (written out in ``_v5``, which never changes): the index expression and every
#: query using it must spell ``at / 120000``.
RAW_SLICE_MS = 120_000


def _v5(db: sqlite3.Connection) -> None:
    """Raw index led by a two-minute time slice: ``(at / 120000, device_id,
    kind_id)`` instead of ``(device_id, kind_id, at)``.

    With the series first, every write touched one index page per active series all
    over the index, and deleting the oldest rows did the same at the other end; at the
    load target that was most of the bytes written. Now a write only touches the pages
    of the current slice, and deleting old rows removes whole slices from the front.
    Queries of one device look up each slice of their range (``RAW_SQL``); ``at`` is
    left out of the index (entries of a series in a slice follow the row id, i.e. the
    order of writing), the exact range is checked on the rows, which the query reads
    anyway. That keeps an entry smaller than the old one.
    """
    db.executescript(
        """
        DROP INDEX observations_series;
        CREATE INDEX observations_slice ON observations (at / 120000, device_id, kind_id);
        """
    )


def _v6(db: sqlite3.Connection) -> None:
    """History of the ZeroStack coordinator telemetry in 5-minute buckets.

    ``zs_buckets`` per device, ``zs_instance`` per instance. The bucket leads the key
    (as the time slice leads the raw index since version 5): a write only touches the
    pages of the newest buckets and retention deletes from the front; one device is read
    bucket by bucket (``ZS_DEVICE_SQL``). Columns without type keep small integers small;
    sums are 0, not NULL, which SQLite stores without payload.
    """
    db.executescript(
        """
        CREATE TABLE zs_buckets (
            bucket INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            n, sent, fail, noack, aps, mac1, mac2, mac3,
            rssi_n, rssi_sum, rssi_min,
            dup_aps, dup_nwk,
            topo_n, topo_rssi_sum, topo_rssi_min, topo_lqi_sum, topo_lqi_min, topo_direct,
            topo_hop_id,
            PRIMARY KEY (bucket, device_id)
        ) WITHOUT ROWID;
        CREATE TABLE zs_instance (
            bucket INTEGER NOT NULL,
            instance_id TEXT NOT NULL,
            dup_overflow, topo_reads, topo_entries,
            PRIMARY KEY (bucket, instance_id)
        ) WITHOUT ROWID;
        """
    )


#: Width of the hourly ZeroStack sums of schema version 7 (written out in ``_v7``).
ZS_HOUR_MS = 3_600_000
#: ``meta`` key: ZeroStack buckets before this time are also summed in ``zs_hours``.
ZS_HOURS_UNTIL = "zs_hours_until"


def _v7(db: sqlite3.Connection) -> None:
    """Hourly sums of the ZeroStack history, and buckets the storage could not keep.

    ``zs_hours`` holds per device and closed hour the sums and minimums of its twelve
    5-minute buckets: the 7- and 14-day views of all devices read one row per device and
    hour instead of twelve (measured with 100 devices over 14 days: 0.7 s before).
    Buckets before ``meta.zs_hours_until`` are in both tables; later windows of such a
    bucket are added to both in the same transaction. Existing complete hours are summed
    here, up to the hour of the newest bucket; the first write after the migration
    continues from there. ``zs_instance.dropped`` counts buckets lost by the storage, so
    the history shows the gap.
    """
    db.executescript(
        """
        CREATE TABLE zs_hours (
            hour INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            n, sent, fail, noack, aps, mac1, mac2, mac3,
            rssi_n, rssi_sum, rssi_min,
            dup_aps, dup_nwk,
            topo_n, topo_rssi_sum, topo_rssi_min, topo_lqi_sum, topo_lqi_min, topo_direct,
            PRIMARY KEY (hour, device_id)
        ) WITHOUT ROWID;
        ALTER TABLE zs_instance ADD COLUMN dropped DEFAULT 0;
        """
    )
    newest = db.execute("SELECT max(bucket) FROM zs_buckets").fetchone()[0]
    if newest is None:
        return
    until = int(newest) - int(newest) % ZS_HOUR_MS
    db.execute(
        "INSERT INTO zs_hours SELECT bucket - bucket % 3600000 AS h, device_id, "
        "sum(n), sum(sent), sum(fail), sum(noack), sum(aps), sum(mac1), sum(mac2), sum(mac3), "
        "sum(rssi_n), sum(rssi_sum), min(rssi_min), sum(dup_aps), sum(dup_nwk), sum(topo_n), "
        "sum(topo_rssi_sum), min(topo_rssi_min), sum(topo_lqi_sum), min(topo_lqi_min), "
        "sum(topo_direct) FROM zs_buckets WHERE bucket < ? GROUP BY h, device_id",
        (until,),
    )
    db.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (ZS_HOURS_UNTIL, until))


def _v8(db: sqlite3.Connection) -> None:
    """Response times per way back (``storage/ways_db.py``): answers per hour, device, last
    hop, hop count and fine duration class, and how often the last hop changed.

    The hour leads the key like in ``zs_buckets``. ``hop_id`` and ``hops`` are 0 when they
    are not known. Older answers are not filled in: ``purged_ways`` says from when on the
    ways are stored.
    """
    db.executescript(
        """
        CREATE TABLE way_times (
            hour INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            hop_id INTEGER NOT NULL,
            hops INTEGER NOT NULL,
            class INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (hour, device_id, hop_id, hops, class)
        ) WITHOUT ROWID;
        CREATE TABLE way_changes (
            hour INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (hour, device_id)
        ) WITHOUT ROWID;
        """
    )
    newest = db.execute("SELECT max(at) FROM observations").fetchone()[0]
    if newest is not None:
        db.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES ('purged_ways', ?)",
            (int(newest) + 1,),
        )


#: Migration ``i`` lifts a database from version ``i`` to ``i + 1``.
MIGRATIONS: tuple[Callable[[sqlite3.Connection], None], ...] = (
    _v1,
    _v2,
    _v3,
    _v4,
    _v5,
    _v6,
    _v7,
    _v8,
)
DB_SCHEMA_VERSION = len(MIGRATIONS)


def schema_version(db: sqlite3.Connection) -> int:
    """Version stored in the database file (``0`` for a new, empty file)."""
    row = db.execute("PRAGMA user_version").fetchone()
    return int(row[0])


def check_version(db: sqlite3.Connection, path: str) -> int:
    """Return the stored version; refuse a database written by a newer AZD."""
    version = schema_version(db)
    if version > DB_SCHEMA_VERSION:
        raise StorageTooNewError(
            f"{path}: database schema version {version} is newer than this AZD supports "
            f"({DB_SCHEMA_VERSION}). Update AZD or restore a matching backup; "
            "the file was not changed."
        )
    return version


def migrate(db: sqlite3.Connection, target: int = DB_SCHEMA_VERSION) -> list[int]:
    """Apply missing migrations up to ``target``, each in its own transaction.

    Returns the versions reached. A failing step is rolled back completely and the
    database stays at the previous version.
    """
    reached = []
    version = schema_version(db)
    while version < target:
        db.execute("BEGIN IMMEDIATE")
        try:
            MIGRATIONS[version](db)
            db.execute(f"PRAGMA user_version = {version + 1}")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        version += 1
        reached.append(version)
    return reached
