"""Bounded in-memory configuration and storage for tests, replay and the command line.

:class:`MemoryStorage` fulfils the full ``Storage`` port with the same query
semantics as the SQLite storage (shared code in ``azd_core.storage.aggregate``),
but keeps nothing across processes, has no rollups (statistics are computed from
the raw ring buffer) and applies no time-based retention: the ring buffers drop the
oldest entries when full.
"""

from __future__ import annotations

import copy
import itertools
from collections import deque
from collections.abc import Mapping, Sequence
from typing import Any

from ..config import StorageSettings
from ..metrics.histogram import HISTOGRAM_UNITS
from ..model import (
    DeviceKey,
    DeviceSnapshot,
    DiagnosticEvent,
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

    async def append_events(self, events: Sequence[DiagnosticEvent]) -> None:
        """Store events, counting what falls out of the buffer."""
        maxlen = self.events.maxlen or 0
        self.dropped_events += max(0, len(self.events) + len(events) - maxlen)
        self.events.extend(events)

    async def save_devices(self, devices: Sequence[DeviceSnapshot]) -> None:
        """Keep the newest state of every device."""
        for snapshot in devices:
            self.devices[snapshot.key] = snapshot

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
        return {ieee: len(b) for ieee, b in alive.items()}, len(recorded)


def _gap_end(event: DiagnosticEvent) -> int:
    """End of a data gap from ``details.to``; ``-1`` if unknown."""
    end = event.details.get("to")
    return end if isinstance(end, int) and not isinstance(end, bool) else -1
