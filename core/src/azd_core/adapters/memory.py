"""Bounded in-memory configuration and storage for tests, replay and the command line.

:class:`MemoryStorage` fulfils the full ``Storage`` port with the same query
semantics as the SQLite storage (shared code in ``azd_core.storage.aggregate``),
but keeps nothing across processes, has no rollups (statistics are computed from
the raw ring buffer) and applies no time-based retention: the ring buffers drop the
oldest entries when full. The one exception: a replay of an export stores the export's
statistics buckets as given (:meth:`MemoryStorage.import_aggregates`), because their raw
values are not part of the file.
"""

from __future__ import annotations

import copy
import heapq
import itertools
from collections import Counter, deque
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import replace
from typing import Any

from ..config import StorageSettings
from ..metrics.histogram import HISTOGRAM_UNITS, fine_class
from ..model import (
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
    EpochMs,
    EventPage,
    EventQuery,
    EventType,
    Observation,
    Resolution,
    StatsQuery,
    StatsResult,
    event_cursor,
    parse_event_cursor,
)
from ..ports import EventHandler
from ..storage.aggregate import (
    ANSWER_KIND,
    GAP_LIMIT,
    LIFE_SIGN_KINDS,
    Aggregate,
    SeriesData,
    SeriesKey,
    aligned_range,
    bucket_start,
    build_result,
    check_query,
    choose_resolution,
    group_slices,
    page_series,
    slice_ms,
)
from ..storage.ways_db import HOUR_MS, WayRow, WayRows, is_answer
from ..zerostack.history import ZsBucket, ZsQuery, ZsRows, select_rows
from .replay_stored import StoredAggregate


class MemoryConfigStore:
    """Keeps configuration data in memory."""

    def __init__(self, data: Mapping[str, Any] | None = None) -> None:
        self._data = copy.deepcopy(dict(data)) if data is not None else None

    async def load(self) -> Mapping[str, Any] | None:
        """Return a copy of the stored data."""
        return copy.deepcopy(self._data)

    async def save(self, data: Mapping[str, Any]) -> None:
        """Replace the stored data."""
        self._data = copy.deepcopy(dict(data))


class MemoryStorage:
    """Ring buffers; the oldest entries are dropped and counted when full."""

    def __init__(self, max_observations: int = 100_000, max_events: int = 10_000) -> None:
        self.observations: deque[Observation] = deque(maxlen=max_observations)
        self.events: deque[DiagnosticEvent] = deque(maxlen=max_events)
        self.devices: dict[DeviceKey, DeviceSnapshot] = {}
        self.dropped_observations = 0
        self.dropped_events = 0
        #: Observations before this time may be missing (dropped from the ring buffer).
        self.purged_before = 0
        self.settings = StorageSettings()
        #: ZeroStack buckets by key, merged like the database rows; oldest dropped first.
        self.zerostack: dict[tuple[str, str | None, int, bool], ZsBucket] = {}
        self.max_zerostack = max_observations
        self.zerostack_purged_before = 0
        #: Statistics buckets of a replayed export: (instance, ieee, kind) -> rows.
        self.aggregates: dict[tuple[str, str, str], list[tuple[EpochMs, str, Aggregate]]] = {}
        #: Raw values before this time are not stored (only imported statistics).
        self.raw_purged_before = 0

    def configure(self, settings: StorageSettings) -> None:
        """Remember the settings; the ring buffers keep their fixed size."""
        self.settings = settings

    async def open(self) -> list[DeviceSnapshot]:
        """Return the devices saved in this object (survives a core restart in-process)."""
        return list(self.devices.values())

    async def run(self, publish: EventHandler) -> None:
        """Nothing to write in the background."""

    async def flush(self) -> None:
        """Nothing is buffered."""

    async def pause(self) -> None:
        """Nothing to pause."""

    async def resume(self) -> None:
        """Nothing to resume."""

    async def close(self) -> None:
        """Nothing to release."""

    async def append_observations(self, observations: Sequence[Observation]) -> None:
        """Store observations, counting what falls out of the buffer."""
        maxlen = self.observations.maxlen or 0
        overflow = len(self.observations) + len(observations) - maxlen
        if overflow > 0:
            self.dropped_observations += overflow
            evicted = list(itertools.islice(self.observations, min(overflow, maxlen)))
            evicted += list(observations[: max(0, overflow - len(self.observations))])
            self.purged_before = max(self.purged_before, *(o.at + 1 for o in evicted))
        self.observations.extend(observations)

    def import_aggregates(self, rows: Sequence[StoredAggregate], instance_id: str) -> None:
        """Store statistics buckets of a replayed export (no raw values exist for them).

        Queries in 5-minute or hourly resolution add them to their bucket like the
        rollups of the database; raw values count as deleted up to the latest of them,
        so the automatic resolution picks the rolled-up one, as after the raw retention.
        """
        for row in rows:
            key = (instance_id, row.ieee, row.kind.value)
            self.aggregates.setdefault(key, []).append((row.at, row.unit.value, row.aggregate))
            self.raw_purged_before = max(self.raw_purged_before, row.at + 1)

    async def append_events(self, events: Sequence[DiagnosticEvent]) -> None:
        """Store events, counting what falls out of the buffer."""
        maxlen = self.events.maxlen or 0
        self.dropped_events += max(0, len(self.events) + len(events) - maxlen)
        self.events.extend(events)

    def append_zerostack(self, rows: Sequence[ZsBucket]) -> None:
        """Add closed ZeroStack buckets to the stored ones."""
        for row in rows:
            if row.ieee is None and not row.instance_level:
                continue  # a sum over devices is never stored
            key = (row.instance_id, row.ieee, row.bucket, row.instance_level)
            stored = self.zerostack.get(key)
            if stored is None:
                stored = self.zerostack[key] = ZsBucket(
                    row.instance_id, row.ieee, row.bucket, instance_level=row.instance_level
                )
            stored.add(row)
        excess = len(self.zerostack) - self.max_zerostack
        if excess > 0:
            # One pass over the keys per call, not one per evicted bucket.
            for oldest in heapq.nsmallest(excess, self.zerostack, key=lambda k: k[2]):
                self.zerostack_purged_before = max(self.zerostack_purged_before, oldest[2] + 1)
                del self.zerostack[oldest]

    async def query_zerostack(self, query: ZsQuery) -> ZsRows:
        """Stored ZeroStack buckets, same layout as the database."""
        return select_rows(self.zerostack.values(), query, self.zerostack_purged_before)

    async def query_ways(self, instance_id: str, start: EpochMs, end: EpochMs) -> WayRows:
        """The ways of the buffered answers, same layout as the database."""
        out = WayRows(purged_before=self.purged_before)
        counts: Counter[tuple[str, str | None, int | None, int]] = Counter()
        last: dict[str, str] = {}
        for obs in self.observations:
            if obs.device.instance_id != instance_id or not is_answer(obs):
                continue
            if not start - start % HOUR_MS <= obs.at < end:
                continue
            assert isinstance(obs.value, int | float)
            ieee = obs.device.ieee
            hop, hops = obs.way or (None, None)
            counts[ieee, hop, hops, fine_class(obs.value)] += 1
            if hop is not None:
                if last.get(ieee, hop) != hop:
                    out.changes[ieee] = out.changes.get(ieee, 0) + 1
                last[ieee] = hop
        out.rows = [WayRow(*key, count) for key, count in counts.items()]
        return out

    async def save_devices(self, devices: Sequence[DeviceSnapshot]) -> None:
        """Keep the newest state of every device."""
        for snapshot in devices:
            self.devices[snapshot.key] = snapshot

    async def count_instance(self, instance_id: str) -> dict[str, int]:
        """Entries :meth:`delete_instance` would delete."""
        return {
            "devices": sum(k.instance_id == instance_id for k in self.devices),
            "events": sum(e.instance_id == instance_id for e in self.events),
            "observations": sum(o.device.instance_id == instance_id for o in self.observations)
            + sum(len(rows) for key, rows in self.aggregates.items() if key[0] == instance_id),
        }

    async def instance_ids(self) -> set[str]:
        """Instances with stored devices or events."""
        return {k.instance_id for k in self.devices} | {e.instance_id for e in self.events}

    async def delete_instance(self, instance_id: str) -> dict[str, int]:
        """Drop every entry of an instance; deleted entries per kind."""
        counts = await self.count_instance(instance_id)
        kept_obs = [o for o in self.observations if o.device.instance_id != instance_id]
        self.observations = deque(kept_obs, maxlen=self.observations.maxlen)
        kept_events = [e for e in self.events if e.instance_id != instance_id]
        self.events = deque(kept_events, maxlen=self.events.maxlen)
        self.devices = {k: v for k, v in self.devices.items() if k.instance_id != instance_id}
        self.aggregates = {k: v for k, v in self.aggregates.items() if k[0] != instance_id}
        zs = {k: v for k, v in self.zerostack.items() if k[0] != instance_id}
        counts["zerostack"] = len(self.zerostack) - len(zs)
        self.zerostack = zs
        return counts

    def stats(self) -> dict[str, Any]:
        """Buffer fill levels and dropped entries."""
        return {
            "backend": "memory",
            "observations": len(self.observations),
            "events": len(self.events),
            "devices": len(self.devices),
            "dropped_observations": self.dropped_observations,
            "dropped_events": self.dropped_events,
        }

    async def recent_events(self, instance_id: str | None, limit: int) -> list[DiagnosticEvent]:
        """Return the newest events first."""
        page = await self.list_events(EventQuery(instance_id=instance_id, limit=max(0, limit)))
        return page.events

    async def list_events(self, query: EventQuery) -> EventPage:
        """One page of events, ordered like the SQLite storage: ``(at, id)`` descending."""
        after = parse_event_cursor(query.cursor) if query.cursor is not None else None
        found = sorted(
            (
                e
                for e in self.events
                if query.matches(e) and (after is None or (e.at, e.id) < after)
            ),
            key=lambda e: (e.at, e.id),
            reverse=True,
        )
        page = found[: query.limit]
        more = len(found) > query.limit
        return EventPage(page, event_cursor(page[-1]) if more and page else None)

    async def query_stats(self, query: StatsQuery) -> StatsResult:
        """Statistics computed from the raw ring buffer, same layout as the database."""
        check_query(query)
        purged = dict.fromkeys(Resolution, self.purged_before)
        purged[Resolution.RAW] = max(self.purged_before, self.raw_purged_before)
        resolution = choose_resolution(query, purged)
        start, end = aligned_range(query, resolution)
        size = resolution.bucket_ms
        series: dict[SeriesKey, SeriesData] = {}
        selected = sorted(
            (
                o
                for o in self.observations
                if o.device.instance_id == query.instance_id
                and query.ieee in (None, o.device.ieee)
                and query.kind in (None, o.kind)
                and start <= o.at < end
            ),
            key=lambda o: o.at,
        )
        for obs in selected:
            data = series.setdefault((obs.device.ieee, obs.kind.value), SeriesData())
            data.unit = obs.unit.value
            hist = obs.unit.value in HISTOGRAM_UNITS
            data.summary.add(obs.value, obs.quality.value, hist)
            if size:
                bucket = data.buckets.setdefault(bucket_start(obs.at, size), Aggregate())
                bucket.add(obs.value, obs.quality.value, hist)
            else:
                data.add_point(obs.at, obs.value, obs.quality.value, obs.unavailable_reason)
        if size:
            for (ieee, kind), unit, at, aggregate in self._imported(query, start, end):
                data = series.setdefault((ieee, kind), SeriesData())
                data.unit = unit
                data.buckets.setdefault(bucket_start(at, size), Aggregate()).merge(aggregate)
        gaps = sorted(
            (
                e
                for e in self.events
                if e.type is EventType.DATA_GAP
                and e.instance_id == query.instance_id
                and e.at < end
                and (e.at >= start or _gap_end(e) >= start)
            ),
            key=lambda e: e.at,
        )[:GAP_LIMIT]
        device_intervals: dict[str, int] | None = None
        recorded: int | None = None
        slice_devices: dict[str, int] | None = None
        if query.summary_only:
            page, next_cursor = series, None
            device_intervals, recorded = self._intervals(query, start, end, size)
        elif query.max_slices is not None:
            width = slice_ms(start, end, size, query.max_slices)
            page, slice_devices = group_slices(series, start, width)
            next_cursor = None
        else:
            page, next_cursor = page_series(series, query.cursor, resolution)
        for data in page.values():
            if size:  # summaries from the buckets, exactly like the database
                data.summary = Aggregate()
                for agg in data.buckets.values():
                    data.summary.merge(agg)
        return build_result(
            query,
            resolution,
            start,
            end,
            page,
            purged[resolution],
            gaps,
            next_cursor,
            device_intervals,
            recorded,
            slice_devices,
        )

    def _imported(
        self, query: StatsQuery, start: int, end: int
    ) -> Iterator[tuple[SeriesKey, str, EpochMs, Aggregate]]:
        """Imported statistics buckets of the query in the range."""
        for (instance_id, ieee, kind), rows in self.aggregates.items():
            if instance_id != query.instance_id or query.ieee not in (None, ieee):
                continue
            if query.kind not in (None, kind):
                continue
            for at, unit, aggregate in rows:
                if start <= at < end:
                    yield (ieee, kind), unit, at, aggregate

    def _intervals(
        self, query: StatsQuery, start: int, end: int, size: int
    ) -> tuple[dict[str, int], int]:
        """Intervals with a sign of life per queried device and recorded intervals of the
        instance (any device, any kind), as the database computes them."""
        alive: dict[str, set[int]] = {}
        recorded: set[int] = set()
        for obs in self.observations:
            if obs.device.instance_id != query.instance_id or not start <= obs.at < end:
                continue
            bucket = bucket_start(obs.at, size)
            recorded.add(bucket)
            if query.ieee not in (None, obs.device.ieee):
                continue
            kind = obs.kind.value
            if kind in LIFE_SIGN_KINDS or (
                kind == ANSWER_KIND and obs.value is not None and not isinstance(obs.value, str)
            ):
                alive.setdefault(obs.device.ieee, set()).add(bucket)
        every = replace(query, ieee=None, kind=None)
        for (ieee, kind), _unit, at, aggregate in self._imported(every, start, end):
            bucket = bucket_start(at, size)
            recorded.add(bucket)
            if query.ieee not in (None, ieee):
                continue
            if kind in LIFE_SIGN_KINDS or (kind == ANSWER_KIND and aggregate.numeric):
                alive.setdefault(ieee, set()).add(bucket)
        return {ieee: len(b) for ieee, b in alive.items()}, len(recorded)


def _gap_end(event: DiagnosticEvent) -> int:
    """End of a data gap from ``details.to``; ``-1`` if unknown."""
    end = event.details.get("to")
    return end if isinstance(end, int) and not isinstance(end, bool) else -1
