"""Response times per way back in the database (schema version 8).

A mixin of :class:`~azd_core.storage.database.Database`; it runs in the storage worker
thread like everything there. Raw values keep the pairing of an answer with its last hop
only as long as they exist (two days), the 5-minute and hourly values lose it. ``way_times``
keeps it as counts per device, hour, last hop, hop count and fine duration class, as long as
the 5-minute values are kept. It is filled from the answers of a batch in the transaction
that writes them, so buffering, retries and pauses are those of the observations.
"""

from __future__ import annotations

import sqlite3
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field

from ..metrics.histogram import fine_class
from ..model import Observation, ObservationKind

HOUR_MS = 3_600_000
#: ``meta`` key: before this time the ways may be missing (deleted, or not stored yet).
PURGED_WAYS = "purged_ways"

WAY_TIMES_UPSERT = (
    "INSERT INTO way_times (hour, device_id, hop_id, hops, class, count) "
    "VALUES (?, ?, ?, ?, ?, ?) "
    "ON CONFLICT (hour, device_id, hop_id, hops, class) "
    "DO UPDATE SET count = count + excluded.count"
)
WAY_CHANGES_UPSERT = (
    "INSERT INTO way_changes (hour, device_id, count) VALUES (?, ?, ?) "
    "ON CONFLICT (hour, device_id) DO UPDATE SET count = count + excluded.count"
)
_INSTANCE_DEVICES = "device_id IN (SELECT id FROM devices WHERE instance_id = ?)"
#: Whole range of hours of the primary key (test: query plan).
WAY_TIMES_SQL = (
    "SELECT device_id, hop_id, hops, class, sum(count) FROM way_times "
    f"WHERE hour >= ? AND hour < ? AND {_INSTANCE_DEVICES} "
    "GROUP BY device_id, hop_id, hops, class"
)
WAY_CHANGES_SQL = (
    "SELECT device_id, sum(count) FROM way_changes "
    f"WHERE hour >= ? AND hour < ? AND {_INSTANCE_DEVICES} GROUP BY device_id"
)


@dataclass(frozen=True, slots=True)
class WayRow:
    """Answers of one device over one last hop in one fine duration class."""

    ieee: str
    #: ``None``: the way of these answers is not known.
    last_hop: str | None
    hops: int | None
    fine_class: int
    count: int


@dataclass(slots=True)
class WayRows:
    """Ways of one instance summed over a period."""

    rows: list[WayRow] = field(default_factory=list)
    #: Changes of the last hop between answers, per device.
    changes: dict[str, int] = field(default_factory=dict)
    #: Before this time the values may be missing.
    purged_before: int = 0


def is_answer(obs: Observation) -> bool:
    """Whether ``obs`` is the response time of an answered request."""
    return obs.kind is ObservationKind.ROUND_TRIP_TIME and isinstance(obs.value, int | float)


class WayTables:
    """Way methods of the database (mixin)."""

    _purged: dict[str, int]
    _device_keys: dict[int, tuple[str, str]]
    _label_text: dict[int, str]
    #: Last hop (label id) of the last answer per device. A restart forgets it; a change
    #: across the restart is then not counted.
    _last_way: dict[int, int]

    def _conn(self) -> sqlite3.Connection:
        raise NotImplementedError

    def _device(self, instance_id: str, ieee: str) -> int:
        raise NotImplementedError

    def _label(self, text: str) -> int:
        raise NotImplementedError

    def _set_purged(self, resolution_key: str, before: int) -> None:
        raise NotImplementedError

    def _write_ways(self, observations: Iterable[Observation]) -> dict[int, int]:
        """Add the answers of a batch; part of the caller's transaction.

        Returns the new last hops, which the caller keeps after the commit.
        """
        times: Counter[tuple[int, int, int, int, int]] = Counter()
        changes: Counter[tuple[int, int]] = Counter()
        last: dict[int, int] = {}
        for obs in observations:
            if not is_answer(obs):
                continue
            assert isinstance(obs.value, int | float)
            device_id = self._device(obs.device.instance_id, obs.device.ieee)
            hour = obs.at - obs.at % HOUR_MS
            hop_id = hops = 0
            if obs.way is not None:
                hop_id, hops = self._label(obs.way[0]), obs.way[1] or 0
                before = last.get(device_id, self._last_way.get(device_id))
                if before is not None and before != hop_id:
                    changes[hour, device_id] += 1
                last[device_id] = hop_id
            times[hour, device_id, hop_id, hops, fine_class(obs.value)] += 1
        db = self._conn()
        if times:
            db.executemany(WAY_TIMES_UPSERT, [(*key, n) for key, n in sorted(times.items())])
        if changes:
            db.executemany(WAY_CHANGES_UPSERT, [(*key, n) for key, n in sorted(changes.items())])
        return last

    def query_ways(self, instance_id: str, start: int, end: int) -> WayRows:
        """Ways of an instance from the hour of ``start`` on."""
        db = self._conn()
        args = (start - start % HOUR_MS, end, instance_id)
        out = WayRows(purged_before=self._purged.get(PURGED_WAYS, 0))
        for device_id, hop_id, hops, cls, count in db.execute(WAY_TIMES_SQL, args):
            key = self._device_keys.get(device_id)
            if key is not None:
                hop = self._label_text.get(hop_id) if hop_id else None
                out.rows.append(WayRow(key[1], hop, hops or None, int(cls), int(count)))
        for device_id, count in db.execute(WAY_CHANGES_SQL, args):
            key = self._device_keys.get(device_id)
            if key is not None:
                out.changes[key[1]] = int(count)
        return out

    def oldest_ways(self) -> int | None:
        """Oldest stored hour (primary key, one lookup)."""
        row = self._conn().execute("SELECT min(hour) FROM way_times").fetchone()
        return None if row[0] is None else int(row[0])

    def delete_ways_before(self, cutoff: int) -> int:
        """Delete at most one day of the oldest hours that end before ``cutoff``."""
        cutoff -= cutoff % HOUR_MS
        oldest = self.oldest_ways()
        if oldest is None or oldest >= cutoff:
            return 0
        before = min(oldest + 24 * HOUR_MS, cutoff)
        db = self._conn()
        db.execute("BEGIN IMMEDIATE")
        try:
            deleted = db.execute("DELETE FROM way_times WHERE hour < ?", (before,)).rowcount
            db.execute("DELETE FROM way_changes WHERE hour < ?", (before,))
            self._set_purged(PURGED_WAYS, before)
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            raise
        return max(deleted, 1)


__all__ = ["PURGED_WAYS", "WayRow", "WayRows", "WayTables", "is_answer"]
