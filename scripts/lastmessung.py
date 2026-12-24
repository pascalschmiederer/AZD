#!/usr/bin/env python3
"""Load of AZD on the whole system: repeatable measurement.

Was: Measures what AZD costs a Home Assistant system and what the collector costs
Zigbee2MQTT, always against a reference without AZD.

* ``ha``: a throwaway Home Assistant (``tmp/venv``) with its own config folder below
  ``tmp/t027/<run>/``, a throwaway Mosquitto container and a snapshot of AZD taken with
  ``git archive`` from ``--ref`` (default ``HEAD``), so work in progress in the checkout
  does not change the result; ``--ref arbeitsstand`` copies the checked-out files instead
  (uncommitted work, e.g. before and after a change). Phase ``ohne``: HA with MQTT and recorder, AZD not
  installed. Phase ``mit``: same config with AZD installed and set up. Data source:

  - ``--quelle live``: ``tmp/ha-demo/relay.py`` mirrors ``zigbee2mqtt/#`` read only from
    the production broker (access in ``tmp/rauchtest.env``) into the throwaway broker.
    The relay only subscribes there and skips ``/bridge/request/``; nothing of the
    measurement ever reaches the production broker.
  - ``--quelle replay``: the test data set (default ``tests/testdaten/gross.json.gz``)
    published in real time and in a loop under ``--instanzen`` base topics
    (``last1`` ...), times moved to now; one AZD instance per base topic.

  Measured per phase (after ``--einschwingen`` seconds): CPU of the HA process (mean,
  5 s and 60 s peaks), RSS, event loop delay (probe integration ``azd_lastprobe``,
  written into the config folder), ``write_bytes``/``wchar`` from ``/proc/<pid>/io``,
  growth of ``azd.db`` and ``home-assistant_v2.db`` (with WAL), and every MQTT message
  the HA client published (broker log ``log_type all``). In phase ``mit`` also AZD's own
  view (``system/status``, ``infrastructure/path`` every 5 min, events by type).
* ``sammler``: a throwaway Zigbee2MQTT 2.x container with the radio replaced by
  ``tests/e2e/z2m_last_adapter.cjs`` (Z-Stack byte stream with synthetic reports at a
  fixed rate) on a throwaway broker; phases without the collector and with the shipped
  collector (from the snapshot) per rate. Measures CPU and RSS of the Zigbee2MQTT node
  process and the messages and bytes per minute on ``bridge/azd/#``.
* ``bericht``: Markdown tables from ``ergebnis.json`` of one or more runs.

Warum: The user wants to know what the plugin costs the whole system; the same
procedure is repeated after each larger clean-up.

Never touches the user's systems: no publish to the production broker, no production
Zigbee2MQTT, no host installation changes; containers, network and processes started
here are stopped at the end (also on errors). Results stay in ``tmp/t027/<run>/``.

Usage (from the repository root)::

    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py ha --lauf live-1 --quelle live --ohne 30 --mit 30
    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py ha --lauf replay-1 --quelle replay --ohne 15 --mit 30
    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py sammler --lauf sammler-1 --dauer 10 --raten 2,50
    bash scripts/im-tmp.sh venv/bin/python -B ../scripts/lastmessung.py bericht live-1 replay-1 sammler-1

Exit codes: 0 done, 1 measurement failed, 2 wrong arguments or missing prerequisites.
"""

# Lazy imports on purpose: "publish" runs with the snapshot's azd_core on PYTHONPATH, and
# httpx/aiohttp/paho come from tmp/venv only when a measurement runs. The orchestration
# functions are long by nature (phases with clean-up in one place); long lines are commands.
# ruff: noqa: PLC0415, PLR0915, E501

from __future__ import annotations

import argparse
import asyncio
import collections
import contextlib
import datetime as dt
import io
import itertools
import json
import math
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import tarfile
import threading
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / "tmp"
BASE = TMP / "t027"
VENV = TMP / "venv"
RELAY = TMP / "ha-demo" / "relay.py"
RELAY_ENV = TMP / "rauchtest.env"
DATASET = ROOT / "tests" / "testdaten" / "gross.json.gz"
LAST_ADAPTER = ROOT / "tests" / "e2e" / "z2m_last_adapter.cjs"
FAKE_ADAPTER = ROOT / "tests" / "e2e" / "z2m_fake_adapter.cjs"
Z2M_IMAGE = "koenkk/zigbee2mqtt:2.14.4"
BROKER_IMAGE = "eclipse-mosquitto:2"
CLK = os.sysconf("SC_CLK_TCK")
PAGE = os.sysconf("SC_PAGE_SIZE")
SAMPLE_S = 5.0
#: Seconds after the start when the probe takes the heap profile (``--heap``).
HEAP_PROFILE_S = 900
PUB_PREFIX = "azd-t027-pub-"
RELAY_PREFIX = "azd-demo-relay-local-"

PROBE_MANIFEST = {
    "domain": "azd_lastprobe",
    "name": "AZD load probe",
    "codeowners": [],
    "documentation": "https://example.invalid/azd-lastprobe",
    "iot_class": "local_push",
    "requirements": [],
    "version": "0.0.1",
}

PROBE_CODE = '''"""Event loop delay probe of the load measurement (written by scripts/lastmessung.py).

A timer is due every 100 ms; how late it fires is the event loop delay. Every 10 s one
JSON line with count, p50, p99 and max (ms) is appended to lastprobe.jsonl, together with
the garbage collections of that window (count, longest pause and its generation). Once,
150 s after the start (inside the settling time; AZD_LASTPROBE_COUNT_S), the number of objects the garbage
collector tracks, as found and after a full collection; with AZD_LASTPROBE_HEAP=1 also the
most frequent types and, if tracemalloc runs, the allocations still alive by owner
(lastprobe-heap-<time>.json). With AZD_LASTPROBE_FREEZE=1 everything is frozen (gc.freeze) at
120 s, a measurement variant only.
"""
import collections as coll
import gc
import json
import os
import time
import tracemalloc

INTERVAL = 0.1


async def async_setup(hass, config):
    loop = hass.loop
    path = hass.config.path("lastprobe.jsonl")
    lags = []
    state = {"due": loop.time() + INTERVAL, "flush": loop.time() + 10}
    collections = {"n": 0, "max": 0.0, "gen": None, "sum": 0.0, "start": 0.0}

    def on_gc(phase, info):
        if phase == "start":
            collections["start"] = time.perf_counter()
            return
        pause = (time.perf_counter() - collections["start"]) * 1000
        collections["n"] += 1
        collections["sum"] += pause
        if pause > collections["max"]:
            collections["max"], collections["gen"] = pause, info.get("generation")

    gc.callbacks.append(on_gc)

    def write(line):
        with open(path, "a", encoding="utf-8") as f:
            f.write(line + "\\n")

    def tick():
        now = loop.time()
        lags.append(max(0.0, (now - state["due"]) * 1000))
        state["due"] = now + INTERVAL
        loop.call_at(state["due"], tick)
        if now >= state["flush"] and lags:
            ordered = sorted(lags)
            n = len(ordered)
            line = json.dumps({
                "t": time.time(), "n": n,
                "p50": ordered[n // 2], "p99": ordered[min(n - 1, int(n * 0.99))], "max": ordered[-1],
                "sum": sum(ordered),
                "gc_n": collections["n"], "gc_max": collections["max"],
                "gc_gen": collections["gen"], "gc_sum": collections["sum"],
            })
            lags.clear()
            collections.update(n=0, max=0.0, gen=None, sum=0.0)
            state["flush"] = now + 10
            hass.async_add_executor_job(write, line)

    def freeze():
        gc.collect()
        gc.freeze()

    def count_objects():
        # First as found (pending garbage included), then after a full collection: only
        # the second count says what is kept alive.
        found = len(gc.get_objects())
        gc.collect()
        line = json.dumps({"t": time.time(), "objects": found,
                           "objects_live": len(gc.get_objects()),
                           "frozen": gc.get_freeze_count()})
        hass.async_add_executor_job(write, line)
        if os.environ.get("AZD_LASTPROBE_HEAP") == "1":
            heap = heap_profile()
            hass.async_add_executor_job(write_heap, heap)

    def write_heap(heap):
        name = f"lastprobe-heap-{int(heap['t'])}.json"
        with open(hass.config.path(name), "w", encoding="utf-8") as f:
            json.dump(heap, f, indent=1)

    def heap_profile():
        types = coll.Counter(type(o).__name__ for o in gc.get_objects())
        result = {"t": time.time(), "types": types.most_common(40)}
        if tracemalloc.is_tracing():
            owners = coll.defaultdict(lambda: [0, 0])
            for stat in tracemalloc.take_snapshot().statistics("traceback"):
                key = owner(stat.traceback)
                owners[key][0] += stat.size
                owners[key][1] += stat.count
            # By number of blocks: the object count drives the garbage collector.
            ranked = sorted(owners.items(), key=lambda kv: -kv[1][1])
            result["owners"] = [[k, v[0], v[1]] for k, v in ranked[:80]]
        return result

    def owner(traceback):
        # Frames run from the oldest to the newest call. AZD wins if it is anywhere on
        # the stack (it caused the allocation); else the newest integration or module.
        frames = list(traceback)
        for frame in reversed(frames):
            name = frame.filename
            if "/azd_core/" in name or "/custom_components/azd/" in name:
                tail = name.split("/azd_core/")[-1].split("/custom_components/azd/")[-1]
                return "azd:" + tail + ":" + str(frame.lineno)
        for frame in reversed(frames):
            name = frame.filename
            if "/homeassistant/components/" in name:
                return "ha:" + name.split("/homeassistant/components/")[1].split("/")[0]
        for frame in reversed(frames):
            name = frame.filename
            if "/homeassistant/" in name:
                return "ha-core:" + name.split("/homeassistant/")[1]
        name = frames[-1].filename if frames else "?"
        if "/site-packages/" in name:
            return "pkg:" + name.split("/site-packages/")[1].split("/")[0]
        return "other:" + name.rsplit("/", 1)[-1]

    if os.environ.get("AZD_LASTPROBE_FREEZE") == "1":
        loop.call_later(120, freeze)
    loop.call_later(float(os.environ.get("AZD_LASTPROBE_COUNT_S", "150")), count_objects)
    loop.call_at(state["due"], tick)
    return True
'''


# --------------------------------------------------------------------------- helpers


def log(*parts: object) -> None:
    print(dt.datetime.now().strftime("%H:%M:%S"), *parts, flush=True)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def docker(*args: str, check: bool = True) -> str:
    out = subprocess.run(["docker", *args], capture_output=True, text=True, check=False)
    if check and out.returncode != 0:
        raise RuntimeError(f"docker {args[0]}: {out.stderr.strip()[:300]}")
    return out.stdout.strip()


def percentile(values: list[float], q: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    return float(ordered[min(len(ordered), max(1, math.ceil(q * len(ordered)))) - 1])


def rnd(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(value, digits)


def env_for_tmp() -> dict[str, str]:
    env = dict(os.environ)
    env.update(
        TMPDIR=str(TMP),
        TMP=str(TMP),
        TEMP=str(TMP),
        XDG_CACHE_HOME=str(TMP / "cache"),
        PYTHONPYCACHEPREFIX=str(TMP / "pycache"),
    )
    return env


def new_run(name: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,40}", name):
        raise SystemExit("Fehler: --lauf nur Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich")
    run = BASE / name
    if run.exists():
        raise SystemExit(
            f"Fehler: {run} gibt es schon; anderen Namen wählen (nichts wird gelöscht)"
        )
    run.mkdir(parents=True)
    return run


#: ``--ref`` value that copies the checked-out files instead of a commit (uncommitted
#: work, e.g. before and after a change in one session).
WORKTREE = "arbeitsstand"


def snapshot_worktree(target: Path) -> str:
    """Copy custom_components/azd and core/src/azd_core of the checkout into ``target``."""
    ignore = shutil.ignore_patterns("__pycache__", "*.pyc")
    for part in ("custom_components/azd", "core/src/azd_core"):
        source = ROOT / part
        shutil.copytree(source, target / part, symlinks=True, ignore=ignore)
    link = target / "custom_components" / "azd" / "azd_core"
    if not (link / "__init__.py").is_file():
        raise RuntimeError("snapshot: azd_core link does not resolve inside the snapshot")
    head = subprocess.run(
        ["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    version = (ROOT / "VERSION").read_text().strip()
    return f"{version} ({head} + Arbeitsstand)"


def snapshot(ref: str, target: Path, patch: Path | None = None) -> str:
    """Extract custom_components/azd and core/src/azd_core of ``ref`` into ``target``.

    ``patch`` (``git diff`` from the repository root) is applied on top: one change
    measured alone while other work is in progress in the checkout.
    """
    if ref == WORKTREE:
        if patch is not None:
            raise RuntimeError("--patch needs a Git ref, not the working tree")
        return snapshot_worktree(target)
    commit = subprocess.run(
        ["git", "-C", str(ROOT), "rev-parse", "--short", ref],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    data = subprocess.run(
        [
            "git",
            "-C",
            str(ROOT),
            "archive",
            "--format=tar",
            commit,
            "custom_components/azd",
            "core/src/azd_core",
        ],
        capture_output=True,
        check=True,
    ).stdout
    target.mkdir(parents=True)
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(target, filter="data")
    version = subprocess.run(
        ["git", "-C", str(ROOT), "show", f"{commit}:VERSION"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    link = target / "custom_components" / "azd" / "azd_core"
    if not (link / "__init__.py").is_file():
        raise RuntimeError("snapshot: azd_core link does not resolve inside the snapshot")
    if patch is not None:
        # The snapshot lies inside this repository: without the ceiling, git would apply
        # relative to the checkout and silently skip every path outside tmp/.
        env = {**os.environ, "GIT_CEILING_DIRECTORIES": str(target.parent.resolve())}
        apply = [
            "git",
            "apply",
            "--include=core/src/azd_core/*",
            "--include=custom_components/azd/*",
        ]
        # git skips paths outside the include patterns silently: refuse a patch without any.
        touched = subprocess.run(
            [*apply, "--numstat", str(patch.resolve())],
            cwd=target, env=env, check=True, capture_output=True, text=True,
        ).stdout.strip()  # fmt: skip
        if not touched:
            raise RuntimeError(f"snapshot: {patch} changes nothing below AZD's code")
        subprocess.run([*apply, str(patch.resolve())], cwd=target, env=env, check=True)
        return f"{version} ({commit} + {patch.name})"
    return f"{version} ({commit})"


# --------------------------------------------------------------------------- process sampling


def read_proc(pid: int) -> dict[str, float] | None:
    try:
        stat = Path(f"/proc/{pid}/stat").read_text()
        fields = stat[stat.rindex(")") + 2 :].split()
        cpu = (int(fields[11]) + int(fields[12])) / CLK
        rss = int(fields[21]) * PAGE
        sample: dict[str, float] = {"t": time.time(), "cpu_s": cpu, "rss": rss}
        try:
            for line in Path(f"/proc/{pid}/io").read_text().splitlines():
                key, value = line.split(":")
                if key in ("write_bytes", "wchar", "read_bytes", "syscw"):
                    sample[key] = int(value)
        except OSError:
            pass
        return sample
    except OSError, ValueError, IndexError:
        return None


def file_sizes(paths: dict[str, list[Path]]) -> dict[str, int]:
    out = {}
    for name, files in paths.items():
        total = 0
        for f in files:
            with contextlib.suppress(OSError):
                total += f.stat().st_size
        out[name] = total
    return out


class Sampler(threading.Thread):
    """Samples one process (and optional files) every SAMPLE_S seconds into a JSON lines file."""

    def __init__(self, pid_of: Any, out: Path, files: dict[str, list[Path]] | None = None) -> None:
        super().__init__(daemon=True)
        self.pid_of = pid_of
        self.out = out
        self.files = files or {}
        self.halt = threading.Event()

    def run(self) -> None:
        with self.out.open("a", encoding="utf-8") as f:
            while not self.halt.is_set():
                pid = self.pid_of()
                sample = read_proc(pid) if pid else None
                if sample is not None:
                    sample["pid"] = pid
                    sample.update({f"size_{k}": v for k, v in file_sizes(self.files).items()})
                    f.write(json.dumps(sample) + "\n")
                    f.flush()
                self.halt.wait(SAMPLE_S)


def load_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def summarize_samples(
    samples: list[dict[str, Any]],
    t0: float,
    t1: float,
    exclude: list[tuple[float, float]] | None = None,
) -> dict[str, Any]:
    """CPU, RSS, writes and file growth over [t0, t1] for one process (one pid).

    ``exclude``: time spans of the measurement's own API queries (login with password
    hashing, status reads); 5 s intervals touching them do not count for the CPU values.
    """
    s = [x for x in samples if t0 <= x["t"] <= t1]
    if len(s) < 2:
        return {"samples": len(s)}
    pids = {x["pid"] for x in s}
    if len(pids) != 1:
        return {"samples": len(s), "error": "process changed during the window"}
    wall = s[-1]["t"] - s[0]["t"]
    spans = exclude or []
    pairs = [
        (a, b)
        for a, b in itertools.pairwise(s)
        if b["t"] > a["t"] and not any(a["t"] <= e1 and b["t"] >= e0 for e0, e1 in spans)
    ]
    kept = sum(b["t"] - a["t"] for a, b in pairs) or wall
    cpu = sum(b["cpu_s"] - a["cpu_s"] for a, b in pairs)
    per5 = [100 * (b["cpu_s"] - a["cpu_s"]) / (b["t"] - a["t"]) for a, b in pairs]
    per60: list[float] = []
    for i in range(0, len(pairs) - 11):
        chunk = pairs[i : i + 12]
        if chunk[-1][1]["t"] - chunk[0][0]["t"] <= 65:  # 12 consecutive kept intervals
            per60.append(
                100
                * sum(b["cpu_s"] - a["cpu_s"] for a, b in chunk)
                / sum(b["t"] - a["t"] for a, b in chunk)
            )
    out: dict[str, Any] = {
        "samples": len(s),
        "wall_s": round(wall, 1),
        "cpu_excluded_s": round(wall - kept, 1),
        "cpu_pct_mean": rnd(100 * cpu / kept, 3),
        "cpu_pct_p95_5s": rnd(percentile(per5, 0.95), 2),
        "cpu_pct_max_5s": rnd(max(per5), 2) if per5 else None,
        "cpu_pct_max_60s": rnd(max(per60), 2) if per60 else None,
        "rss_mib_start": rnd(s[0]["rss"] / 2**20, 1),
        "rss_mib_end": rnd(s[-1]["rss"] / 2**20, 1),
        "rss_mib_mean": rnd(sum(x["rss"] for x in s) / len(s) / 2**20, 1),
        "rss_mib_max": rnd(max(x["rss"] for x in s) / 2**20, 1),
    }
    for key in ("write_bytes", "wchar", "syscw"):
        if key in s[0] and key in s[-1]:
            out[f"{key}_per_h"] = round((s[-1][key] - s[0][key]) / wall * 3600)
    for key in s[-1]:
        if key.startswith("size_"):
            name = key[5:]
            out[f"{name}_bytes_end"] = s[-1][key]
            out[f"{name}_growth_per_day"] = round((s[-1][key] - s[0].get(key, 0)) / wall * 86400)
    return out


def summarize_probe(lines: list[dict[str, Any]], t0: float, t1: float) -> dict[str, Any]:
    w = [x for x in lines if "n" in x and t0 <= x["t"] <= t1]
    if not w:
        return {"windows": 0}
    n = sum(x["n"] for x in w)
    return {
        "windows": len(w),
        "ticks": n,
        "mean_ms": rnd(sum(x["sum"] for x in w) / n, 3),
        "p50_ms_median": rnd(percentile([x["p50"] for x in w], 0.5), 3),
        "p99_ms_median": rnd(percentile([x["p99"] for x in w], 0.5), 3),
        "p99_ms_max": rnd(max(x["p99"] for x in w), 2),
        "max_ms": rnd(max(x["max"] for x in w), 1),
        # Garbage collection pauses (newer probes log them; older runs have none).
        "gc_max_ms": rnd(max((x.get("gc_max", 0.0) for x in w), default=0.0), 1),
        "gc_per_min": rnd(sum(x.get("gc_n", 0) for x in w) / max(1, len(w)) * 6, 1),
        # 10-s windows with a long collection pause or event loop delay (outliers).
        "gc_over_30ms_windows": sum(1 for x in w if x.get("gc_max", 0.0) > 30),
        "max_over_30ms_windows": sum(1 for x in w if x["max"] > 30),
        "max_over_50ms_windows": sum(1 for x in w if x["max"] > 50),
    }


# --------------------------------------------------------------------------- broker


class Broker:
    """Throwaway Mosquitto with ``log_type all`` (who published what), 127.0.0.1 only."""

    def __init__(self, name: str, network: str | None = None) -> None:
        self.name = name
        conf = "listener 1883\nallow_anonymous true\nlog_type all\nlog_dest stdout\n"
        net = ["--network", network] if network else []
        docker(
            "run", "-d", "--name", name, *net, "-p", "127.0.0.1::1883", BROKER_IMAGE,
            "sh", "-c", f"printf '{conf}' > /tmp/m.conf && exec mosquitto -c /tmp/m.conf",
        )  # fmt: skip
        self.port = int(docker("port", name, "1883/tcp").splitlines()[0].rsplit(":", 1)[1])
        for _ in range(50):
            with (
                contextlib.suppress(OSError),
                socket.create_connection(("127.0.0.1", self.port), 1),
            ):
                return
            time.sleep(0.2)

    def published(self, t0: float, t1: float, keep: Path | None = None) -> dict[str, Any]:
        """Publishes received by the broker in [t0, t1], by client group and HA topic."""
        text = subprocess.run(
            ["docker", "logs", self.name], capture_output=True, text=True, check=False
        ).stdout
        if keep is not None:
            keep.write_text(text)
        rx = re.compile(r"^(\d+): Received PUBLISH from (\S+) \(d\d, q\d, r(\d), m\d+, '([^']*)'")
        groups: collections.Counter[str] = collections.Counter()
        ha_topics: collections.Counter[str] = collections.Counter()
        for line in text.splitlines():
            m = rx.match(line)
            if not m or not (t0 <= int(m.group(1)) <= t1):
                continue
            client = m.group(2)
            if client.startswith(RELAY_PREFIX):
                groups["relay"] += 1
            elif client.startswith(PUB_PREFIX):
                groups["replay"] += 1
            else:
                groups["ha"] += 1
                ha_topics[m.group(4)] += 1
        return {"by_client": dict(groups), "ha_topics": dict(ha_topics.most_common(30))}

    def stop(self) -> None:
        docker("rm", "-f", "-v", self.name, check=False)


# --------------------------------------------------------------------------- Home Assistant


CONFIG_YAML = """# Throwaway HA of the load measurement (127.0.0.1 only, nothing productive).
homeassistant:
  name: AZD-Lastmessung
  language: de
  country: DE
  time_zone: Europe/Berlin
  unit_system: metric
  currency: EUR
  latitude: 52.52
  longitude: 13.40
  elevation: 0
recorder:
azd_lastprobe:
logger:
  default: warning
"""


def write_http_store(config: Path, port: int) -> None:
    conf = {
        "server_port": port, "server_host": ["127.0.0.1"], "cors_allowed_origins": [],
        "login_attempts_threshold": -1, "ip_ban_enabled": True, "ssl_profile": "intermediate_v6",
        "use_x_frame_options": True, "created_at": dt.datetime.now(dt.UTC).isoformat(),
        "error": None, "error_message": None,
    }  # fmt: skip
    store = config / ".storage" / "http"
    store.parent.mkdir(parents=True, exist_ok=True)
    data = {"version": 3, "minor_version": 1, "key": "http",
            "data": {"stable": conf, "pending": None, "yaml_migration_done": True}}  # fmt: skip
    store.write_text(json.dumps(data, indent=2))


class HomeAssistant:
    def __init__(
        self,
        run: Path,
        code: Path,
        *,
        debug: bool = False,
        gc_freeze: bool = False,
        heap: bool = False,
    ) -> None:
        self.run = run
        self.code = code
        #: ``hass --debug``: asyncio debug mode, logs every callback over 100 ms (costs CPU).
        self.debug = debug
        #: Variant: the probe freezes all objects 120 s after each start (``gc.freeze``).
        self.gc_freeze = gc_freeze
        #: Variant: tracemalloc from the start and a heap profile at 150 s (slow).
        self.heap = heap
        self.config = run / "ha"
        self.port = free_port()
        self.proc: subprocess.Popen[bytes] | None = None
        self._token: tuple[str, float] | None = None
        self.cred = self.config / "credentials.json"
        self.base = f"http://127.0.0.1:{self.port}"
        probe = self.config / "custom_components" / "azd_lastprobe"
        probe.mkdir(parents=True)
        (probe / "manifest.json").write_text(json.dumps(PROBE_MANIFEST, indent=2))
        (probe / "__init__.py").write_text(PROBE_CODE)
        (self.config / "configuration.yaml").write_text(CONFIG_YAML)
        write_http_store(self.config, self.port)

    def http_timeout(self, seconds: float) -> float:
        """Answer time allowed; tracemalloc (``heap``) slows HA down many times."""
        return seconds * 10 if self.heap else seconds

    def install_azd(self) -> None:
        (self.config / "custom_components" / "azd").symlink_to(
            self.code / "custom_components" / "azd"
        )

    def start(self) -> None:
        import httpx

        env = env_for_tmp()
        env["PYTHONPATH"] = str(self.code / "core" / "src")
        if self.gc_freeze:
            env["AZD_LASTPROBE_FREEZE"] = "1"
        if self.heap:
            env["AZD_LASTPROBE_HEAP"] = "1"
            env["PYTHONTRACEMALLOC"] = "25"
            # Set-up through the config flows takes minutes under tracemalloc.
            env["AZD_LASTPROBE_COUNT_S"] = str(HEAP_PROFILE_S)
        log_out = (self.run / "ha.stdout").open("ab")
        self.proc = subprocess.Popen(
            [str(VENV / "bin" / "hass"), "-c", str(self.config), "--log-file", str(self.run / "ha.log"), *(["--debug"] if self.debug else [])],
            cwd=TMP, env=env, stdout=log_out, stderr=subprocess.STDOUT, start_new_session=True,
        )  # fmt: skip
        for _ in range(int(self.http_timeout(180))):
            if self.proc.poll() is not None:
                raise RuntimeError("Home Assistant ended during start, see ha.log")
            with contextlib.suppress(httpx.HTTPError):
                if httpx.get(self.base + "/manifest.json", timeout=2).status_code == 200:
                    time.sleep(3)
                    return
            time.sleep(1)
        raise RuntimeError("Home Assistant did not answer within 180 s")

    @property
    def pid(self) -> int | None:
        return self.proc.pid if self.proc is not None and self.proc.poll() is None else None

    def stop(self) -> None:
        self._token = None
        if self.proc is None or self.proc.poll() is not None:
            return
        self.proc.send_signal(signal.SIGTERM)
        try:
            self.proc.wait(90)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait(10)

    # -- REST / websocket

    def token(self) -> str:
        """Access token, reused for 20 min (every login hashes the password and costs CPU)."""
        if self._token is not None and time.time() - self._token[1] < 1200:
            return self._token[0]
        token = self._login()
        self._token = (token, time.time())
        return token

    def _login(self) -> str:
        import httpx

        client_id = self.base + "/"
        with httpx.Client(base_url=self.base, timeout=self.http_timeout(30)) as c:
            state = (
                {s["step"]: s["done"] for s in c.get("/api/onboarding").json()}
                if not self.cred.exists()
                else {}
            )
            if not self.cred.exists() and not state.get("user"):
                pw = secrets.token_urlsafe(16)
                r = c.post("/api/onboarding/users", json={"client_id": client_id, "name": "Last",
                           "username": "last", "password": pw, "language": "de"})  # fmt: skip
                r.raise_for_status()
                with open(
                    os.open(self.cred, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w"
                ) as f:
                    json.dump({"username": "last", "password": pw}, f)
                tok = c.post("/auth/token", data={"grant_type": "authorization_code",
                             "code": r.json()["auth_code"], "client_id": client_id}).json()  # fmt: skip
                h = {"Authorization": f"Bearer {tok['access_token']}"}
                c.post("/api/onboarding/core_config", headers=h)
                c.post("/api/onboarding/analytics", headers=h)
                c.post("/api/onboarding/integration", headers=h,
                       json={"client_id": client_id, "redirect_uri": client_id})  # fmt: skip
                return str(tok["access_token"])
            cred = json.loads(self.cred.read_text())
            r = c.post("/auth/login_flow", json={"client_id": client_id, "handler": ["homeassistant", None],
                       "redirect_uri": client_id})  # fmt: skip
            fid = r.json()["flow_id"]
            r = c.post(f"/auth/login_flow/{fid}", json={"client_id": client_id, **cred})
            tok = c.post("/auth/token", data={"grant_type": "authorization_code", "code": r.json()["result"],
                         "client_id": client_id}).json()  # fmt: skip
            return str(tok["access_token"])

    def flow(self, handler: str, answer: Any) -> dict[str, Any]:
        import httpx

        h = {"Authorization": f"Bearer {self.token()}"}
        with httpx.Client(base_url=self.base, timeout=self.http_timeout(60), headers=h) as c:
            res = c.post("/api/config/config_entries/flow", json={"handler": handler}).json()
            for _ in range(8):
                if res.get("type") in ("create_entry", "abort"):
                    break
                res = c.post(
                    f"/api/config/config_entries/flow/{res['flow_id']}", json=answer(res)
                ).json()
            return dict(res)

    def entries(self) -> list[dict[str, Any]]:
        import httpx

        h = {"Authorization": f"Bearer {self.token()}"}
        return list(
            httpx.get(
                self.base + "/api/config/config_entries/entry",
                headers=h,
                timeout=self.http_timeout(30),
            ).json()
        )

    def setup_mqtt(self, port: int) -> None:
        def answer(res: dict[str, Any]) -> dict[str, Any]:
            if res["type"] == "menu":
                return {"next_step_id": "broker"}
            return {"broker": "127.0.0.1", "port": port, "protocol": "5",
                    "other_settings": {"set_client_cert": False, "set_ca_cert": "off", "transport": "tcp"}}  # fmt: skip

        res = self.flow("mqtt", answer)
        if res.get("type") != "create_entry":
            raise RuntimeError(f"MQTT setup failed: {json.dumps(res)[:300]}")

    def setup_azd(self, base: str) -> None:
        def answer(res: dict[str, Any]) -> dict[str, Any]:
            if res["type"] == "menu":
                return {"next_step_id": "manual"}
            if res.get("step_id") == "storage":
                schema = {f["name"]: f for f in res.get("data_schema", [])}
                default = schema.get("raw_retention_hours", {}).get("default")
                return {"raw_retention_hours": str(default)}
            return {"base_topic": base, "name": base}

        res = self.flow("azd", answer)
        if res.get("type") != "create_entry":
            raise RuntimeError(f"AZD setup for {base} failed: {json.dumps(res)[:300]}")

    def commands(self, calls: list[tuple[str, dict[str, Any]]]) -> list[Any]:
        """Run AZD API commands over the websocket API; returns the results in order."""
        import aiohttp

        token = self.token()

        async def go() -> list[Any]:
            out = []
            async with (
                aiohttp.ClientSession() as s,
                s.ws_connect(self.base + "/api/websocket") as ws,
            ):
                await ws.receive_json()
                await ws.send_json({"type": "auth", "access_token": token})
                await ws.receive_json()
                for i, (command, params) in enumerate(calls, start=1):
                    await ws.send_json(
                        {"id": i, "type": "azd/command", "command": command, "params": params}
                    )
                    while True:
                        msg = await ws.receive_json(timeout=self.http_timeout(60))
                        if msg.get("id") == i and msg.get("type") == "result":
                            res = (
                                msg.get("result")
                                if msg.get("success")
                                else {"error": msg.get("error")}
                            )
                            if isinstance(res, dict) and "ok" in res:  # ApiResponse.to_dict()
                                res = (
                                    res.get("result") if res["ok"] else {"error": res.get("error")}
                                )
                            out.append(res)
                            break
            return out

        return asyncio.run(go())


def start_source(args: argparse.Namespace, run: Path, port: int) -> subprocess.Popen[bytes]:
    env = env_for_tmp()
    py = str(VENV / "bin" / "python")
    if args.quelle == "live":
        # Read only: relay.py subscribes at the production broker and publishes only locally.
        cmd = [py, "-B", str(RELAY), str(RELAY_ENV), str(port)]
    else:
        env["PYTHONPATH"] = str(run / "code" / "core" / "src")
        cmd = [py, "-B", str(Path(__file__).resolve()), "publish", "--port", str(port),
               "--datensatz", str(args.datensatz), "--instanzen", str(args.instanzen)]  # fmt: skip
    out = (run / f"{args.quelle}.log").open("ab")
    return subprocess.Popen(
        cmd, cwd=TMP, env=env, stdout=out, stderr=subprocess.STDOUT, start_new_session=True
    )


def stop_process(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None or proc.poll() is not None:
        return
    proc.send_signal(signal.SIGTERM)
    try:
        proc.wait(20)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait(10)


def wait(seconds: float, what: str, status: Path | None = None) -> None:
    end = time.time() + seconds
    log(f"{what}: {seconds / 60:.1f} min")
    while (left := end - time.time()) > 0:
        time.sleep(min(left, 60))
        if status is not None:
            status.write_text(
                f"{dt.datetime.now().isoformat(timespec='seconds')} {what}, noch {left / 60:.1f} min\n"
            )


def base_topics(args: argparse.Namespace) -> list[str]:
    return (
        ["zigbee2mqtt"]
        if args.quelle == "live"
        else [f"last{i}" for i in range(1, args.instanzen + 1)]
    )


def azd_view(ha: HomeAssistant, bases: list[str]) -> dict[str, Any]:
    """AZD's own state: status, path flags and events by type, per instance."""
    status = ha.commands([("system/status", {})])[0]
    instances = [{"id": i.get("id") or i.get("instance_id"), "base": i.get("base_topic")}
                 for i in (status or {}).get("instances", [])]  # fmt: skip
    calls: list[tuple[str, dict[str, Any]]] = []
    for inst in instances:
        calls.append(("infrastructure/path", {"instance_id": inst["id"]}))
    calls.append(("event/list", {"limit": 1000}))
    results = ha.commands(calls) if calls else []
    paths = results[: len(instances)]
    events = results[len(instances)] if len(results) > len(instances) else {}
    kinds = collections.Counter(e.get("type") for e in (events or {}).get("events", []))
    return {
        "at": time.time(),
        "storage": (status or {}).get("storage"),
        "requests": [i.get("requests") for i in (status or {}).get("instances", [])],
        "collector": [i.get("collector") for i in (status or {}).get("instances", [])],
        "ingest": [i.get("ingest") for i in (status or {}).get("instances", [])],
        "self_diagnosis": (status or {}).get("self_diagnosis"),
        "paths": [
            {
                "flags": p.get("flags"),
                "flag_values": p.get("flag_values"),
                "incidents": p.get("incidents"),
            }
            for p in paths
            if isinstance(p, dict)
        ],
        "events_by_type": dict(kinds),
        "events": (events or {}).get("events", [])[:200],
    }


def query_spans(phase: dict[str, Any]) -> list[tuple[float, float]]:
    """Spans of the measurement's own API queries (older results: 5 s before each view)."""
    if phase.get("queries"):
        return [(a - 0.5, b + 0.5) for a, b in phase["queries"]]
    return [(v["at"] - 5, v["at"] + 1) for v in phase.get("azd", [])]


def cmd_ha(args: argparse.Namespace) -> int:
    if args.heap and args.einschwingen < HEAP_PROFILE_S + 60:
        # The profile stops the event loop for a long time; it must not fall into a window.
        args.einschwingen = HEAP_PROFILE_S + 60
    if args.quelle == "live" and not (RELAY.is_file() and RELAY_ENV.is_file()):
        print("Fehler: tmp/ha-demo/relay.py oder tmp/rauchtest.env fehlt", file=sys.stderr)
        return 2
    run = new_run(args.lauf)
    status = run / "status.txt"
    result: dict[str, Any] = {
        "kind": "ha",
        "quelle": args.quelle,
        "started": dt.datetime.now(dt.UTC).isoformat(),
    }
    result["code"] = snapshot(args.ref, run / "code", getattr(args, "patch", None))
    result["host"] = host_info()
    log("Code-Stand", result["code"], "-> ", run)
    broker = Broker(f"azd-t027-{args.lauf}-mqtt")
    ha = HomeAssistant(
        run, run / "code", debug=args.asyncio_debug, gc_freeze=args.gc_freeze, heap=args.heap
    )
    source: subprocess.Popen[bytes] | None = None
    files = {"azd_db": [ha.config / "azd" / n for n in ("azd.db", "azd.db-wal")],
             "ha_db": [ha.config / n for n in ("home-assistant_v2.db", "home-assistant_v2.db-wal")]}  # fmt: skip
    samples = run / "samples.jsonl"
    sampler = Sampler(lambda: ha.pid, samples, files)
    sampler.start()
    phases: dict[str, dict[str, Any]] = {}
    try:
        source = start_source(args, run, broker.port)
        time.sleep(5)
        for phase, minutes in (("ohne", args.ohne), ("mit", args.mit)):
            if minutes <= 0:
                continue
            if phase == "mit":
                ha.install_azd()
            log(f"Phase {phase}: HA startet (Port {ha.port})")
            ha.start()
            if not ha.cred.exists():
                ha.token()
            if not any(e["domain"] == "mqtt" for e in ha.entries()):
                ha.setup_mqtt(broker.port)
            if phase == "mit":
                for base in base_topics(args):
                    ha.setup_azd(base)
                log(
                    "AZD-Einträge:",
                    [(e["title"], e["state"]) for e in ha.entries() if e["domain"] == "azd"],
                )
            wait(args.einschwingen, f"Phase {phase}: einschwingen", status)
            t0 = time.time()
            views: list[dict[str, Any]] = []
            queries: list[tuple[float, float]] = []
            end = t0 + minutes * 60
            while time.time() < end:
                wait(min(300, end - time.time()), f"Phase {phase}: messen", status)
                if phase == "mit":
                    q0 = time.time()
                    with contextlib.suppress(Exception):
                        views.append(azd_view(ha, base_topics(args)))
                    queries.append((q0, time.time()))
            t1 = time.time()
            phases[phase] = {"t0": t0, "t1": t1, "minutes": minutes, "queries": queries}
            if views:
                phases[phase]["azd"] = views
            ha.stop()
            log(f"Phase {phase}: fertig")
            time.sleep(10)
    except Exception as err:
        result["error"] = f"{type(err).__name__}: {err}"
        log("Fehler:", result["error"])
    finally:
        ha.stop()
        stop_process(source)
        sampler.halt.set()
        sampler.join(10)
        all_samples = load_jsonl(samples)
        probe = load_jsonl(ha.config / "lastprobe.jsonl")
        for phase in phases.values():
            phase["process"] = summarize_samples(
                all_samples, phase["t0"], phase["t1"], query_spans(phase)
            )
            phase["loop"] = summarize_probe(probe, phase["t0"], phase["t1"])
            counted = [x for x in probe if "objects" in x and x["t"] < phase["t0"]]
            if counted:
                phase["gc_objects"] = counted[-1]
            phase["mqtt"] = broker.published(phase["t0"], phase["t1"])
        with contextlib.suppress(Exception):
            result["mqtt_total"] = broker.published(0, 2**62, keep=run / "broker.log")
        broker.stop()
        result["phases"] = phases
        result["finished"] = dt.datetime.now(dt.UTC).isoformat()
        (run / "ergebnis.json").write_text(json.dumps(result, indent=2, default=str))
        log("Ergebnis:", run / "ergebnis.json")
    return 1 if "error" in result else 0


def host_info() -> dict[str, Any]:
    model = next((line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines()
                  if line.startswith("model name")), "?")  # fmt: skip
    return {"cpu": model, "threads": os.cpu_count(), "python": sys.version.split()[0]}


# --------------------------------------------------------------------------- replay publisher


def cmd_publish(args: argparse.Namespace) -> int:
    """Publish a test data set in real time under N base topics, in a loop (local broker only)."""
    import paho.mqtt.client as paho
    from azd_core.adapters.replay import load_replay
    from paho.mqtt.enums import CallbackAPIVersion

    client = paho.Client(CallbackAPIVersion.VERSION2, client_id=f"{PUB_PREFIX}{int(time.time())}")
    client.connect("127.0.0.1", args.port)
    client.loop_start()
    stop = threading.Event()
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    bases = [f"last{i}" for i in range(1, args.instanzen + 1)]
    passes = 0
    while not stop.is_set():
        start = int(time.time() * 1000)
        messages, _info = load_replay(Path(args.datensatz), start=start)
        prefix = messages[0].topic.split("/", 1)[0] + "/"
        batches = sum(1 for m in messages if m.topic.endswith("/bridge/azd/events"))
        sent = 0
        for m in messages:
            delay = (m.received_at - start) / 1000 - (time.time() - start / 1000)
            if delay > 0 and stop.wait(delay):
                break
            rest = m.topic[len(prefix) :] if m.topic.startswith(prefix) else m.topic
            payload = m.payload
            if rest == "bridge/azd/events" and passes:
                # Continue the batch numbering in every further pass; the same
                # (collector.id, seq) again would be dropped as a duplicate.
                with contextlib.suppress(ValueError, KeyError, TypeError):
                    batch = json.loads(payload)
                    batch["seq"] += passes * batches
                    payload = json.dumps(batch, separators=(",", ":")).encode()
            for base in bases:
                client.publish(f"{base}/{rest}", payload, retain=m.retained)
                sent += 1
        passes += 1
        print(f"Durchlauf {passes}: {sent} Nachrichten", flush=True)
    client.loop_stop()
    client.disconnect()
    return 0


# --------------------------------------------------------------------------- collector in Zigbee2MQTT


def container_pid(name: str) -> int | None:
    """PID (host view) of the node process inside the container."""
    with contextlib.suppress(Exception):
        for line in docker("top", name, "-eo", "pid,comm").splitlines()[1:]:
            pid, comm = line.split(None, 1)
            if comm.strip() in ("node", "MainThread"):  # Node 22 names its main thread
                return int(pid)
    return None


def cmd_sammler(args: argparse.Namespace) -> int:
    import paho.mqtt.client as paho
    from paho.mqtt.enums import CallbackAPIVersion

    run = new_run(args.lauf)
    result: dict[str, Any] = {
        "kind": "sammler",
        "started": dt.datetime.now(dt.UTC).isoformat(),
        "image": Z2M_IMAGE,
    }
    result["code"] = snapshot(args.ref, run / "code", getattr(args, "patch", None))
    result["host"] = host_info()
    bundle = run / "code" / "core" / "src" / "azd_core" / "bundles" / "azd_collector.cjs"
    tag = f"azd-t027-{args.lauf}"
    z2m = f"{tag}-z2m"
    docker("network", "create", tag)
    broker = Broker(f"{tag}-mqtt", network=tag)
    counts: dict[str, Any] = {"msgs": [], "lock": threading.Lock()}

    def on_message(_c: Any, _u: Any, msg: Any) -> None:
        events = None
        caps = None
        with contextlib.suppress(Exception):
            body = json.loads(msg.payload)
            events = len(body.get("events", []))
            caps = [e for e in body.get("events", []) if e.get("type") == "capabilities"]
        with counts["lock"]:
            counts["msgs"].append((time.time(), msg.topic, len(msg.payload), events))
            if caps:
                counts["capabilities"] = caps[-1]

    counter = paho.Client(
        CallbackAPIVersion.VERSION2, client_id=f"azd-t027-zaehler-{int(time.time())}"
    )
    counter.on_message = on_message
    counter.on_connect = lambda c, *_: c.subscribe("zigbee2mqtt/bridge/azd/#")
    counter.connect("127.0.0.1", broker.port)
    counter.loop_start()
    samples = run / "samples.jsonl"
    current: dict[str, int | None] = {"pid": None}
    sampler = Sampler(lambda: current["pid"], samples)
    sampler.start()
    phases: dict[str, dict[str, Any]] = {}
    plan = [("ohne", args.raten[-1], False)] + [(f"mit-{r}", r, True) for r in args.raten]
    try:
        for name, rate, with_collector in plan:
            docker("rm", "-f", "-v", z2m, check=False)
            config = "\n".join([
                "homeassistant:", "  enabled: false", "frontend:", "  enabled: false",
                "mqtt:", "  base_topic: zigbee2mqtt", f"  server: mqtt://{tag}-mqtt:1883",
                "serial:", "  port: /dev/null", "  adapter: zstack",
                "advanced:", "  log_level: warning", "  network_key: GENERATE", "  pan_id: GENERATE",
                "  ext_pan_id: GENERATE", "availability:", "  enabled: false",
            ])  # fmt: skip
            mounts = [
                "-v",
                f"{FAKE_ADAPTER}:/azd/z2m_fake_adapter.cjs:ro",
                "-v",
                f"{LAST_ADAPTER}:/azd/z2m_last_adapter.cjs:ro",
            ]
            if with_collector:
                mounts += ["-v", f"{bundle}:/app/data/external_extensions/azd_collector.cjs:ro"]
            docker(
                "run", "-d", "--name", z2m, "--network", tag, "--mount", "type=volume,dst=/app/data", *mounts,
                "-e", f"AZD_Z2M_CONFIG={config}", "-e", "NODE_OPTIONS=--require /azd/z2m_last_adapter.cjs",
                "-e", f"AZD_LAST_RATE={rate}", "-e", f"AZD_LAST_DEVICES={args.geraete}",
                "--entrypoint", "sh", Z2M_IMAGE,
                "-c", 'printf "%s\\n" "$AZD_Z2M_CONFIG" > /app/data/configuration.yaml && exec /sbin/tini -- node index.js',
            )  # fmt: skip
            time.sleep(5)
            current["pid"] = container_pid(z2m)
            log(
                f"Sammler-Phase {name}: Rate {rate}/s, Sammler {'ja' if with_collector else 'nein'}, pid {current['pid']}"
            )
            time.sleep(args.einschwingen)
            current["pid"] = container_pid(z2m) or current["pid"]
            t0 = time.time()
            (run / "status.txt").write_text(
                f"{dt.datetime.now().isoformat(timespec='seconds')} Phase {name}\n"
            )
            time.sleep(args.dauer * 60)
            t1 = time.time()
            with counts["lock"]:
                window = [m for m in counts["msgs"] if t0 <= m[0] <= t1]
            minutes = (t1 - t0) / 60
            phases[name] = {
                "rate": rate, "collector": with_collector, "t0": t0, "t1": t1,
                "process": summarize_samples(load_jsonl(samples), t0, t1),
                "azd_msgs_per_min": rnd(len(window) / minutes, 2),
                "azd_bytes_per_min": round(sum(m[2] for m in window) / minutes),
                "azd_events_per_min": rnd(sum(m[3] or 0 for m in window) / minutes, 1),
                "z2m_log_tail": docker("logs", "--tail", "15", z2m, check=False)[-1500:],
            }  # fmt: skip
            current["pid"] = None
            docker("rm", "-f", "-v", z2m, check=False)
    except Exception as err:
        result["error"] = f"{type(err).__name__}: {err}"
        log("Fehler:", result["error"])
    finally:
        sampler.halt.set()
        sampler.join(10)
        counter.loop_stop()
        with contextlib.suppress(Exception):
            counter.disconnect()
        docker("rm", "-f", "-v", z2m, check=False)
        broker.stop()
        docker("network", "rm", tag, check=False)
        result["capabilities"] = counts.get("capabilities")
        result["phases"] = phases
        result["finished"] = dt.datetime.now(dt.UTC).isoformat()
        (run / "ergebnis.json").write_text(json.dumps(result, indent=2, default=str))
        log("Ergebnis:", run / "ergebnis.json")
    return 1 if "error" in result else 0


# --------------------------------------------------------------------------- report


def cmd_bericht(args: argparse.Namespace) -> int:
    for name in args.laeufe:
        data = json.loads((BASE / name / "ergebnis.json").read_text())
        print(
            f"### {name} ({data['kind']}, Code {data.get('code')}, {data.get('host', {}).get('cpu')})\n"
        )
        if data.get("error"):
            print(f"Fehler: {data['error']}\n")
        keys = ["cpu_excluded_s", "cpu_pct_mean", "cpu_pct_p95_5s", "cpu_pct_max_5s", "cpu_pct_max_60s", "rss_mib_mean",
                "rss_mib_end", "write_bytes_per_h", "wchar_per_h", "azd_db_growth_per_day",
                "ha_db_growth_per_day", "azd_db_bytes_end", "ha_db_bytes_end"]  # fmt: skip
        phases = data.get("phases", {})
        samples = load_jsonl(BASE / name / "samples.jsonl")
        if data["kind"] == "ha" and samples:  # recompute with the current rules (query spans)
            for phase in phases.values():
                phase["process"] = summarize_samples(
                    samples, phase["t0"], phase["t1"], query_spans(phase)
                )
        print("| Wert | " + " | ".join(phases) + " |")
        print("|---|" + "---|" * len(phases))
        for k in keys:
            row = [str(p.get("process", {}).get(k, "-")) for p in phases.values()]
            if any(v != "-" for v in row):
                print(f"| {k} | " + " | ".join(row) + " |")
        for k in ("mean_ms", "p50_ms_median", "p99_ms_median", "p99_ms_max", "max_ms"):
            row = [str(p.get("loop", {}).get(k, "-")) for p in phases.values()]
            if any(v != "-" for v in row):
                print(f"| loop_{k} | " + " | ".join(row) + " |")
        for k in ("azd_msgs_per_min", "azd_bytes_per_min", "azd_events_per_min"):
            row = [str(p.get(k, "-")) for p in phases.values()]
            if any(v != "-" for v in row):
                print(f"| {k} | " + " | ".join(row) + " |")
        row = [json.dumps(p.get("mqtt", {}).get("by_client", {})) for p in phases.values()]
        if any(r != "{}" for r in row):
            print("| mqtt_publish | " + " | ".join(row) + " |")
        print()
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    h = sub.add_parser("ha", help="HA mit und ohne AZD messen")
    h.add_argument("--lauf", required=True)
    h.add_argument("--quelle", choices=("live", "replay"), required=True)
    h.add_argument("--ohne", type=float, default=30, help="Minuten ohne AZD (0 = auslassen)")
    h.add_argument("--mit", type=float, default=30, help="Minuten mit AZD")
    h.add_argument(
        "--einschwingen", type=float, default=180, help="Sekunden nach dem Start, nicht gemessen"
    )
    h.add_argument(
        "--ref",
        default="HEAD",
        help=f"Git-Stand von AZD (Standard HEAD; {WORKTREE}: ausgecheckte Dateien)",
    )
    h.add_argument(
        "--patch",
        type=Path,
        help="git diff, auf den Stand von --ref angewandt (eine Änderung allein messen)",
    )
    h.add_argument("--datensatz", type=Path, default=DATASET)
    h.add_argument("--instanzen", type=int, default=3)
    h.add_argument(
        "--asyncio-debug",
        action="store_true",
        help="HA mit --debug: Rückrufe über 100 ms stehen in ha.log (nur zur Ursachensuche, kostet CPU)",
    )
    h.add_argument(
        "--gc-freeze",
        action="store_true",
        help="Messvariante: alle Objekte 120 s nach jedem Start einfrieren (gc.freeze)",
    )
    h.add_argument(
        "--heap",
        action="store_true",
        help="Ursachensuche: tracemalloc ab dem Start, Heap nach Besitzer 15 min nach dem Start (langsam; hebt --einschwingen auf mindestens 960 s)",
    )
    s = sub.add_parser("sammler", help="Sammler in Wegwerf-Zigbee2MQTT messen")
    s.add_argument("--lauf", required=True)
    s.add_argument("--dauer", type=float, default=10, help="Minuten je Phase")
    s.add_argument("--raten", type=lambda v: [float(x) for x in v.split(",")], default=[2.0, 50.0])
    s.add_argument("--geraete", type=int, default=100)
    s.add_argument("--einschwingen", type=float, default=60)
    s.add_argument("--ref", default="HEAD")
    b = sub.add_parser("bericht", help="Tabellen aus ergebnis.json")
    b.add_argument("laeufe", nargs="+")
    pub = sub.add_parser("publish", help=argparse.SUPPRESS)
    pub.add_argument("--port", type=int, required=True)
    pub.add_argument("--datensatz", required=True)
    pub.add_argument("--instanzen", type=int, default=3)
    a = p.parse_args(argv)
    if a.cmd in ("ha", "sammler") and shutil.which("docker") is None:
        print("Fehler: Docker fehlt", file=sys.stderr)
        return 2
    if a.cmd in ("ha", "sammler"):
        BASE.mkdir(parents=True, exist_ok=True)
    return {"ha": cmd_ha, "sammler": cmd_sammler, "bericht": cmd_bericht, "publish": cmd_publish}[
        a.cmd
    ](a)


if __name__ == "__main__":
    sys.exit(main())
