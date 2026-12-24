"""Stored data of an export for the replay: ``observations`` and ``statistics``.

An export of the stored data (``selection.origin`` ``live`` or ``database``) carries
only a snapshot of the bridge mirror in ``messages``: no collector batches, so a replay
of the messages alone has no time series. This module turns the sections
``observations`` (raw values) and ``statistics`` (5-minute or hourly aggregates) back
into values with the synthetic IEEE addresses of the export and the replay's times,
so the replay can store them like live data (docs/TESTDATENFORMAT.md).

Exports of a full recording (origin ``recording``) are left alone: their ``messages``
hold every collector batch, and the observations were derived from them.

Rules:

* Times move by the same offset as the messages.
* Artificial device IDs (``R-001`` …) map back to the synthetic IEEE of the export
  (``devices[]``, else ``bridge/devices`` in ``messages``); a value naming an unknown ID
  is dropped and counted.
* Raw values win: a statistics bucket is only taken when no raw value of the same
  series lies in it. A series without buckets (switched devices: summary only) is
  taken once, at the end of the range, and only when the series has no raw values.
"""

from __future__ import annotations

import bisect
import contextlib
import re
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from ..model import ModelError, ObservationKind, Quality, Unit, normalize_ieee
from ..model.observation import ObservationValue
from ..storage.aggregate import NO_COUNTS, Aggregate

#: Origins whose ``messages`` are a snapshot: their stored sections are replayed.
STORED_ORIGINS = frozenset({"live", "database"})
#: Kinds whose text values name devices or addresses (pseudonymized in the export).
_LABEL_KINDS = frozenset(
    {ObservationKind.LAST_HOP, ObservationKind.ROUTE_RECORD, ObservationKind.JOIN_PARENT}
)
_TEXT_KINDS = _LABEL_KINDS | {
    ObservationKind.REQUEST_OUTCOME,
    ObservationKind.SEND_STATUS,
    ObservationKind.REPORT_SEQUENCE,
}
_PLAIN_LABELS = frozenset({"self", "direct", "coordinator"})
_NWK_LABEL = re.compile(r"^nwk:0x[0-9a-f]{4}$")
_DEVICE_ID = re.compile(r"^[CREU]-[0-9]{3,}$")


@dataclass(frozen=True, slots=True)
class StoredPoint:
    """One raw value of the export, with synthetic IEEE and replay time."""

    ieee: str
    kind: ObservationKind
    unit: Unit
    at: int
    value: ObservationValue
    quality: Quality
    unavailable_reason: str | None


@dataclass(frozen=True, slots=True)
class StoredAggregate:
    """One statistics bucket (or a timeless summary) of the export."""

    ieee: str
    kind: ObservationKind
    unit: Unit
    #: Bucket start in replay time (summary only: just before the end of the range).
    at: int
    aggregate: Aggregate


@dataclass(slots=True)
class StoredSections:
    """What a replay stores from an export besides its messages."""

    points: list[StoredPoint] = field(default_factory=list)
    aggregates: list[StoredAggregate] = field(default_factory=list)
    #: Values left out, by reason (unknown device, unknown kind …).
    dropped: Counter[str] = field(default_factory=Counter)

    @property
    def empty(self) -> bool:
        """Nothing to store."""
        return not self.points and not self.aggregates


def stored_sections(document: Mapping[str, Any], offset: int) -> StoredSections | None:
    """Raw values and statistics of an export of stored data; ``None`` for a recording.

    ``offset`` is the replay's time offset (added to every time). Malformed entries are
    dropped and counted, never raised: the messages of the file stay replayable.
    """
    selection = document.get("selection")
    origin = selection.get("origin") if isinstance(selection, Mapping) else None
    if origin not in STORED_ORIGINS:
        return None
    reader = _Reader(_device_map(document), offset)
    observations = document.get("observations")
    if isinstance(observations, list):
        for series in observations:
            reader.observation_series(series)
    # Same time: last hop before hop count, the normalizer's order (the routing pairs them).
    reader.out.points.sort(key=lambda p: (p.at, p.kind is not ObservationKind.LAST_HOP))
    statistics = document.get("statistics")
    if isinstance(statistics, Mapping):
        reader.statistics(statistics)
    reader.out.aggregates.sort(key=lambda a: a.at)
    return reader.out


def _device_map(document: Mapping[str, Any]) -> dict[str, str]:
    """Artificial device ID -> synthetic IEEE (``devices[]``, else ``bridge/devices``)."""
    found: dict[str, str] = {}
    section = document.get("messages")
    items = section.get("items") if isinstance(section, Mapping) else None
    for item in items if isinstance(items, list) else ():
        if not isinstance(item, Mapping) or not str(item.get("topic", "")).endswith(
            "/bridge/devices"
        ):
            continue
        payload = item.get("payload")
        if isinstance(payload, Mapping) and set(payload) == {"json"}:
            payload = payload["json"]
        for device in payload if isinstance(payload, list) else ():
            if isinstance(device, Mapping):
                _remember(found, device.get("friendly_name"), device.get("ieee_address"))
    devices = document.get("devices")
    for device in devices if isinstance(devices, list) else ():
        if isinstance(device, Mapping):
            _remember(found, device.get("id"), device.get("ieee"))
    return found


def _remember(found: dict[str, str], device_id: object, ieee: object) -> None:
    if not isinstance(device_id, str) or not _DEVICE_ID.match(device_id):
        return
    with contextlib.suppress(ModelError):
        found[device_id] = normalize_ieee(ieee)


def _time(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


class _Reader:
    def __init__(self, devices: dict[str, str], offset: int) -> None:
        self.devices = devices
        self.offset = offset
        self.out = StoredSections()
        #: Raw times per (ieee, kind), sorted, to keep statistics out of them.
        self._raw_times: dict[tuple[str, ObservationKind], list[int]] = {}

    def _series_key(self, series: object, section: str) -> tuple[str, ObservationKind, Unit] | None:
        if not isinstance(series, Mapping):
            self.out.dropped[f"{section}.invalid"] += 1
            return None
        ieee = self.devices.get(str(series.get("device")))
        if ieee is None:
            self.out.dropped[f"{section}.unknown_device"] += 1
            return None
        try:
            kind = ObservationKind(str(series.get("kind")))
            unit = Unit(str(series.get("unit")))
        except ValueError:
            self.out.dropped[f"{section}.unknown_kind"] += 1
            return None
        return ieee, kind, unit

    def _label(self, kind: ObservationKind, value: object) -> tuple[bool, ObservationValue]:
        """``(ok, value)``: device IDs in labels back to synthetic IEEE addresses."""
        if value is None:
            return True, None
        if isinstance(value, bool):
            return False, None
        if isinstance(value, int | float):
            return kind not in _TEXT_KINDS, value
        if not isinstance(value, str) or kind not in _TEXT_KINDS:
            return False, None
        if kind not in _LABEL_KINDS or value in _PLAIN_LABELS:
            return True, value
        parts = []
        for part in value.split(","):
            if _NWK_LABEL.match(part):
                parts.append(part)
                continue
            ieee = self.devices.get(part)
            if ieee is None:
                return False, None
            parts.append(ieee)
        return True, ",".join(parts)

    def observation_series(self, series: object) -> None:
        key = self._series_key(series, "observations")
        if key is None:
            return
        assert isinstance(series, Mapping)
        ieee, kind, unit = key
        points = series.get("points")
        times = self._raw_times.setdefault((ieee, kind), [])
        for point in points if isinstance(points, list) else ():
            stored = self._point(ieee, kind, unit, point)
            if stored is None:
                continue
            self.out.points.append(stored)
            times.append(stored.at)
        times.sort()

    def _point(
        self, ieee: str, kind: ObservationKind, unit: Unit, point: object
    ) -> StoredPoint | None:
        at = _time(point.get("at")) if isinstance(point, Mapping) else None
        if at is None:
            self.out.dropped["observations.invalid"] += 1
            return None
        assert isinstance(point, Mapping)
        ok, value = self._label(kind, point.get("value"))
        if not ok:
            self.out.dropped["observations.value_dropped"] += 1
            return None
        reason = point.get("unavailable_reason")
        if value is not None:
            reason = None
        elif not isinstance(reason, str) or not reason:
            reason = "other"
        try:
            quality = Quality(point.get("quality") or Quality.GOOD.value)
        except ValueError:
            quality = Quality.GOOD
        return StoredPoint(ieee, kind, unit, at + self.offset, value, quality, reason)

    def statistics(self, statistics: Mapping[str, Any]) -> None:
        bucket_ms = _time(statistics.get("bucket_ms"))
        end = _time(statistics.get("end"))
        series_list = statistics.get("series")
        if not bucket_ms or bucket_ms <= 0 or end is None or not isinstance(series_list, list):
            if series_list:
                self.out.dropped["statistics.invalid"] += len(series_list)
            return
        for series in series_list:
            key = self._series_key(series, "statistics")
            if key is None:
                continue
            assert isinstance(series, Mapping)
            ieee, kind, unit = key
            times = self._raw_times.get((ieee, kind), [])
            buckets = series.get("buckets")
            if isinstance(buckets, list) and buckets:
                for bucket in buckets:
                    start = _time(bucket.get("start")) if isinstance(bucket, Mapping) else None
                    if start is None:
                        self.out.dropped["statistics.invalid"] += 1
                        continue
                    at = start + self.offset
                    first = bisect.bisect_left(times, at)
                    if first < len(times) and times[first] < at + bucket_ms:
                        self.out.dropped["statistics.raw_preferred"] += 1
                        continue
                    self._aggregate(ieee, kind, unit, at, bucket)
            elif not times and isinstance(series.get("summary"), Mapping):
                # Timeless summary (switched device): once, at the end of the range.
                self._aggregate(ieee, kind, unit, end + self.offset - 1, series["summary"])

    def _aggregate(
        self, ieee: str, kind: ObservationKind, unit: Unit, at: int, data: object
    ) -> None:
        aggregate = self._parse_aggregate(kind, data)
        if aggregate is None:
            self.out.dropped["statistics.invalid"] += 1
        elif aggregate.count:
            self.out.aggregates.append(StoredAggregate(ieee, kind, unit, at, aggregate))

    def _parse_aggregate(self, kind: ObservationKind, data: object) -> Aggregate | None:
        if not isinstance(data, Mapping):
            return None
        numbers = {}
        for name in ("count", "missing", "degraded", "numeric_count"):
            number = _time(data.get(name))
            if number is None or number < 0:
                return None
            numbers[name] = number
        total, low, high = data.get("sum"), data.get("min"), data.get("max")
        for number in (total, low, high):
            if number is not None and (
                isinstance(number, bool) or not isinstance(number, int | float)
            ):
                return None
        values: dict[str, int] = {}
        raw_values = data.get("values")
        for text, number in (raw_values if isinstance(raw_values, Mapping) else {}).items():
            ok, label = self._label(kind, text)
            if not ok or not isinstance(label, str) or _time(number) is None or number < 0:
                self.out.dropped["statistics.value_dropped"] += 1
                continue
            values[label] = values.get(label, 0) + number
        hist: dict[int, int] = {}
        raw_hist = data.get("histogram")
        for index, number in (raw_hist if isinstance(raw_hist, Mapping) else {}).items():
            if str(index).isdigit() and _time(number) is not None and number >= 0:
                hist[int(index)] = number
        return Aggregate(
            count=numbers["count"],
            missing=numbers["missing"],
            degraded=numbers["degraded"],
            numeric=numbers["numeric_count"],
            total=float(total or 0.0),
            low=low,
            high=high,
            values=values or NO_COUNTS,
            hist=hist or NO_COUNTS,
        )
