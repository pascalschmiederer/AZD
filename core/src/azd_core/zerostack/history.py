"""History of the ZeroStack coordinator telemetry: 5-minute buckets in the database.

What is kept (docs/DATENMODELL.md, "ZeroStack-Verlauf"): per device and 5 minutes the
sums of the collector's windows (first-hop sends, MAC retries 1/2/3+, APS retries,
missing ACKs, ACK RSSI sum and minimum, dropped duplicates) and of the coordinator's
device table read in that time (snapshots, RSSI, LQI, direct or not, last hop); per
instance the duplicate overflow and the number of table readings.

Why sums of windows: every value the collector sends is already the count of one
window (``zs_link``: 60 s, ``zs_duplicates``: read and clear). Nothing is derived from
running counters of the coordinator, so a counter overflow or a restart of the
coordinator cannot cause a jump; a restart only makes a window smaller.

Like the rollups of the observations, a bucket stays in memory while it is open and
goes to the storage once, ``CLOSE_DELAY_MS`` after its end (late windows are added to
the stored row). A crash loses at most the open buckets (about 6 minutes).

Closed hours are also kept summed over the hour per device (``zs_hours``), so that the
7- and 14-day views of all devices read one row per device and hour instead of twelve.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

#: Width of one stored bucket.
BUCKET_MS = 300_000
#: Width of the hourly sums of the database.
HOUR_MS = 3_600_000
#: A bucket is handed to the storage this long after its end (windows of the collector
#: arrive with the next batch, every 5 s; a minute covers a busy broker).
CLOSE_DELAY_MS = 60_000
#: Most open buckets in memory; beyond, all are handed over at once.
OPEN_LIMIT = 20_000

#: Device values that add up.
DEVICE_SUMS = (
    "n",
    "sent",
    "fail",
    "noack",
    "aps",
    "mac1",
    "mac2",
    "mac3",
    "rssi_n",
    "rssi_sum",
    "dup_aps",
    "dup_nwk",
    "topo_n",
    "topo_rssi_sum",
    "topo_lqi_sum",
    "topo_direct",
)
#: Device values whose minimum is kept.
DEVICE_MINS = ("rssi_min", "topo_rssi_min", "topo_lqi_min")
#: Instance values that add up, and the one whose maximum is kept. ``dropped``: buckets
#: of the instance the storage could not keep (buffer full, write failed for good).
INSTANCE_SUMS = ("dup_overflow", "topo_reads", "dropped")
INSTANCE_MAXS = ("topo_entries",)

#: Periods of ``zerostack/history`` and their resolution.
PERIODS: Mapping[str, tuple[int, int]] = {
    "1h": (3_600_000, BUCKET_MS),
    "24h": (24 * 3_600_000, BUCKET_MS),
    "7d": (7 * 24 * 3_600_000, 3_600_000),
    "14d": (14 * 24 * 3_600_000, 3_600_000),
}


@dataclass(slots=True)
class ZsBucket:
    """5 minutes of one device (``ieee``), of all devices summed (``ieee`` ``None``) or,
    with ``instance_level``, the values of the instance itself (overflow, readings)."""

    instance_id: str
    ieee: str | None
    bucket: int
    values: dict[str, int] = field(default_factory=dict)
    #: Last hop of the newest table snapshot in the bucket ("self", an IEEE or None).
    last_hop: str | None = None
    last_hop_at: int = -1
    instance_level: bool = False

    def add(self, other: ZsBucket) -> None:
        """Merge ``other`` (same key) into this bucket."""
        merge_values(self.values, other.values, instance=self.instance_level)
        if other.last_hop is not None and other.last_hop_at >= self.last_hop_at:
            self.last_hop, self.last_hop_at = other.last_hop, other.last_hop_at


def merge_values(target: dict[str, int], other: Mapping[str, int], *, instance: bool) -> None:
    """Add ``other`` to ``target``: sums add up, minimums and maximums are kept."""
    sums = INSTANCE_SUMS if instance else DEVICE_SUMS
    for key in sums:
        if key in other:
            target[key] = target.get(key, 0) + other[key]
    for key in () if instance else DEVICE_MINS:
        if key in other:
            have = target.get(key)
            target[key] = other[key] if have is None else min(have, other[key])
    for key in INSTANCE_MAXS if instance else ():
        if key in other:
            target[key] = max(target.get(key, 0), other[key])


@dataclass(frozen=True, slots=True)
class ZsQuery:
    """Stored buckets of one instance in ``[start, end)``, of one device or of all.

    ``size`` is the resolution the caller groups the answer into; with a multiple of an
    hour and without ``ieee`` the database may answer closed hours with hourly sums.
    """

    instance_id: str
    start: int
    end: int
    ieee: str | None = None
    size: int = BUCKET_MS


@dataclass(slots=True)
class ZsRows:
    """Answer of the storage: 5-minute buckets, summed over the devices if no ``ieee``
    was asked, the instance buckets, totals per device and the purge mark."""

    series: list[ZsBucket] = field(default_factory=list)
    instance: list[ZsBucket] = field(default_factory=list)
    devices: dict[str, dict[str, int]] = field(default_factory=dict)
    #: Before this time stored buckets may be missing (retention, size limit).
    purged_before: int = 0


def bucket_of(at: int) -> int:
    return at - at % BUCKET_MS


class ZsHistory:
    """Open 5-minute buckets of every instance; closed ones go to the storage."""

    def __init__(self) -> None:
        self._open: dict[tuple[str, str | None, int], ZsBucket] = {}
        #: Times the open buckets exceeded ``OPEN_LIMIT`` and were handed over early.
        self.spills = 0

    def _get(self, instance_id: str, ieee: str | None, at: int) -> ZsBucket:
        key = (instance_id, ieee, bucket_of(at))
        row = self._open.get(key)
        if row is None:
            row = self._open[key] = ZsBucket(instance_id, ieee, key[2], instance_level=ieee is None)
        return row

    def add_link(self, instance_id: str, t: int, data: Mapping[str, Any]) -> None:
        """One ``zs_link`` window of a device."""
        mac = data["mac"]
        values = {
            "n": data["n"],
            "sent": data["sent"],
            "fail": data["fail"],
            "noack": data["noack"],
            "aps": data["aps"],
            "mac1": mac[1],
            "mac2": mac[2],
            "mac3": mac[3],
            "rssi_n": data["rssi_n"],
            "rssi_sum": data["rssi_sum"],
        }
        if data.get("rssi_min") is not None:
            values["rssi_min"] = data["rssi_min"]
        merge_values(self._get(instance_id, data["ieee"], t).values, values, instance=False)

    def add_topology(self, instance_id: str, t: int, data: Mapping[str, Any]) -> None:
        """One reading of the coordinator's device table."""
        for row in data["entries"]:
            bucket = self._get(instance_id, row["ieee"], t)
            values = {
                "topo_n": 1,
                "topo_rssi_sum": row["rssi"],
                "topo_lqi_sum": row["lqi"],
                "topo_direct": 1 if row["last_hop"] == "self" else 0,
                "topo_rssi_min": row["rssi"],
                "topo_lqi_min": row["lqi"],
            }
            merge_values(bucket.values, values, instance=False)
            if row["last_hop"] is not None and t >= bucket.last_hop_at:
                bucket.last_hop, bucket.last_hop_at = row["last_hop"], t
        instance = self._get(instance_id, None, t)
        merge_values(
            instance.values,
            {"topo_reads": 1, "topo_entries": len(data["entries"])},
            instance=True,
        )

    def add_duplicates(self, instance_id: str, t: int, data: Mapping[str, Any]) -> None:
        """One reading of the duplicate counters (read and clear)."""
        for row in data["entries"]:
            values = {"dup_aps": row["aps"], "dup_nwk": row["nwk"]}
            merge_values(self._get(instance_id, row["ieee"], t).values, values, instance=False)
        if data["overflow"]:
            merge_values(
                self._get(instance_id, None, t).values,
                {"dup_overflow": data["overflow"]},
                instance=True,
            )

    def take_closed(self, now: int) -> list[ZsBucket]:
        """Buckets that ended at least ``CLOSE_DELAY_MS`` before ``now`` (all of them
        when more than ``OPEN_LIMIT`` are open)."""
        if len(self._open) > OPEN_LIMIT:
            self.spills += 1
            return self.take_all()
        limit = now - BUCKET_MS - CLOSE_DELAY_MS
        keys = [k for k in self._open if k[2] <= limit]
        return [self._open.pop(k) for k in keys]

    def take_all(self, instance_id: str | None = None) -> list[ZsBucket]:
        """Every open bucket (of one instance), for closing or removing it."""
        keys = [k for k in self._open if instance_id is None or k[0] == instance_id]
        return [self._open.pop(k) for k in keys]

    def open_rows(self, query: ZsQuery) -> list[ZsBucket]:
        """Open buckets matching ``query`` (copies)."""
        out = []
        for (instance_id, ieee, bucket), row in self._open.items():
            if instance_id != query.instance_id or not query.start <= bucket < query.end:
                continue
            if query.ieee is not None and ieee not in (query.ieee, None):
                continue
            copy = ZsBucket(
                instance_id, ieee, bucket, dict(row.values), instance_level=row.instance_level
            )
            copy.last_hop, copy.last_hop_at = row.last_hop, row.last_hop_at
            out.append(copy)
        return out

    def __len__(self) -> int:
        return len(self._open)


def combine(rows: ZsRows, open_rows: Iterable[ZsBucket], ieee: str | None) -> ZsRows:
    """Stored rows plus the open ones, in the shape of :class:`ZsRows`."""
    series = {b.bucket: b for b in rows.series}
    instance = {b.bucket: b for b in rows.instance}
    devices = {k: dict(v) for k, v in rows.devices.items()}
    for row in open_rows:
        if row.instance_level:
            target = instance.setdefault(
                row.bucket, ZsBucket(row.instance_id, None, row.bucket, instance_level=True)
            )
            target.add(row)
            continue
        if ieee is None and row.ieee is not None:
            merge_values(devices.setdefault(row.ieee, {}), row.values, instance=False)
        target = series.setdefault(row.bucket, ZsBucket(row.instance_id, ieee, row.bucket))
        target.values = dict(target.values)
        merge_values(target.values, row.values, instance=False)
        if ieee is not None and row.last_hop is not None and row.last_hop_at >= target.last_hop_at:
            target.last_hop, target.last_hop_at = row.last_hop, row.last_hop_at
    return ZsRows(
        sorted(series.values(), key=lambda b: b.bucket),
        sorted(instance.values(), key=lambda b: b.bucket),
        devices,
        rows.purged_before,
    )


def select_rows(stored: Iterable[ZsBucket], query: ZsQuery, purged_before: int = 0) -> ZsRows:
    """What the database answers for ``query``, computed from stored buckets in memory
    (``MemoryStorage``; a test compares both)."""
    start = bucket_of(query.start)
    out = ZsRows(purged_before=purged_before)
    series: dict[int, ZsBucket] = {}
    for row in stored:
        if row.instance_id != query.instance_id or not start <= row.bucket < query.end:
            continue
        if row.instance_level:
            out.instance.append(row)
            continue
        if query.ieee is not None and row.ieee != query.ieee:
            continue
        if query.ieee is None and row.ieee is not None:
            merge_values(out.devices.setdefault(row.ieee, {}), row.values, instance=False)
        target = series.setdefault(row.bucket, ZsBucket(row.instance_id, query.ieee, row.bucket))
        merge_values(target.values, row.values, instance=False)
        if query.ieee is not None and row.last_hop is not None:
            target.last_hop, target.last_hop_at = row.last_hop, row.bucket
    out.series = [series[k] for k in sorted(series)]
    out.instance.sort(key=lambda b: b.bucket)
    return out


def _figures(values: Mapping[str, int]) -> dict[str, Any]:
    """Shares and means of summed values; ``None`` where nothing was counted."""
    sent = values.get("sent", 0)
    retried = values.get("mac1", 0) + values.get("mac2", 0) + values.get("mac3", 0)
    rssi_n = values.get("rssi_n", 0)
    topo_n = values.get("topo_n", 0)
    return {
        "n": values.get("n", 0),
        "sent": sent,
        "fail": values.get("fail", 0),
        "noack": values.get("noack", 0),
        "aps": values.get("aps", 0),
        "retried": retried,
        "mac": [
            sent - retried,
            values.get("mac1", 0),
            values.get("mac2", 0),
            values.get("mac3", 0),
        ],
        "retried_pct": round(100 * retried / sent, 1) if sent else None,
        "noack_pct": round(100 * values.get("noack", 0) / sent, 1) if sent else None,
        "rssi_mean": round(values.get("rssi_sum", 0) / rssi_n, 1) if rssi_n else None,
        "rssi_min": values.get("rssi_min"),
        "dup_aps": values.get("dup_aps", 0),
        "dup_nwk": values.get("dup_nwk", 0),
        "topo_n": topo_n,
        "topo_rssi_mean": round(values.get("topo_rssi_sum", 0) / topo_n, 1) if topo_n else None,
        "topo_rssi_min": values.get("topo_rssi_min"),
        "topo_lqi_mean": round(values.get("topo_lqi_sum", 0) / topo_n, 1) if topo_n else None,
        "topo_direct_pct": round(100 * values.get("topo_direct", 0) / topo_n, 1)
        if topo_n
        else None,
    }


def regroup(rows: Sequence[ZsBucket], size: int) -> list[ZsBucket]:
    """5-minute buckets as buckets of ``size`` (a multiple of 5 minutes)."""
    out: dict[int, ZsBucket] = {}
    for row in rows:
        start = row.bucket - row.bucket % size
        target = out.get(start)
        if target is None:
            target = out[start] = ZsBucket(
                row.instance_id, row.ieee, start, instance_level=row.instance_level
            )
        target.add(row)
    return [out[k] for k in sorted(out)]


def history_view(
    rows: ZsRows,
    *,
    period: str,
    start: int,
    end: int,
    size: int,
    ieee: str | None,
    top: int = 10,
    min_sent: int = 10,
) -> dict[str, Any]:
    """Answer of ``zerostack/history``: buckets of ``size``, totals, worst devices."""
    series = regroup(rows.series, size)
    instance = {b.bucket: b.values for b in regroup(rows.instance, size)}
    total: dict[str, int] = {}
    for row in rows.series:
        merge_values(total, row.values, instance=False)
    instance_total: dict[str, int] = {}
    for row in rows.instance:
        merge_values(instance_total, row.values, instance=True)
    dropped = instance_total.get("dropped", 0)
    buckets = []
    for b in series:
        item: dict[str, Any] = {"t": b.bucket, **_figures(b.values)}
        if ieee is not None:
            item["last_hop"] = b.last_hop
        else:
            item["dup_overflow"] = instance.get(b.bucket, {}).get("dup_overflow", 0)
        buckets.append(item)
    out: dict[str, Any] = {
        "period": period,
        "start": start,
        "end": end,
        "resolution_ms": size,
        "ieee": ieee,
        "source": "coordinator_zerostack",
        # Buckets before this time may be missing because of retention or the size limit;
        # ``dropped`` counts buckets inside the span the storage could not keep.
        "complete": rows.purged_before <= start and dropped == 0,
        "purged_before": rows.purged_before or None,
        "buckets": buckets,
        "summary": _figures(total),
        "instance": {
            "dup_overflow": instance_total.get("dup_overflow", 0),
            "topo_reads": instance_total.get("topo_reads", 0),
            "topo_entries_max": instance_total.get("topo_entries", 0),
            "dropped": dropped,
        },
    }
    if ieee is None:
        ranked = [
            {"ieee": key, **_figures(values)}
            for key, values in rows.devices.items()
            if values.get("sent", 0) >= min_sent
        ]
        ranked.sort(key=lambda d: (-(d["retried_pct"] or 0), -(d["noack_pct"] or 0), d["ieee"]))
        out["devices"] = ranked[:top]
        out["device_count"] = len(rows.devices)
    return out


__all__ = [
    "BUCKET_MS",
    "CLOSE_DELAY_MS",
    "HOUR_MS",
    "PERIODS",
    "ZsBucket",
    "ZsHistory",
    "ZsQuery",
    "ZsRows",
    "combine",
    "history_view",
    "merge_values",
    "select_rows",
]
