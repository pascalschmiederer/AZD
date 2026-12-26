"""Delete everything one instance left in the database (on request, after it was removed).

A mixin of :class:`~azd_core.storage.database.Database`; it runs in the storage worker
thread like everything there. Removing an instance (also reloading its HA entry) keeps
its history; only an explicit request deletes it, in one transaction. Every table that
holds data of an instance is listed in :data:`INSTANCE_DELETES`; a test compares the
list with the schema, so a new table cannot be forgotten.
"""

from __future__ import annotations

import contextlib
import sqlite3

#: Device ids of the instance (``devices`` is keyed by ``instance_id``).
_DEVICES = "SELECT id FROM devices WHERE instance_id = ?"
#: Resolutions of the rollup tables (their key starts with the resolution, so the
#: device can be found by a range scan per resolution instead of a full scan).
_RESOLUTIONS = "resolution IN (300000, 3600000)"

#: ``(table, DELETE statement)`` in a valid order (rows that refer to a device or an
#: event before the device or event). Each statement takes the instance id once.
INSTANCE_DELETES: tuple[tuple[str, str], ...] = (
    ("observations", f"DELETE FROM observations WHERE device_id IN ({_DEVICES})"),
    ("rollups", f"DELETE FROM rollups WHERE {_RESOLUTIONS} AND device_id IN ({_DEVICES})"),
    (
        "rollup_values",
        f"DELETE FROM rollup_values WHERE {_RESOLUTIONS} AND device_id IN ({_DEVICES})",
    ),
    (
        "rollup_hist",
        f"DELETE FROM rollup_hist WHERE {_RESOLUTIONS} AND device_id IN ({_DEVICES})",
    ),
    ("zs_buckets", f"DELETE FROM zs_buckets WHERE device_id IN ({_DEVICES})"),
    ("zs_hours", f"DELETE FROM zs_hours WHERE device_id IN ({_DEVICES})"),
    ("zs_instance", "DELETE FROM zs_instance WHERE instance_id = ?"),
    ("way_times", f"DELETE FROM way_times WHERE device_id IN ({_DEVICES})"),
    ("way_changes", f"DELETE FROM way_changes WHERE device_id IN ({_DEVICES})"),
    ("addresses", f"DELETE FROM addresses WHERE device_id IN ({_DEVICES})"),
    (
        "event_devices",
        "DELETE FROM event_devices WHERE event_id IN (SELECT id FROM events WHERE instance_id = ?)",
    ),
    ("events", "DELETE FROM events WHERE instance_id = ?"),
    ("devices", "DELETE FROM devices WHERE instance_id = ?"),
)
#: Columns that tie a row to an instance, directly or through a device or an event.
INSTANCE_COLUMNS = frozenset({"instance_id", "device_id", "event_id"})


class InstanceTables:
    """Count and delete the rows of one instance (mixin of the database)."""

    _device_ids: dict[tuple[str, str], int]
    _device_keys: dict[int, tuple[str, str]]
    _purged: dict[str, int]
    _counts: dict[str, int] | None

    def _conn(self) -> sqlite3.Connection:
        raise NotImplementedError

    def _load_caches(self) -> None:
        raise NotImplementedError

    def _drop_open_devices(self, device_ids: set[int]) -> None:
        raise NotImplementedError

    def count_instance(self, instance_id: str) -> dict[str, int]:
        """What :meth:`delete_instance` would delete, cheaply and roughly.

        Devices and events are counted exactly (index on the instance). Raw values are
        estimated from the 5-minute rollups since the raw retention (one range scan per
        device instead of a scan of every raw row): values of the open intervals and of
        rollups already gone are missing.
        """
        db = self._conn()
        devices = [row[0] for row in db.execute(_DEVICES, (instance_id,))]
        events = int(
            db.execute(
                "SELECT count(*) FROM events WHERE instance_id = ?", (instance_id,)
            ).fetchone()[0]
        )
        since = self._purged.get("purged_raw", 0)
        observations = 0
        for device_id in devices:
            row = db.execute(
                "SELECT sum(count) FROM rollups WHERE resolution = 300000 AND device_id = ? "
                "AND bucket >= ?",
                (device_id, since - since % 300_000),
            ).fetchone()
            observations += int(row[0] or 0)
        return {"devices": len(devices), "events": events, "observations": observations}

    def instance_ids(self) -> set[str]:
        """Instances with devices or events (index on ``devices`` and ``events``)."""
        rows = self._conn().execute(
            "SELECT DISTINCT instance_id FROM devices UNION SELECT DISTINCT instance_id FROM events"
        )
        return {str(row[0]) for row in rows}

    def delete_instance(self, instance_id: str) -> dict[str, int]:
        """Delete every row of the instance in one transaction; deleted rows per table."""
        db = self._conn()
        device_ids = {row[0] for row in db.execute(_DEVICES, (instance_id,))}
        deleted: dict[str, int] = {}
        db.execute("BEGIN IMMEDIATE")
        try:
            rollups = dict(
                db.execute(
                    f"SELECT resolution, count(*) FROM rollups WHERE {_RESOLUTIONS} "
                    f"AND device_id IN ({_DEVICES}) GROUP BY resolution",
                    (instance_id,),
                ).fetchall()
            )
            for table, sql in INSTANCE_DELETES:
                deleted[table] = db.execute(sql, (instance_id,)).rowcount
            db.execute("COMMIT")
        except BaseException:
            with contextlib.suppress(sqlite3.Error):
                db.execute("ROLLBACK")
            self._load_caches()
            raise
        for device_id in device_ids:
            key = self._device_keys.pop(device_id, None)
            if key is not None:
                self._device_ids.pop(key, None)
        # Open intervals in memory would write the devices' rollups again.
        self._drop_open_devices(device_ids)
        counts = self._counts
        if counts is not None:
            counts["observations"] -= deleted["observations"]
            counts["events"] -= deleted["events"]
            counts["devices"] = len(self._device_ids)
            counts["rollups_5m"] -= int(rollups.get(300_000, 0))
            counts["rollups_1h"] -= int(rollups.get(3_600_000, 0))
        return deleted


__all__ = ["INSTANCE_COLUMNS", "INSTANCE_DELETES", "InstanceTables"]
