#!/usr/bin/env python3
"""Load test of ingestion and history storage against the load target.

What: Generates collector batches (contract v1) deterministically from a fixed seed
for the load target of docs/ARCHITEKTUR.md (3 instances x 500 devices, together 50
Zigbee messages per second) and feeds them through the real ingest path of the core
(``Core.ingest`` -> normalizer -> ``SqliteStorage``) into a database below ``tmp/``.
No MQTT broker, no network.

Modes:

* ``realtime``: wall clock, the storage runs its own background loop exactly as in Home
  Assistant. Measures CPU time, peak RSS, event loop delay,
  dropped data, write load (``/proc/self/io``) and database size.
* ``timelapse``: simulated clock, as fast as possible. Flushes every simulated
  ``flush_interval_s`` or as soon as half the buffer (at most 5000) is filled, and runs
  retention every simulated minute, like the background loop. Measures database size per
  day and kind of data (``dbstat``), duration of writing (including the rollups) and
  retention, and the behaviour at the size limit.
* ``all`` (default): both, then the start-up duration (integrity check and counting),
  ``Core.stop`` with a full buffer and ``stats/query`` over 24 h, 7 d and 14 d for a
  whole instance, all pages.

Results: ``tmp/lasttest/<run>/ergebnis.json`` and ``zusammenfassung.md``; the database
stays in the run folder (nothing is deleted; remove old runs by hand).

Usage (from the repository root)::

    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lasttest.py            # full run
    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lasttest.py --short    # quick run

The short run is also part of ``scripts/pruefen.sh`` (``tests/core/test_lasttest.py``)
with hard limits: no dropped data, bounded event loop delay, buffer never full.
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import math
import os
import platform
import random
import resource
import sqlite3
import sys
import time
from collections.abc import Callable, Iterator, Sequence
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
for _path in (ROOT / "core" / "src", ROOT / "tests"):  # azd_core and the test helpers
    if str(_path) not in sys.path:
        sys.path.insert(0, str(_path))

from azd_core.adapters.local import (  # noqa: E402
    AsyncioTaskRunner,
    LocalEventBus,
    PermissionAuthorizer,
    SystemClock,
)
from azd_core.adapters.memory import MemoryConfigStore  # noqa: E402
from azd_core.api import ApiRequest  # noqa: E402
from azd_core.config import CONFIG_SCHEMA_VERSION, CoreConfig, parse_config  # noqa: E402
from azd_core.ingest.contract import BATCH_SCHEMA, BATCH_VERSION, EVENTS_TOPIC  # noqa: E402
from azd_core.ports import Clock, InboundMessage, Permission, Principal  # noqa: E402
from azd_core.runtime import Core, CoreServices, RuntimeMode  # noqa: E402
from azd_core.storage import SqliteStorage  # noqa: E402
from azd_core.storage.database import SHRINK_ORDER, Database  # noqa: E402
from azd_testing import ManualClock, RecordingTransport  # noqa: E402

HOUR_MS = 3_600_000
DAY_MS = 24 * HOUR_MS
#: Start of the simulated time (2026-01-01T00:00:00Z).
SIM_START_MS = 1_767_225_600_000
#: The collector sends a batch every 5 s (docs/SAMMLER_VERTRAG.md).
BATCH_INTERVAL_MS = 5_000
#: At most this many events per batch, like the collector.
MAX_BATCH_EVENTS = 500
READER = Principal("lasttest", "Lasttest", frozenset({Permission.READ}))
MIB = 1024 * 1024

# -- traffic mix ------------------------------------------------------------------------
# Derived from the aggregated timing statistics of a 10-minute recording of the user's
# network (89 devices, Z-Stack; realdaten/): about 2.4 received frames and 0.7 requests
# per second, i.e. 78 % frames and 22 % requests; hops 1/2/3/4/5 in 55/25/16/3/1 %;
# MAC retries 0/1/2/3 in 89/8/2/1 %; 4 % of the requests failed; round trips mostly
# 30-150 ms; messages per device heavily skewed (median 7, maximum 475 in 10 minutes).
# No content of the recording is copied; addresses and values are random.
#: Share of requests (``request_done``) among the Zigbee messages; the rest are frames.
REQUEST_SHARE = 0.22
#: Share of routers among the devices (29 of 88 in the reference network).
ROUTER_SHARE = 1 / 3
HOP_WEIGHTS = {1: 55, 2: 25, 3: 16, 4: 3, 5: 1}
RETRY_WEIGHTS = {0: 89, 1: 8, 2: 2, 3: 1}
OUTCOME_WEIGHTS = {"ok": 960, "timeout": 20, "no_ack": 10, "no_route": 5, "other": 5}
#: Spread of the activity per device (log-normal sigma).
ACTIVITY_SIGMA = 1.5
#: Broadcast frames carry no last hop.
BROADCAST_SHARE = 0.02
#: Assumption: a route record for 10 % of the multi-hop frames, plus every route change.
ROUTE_RECORD_SHARE = 0.10
#: Assumption: a multi-hop device changes its route with this probability per frame.
ROUTE_CHANGE_SHARE = 0.002
#: Assumption: end devices rejoining with a new network address, per instance and hour.
ADDRESS_CHANGES_PER_HOUR = 2.0
CAPABILITIES = ("frames", "hops", "route_records", "round_trips", "retries", "rssi")


@dataclass(frozen=True, slots=True)
class Plan:
    """What to run; the defaults are the full run."""

    instances: int = 3
    devices: int = 500
    rate: float = 50.0
    seed: int = 20261222
    realtime_s: float = 600.0
    days: float = 3.0
    timelapse_rate: float = 50.0
    timelapse_devices: int = 500
    max_size_mb: int = 1024
    raw_hours: int = 48
    #: Write interval in seconds; ``None``: the default of ``StorageSettings``.
    flush_s: int | None = None
    queries: bool = True
    startup: bool = True


SHORT = Plan(
    realtime_s=20.0,
    days=1.0,
    timelapse_rate=1.0,
    timelapse_devices=100,
    max_size_mb=16,
    queries=True,
    startup=True,
)

#: Modes of a complete run, in this order.
MODES = ("realtime", "timelapse")
#: Hard limits of the short run (``check_limits``); generous on purpose.
LIMIT_LOOP_DELAY_P99_MS = 250.0
#: Writing a full buffer on stop must end well within the 10 s of ``docker stop``.
LIMIT_STOP_S = 5.0


# -- simulated network ------------------------------------------------------------------


@dataclass(slots=True)
class Device:
    """One simulated device."""

    ieee: str
    nwk: int
    router: bool
    weight: float
    relays: tuple[int, ...]
    lqi: int
    rssi: int


def _weighted(rng: random.Random, weights: dict[Any, int]) -> Any:
    return rng.choices(list(weights), weights=list(weights.values()))[0]


class Network:
    """Devices of one instance with routes, link quality and activity."""

    def __init__(self, rng: random.Random, index: int, count: int) -> None:
        self.rng = rng
        self.index = index
        self.used: set[int] = {0}
        self.devices: list[Device] = []
        routers = max(1, round(count * ROUTER_SHARE))
        for number in range(count):
            lqi = max(20, min(255, round(rng.gauss(115, 45))))
            self.devices.append(
                Device(
                    ieee=f"0x{rng.getrandbits(64):016x}",
                    nwk=self._new_nwk(),
                    router=number < routers,
                    weight=rng.lognormvariate(0.0, ACTIVITY_SIGMA),
                    relays=(),
                    lqi=lqi,
                    rssi=max(-100, min(-30, round(-95 + lqi * 55 / 255 + rng.gauss(0, 3)))),
                )
            )
        self.routers = [d for d in self.devices if d.router]
        for device in self.devices:
            device.relays = self._route(device, _weighted(rng, HOP_WEIGHTS))
        self.all_cum = _cumulative(d.weight for d in self.devices)
        self.router_cum = _cumulative(d.weight for d in self.routers)

    def _new_nwk(self) -> int:
        while True:
            nwk = self.rng.randrange(1, 0xFFF8)
            if nwk not in self.used:
                self.used.add(nwk)
                return nwk

    def _route(self, device: Device, hops: int) -> tuple[int, ...]:
        candidates = [r.nwk for r in self.routers if r is not device]
        return tuple(self.rng.sample(candidates, min(hops - 1, len(candidates))))


def _cumulative(weights: Iterator[float] | Sequence[float]) -> list[float]:
    total = 0.0
    result = []
    for weight in weights:
        total += weight
        result.append(total)
    return result


class Collector:
    """Produces the batches the collector of one instance would send."""

    def __init__(self, network: Network, rate: float, run_id: str) -> None:
        self.net = network
        self.rng = network.rng
        self.rate = rate
        self.run_id = run_id
        self.seq = 0
        self.carry = 0.0
        self.messages = 0
        self.route_records = 0
        self.address_changes = 0

    def start_batches(self, now_ms: int) -> list[bytes]:
        """Announcement of every device and the capabilities, as at collector start."""
        events: list[dict[str, Any]] = [
            {"type": "address_seen", "t": now_ms, "ieee": d.ieee, "nwk": d.nwk}
            for d in self.net.devices
        ]
        events.append(
            {
                "type": "capabilities",
                "t": now_ms,
                "caps": dict.fromkeys(CAPABILITIES, "available"),
                "reasons": {},
            }
        )
        return [
            self._batch(events[i : i + MAX_BATCH_EVENTS], now_ms)
            for i in range(0, len(events), MAX_BATCH_EVENTS)
        ]

    def batches(self, start_ms: int, end_ms: int) -> list[bytes]:
        """Batches with the traffic of ``[start_ms, end_ms)``, sent at ``end_ms``."""
        rng = self.rng
        self.carry += self.rate * (end_ms - start_ms) / 1000
        count = int(self.carry)
        self.carry -= count
        self.messages += count
        times = sorted(rng.randrange(start_ms, end_ms) for _ in range(count))
        events: list[dict[str, Any]] = []
        for t in times:
            if rng.random() < REQUEST_SHARE:
                events.append(self._request(t))
            else:
                events.extend(self._frame(t))
        if rng.random() < ADDRESS_CHANGES_PER_HOUR * (end_ms - start_ms) / HOUR_MS:
            events.append(self._address_change(end_ms - 1))
        return [
            self._batch(events[i : i + MAX_BATCH_EVENTS], end_ms)
            for i in range(0, max(1, len(events)), MAX_BATCH_EVENTS)
        ]

    def _batch(self, events: list[dict[str, Any]], sent_at: int) -> bytes:
        batch = {
            "schema": BATCH_SCHEMA,
            "version": BATCH_VERSION,
            "collector": {"id": self.run_id, "version": "lasttest"},
            "seq": self.seq,
            "sent_at": sent_at,
            "dropped": 0,
            "events": events,
        }
        self.seq += 1
        return json.dumps(batch, separators=(",", ":")).encode()

    def _frame(self, t: int) -> list[dict[str, Any]]:
        rng = self.rng
        net = self.net
        device = rng.choices(net.devices, cum_weights=net.all_cum)[0]
        lqi = max(0, min(255, device.lqi + rng.randint(-8, 8)))
        frame: dict[str, Any] = {
            "type": "frame_rx",
            "t": t,
            "nwk": device.nwk,
            "ieee": device.ieee,
            "lqi": lqi,
            "rssi": max(-128, min(127, device.rssi + rng.randint(-3, 3))),
        }
        result = [frame]
        if rng.random() < BROADCAST_SHARE:
            frame["broadcast"] = True
            return result
        hops = len(device.relays) + 1
        frame["last_hop"] = device.relays[-1] if device.relays else device.nwk
        frame["radius"] = 30 - hops + 1
        if device.relays:
            changed = rng.random() < ROUTE_CHANGE_SHARE
            if changed:
                device.relays = net._route(device, hops)
                frame["last_hop"] = device.relays[-1]
            if changed or rng.random() < ROUTE_RECORD_SHARE:
                self.route_records += 1
                result.append(
                    {"type": "route_record", "t": t, "nwk": device.nwk, "relays": [*device.relays]}
                )
        return result

    def _request(self, t: int) -> dict[str, Any]:
        rng = self.rng
        net = self.net
        device = rng.choices(net.routers, cum_weights=net.router_cum)[0]
        outcome = _weighted(rng, OUTCOME_WEIGHTS)
        event: dict[str, Any] = {
            "type": "request_done",
            "t": t,
            "ieee": device.ieee,
            "outcome": outcome,
            "retries": _weighted(rng, RETRY_WEIGHTS),
            "queue_ms": 0 if rng.random() < 0.8 else round(rng.expovariate(1 / 5), 1),
        }
        if outcome == "ok":
            rtt = rng.lognormvariate(math.log(55), 0.6) + 10 * len(device.relays)
            event["rtt_ms"] = round(rtt, 1)
        return event

    def _address_change(self, t: int) -> dict[str, Any]:
        net = self.net
        ends = [d for d in net.devices if not d.router] or net.devices
        device = self.rng.choice(ends)
        net.used.discard(device.nwk)
        device.nwk = net._new_nwk()
        self.address_changes += 1
        return {"type": "address_seen", "t": t, "ieee": device.ieee, "nwk": device.nwk}


def build_collectors(plan: Plan, devices: int, rate: float, tag: str) -> list[Collector]:
    """One collector per instance; deterministic for ``plan.seed`` and ``tag``."""
    collectors = []
    for index in range(plan.instances):
        rng = random.Random(f"{plan.seed}:{tag}:{index}")
        network = Network(rng, index, devices)
        collectors.append(Collector(network, rate / plan.instances, f"lasttest-{tag}-{index}"))
    return collectors


def instance_id(index: int) -> str:
    """Instance id (a UUID) used in the configuration."""
    return f"00000000-0000-4000-8000-{index + 1:012d}"


def make_config(plan: Plan) -> CoreConfig:
    """Core configuration with ``plan.instances`` instances and the storage settings."""
    return parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [
                {"id": instance_id(i), "name": f"Last {i + 1}", "base_topic": f"last{i + 1}"}
                for i in range(plan.instances)
            ],
            "storage": {
                "max_size_mb": plan.max_size_mb,
                "raw_retention_hours": plan.raw_hours,
                **({} if plan.flush_s is None else {"flush_interval_s": plan.flush_s}),
            },
        }
    )


# -- measuring --------------------------------------------------------------------------


@dataclass(slots=True)
class Timer:
    """Durations of one kind of step; samples only when asked for (percentiles)."""

    count: int = 0
    total_s: float = 0.0
    max_s: float = 0.0
    samples: list[float] | None = None

    def add(self, seconds: float) -> None:
        self.count += 1
        self.total_s += seconds
        self.max_s = max(self.max_s, seconds)
        if self.samples is not None:
            self.samples.append(seconds)

    def summary(self) -> dict[str, Any]:
        result: dict[str, Any] = {
            "count": self.count,
            "total_s": round(self.total_s, 3),
            "max_ms": round(self.max_s * 1000, 2),
        }
        if self.count:
            result["mean_ms"] = round(self.total_s / self.count * 1000, 3)
        if self.samples:
            result["p50_ms"] = round(percentile(self.samples, 50) * 1000, 2)
            result["p99_ms"] = round(percentile(self.samples, 99) * 1000, 2)
        return result


def open_rollup_bytes(db: Database) -> int:
    """Estimated memory of the open intervals (``sys.getsizeof`` of every object)."""
    size = sys.getsizeof
    total = size(db._open)
    for by_bucket in db._open.values():
        total += size(by_bucket)
        for by_device in by_bucket.values():
            total += size(by_device)
            for kinds in by_device.values():
                total += size(kinds)
                for entry in kinds.values():
                    total += size(entry) + size(entry.total)
                    total += sum(size(c) for c in (entry.values, entry.hist) if c)
                    total += sum(size(v) for v in (entry.low, entry.high) if isinstance(v, float))
    return total


@dataclass(slots=True)
class Probe:
    """Timers around the database steps (they run in the storage worker thread)."""

    timers: dict[str, Timer] = field(default_factory=dict)
    written_observations: int = 0
    #: Most open interval entries after a write, and their estimated memory then.
    open_entries_max: int = 0
    open_bytes_at_max: int = 0

    def timer(self, name: str, *, samples: bool = False) -> Timer:
        timer = self.timers.get(name)
        if timer is None:
            timer = self.timers[name] = Timer(samples=[] if samples else None)
        return timer

    def wrap(self, obj: Any, name: str, *, samples: bool = False) -> None:
        """Replace ``obj.name`` by a timed version (an instance attribute)."""
        original: Callable[..., Any] = getattr(obj, name)
        timer = self.timer(name, samples=samples)

        def timed(*args: Any, **kwargs: Any) -> Any:
            begin = time.perf_counter()
            try:
                return original(*args, **kwargs)
            finally:
                timer.add(time.perf_counter() - begin)

        setattr(obj, name, timed)

    def instrument(self, db: Database) -> None:
        """Time writing, rollup updates, retention and the status figures."""
        self.wrap(db, "write", samples=True)
        timed_write = db.write

        def write(observations: Sequence[Any], *args: Any) -> dict[str, Any]:
            self.written_observations += len(observations)
            try:
                return timed_write(observations, *args)
            finally:  # outside the timer: the estimate itself takes a while
                if db._open_count > self.open_entries_max:
                    self.open_entries_max = db._open_count
                    self.open_bytes_at_max = open_rollup_bytes(db)

        db.write = write  # type: ignore[method-assign,assignment]
        # Every call writes one rollup row (insert or update): the rollup write load.
        self.wrap(db, "_merge_rollup")
        for name in (
            "delete_raw_before",
            "delete_rollups_before",
            "delete_events_before",
            "shrink_step",
            "vacuum_step",
            "info",
        ):
            self.wrap(db, name)

    def summary(self) -> dict[str, Any]:
        return {name: timer.summary() for name, timer in sorted(self.timers.items())}

    def open_rollups(self, db: Database) -> dict[str, Any]:
        """Open intervals in memory and the number of rollup row writes."""
        merges = self.timers.get("_merge_rollup")
        return {
            "max_entries": self.open_entries_max,
            "bytes_at_max": self.open_bytes_at_max,
            "limit": db.open_rollups()["limit"],
            "spills": db.open_rollup_spills,
            "rollup_row_writes": merges.count if merges else 0,
        }


def percentile(values: Sequence[float], pct: float) -> float:
    """Nearest-rank percentile; 0 for no values."""
    if not values:
        return 0.0
    ordered = sorted(values)
    rank = max(0, min(len(ordered) - 1, math.ceil(pct / 100 * len(ordered)) - 1))
    return ordered[rank]


def proc_io() -> dict[str, int]:
    """``/proc/self/io`` of this process (empty where not available)."""
    try:
        text = Path("/proc/self/io").read_text(encoding="ascii")
    except OSError:
        return {}
    result = {}
    for line in text.splitlines():
        key, _, value = line.partition(":")
        with contextlib.suppress(ValueError):
            result[key.strip()] = int(value)
    return result


def rss_kib() -> int:
    """Current resident set size in KiB (0 where not available)."""
    with contextlib.suppress(OSError, ValueError):
        for line in Path("/proc/self/status").read_text(encoding="ascii").splitlines():
            if line.startswith("VmRSS:"):
                return int(line.split()[1])
    return 0


def cpu_s() -> float:
    """CPU time of the whole process (all threads)."""
    usage = resource.getrusage(resource.RUSAGE_SELF)
    return usage.ru_utime + usage.ru_stime


def file_sizes(path: Path) -> dict[str, int]:
    """Sizes of the database file and its WAL."""
    sizes = {}
    for suffix in ("", "-wal"):
        with contextlib.suppress(OSError):
            sizes["db" + suffix.replace("-", "_")] = os.stat(f"{path}{suffix}").st_size
    return sizes


_CATEGORY = {
    "observations": "raw",
    "observations_series": "raw",
    "observations_slice": "raw",
    "observations_at": "raw",
    "rollups": "rollups",
    "rollup_values": "rollup_values",
    "events": "events",
    "events_at": "events",
    "events_instance": "events",
    "sqlite_autoindex_events_1": "events",
    "event_devices": "events",
    "event_devices_event": "events",
}


def space_report(path: Path) -> dict[str, Any]:
    """Bytes per table and index (``dbstat``) and per kind of data, with row counts.

    Rollups of both resolutions share a table; their bytes are split by row count.
    """
    db = sqlite3.connect(path.absolute().as_uri() + "?mode=ro", uri=True)
    try:
        page_size = int(db.execute("PRAGMA page_size").fetchone()[0])
        pages = int(db.execute("PRAGMA page_count").fetchone()[0])
        free = int(db.execute("PRAGMA freelist_count").fetchone()[0])
        try:
            per_name = dict(db.execute("SELECT name, sum(pgsize) FROM dbstat GROUP BY name"))
            method = "dbstat"
        except sqlite3.OperationalError:
            per_name = {}
            method = "unavailable"
        rows = {
            "raw": db.execute("SELECT count(*) FROM observations").fetchone()[0],
            "events": db.execute("SELECT count(*) FROM events").fetchone()[0],
        }
        rollup_rows = dict(db.execute("SELECT resolution, count(*) FROM rollups GROUP BY 1"))
        value_rows = dict(db.execute("SELECT resolution, count(*) FROM rollup_values GROUP BY 1"))
    finally:
        db.close()
    rows["5m"] = rollup_rows.get(300_000, 0)
    rows["1h"] = rollup_rows.get(3_600_000, 0)
    rows["5m_values"] = value_rows.get(300_000, 0)
    rows["1h_values"] = value_rows.get(3_600_000, 0)
    grouped: dict[str, int] = {}
    for name, size in per_name.items():
        key = _CATEGORY.get(name, "other")
        grouped[key] = grouped.get(key, 0) + int(size)
    kinds = {"raw": grouped.get("raw", 0), "events": grouped.get("events", 0)}
    for table, five, hour in (
        ("rollups", rows["5m"], rows["1h"]),
        ("rollup_values", rows["5m_values"], rows["1h_values"]),
    ):
        size = grouped.get(table, 0)
        share = five / (five + hour) if five + hour else 0.0
        kinds["5m"] = kinds.get("5m", 0) + round(size * share)
        kinds["1h"] = kinds.get("1h", 0) + size - round(size * share)
    kinds["other"] = grouped.get("other", 0)
    return {
        "method": method,
        "page_size": page_size,
        "used_bytes": (pages - free) * page_size,
        "free_bytes": free * page_size,
        "bytes_by_object": dict(sorted(per_name.items())),
        "bytes_by_kind": kinds,
        "rows": rows,
        "bytes_per_raw_row": round(kinds["raw"] / rows["raw"], 1) if rows["raw"] else None,
    }


# -- realtime ---------------------------------------------------------------------------


class LoopMonitor:
    """Delay of the event loop (oversleep of a short sleep) and the buffer level."""

    def __init__(self, storage: SqliteStorage, interval_s: float = 0.02) -> None:
        self.storage = storage
        self.interval_s = interval_s
        self.delays_ms: list[float] = []
        self.max_buffered = 0

    async def run(self) -> None:
        loop = asyncio.get_running_loop()
        while True:
            begin = loop.time()
            await asyncio.sleep(self.interval_s)
            self.delays_ms.append((loop.time() - begin - self.interval_s) * 1000)
            self.max_buffered = max(self.max_buffered, len(self.storage._observations))

    def summary(self) -> dict[str, Any]:
        delays = self.delays_ms
        return {
            "samples": len(delays),
            "p50_ms": round(percentile(delays, 50), 2),
            "p99_ms": round(percentile(delays, 99), 2),
            "max_ms": round(max(delays, default=0.0), 2),
        }


def _services(storage: SqliteStorage, clock: Clock, config: CoreConfig) -> CoreServices:
    return CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )


def ingest_figures(core: Core, storage: SqliteStorage) -> dict[str, Any]:
    """Counters that must stay at zero, and what was accepted."""
    status = core.status()
    lost = {
        "storage_dropped_observations": storage.dropped_observations,
        "storage_dropped_events": storage.dropped_events,
        "storage_not_storable": storage.not_storable,
        "storage_write_errors": storage.write_errors,
        "storage_maintenance_errors": storage.maintenance_errors,
    }
    accepted = {"batches": 0, "events": 0, "observations": 0}
    for instance in status["instances"]:
        ingest = instance["ingest"]
        for key in (
            "batches_lost",
            "batches_rejected",
            "batches_bad_time",
            "batches_duplicate",
            "events_invalid",
            "events_bad_time",
            "events_unresolved_device",
            "internal_errors",
        ):
            lost[key] = lost.get(key, 0) + int(ingest[key])
        accepted["batches"] += int(ingest["batches_accepted"])
        accepted["events"] += int(ingest["events_accepted"])
        accepted["observations"] += int(ingest["observations_created"])
    return {"must_be_zero": lost, "accepted": accepted}


@dataclass(slots=True)
class Rig:
    """A core with SQLite storage, timers and one simulated collector per instance."""

    path: Path
    clock: Clock
    storage: SqliteStorage
    core: Core
    probe: Probe
    collectors: list[Collector]

    @classmethod
    def build(cls, plan: Plan, folder: Path, clock: Clock, devices: int, rate: float) -> Rig:
        config = make_config(plan)
        path = folder / "azd.db"
        storage = SqliteStorage(path, clock)
        probe = Probe()
        probe.instrument(storage._db)
        core = Core(RuntimeMode.TEST, config, _services(storage, clock, config))
        tag = "rt" if isinstance(clock, SystemClock) else "tl"
        return cls(path, clock, storage, core, probe, build_collectors(plan, devices, rate, tag))

    def message(self, index: int, payload: bytes, received_at: int) -> InboundMessage:
        """The MQTT message carrying one batch of instance ``index``."""
        return InboundMessage(f"last{index + 1}/{EVENTS_TOPIC}", payload, False, received_at)

    def traffic(self) -> dict[str, int]:
        """What the simulated collectors produced."""
        return {
            "messages": sum(c.messages for c in self.collectors),
            "route_records": sum(c.route_records for c in self.collectors),
            "address_changes": sum(c.address_changes for c in self.collectors),
            "observations_written": self.probe.written_observations,
        }


async def _send_realtime(plan: Plan, rig: Rig) -> tuple[float, float, float]:
    """Send the batches in real time.

    Returns generator CPU seconds, duration and the covered traffic time per instance.
    """
    loop = asyncio.get_running_loop()
    transports = []
    for index in range(plan.instances):
        transport = RecordingTransport()
        rig.core.attach_transport(instance_id(index), transport)
        transports.append(transport)
    await rig.core.start(wait_for_storage=False)
    await rig.core.storage_ready()
    generator_cpu = 0.0
    begin_ms = rig.clock.now_ms()
    last_end = [begin_ms] * plan.instances
    t0 = loop.time()
    interval_s = BATCH_INTERVAL_MS / 1000
    for number in range(-1, int(plan.realtime_s / interval_s)):
        for index, collector in enumerate(rig.collectors):
            # Staggered like independent collectors: instance i sends at (i+1)/n.
            due = t0 + number * interval_s + (index + 1) * interval_s / plan.instances
            await asyncio.sleep(max(0.0, due - loop.time()))
            now = rig.clock.now_ms()
            cpu = time.thread_time()
            if number < 0:
                payloads = collector.start_batches(begin_ms)
            else:
                payloads = collector.batches(last_end[index], now)
                last_end[index] = now
            generator_cpu += time.thread_time() - cpu
            for payload in payloads:
                await transports[index].inject(rig.message(index, payload, now))
    traffic_s = sum(end - begin_ms for end in last_end) / len(last_end) / 1000
    return generator_cpu, loop.time() - t0, traffic_s


async def run_realtime(plan: Plan, folder: Path) -> dict[str, Any]:
    """Wall-clock run with the background loop of the storage, as in production."""
    rig = Rig.build(plan, folder, SystemClock(), plan.devices, plan.rate)
    monitor = LoopMonitor(rig.storage)
    rss_before, io_before, cpu_before = rss_kib(), proc_io(), cpu_s()
    monitor_task = asyncio.get_running_loop().create_task(monitor.run())
    generator_cpu, duration_s, traffic_s = await _send_realtime(plan, rig)
    monitor_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await monitor_task
    figures = ingest_figures(rig.core, rig.storage)
    buffer_limit = rig.storage.stats()["buffer_limit"]
    buffered_at_stop = len(rig.storage._observations)
    begin = time.perf_counter()
    await rig.core.stop()
    stop_s = time.perf_counter() - begin
    core_cpu = cpu_s() - cpu_before - generator_cpu
    io_after = proc_io()
    io = {key: io_after[key] - io_before.get(key, 0) for key in io_after}
    traffic = rig.traffic()
    return {
        "duration_s": round(duration_s, 1),
        "instances": plan.instances,
        "devices_per_instance": plan.devices,
        **traffic,
        "messages_per_s": round(traffic["messages"] / traffic_s, 2),
        "cpu": {
            "generator_s": round(generator_cpu, 2),
            "core_and_storage_s": round(core_cpu, 2),
            "core_and_storage_percent_of_one_core": round(core_cpu / duration_s * 100, 2),
        },
        "rss_kib": {
            "before": rss_before,
            "after": rss_kib(),
            "peak": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        },
        "loop_delay": monitor.summary(),
        "buffer": {"max_buffered_observations": monitor.max_buffered, "limit": buffer_limit},
        "stop": {"buffered_observations": buffered_at_stop, "seconds": round(stop_s, 3)},
        "io": io,
        "io_per_hour": {k: round(v * 3600 / duration_s) for k, v in io.items() if v},
        "steps": rig.probe.summary(),
        "open_rollups": rig.probe.open_rollups(rig.storage._db),
        "ingest": figures,
        "database": {**file_sizes(rig.path), **space_report(rig.path)},
    }


# -- timelapse --------------------------------------------------------------------------


class Timelapse:
    """Simulated time, as fast as possible; flush and retention as the background loop."""

    def __init__(self, plan: Plan, folder: Path) -> None:
        self.plan = plan
        self.clock = ManualClock(SIM_START_MS)
        self.rig = Rig.build(plan, folder, self.clock, plan.timelapse_devices, plan.timelapse_rate)
        self.settings = self.rig.core.config.storage
        self.flush_timer = Timer(samples=[])
        self.flush_sizes: list[int] = []
        self.maintain_timer = Timer(samples=[])
        self.days: list[dict[str, Any]] = []
        self.max_buffered = 0
        self.limit_bytes = self.settings.max_size_mb * MIB
        self.first_reached_at_h: float | None = None
        self.max_used_after_maintain = 0
        self.started = time.perf_counter()
        self.io_day = proc_io()
        self.written_before = 0

    async def _ingest(self, index: int, payloads: list[bytes]) -> None:
        now = self.clock.now_ms()
        for payload in payloads:
            await self.rig.core.ingest(instance_id(index), self.rig.message(index, payload, now))

    async def run(self) -> dict[str, Any]:
        storage = self.rig.storage
        await storage.open()
        io_start = proc_io()
        for index, collector in enumerate(self.rig.collectors):
            await self._ingest(index, collector.start_batches(self.clock.now_ms()))
        end_ms = SIM_START_MS + round(self.plan.days * DAY_MS)
        next_day = SIM_START_MS + DAY_MS
        flush_ms = self.settings.flush_interval_s * 1000
        last_flush = SIM_START_MS
        while self.clock.now_ms() < end_ms:
            start = self.clock.now_ms()
            self.clock.advance(BATCH_INTERVAL_MS)
            now = self.clock.now_ms()
            for index, collector in enumerate(self.rig.collectors):
                await self._ingest(index, collector.batches(start, now))
            # Like the background loop: by interval, or early when half the buffer
            # (at most MAX_FLUSH_SIZE) is filled.
            buffered = len(storage._observations)
            if now - last_flush >= flush_ms or buffered >= storage._flush_size:
                self.max_buffered = max(self.max_buffered, buffered)
                self.flush_sizes.append(buffered)
                begin = time.perf_counter()
                await storage.flush()
                self.flush_timer.add(time.perf_counter() - begin)
                last_flush = now
            if (now - SIM_START_MS) % 60_000 == 0:
                await self._maintain(now)
            if now >= next_day or now >= end_ms:
                await self._day(now)
                next_day += DAY_MS
        await storage.flush()
        elapsed = time.perf_counter() - self.started
        io_end = proc_io()
        figures = ingest_figures(self.rig.core, storage)
        final = storage.stats()
        await storage.close()
        return self._result(elapsed, figures, final, io_start, io_end)

    async def _maintain(self, now: int) -> None:
        storage = self.rig.storage
        begin = time.perf_counter()
        await storage.maintain()
        self.maintain_timer.add(time.perf_counter() - begin)
        used = int(storage.stats()["used_bytes"] or 0)
        self.max_used_after_maintain = max(self.max_used_after_maintain, used)
        shrunk = storage._db._purged.get("purged_raw", 0) > 0
        if self.first_reached_at_h is None and shrunk and used >= 0.9 * self.limit_bytes:
            self.first_reached_at_h = round((now - SIM_START_MS) / HOUR_MS, 2)

    async def _day(self, now: int) -> None:
        """Size, write load and check duration at the end of a simulated day."""
        storage = self.rig.storage
        await storage.flush()
        io_now = proc_io()
        oldest_raw = (storage.stats().get("oldest") or {}).get("raw")
        written = self.rig.probe.written_observations
        self.days.append(
            {
                "day": len(self.days) + 1,
                "elapsed_s": round(time.perf_counter() - self.started, 1),
                "observations_written": written - self.written_before,
                "raw_hours_kept": round((now - oldest_raw) / HOUR_MS, 2) if oldest_raw else None,
                "file_bytes": file_sizes(self.rig.path),
                "io": {k: v - self.io_day.get(k, 0) for k, v in io_now.items()},
                "space": space_report(self.rig.path),
                "check": measure_check(self.rig.path, cold=False),
            }
        )
        self.io_day = proc_io()
        self.written_before = written

    def _result(
        self,
        elapsed: float,
        figures: dict[str, Any],
        final: dict[str, Any],
        io_start: dict[str, int],
        io_end: dict[str, int],
    ) -> dict[str, Any]:
        simulated_s = (self.clock.now_ms() - SIM_START_MS) / 1000
        return {
            "simulated_days": self.plan.days,
            "instances": self.plan.instances,
            "devices_per_instance": self.plan.timelapse_devices,
            "rate": self.plan.timelapse_rate,
            **self.rig.traffic(),
            "elapsed_s": round(elapsed, 1),
            "speedup": round(simulated_s / elapsed, 1),
            "io": {k: v - io_start.get(k, 0) for k, v in io_end.items()},
            "max_buffered_observations": self.max_buffered,
            "buffer_limit": self.settings.buffer_limit,
            "settings": asdict(self.settings),
            "flush": {
                **self.flush_timer.summary(),
                "observations_p50": round(percentile(self.flush_sizes, 50)),
                "observations_max": max(self.flush_sizes, default=0),
            },
            "maintain": self.maintain_timer.summary(),
            "db_steps": self.rig.probe.summary(),
            "open_rollups": self.rig.probe.open_rollups(self.rig.storage._db),
            "size_limit": {
                "limit_bytes": self.limit_bytes,
                "first_reached_at_h": self.first_reached_at_h,
                "max_used_after_maintain": self.max_used_after_maintain,
                "within_limit": self.max_used_after_maintain <= self.limit_bytes,
                "purged_before": final["purged_before"],
                "raw_hours_kept_at_end": self.days[-1]["raw_hours_kept"] if self.days else None,
            },
            "days": self.days,
            "ingest": figures,
            "database": {**file_sizes(self.rig.path), "rows": final["rows"]},
        }


async def run_timelapse(plan: Plan, folder: Path) -> dict[str, Any]:
    """See :class:`Timelapse`."""
    return await Timelapse(plan, folder).run()


# -- start-up and queries ---------------------------------------------------------------


def _drop_cache(path: Path) -> bool:
    """Evict the file from the page cache (no root needed); ``False`` if unsupported."""
    advise = getattr(os, "posix_fadvise", None)
    if advise is None:
        return False
    for suffix in ("", "-wal"):
        with contextlib.suppress(OSError):
            fd = os.open(f"{path}{suffix}", os.O_RDONLY)
            try:
                os.fsync(fd)
                advise(fd, 0, 0, os.POSIX_FADV_DONTNEED)
            finally:
                os.close(fd)
    return True


def measure_check(path: Path, *, cold: bool) -> dict[str, Any]:
    """Duration of the integrity check and of counting, as done when opening."""
    evicted = _drop_cache(path) if cold else False
    db = sqlite3.connect(path.absolute().as_uri() + "?mode=ro", uri=True)
    try:
        begin = time.perf_counter()
        db.execute("PRAGMA quick_check").fetchall()
        check_s = time.perf_counter() - begin
        begin = time.perf_counter()
        for sql in (
            "SELECT count(*) FROM observations",
            "SELECT count(*) FROM rollups WHERE resolution = 300000",
            "SELECT count(*) FROM rollups WHERE resolution = 3600000",
            "SELECT count(*) FROM events",
            "SELECT count(*) FROM devices",
        ):
            db.execute(sql).fetchone()
        count_s = time.perf_counter() - begin
    finally:
        db.close()
    return {
        "cold": evicted,
        "size_bytes": os.stat(path).st_size,
        "quick_check_s": round(check_s, 3),
        "count_s": round(count_s, 3),
    }


async def measure_stop(plan: Plan, folder: Path, now_ms: int) -> dict[str, Any]:
    """Duration of ``Core.stop`` with a full buffer on the database of the timelapse run.

    The buffer is filled through the ingest path without the background loop (nothing
    is written early), up to ``buffer_limit`` observations of the simulated network.
    """
    clock = ManualClock(now_ms)
    rig = Rig.build(plan, folder, clock, plan.timelapse_devices, plan.rate)
    storage = rig.storage
    for snapshot in await storage.open():
        rig.core.identities.restore(snapshot)
    limit = rig.core.config.storage.buffer_limit
    start = clock.now_ms()
    # One step adds about 1000 observations at the load target; stay below the limit.
    while len(storage._observations) < limit - 2_000:
        clock.advance(BATCH_INTERVAL_MS)
        now = clock.now_ms()
        for index, collector in enumerate(rig.collectors):
            for payload in collector.batches(start, now):
                await rig.core.ingest(instance_id(index), rig.message(index, payload, now))
        start = now
    buffered = len(storage._observations)
    begin = time.perf_counter()
    await rig.core.stop()
    seconds = time.perf_counter() - begin
    return {
        "buffered_observations": buffered,
        "dropped_observations": storage.dropped_observations,
        "written": rig.probe.written_observations,
        "seconds": round(seconds, 3),
        "database_bytes": os.stat(rig.path).st_size,
    }


async def measure_open(path: Path, clock: Clock, *, cold: bool) -> dict[str, Any]:
    """Full :meth:`SqliteStorage.open` (check, migration, caches, devices, counting)."""
    evicted = _drop_cache(path) if cold else False
    storage = SqliteStorage(path, clock)
    begin = time.perf_counter()
    devices = await storage.open()
    open_s = time.perf_counter() - begin
    await storage.close()
    return {"cold": evicted, "open_s": round(open_s, 3), "devices": len(devices)}


def extend_rollups(path: Path, simulated_days: float, target_days: int) -> int:
    """Fill older days with time-shifted copies of the simulated rollups.

    Only for measuring queries over 7 and 14 days; the copies keep the density of
    the simulated days. Returns the number of copies.
    """
    span = max(1, math.floor(simulated_days)) * DAY_MS
    copies = math.ceil(target_days * DAY_MS / span)
    db = sqlite3.connect(path)
    try:
        with db:
            for number in range(1, copies + 1):
                shift = number * span
                db.execute(
                    "INSERT OR IGNORE INTO rollups (resolution, device_id, bucket, kind_id, "
                    "unit_id, count, missing, degraded, numeric, total, low, high) "
                    "SELECT resolution, device_id, bucket - ?, kind_id, unit_id, count, "
                    "missing, degraded, numeric, total, low, high FROM rollups "
                    "WHERE bucket >= ? AND bucket < ?",
                    (shift, SIM_START_MS, SIM_START_MS + span),
                )
                db.execute(
                    "INSERT OR IGNORE INTO rollup_values (resolution, device_id, bucket, "
                    "kind_id, value_id, count) SELECT resolution, device_id, bucket - ?, "
                    "kind_id, value_id, count FROM rollup_values WHERE bucket >= ? AND bucket < ?",
                    (shift, SIM_START_MS, SIM_START_MS + span),
                )
    finally:
        db.close()
    return copies


async def measure_queries(plan: Plan, path: Path, now_ms: int) -> dict[str, Any]:
    """``stats/query`` of one whole instance over 24 h, 7 d and 14 d, all pages."""
    config = make_config(plan)
    clock = ManualClock(now_ms)
    storage = SqliteStorage(path, clock)
    core = Core(RuntimeMode.TEST, config, _services(storage, clock, config))
    await storage.open()
    results = {}
    try:
        for period in ("24h", "7d", "14d"):
            begin = time.perf_counter()
            params: dict[str, Any] = {"instance_id": instance_id(0), "period": period}
            pages = series = buckets = 0
            resolution = None
            while True:
                response = await core.api.handle(ApiRequest("q", "stats/query", params), READER)
                if response.error is not None:
                    raise RuntimeError(f"stats/query {period}: {response.error}")
                result = response.result
                pages += 1
                series += len(result["series"])
                buckets += sum(len(s.get("buckets", ())) for s in result["series"])
                resolution = result["resolution"]
                if result["next_cursor"] is None:
                    break
                params = {**params, "cursor": result["next_cursor"]}
            results[period] = {
                "seconds": round(time.perf_counter() - begin, 3),
                "resolution": resolution,
                "pages": pages,
                "series": series,
                "buckets": buckets,
            }
    finally:
        await storage.close()
    return results


# -- run and report ---------------------------------------------------------------------


def check_limits(result: dict[str, Any]) -> list[str]:
    """Violated hard limits (empty: passed)."""
    problems = []
    for mode in ("realtime", "timelapse"):
        part = result.get(mode)
        if part is None:
            continue
        for key, value in part["ingest"]["must_be_zero"].items():
            if value:
                problems.append(f"{mode}: {key} = {value}")
        if part["ingest"]["accepted"]["observations"] != part["observations_written"]:
            problems.append(
                f"{mode}: {part['ingest']['accepted']['observations']} observations accepted, "
                f"{part['observations_written']} written"
            )
    for mode in ("realtime", "timelapse"):
        part = result.get(mode)
        if part is not None and part["open_rollups"]["spills"]:
            problems.append(f"{mode}: open intervals exceeded their limit")
    realtime = result.get("realtime")
    if realtime is not None:
        p99 = realtime["loop_delay"]["p99_ms"]
        if p99 >= LIMIT_LOOP_DELAY_P99_MS:
            problems.append(f"realtime: event loop delay p99 {p99} ms")
        buffer = realtime["buffer"]
        if buffer["max_buffered_observations"] >= buffer["limit"]:
            problems.append("realtime: buffer was full")
    stop = result.get("stop_full_buffer")
    if stop is not None:
        if stop["dropped_observations"] or stop["written"] != stop["buffered_observations"]:
            problems.append("stop with a full buffer: not everything was written")
        if stop["seconds"] >= LIMIT_STOP_S:
            problems.append(f"stop with a full buffer took {stop['seconds']} s")
    timelapse = result.get("timelapse")
    if timelapse is not None:
        if timelapse["max_buffered_observations"] >= timelapse["buffer_limit"]:
            problems.append("timelapse: buffer was full")
        if not timelapse["size_limit"]["within_limit"]:
            problems.append("timelapse: database above the size limit after retention")
    return problems


def machine() -> dict[str, Any]:
    """CPU, kernel and Python of this computer (disk type: see the summary)."""
    cpu = platform.processor()
    with contextlib.suppress(OSError):
        for line in Path("/proc/cpuinfo").read_text(encoding="utf-8").splitlines():
            if line.startswith("model name"):
                cpu = line.split(":", 1)[1].strip()
                break
    return {
        "cpu": cpu,
        "cores": os.cpu_count(),
        "system": platform.platform(),
        "python": platform.python_version(),
        "sqlite": sqlite3.sqlite_version,
    }


async def run(plan: Plan, folder: Path, modes: Sequence[str]) -> dict[str, Any]:
    """Run the requested modes in ``folder`` (must be new or empty)."""
    folder.mkdir(parents=True, exist_ok=True)
    if any(folder.iterdir()):
        raise SystemExit(f"{folder} is not empty; nothing is overwritten or deleted")
    result: dict[str, Any] = {
        "plan": asdict(plan),
        "machine": machine(),
        "started_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    if "realtime" in modes:
        (folder / "realtime").mkdir()
        result["realtime"] = await run_realtime(plan, folder / "realtime")
    if "timelapse" in modes:
        (folder / "timelapse").mkdir()
        tl_folder = folder / "timelapse"
        result["timelapse"] = await run_timelapse(plan, tl_folder)
        path = tl_folder / "azd.db"
        end_ms = SIM_START_MS + round(plan.days * DAY_MS)
        if plan.startup:
            clock = ManualClock(end_ms)
            result["startup"] = {
                "check_warm": measure_check(path, cold=False),
                "check_cold": measure_check(path, cold=True),
                "open_warm": await measure_open(path, clock, cold=False),
                "open_cold": await measure_open(path, clock, cold=True),
            }
        result["stop_full_buffer"] = await measure_stop(plan, tl_folder, end_ms)
        if plan.queries:
            copies = extend_rollups(path, plan.days, 14)
            result["queries"] = {
                "rollup_copies": copies,
                "devices": plan.timelapse_devices,
                "periods": await measure_queries(plan, path, end_ms),
            }
    result["problems"] = check_limits(result)
    return result


def _mb(value: float | None) -> str:
    return "-" if value is None else f"{value / MIB:.1f} MiB"


def projection(result: dict[str, Any]) -> dict[str, Any] | None:
    """Size per day by kind of data and the resulting steady state with defaults."""
    timelapse = result.get("timelapse")
    if not timelapse or not timelapse["days"]:
        return None
    last = timelapse["days"][-1]["space"]
    days = timelapse["simulated_days"]
    written = timelapse["observations_written"]
    per_row = last["bytes_per_raw_row"]
    if per_row is None:
        return None
    raw_per_day = written / days * per_row
    kinds = last["bytes_by_kind"]
    per_day = {
        "raw": raw_per_day,
        "5m": kinds["5m"] / days,
        "1h": kinds["1h"] / days,
        "events": kinds["events"] / days,
    }
    settings = timelapse["settings"]
    steady = {
        "raw": per_day["raw"] * settings["raw_retention_hours"] / 24,
        "5m": per_day["5m"] * settings["rollup_5m_retention_days"],
        "1h": per_day["1h"] * settings["rollup_1h_retention_days"],
        "events": per_day["events"] * settings["event_retention_days"],
    }
    limit = settings["max_size_mb"] * MIB
    return {
        "per_day_bytes": {k: round(v) for k, v in per_day.items()},
        "steady_state_bytes": {k: round(v) for k, v in steady.items()},
        "steady_state_total_bytes": round(sum(steady.values()) + kinds["other"]),
        "within_limit": _steady_within_limit(per_day, steady, limit - kinds["other"]),
        "rows_per_day": {
            "raw": round(written / days),
            "5m": round(last["rows"]["5m"] / days),
            "1h": round(last["rows"]["1h"] / days),
            "events": round(last["rows"]["events"] / days),
        },
    }


def _steady_within_limit(
    per_day: dict[str, float], steady: dict[str, float], budget: float
) -> dict[str, float]:
    """Days kept per kind of data once the size limit cuts in ``SHRINK_ORDER``."""
    days = {kind: steady[kind] / per_day[kind] if per_day[kind] else 0.0 for kind in steady}
    total = sum(steady.values())
    for kind, keep_ms in SHRINK_ORDER:
        if total <= budget or not per_day.get(kind):
            continue
        keep_days = keep_ms / 86_400_000
        cut = min(max(0.0, days[kind] - keep_days) * per_day[kind], total - budget)
        days[kind] -= cut / per_day[kind]
        total -= cut
    return {
        "raw_hours": round(days["raw"] * 24, 1),
        "5m_days": round(days["5m"], 1),
        "1h_days": round(days["1h"], 1),
        "events_days": round(days["events"], 1),
    }


def _open_line(figures: dict[str, Any]) -> str:
    return (
        f"- Offene Intervalle: höchstens {figures['max_entries']} Einträge "
        f"(etwa {_mb(figures['bytes_at_max'])}, Grenze {figures['limit']}), "
        f"{figures['spills']} Mal übergelaufen; {figures['rollup_row_writes']} "
        "Schreibvorgänge auf Verdichtungszeilen"
    )


def summary(result: dict[str, Any]) -> str:
    """Readable summary (German, like the project documentation)."""
    m = result["machine"]
    lines = [
        "# Lasttest AZD-Speicher",
        "",
        f"Gestartet {result['started_at']} auf {m['cpu']} ({m['cores']} Threads), "
        f"Python {m['python']}, SQLite {m['sqlite']}.",
        "",
    ]
    realtime = result.get("realtime")
    if realtime:
        cpu = realtime["cpu"]
        delay = realtime["loop_delay"]
        write = realtime["steps"].get("write", {})
        io = realtime["io_per_hour"]
        lines += [
            "## Echtzeit",
            "",
            f"- {realtime['instances']} x {realtime['devices_per_instance']} Geräte, "
            f"{realtime['duration_s']} s, {realtime['messages']} Nachrichten "
            f"({realtime['messages_per_s']}/s), {realtime['observations_written']} Messwerte",
            f"- CPU Core+Speicher: {cpu['core_and_storage_s']} s "
            f"({cpu['core_and_storage_percent_of_one_core']} % eines Kerns); "
            f"Generator {cpu['generator_s']} s",
            f"- RSS: vorher {realtime['rss_kib']['before'] / 1024:.0f} MiB, nachher "
            f"{realtime['rss_kib']['after'] / 1024:.0f} MiB, Spitze "
            f"{realtime['rss_kib']['peak'] / 1024:.0f} MiB",
            f"- Loop-Verzögerung: p50 {delay['p50_ms']} ms, p99 {delay['p99_ms']} ms, "
            f"max {delay['max_ms']} ms",
            f"- Puffer höchstens {realtime['buffer']['max_buffered_observations']} von "
            f"{realtime['buffer']['limit']}; Stopp {realtime['stop']['seconds']} s mit "
            f"{realtime['stop']['buffered_observations']} gepufferten Messwerten",
            f"- Schreibvorgänge: {write.get('count', 0)} Transaktionen, p50 "
            f"{write.get('p50_ms')} ms, p99 {write.get('p99_ms')} ms, max {write.get('max_ms')} ms",
            f"- Je Stunde: write_bytes {_mb(io.get('write_bytes'))}, wchar "
            f"{_mb(io.get('wchar'))}, syscw {io.get('syscw', 0)}",
            f"- Datenbank am Ende: {_mb(realtime['database'].get('db'))} "
            f"(Rohwert {realtime['database']['bytes_per_raw_row']} Byte/Zeile)",
            _open_line(realtime["open_rollups"]),
            "",
        ]
    timelapse = result.get("timelapse")
    if timelapse:
        flush = timelapse["flush"]
        maintain = timelapse["maintain"]
        limit = timelapse["size_limit"]
        lines += [
            "## Zeitraffer",
            "",
            f"- {timelapse['instances']} x {timelapse['devices_per_instance']} Geräte, "
            f"{timelapse['rate']} Nachrichten/s, {timelapse['simulated_days']} Tage in "
            f"{timelapse['elapsed_s']} s (Faktor {timelapse['speedup']})",
            f"- Schreiben (inkl. Verdichtung), {flush['count']} Mal, je höchstens "
            f"{flush['observations_max']} Messwerte: p50 {flush.get('p50_ms')} ms, p99 "
            f"{flush.get('p99_ms')} ms, max {flush['max_ms']} ms",
            f"- Aufräumen je Minute: p50 {maintain.get('p50_ms')} ms, p99 "
            f"{maintain.get('p99_ms')} ms, max {maintain['max_ms']} ms",
            f"- Größengrenze {_mb(limit['limit_bytes'])}: zuerst erreicht nach "
            f"{limit['first_reached_at_h']} h, höchstens {_mb(limit['max_used_after_maintain'])}"
            f" belegt nach dem Aufräumen, Rohwerte am Ende {limit['raw_hours_kept_at_end']} h",
            _open_line(timelapse["open_rollups"]),
            "",
            "| Tag | Messwerte | Roh | 5 min | 1 h | Ereignisse | Datei | quick_check |",
            "| --- | --- | --- | --- | --- | --- | --- | --- |",
        ]
        for day in timelapse["days"]:
            kinds = day["space"]["bytes_by_kind"]
            lines.append(
                f"| {day['day']} | {day['observations_written']} | {_mb(kinds['raw'])} | "
                f"{_mb(kinds['5m'])} | {_mb(kinds['1h'])} | {_mb(kinds['events'])} | "
                f"{_mb(day['file_bytes'].get('db'))} | {day['check']['quick_check_s']} s |"
            )
        lines.append("")
    proj = projection(result)
    if proj:
        per_day = proj["per_day_bytes"]
        steady = proj["steady_state_bytes"]
        within = proj["within_limit"]
        lines += [
            "## Hochrechnung (Standardwerte der Aufbewahrung)",
            "",
            f"- Pro Tag: roh {_mb(per_day['raw'])}, 5 min {_mb(per_day['5m'])}, "
            f"1 h {_mb(per_day['1h'])}, Ereignisse {_mb(per_day['events'])}",
            f"- Beharrungszustand: roh {_mb(steady['raw'])}, 5 min {_mb(steady['5m'])}, "
            f"1 h {_mb(steady['1h'])}, Ereignisse {_mb(steady['events'])}, zusammen "
            f"{_mb(proj['steady_state_total_bytes'])}",
            f"- Innerhalb der Grenze im Beharrungszustand: roh {within['raw_hours']} h, "
            f"5 min {within['5m_days']} d, 1 h {within['1h_days']} d, "
            f"Ereignisse {within['events_days']} d",
            "",
        ]
    startup = result.get("startup")
    if startup:
        lines += [
            "## Start",
            "",
            f"- Datei {_mb(startup['check_warm']['size_bytes'])}: quick_check warm "
            f"{startup['check_warm']['quick_check_s']} s, kalt "
            f"{startup['check_cold']['quick_check_s']} s; Zählen warm "
            f"{startup['check_warm']['count_s']} s, kalt {startup['check_cold']['count_s']} s",
            f"- Öffnen komplett: warm {startup['open_warm']['open_s']} s, kalt "
            f"{startup['open_cold']['open_s']} s",
            "",
        ]
    stop = result.get("stop_full_buffer")
    if stop:
        lines += [
            "## Beenden mit vollem Puffer",
            "",
            f"- {stop['buffered_observations']} Messwerte auf eine Datei von "
            f"{_mb(stop['database_bytes'])}: Core.stop {stop['seconds']} s "
            f"(Grenze {LIMIT_STOP_S} s)",
            "",
        ]
    queries = result.get("queries")
    if queries:
        lines += ["## stats/query (eine Instanz, alle Seiten)", ""]
        for period, item in queries["periods"].items():
            lines.append(
                f"- {period}: {item['seconds']} s, Auflösung {item['resolution']}, "
                f"{item['pages']} Seiten, {item['series']} Reihen, {item['buckets']} Intervalle"
            )
        lines.append("")
    problems = result["problems"]
    lines += ["## Grenzen", ""]
    lines += [f"- VERLETZT: {p}" for p in problems] or ["- alle eingehalten"]
    return "\n".join(lines) + "\n"


def write_results(result: dict[str, Any], folder: Path) -> tuple[Path, Path]:
    """``ergebnis.json`` and ``zusammenfassung.md`` in ``folder``."""
    result = {**result, "projection": projection(result)}
    json_path = folder / "ergebnis.json"
    text_path = folder / "zusammenfassung.md"
    json_path.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", "utf-8")
    text_path.write_text(summary(result), "utf-8")
    return json_path, text_path


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0] if __doc__ else None)
    parser.add_argument("--short", action="store_true", help="quick run (as in pruefen.sh)")
    parser.add_argument("--mode", choices=("all", "realtime", "timelapse"), default="all")
    parser.add_argument("--seconds", type=float, help="duration of the realtime run")
    parser.add_argument("--days", type=float, help="simulated days of the timelapse run")
    parser.add_argument("--seed", type=int, help="seed of the generator")
    parser.add_argument("--instances", type=int, help="number of instances")
    parser.add_argument("--devices", type=int, help="devices per instance (both modes)")
    parser.add_argument("--rate", type=float, help="Zigbee messages per second (both modes)")
    parser.add_argument("--folder", type=Path, help="new, empty run folder below tmp/")
    args = parser.parse_args(argv)
    plan = SHORT if args.short else Plan()
    if args.seconds is not None:
        plan = replace(plan, realtime_s=args.seconds)
    if args.days is not None:
        plan = replace(plan, days=args.days)
    if args.seed is not None:
        plan = replace(plan, seed=args.seed)
    if args.instances is not None:
        plan = replace(plan, instances=args.instances)
    if args.devices is not None:
        plan = replace(plan, devices=args.devices, timelapse_devices=args.devices)
    if args.rate is not None:
        plan = replace(plan, rate=args.rate, timelapse_rate=args.rate)
    base = ROOT / "tmp" / "lasttest"
    stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    folder = (args.folder or base / f"{'kurz' if args.short else 'voll'}-{stamp}").resolve()
    if not folder.is_relative_to((ROOT / "tmp").resolve()):
        parser.error("the run folder must be below tmp/")
    modes = MODES if args.mode == "all" else (args.mode,)
    result = asyncio.run(run(plan, folder, modes))
    json_path, text_path = write_results(result, folder)
    print(text_path.read_text("utf-8"))
    print(f"Ergebnis: {json_path}")
    return 1 if result["problems"] else 0


if __name__ == "__main__":
    sys.exit(main())
