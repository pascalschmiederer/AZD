"""Bounded sample window of one path segment.

A plain ring buffer of :data:`MAX_SAMPLES` covers less than the flag window under high
load (at 200 messages/s it held only about 25 s). This window keeps per minute the
smallest and the largest value (so a load peak always reaches the maximum, and
the loop lag and the MQTT transit offset see the true extremes) plus up to
``PER_MINUTE - 2`` further values chosen by reservoir sampling (every value of a minute
has the same chance to stay, so p50/p95 stay unbiased), and at most :data:`MAX_SAMPLES`
in total. It therefore covers at least ``MAX_SAMPLES // PER_MINUTE`` minutes (20) under
any load and the full hour as long as a segment brings fewer than ``MAX_SAMPLES / 60``
values per minute. The random choice is seeded, so a replay gives the same values
everywhere.
"""

from __future__ import annotations

import random
from collections.abc import Iterator
from dataclasses import dataclass, field

#: Samples kept per minute and in total (bounded).
PER_MINUTE = 250
MAX_SAMPLES = 5_000
MINUTE_MS = 60_000

Sample = tuple[int, float]


@dataclass(slots=True)
class _Minute:
    low: Sample
    high: Sample
    #: Values besides ``low`` and ``high`` (a reservoir once full).
    rest: list[Sample] = field(default_factory=list)
    #: Values offered to ``rest`` so far (reservoir sampling).
    offered: int = 0

    def items(self) -> list[Sample]:
        found = [self.low] if self.low is self.high else [self.low, self.high]
        return sorted(found + self.rest)

    def __len__(self) -> int:
        return len(self.rest) + (1 if self.low is self.high else 2)


class SampleWindow:
    """``(at_ms, value)`` samples, thinned per minute under load, oldest dropped first."""

    __slots__ = ("_minutes", "_rng", "_room", "_size", "_total")

    def __init__(self, per_minute: int = PER_MINUTE, total: int = MAX_SAMPLES) -> None:
        if per_minute < 3:
            raise ValueError("per_minute must leave room besides the extremes")
        self._minutes: dict[int, _Minute] = {}
        self._room = per_minute - 2
        self._total = total
        self._size = 0
        self._rng = random.Random(0)  # seeded: replays give the same samples

    def append(self, item: Sample) -> None:
        """Add one sample; the extremes always stay, the rest is a reservoir per minute."""
        minute = item[0] // MINUTE_MS
        found = self._minutes.get(minute)
        if found is None:
            self._minutes[minute] = _Minute(item, item)
            self._size += 1
        else:
            before = len(found)
            single = found.low is found.high
            spill: Sample | None = item
            if item[1] < found.low[1]:
                spill, found.low = (None if single else found.low), item
            elif item[1] > found.high[1]:
                spill, found.high = (None if single else found.high), item
            elif single:
                spill, found.high = None, item
            if spill is not None:
                self._offer(found, spill)
            self._size += len(found) - before
        while self._size > self._total:
            self._drop_oldest()

    def _offer(self, minute: _Minute, item: Sample) -> None:
        minute.offered += 1
        if len(minute.rest) < self._room:
            minute.rest.append(item)
            return
        slot = self._rng.randrange(minute.offered)
        if slot < self._room:
            minute.rest[slot] = item

    def _drop_oldest(self) -> None:
        oldest = min(self._minutes)
        found = self._minutes[oldest]
        if found.rest:
            found.rest.pop(0)
        elif found.low is not found.high:
            found.low = found.high
        else:
            del self._minutes[oldest]
        self._size -= 1

    def prune(self, before: int) -> None:
        """Drop every sample older than ``before`` (ms)."""
        for minute in sorted(self._minutes):
            if (minute + 1) * MINUTE_MS <= before:
                self._size -= len(self._minutes.pop(minute))
                continue
            if minute * MINUTE_MS < before:
                found = self._minutes.pop(minute)
                self._size -= len(found)
                for item in found.items():
                    if item[0] >= before:
                        self.append(item)
            break

    def __iter__(self) -> Iterator[Sample]:
        for minute in sorted(self._minutes):
            yield from self._minutes[minute].items()

    def __len__(self) -> int:
        return self._size

    def __bool__(self) -> bool:
        return self._size > 0
