"""Queries on the stored history: event pages and statistics (see docs/DATENMODELL.md)."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Any

from .common import EpochMs, ModelError
from .events import DiagnosticEvent, EventType
from .observation import ObservationKind


class Resolution(StrEnum):
    """Time resolution of a statistics result."""

    RAW = "raw"
    FIVE_MINUTES = "5m"
    HOUR = "1h"

    @property
    def bucket_ms(self) -> int:
        """Bucket length in milliseconds; ``0`` for raw observations."""
        return _BUCKET_MS[self]


_BUCKET_MS = {Resolution.RAW: 0, Resolution.FIVE_MINUTES: 300_000, Resolution.HOUR: 3_600_000}


@dataclass(frozen=True, slots=True)
class EventQuery:
    """Filter of the event history; all conditions must hold. Newest events first."""

    instance_id: str | None = None
    ieee: str | None = None
    types: tuple[EventType, ...] = ()
    start: EpochMs | None = None
    end: EpochMs | None = None
    limit: int = 100
    cursor: str | None = None

    def matches(self, event: DiagnosticEvent) -> bool:
        """Whether ``event`` passes every filter except the cursor."""
        return (
            self.instance_id in (None, event.instance_id)
            and (self.ieee is None or self.ieee in event.devices)
            and (not self.types or event.type in self.types)
            and (self.start is None or event.at >= self.start)
            and (self.end is None or event.at < self.end)
        )


@dataclass(frozen=True, slots=True)
class EventPage:
    """One page of events; ``next_cursor`` is ``None`` on the last page."""

    events: list[DiagnosticEvent]
    next_cursor: str | None


def event_cursor(event: DiagnosticEvent) -> str:
    """Opaque, stable position after ``event`` in the order ``(at, id)`` descending."""
    return f"{event.at}:{event.id}"


def parse_event_cursor(cursor: str) -> tuple[EpochMs, str]:
    """Split a cursor made by :func:`event_cursor`."""
    at_text, sep, event_id = cursor.partition(":")
    if not sep or not at_text.isdigit() or not event_id or len(cursor) > 200:
        raise ModelError("invalid cursor")
    return int(at_text), event_id


@dataclass(frozen=True, slots=True)
class StatsQuery:
    """Statistics of one instance in ``[start, end)``; ``resolution=None`` chooses one."""

    instance_id: str
    start: EpochMs
    end: EpochMs
    ieee: str | None = None
    kind: ObservationKind | None = None
    resolution: Resolution | None = None
    #: Continue after a previous page (``next_cursor`` of its result).
    cursor: str | None = None
    #: Only summaries per series, no points or intervals; never raw resolution and not
    #: paged. Adds ``device_intervals`` (intervals with data per device).
    summary_only: bool = False
    #: Sum the intervals of all queried devices into at most this many equal time
    #: slices of whole intervals: one series per kind, ``ieee`` ``None``; never raw
    #: resolution, not paged, not with ``summary_only`` (``stats/series``).
    max_slices: int | None = None

    def __post_init__(self) -> None:
        if self.end <= self.start:
            raise ModelError("end must be after start")


type StatsResult = dict[str, Any]
