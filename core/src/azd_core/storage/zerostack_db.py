"""ZeroStack history in the database (schema versions 6 and 7): writing, reading, deleting.

A mixin of :class:`~azd_core.storage.database.Database`; it runs in the storage worker
thread like everything there. Layout and reasons: ``schema._v6``, ``schema._v7`` and
docs/DATENMODELL.md, "ZeroStack-Verlauf".
"""

from __future__ import annotations

import sqlite3
from collections.abc import Sequence

from ..zerostack.history import (
    BUCKET_MS,
    CLOSE_DELAY_MS,
    DEVICE_MINS,
    DEVICE_SUMS,
    HOUR_MS,
    INSTANCE_MAXS,
    INSTANCE_SUMS,
    ZsBucket,
    ZsQuery,
    ZsRows,
    bucket_of,
    merge_values,
)
from .schema import ZS_HOURS_UNTIL

#: ``meta`` key: before this time ZeroStack buckets may have been deleted.
PURGED_ZS = "purged_zs"

_DEVICE_COLUMNS = (*DEVICE_SUMS, *DEVICE_MINS)
_MERGE_DEVICE = (
    ", ".join(f"{c} = {c} + excluded.{c}" for c in DEVICE_SUMS)
    + ", "
    + ", ".join(
        f"{c} = min(coalesce({c}, excluded.{c}), coalesce(excluded.{c}, {c}))" for c in DEVICE_MINS
    )
)
#: Adds a bucket to the stored one (late windows, or a bucket written early).
ZS_DEVICE_UPSERT = (
    f"INSERT INTO zs_buckets (bucket, device_id, {', '.join(_DEVICE_COLUMNS)}, topo_hop_id) "
    f"VALUES ({', '.join('?' * (len(_DEVICE_COLUMNS) + 3))}) "
    f"ON CONFLICT (bucket, device_id) DO UPDATE SET {_MERGE_DEVICE}, "
    "topo_hop_id = coalesce(excluded.topo_hop_id, topo_hop_id)"
)
#: Adds a late bucket of an hour already summed to that hour.
ZS_HOUR_UPSERT = (
    f"INSERT INTO zs_hours (hour, device_id, {', '.join(_DEVICE_COLUMNS)}) "
    f"VALUES ({', '.join('?' * (len(_DEVICE_COLUMNS) + 2))}) "
    f"ON CONFLICT (hour, device_id) DO UPDATE SET {_MERGE_DEVICE}"
)
_SUM_DEVICE = ", ".join([*(f"sum({c})" for c in DEVICE_SUMS), *(f"min({c})" for c in DEVICE_MINS)])
#: Sums the closed hours ``[?, ?)`` of every device into ``zs_hours`` (once per hour).
ZS_HOURS_FROM_BUCKETS = (
    f"INSERT INTO zs_hours (hour, device_id, {', '.join(_DEVICE_COLUMNS)}) "
    f"SELECT bucket - bucket % {HOUR_MS} AS h, device_id, {_SUM_DEVICE} FROM zs_buckets "
    "WHERE bucket >= ? AND bucket < ? GROUP BY h, device_id "
    f"ON CONFLICT (hour, device_id) DO UPDATE SET {_MERGE_DEVICE}"
)
_INSTANCE_COLUMNS = (*INSTANCE_SUMS, *INSTANCE_MAXS)
ZS_INSTANCE_UPSERT = (
    f"INSERT INTO zs_instance (bucket, instance_id, {', '.join(_INSTANCE_COLUMNS)}) "
    f"VALUES ({', '.join('?' * (len(_INSTANCE_COLUMNS) + 2))}) "
    "ON CONFLICT (bucket, instance_id) DO UPDATE SET "
    + ", ".join(f"{c} = {c} + excluded.{c}" for c in INSTANCE_SUMS)
    + ", "
    + ", ".join(f"{c} = max({c}, excluded.{c})" for c in INSTANCE_MAXS)
)
_SELECT_DEVICE = ", ".join(_DEVICE_COLUMNS)
#: One device: each bucket of the range looked up in the primary key ``(bucket,
#: device_id)`` instead of reading the buckets of every device (test: query plan).
ZS_DEVICE_SQL = (
    "WITH RECURSIVE b(x) AS (SELECT ? UNION ALL SELECT x + ? FROM b WHERE x + ? < ?) "
    f"SELECT z.bucket, {_SELECT_DEVICE}, topo_hop_id FROM b "
    "JOIN zs_buckets z ON z.bucket = b.x AND z.device_id = ? ORDER BY z.bucket"
)
_INSTANCE_DEVICES = "device_id IN (SELECT id FROM devices WHERE instance_id = ?)"
#: All devices of an instance: summed per bucket, and per device over the range.
ZS_SERIES_SQL = (
    f"SELECT bucket, {_SUM_DEVICE} FROM zs_buckets "
    f"WHERE bucket >= ? AND bucket < ? AND {_INSTANCE_DEVICES} GROUP BY bucket ORDER BY bucket"
)
ZS_DEVICES_SQL = (
    f"SELECT device_id, {_SUM_DEVICE} FROM zs_buckets "
    f"WHERE bucket >= ? AND bucket < ? AND {_INSTANCE_DEVICES} GROUP BY device_id"
)
#: The same from the hourly sums (closed hours of all devices, 7 and 14 days).
ZS_HOUR_SERIES_SQL = (
    f"SELECT hour, {_SUM_DEVICE} FROM zs_hours "
    f"WHERE hour >= ? AND hour < ? AND {_INSTANCE_DEVICES} GROUP BY hour ORDER BY hour"
)
ZS_HOUR_DEVICES_SQL = (
    f"SELECT device_id, {_SUM_DEVICE} FROM zs_hours "
    f"WHERE hour >= ? AND hour < ? AND {_INSTANCE_DEVICES} GROUP BY device_id"
)
ZS_INSTANCE_SQL = (
    f"SELECT bucket, {', '.join(_INSTANCE_COLUMNS)} FROM zs_instance "
    "WHERE bucket >= ? AND bucket < ? AND instance_id = ? ORDER BY bucket"
)


def _values(columns: Sequence[str], row: Sequence[object]) -> dict[str, int]:
    return {c: int(v) for c, v in zip(columns, row, strict=True) if isinstance(v, int)}


class ZeroStackTables:
    """ZeroStack history methods of the database (mixin)."""

    _purged: dict[str, int]
    _device_ids: dict[tuple[str, str], int]
    _device_keys: dict[int, tuple[str, str]]
    _label_text: dict[int, str]

    def _conn(self) -> sqlite3.Connection:
        raise NotImplementedError

    def _device(self, instance_id: str, ieee: str) -> int:
        raise NotImplementedError

    def _label(self, text: str) -> int:
        raise NotImplementedError

    def _set_purged(self, resolution_key: str, before: int) -> None:
        raise NotImplementedError

    def _zs_hours_until(self) -> int | None:
        row = (
            self._conn()
            .execute("SELECT value FROM meta WHERE key = ?", (ZS_HOURS_UNTIL,))
            .fetchone()
        )
        return None if row is None else int(row[0])

    def _write_zerostack(self, rows: Sequence[ZsBucket], now: int | None) -> None:
        """Add the buckets to the stored ones; part of the caller's transaction.

        A bucket of an hour already summed is added to ``zs_hours`` as well. Hours that
        ended at least ``CLOSE_DELAY_MS`` before ``now`` are then summed once from the
        stored buckets (``zs_hours_until`` moves on); without ``now`` nothing is summed.
        """
        db = self._conn()
        until = self._zs_hours_until()
        for row in rows:
            if row.instance_level:
                db.execute(
                    ZS_INSTANCE_UPSERT,
                    (
                        row.bucket,
                        row.instance_id,
                        *(row.values.get(c, 0) for c in _INSTANCE_COLUMNS),
                    ),
                )
                continue
            if row.ieee is None:
                continue  # a sum over devices is never stored
            device_id = self._device(row.instance_id, row.ieee)
            values = (
                *(row.values.get(c, 0) for c in DEVICE_SUMS),
                *(row.values.get(c) for c in DEVICE_MINS),
            )
            hop = None if row.last_hop is None else self._label(row.last_hop)
            db.execute(ZS_DEVICE_UPSERT, (row.bucket, device_id, *values, hop))
            if until is not None and row.bucket < until:
                db.execute(ZS_HOUR_UPSERT, (row.bucket - row.bucket % HOUR_MS, device_id, *values))
        if now is None:
            return
        ready = now - CLOSE_DELAY_MS
        ready -= ready % HOUR_MS
        start = until
        if start is None:
            oldest = self.oldest_zerostack()
            start = ready if oldest is None else oldest - oldest % HOUR_MS
        if ready <= start:
            return
        db.execute(ZS_HOURS_FROM_BUCKETS, (start, ready))
        db.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (ZS_HOURS_UNTIL, ready)
        )

    def query_zerostack(self, query: ZsQuery) -> ZsRows:
        """Stored buckets of ``query`` (5 minutes; summed over the devices without ieee).

        Without ``ieee`` and with an hourly ``size``, the closed hours come from the
        hourly sums (one row per device and hour) and only the rest from the buckets.
        """
        db = self._conn()
        start = bucket_of(query.start)
        end = query.end
        out = ZsRows(purged_before=self._purged.get(PURGED_ZS, 0))
        if query.ieee is not None:
            device_id = self._device_ids.get((query.instance_id, query.ieee))
            if device_id is not None and start < end:
                for row in db.execute(ZS_DEVICE_SQL, (start, BUCKET_MS, BUCKET_MS, end, device_id)):
                    bucket = ZsBucket(
                        query.instance_id,
                        query.ieee,
                        int(row[0]),
                        _values(_DEVICE_COLUMNS, row[1:-1]),
                    )
                    hop = row[-1]
                    if isinstance(hop, int):
                        bucket.last_hop = self._label_text.get(hop)
                        bucket.last_hop_at = bucket.bucket
                    out.series.append(bucket)
        else:
            split = start
            if query.size % HOUR_MS == 0 and start % HOUR_MS == 0:
                until = self._zs_hours_until() or start
                split = max(start, min(until, end - end % HOUR_MS))
            parts = [(ZS_SERIES_SQL, ZS_DEVICES_SQL, split, end)]
            if split > start:
                parts.insert(0, (ZS_HOUR_SERIES_SQL, ZS_HOUR_DEVICES_SQL, start, split))
            for series_sql, devices_sql, begin, stop in parts:
                args = (begin, stop, query.instance_id)
                for row in db.execute(series_sql, args):
                    out.series.append(
                        ZsBucket(
                            query.instance_id, None, int(row[0]), _values(_DEVICE_COLUMNS, row[1:])
                        )
                    )
                for row in db.execute(devices_sql, args):
                    key = self._device_keys.get(int(row[0]))
                    if key is not None:
                        merge_values(
                            out.devices.setdefault(key[1], {}),
                            _values(_DEVICE_COLUMNS, row[1:]),
                            instance=False,
                        )
        for row in db.execute(ZS_INSTANCE_SQL, (start, end, query.instance_id)):
            out.instance.append(
                ZsBucket(
                    query.instance_id,
                    None,
                    int(row[0]),
                    _values(_INSTANCE_COLUMNS, row[1:]),
                    instance_level=True,
                )
            )
        return out

    def delete_zerostack_before(self, cutoff: int) -> int:
        """Delete at most one hour of the oldest buckets older than ``cutoff``.

        An hourly sum goes with the last of its buckets, i.e. only when its whole hour
        lies before the deleted range's end.
        """
        db = self._conn()
        oldest = db.execute(
            "SELECT min(m) FROM (SELECT min(bucket) AS m FROM zs_buckets "
            "UNION ALL SELECT min(bucket) FROM zs_instance)"
        ).fetchone()[0]
        hour = db.execute("SELECT min(hour) FROM zs_hours").fetchone()[0]
        candidates = []
        if oldest is not None and oldest < cutoff:
            candidates.append(int(oldest))
        if hour is not None and hour + HOUR_MS <= cutoff:
            candidates.append(int(hour))
        if not candidates:
            return 0
        before = min(min(candidates) + HOUR_MS, cutoff)
        db.execute("BEGIN IMMEDIATE")
        try:
            deleted = db.execute("DELETE FROM zs_buckets WHERE bucket < ?", (before,)).rowcount
            deleted += db.execute("DELETE FROM zs_instance WHERE bucket < ?", (before,)).rowcount
            deleted += db.execute(
                "DELETE FROM zs_hours WHERE hour <= ?", (before - HOUR_MS,)
            ).rowcount
            self._set_purged(PURGED_ZS, before)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        return max(deleted, 1)

    def oldest_zerostack(self) -> int | None:
        """Start of the oldest stored bucket (primary key, one lookup)."""
        row = self._conn().execute("SELECT min(bucket) FROM zs_buckets").fetchone()
        return None if row[0] is None else int(row[0])


__all__ = ["PURGED_ZS", "ZeroStackTables"]
