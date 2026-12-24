"""Build the data of an older AZD version for the update test. Not a test itself.

Runs the core of an older version (unpacked with ``git archive``) on a replay and writes
what a Home Assistant installation of that version kept: the history database
(``azd/azd.db`` as SQL text with its schema version), the settings store
(``.storage/azd.settings``), the state files next to the database and the config entry.
The results are versioned under ``tests/ha/daten_migration/<version>/``; the test reads
them, so it does not need the Git history (the published repository has its own).

Usage, from ``tmp/`` (``bash scripts/im-tmp.sh bash`` opens a shell there)::

    mkdir -p alt/<commit>
    git -C .. archive <commit> core | tar -x -C alt/<commit>
    # only for versions that have test data sets (0.0.60 and later):
    git -C .. archive <commit> tests/testdaten | tar -x -C alt/<commit>
    venv/bin/python -I ../tests/ha/daten_migration/erzeugen.py \\
        --tree alt/<commit> --version <version> --out ../tests/ha/daten_migration/<version>

Data so far: 0.0.50 from commit ``1b59caf`` (schema 3), 0.0.60 from ``36a48fa``
(schema 4). For a new release, add its data the same way; the test finds every folder.

Only artificial data: the replay is the example or a test data set of that version.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sqlite3
import sys
import tempfile
from pathlib import Path
from typing import Any

#: Same instance and base topic as ``tests/ha/conftest.py`` (``make_entry``).
INSTANCE_ID = "00000000-0000-4000-8000-0000000000a1"
BASE_TOPIC = "zigbee2mqtt"
#: Settings chosen on purpose (not the defaults), so the test sees they are kept.
STORAGE = {"raw_retention_hours": 72, "event_retention_days": 120, "flush_interval_s": 30}
METRICS = {"min_samples": 7}
OPERATIONS = {"history_limit": 750}
#: A profile, a device assignment and an exclusion (versions with profiles only).
DIAGNOSTICS_INSTANCE = {
    "settings": {"max_hops": 6},
    "profiles": {"keller": {"name": "Keller", "settings": {"min_lqi": 40}}},
    "devices": {
        "0xa2d0000000000003": {
            "profile": "keller",
            "settings": {"excluded_warnings": ["far"]},
        }
    },
}
#: Device the stored network map and energy scan refer to.
SCAN_ID = "s-migration-0001"
MAP_DEVICE = "0xa2d0000000000003"
COORDINATOR = "0xa2d0000000000001"
STORED_SECTIONS = ("storage", "metrics", "diagnostics", "operations", "energy_scan")


class ManualClock:
    """Moves with the replayed messages, so plausibility checks see matching times."""

    def __init__(self, now_ms: int) -> None:
        self.now = now_ms

    def now_ms(self) -> int:
        return self.now

    def monotonic_ms(self) -> float:
        return float(self.now)


def _config(core: Any, has_profiles: bool) -> dict[str, Any]:
    """Configuration validated by the old core, with all sections that version knew."""
    config = core.config
    data: dict[str, Any] = {
        "schema_version": config.CONFIG_SCHEMA_VERSION,
        "instances": [{"id": INSTANCE_ID, "name": BASE_TOPIC, "base_topic": BASE_TOPIC}],
        "storage": dict(STORAGE),
    }
    limits = {"metrics": "METRICS_LIMITS", "operations": "OPERATIONS_LIMITS"}
    for section, values in (("metrics", METRICS), ("operations", OPERATIONS)):
        if hasattr(config, limits[section]):
            data[section] = dict(values)
    if has_profiles:
        data["diagnostics"] = {"version": 1, "global": {}, "instances": {}}
        data["diagnostics"]["instances"][INSTANCE_ID] = json.loads(json.dumps(DIAGNOSTICS_INSTANCE))
    result: dict[str, Any] = config.parse_config(data).to_dict()
    return result


def _messages(core: Any, tree: Path) -> list[Any]:
    """A test data set of that version, else the example of its core."""
    replay = core.adapters.replay
    dataset = tree / "tests" / "testdaten" / "instabil_klein.json"
    if hasattr(replay, "load_replay") and dataset.exists():
        # Absolute times close to the time of that version, as a real installation.
        loaded, _ = replay.load_replay(dataset, start=1_797_926_400_000)
    else:
        example = tree / "core" / "src" / "azd_core" / "examples" / "sample_batches.jsonl"
        loaded = replay.load_jsonl(example)
    messages: list[Any] = loaded
    return messages


async def _run(core: Any, tree: Path, folder: Path, config_data: dict[str, Any]) -> int:
    """Replay into a SQLite database in ``folder``; returns the time of the last message."""
    runtime = core.runtime
    local = core.adapters.local
    memory = core.adapters.memory
    config = core.config.parse_config(config_data)
    messages = _messages(core, tree)
    clock = ManualClock(messages[0].received_at)
    storage = core.storage.SqliteStorage(folder / "azd.db", clock, config.storage)
    services = runtime.CoreServices(
        clock=clock,
        storage=storage,
        config_store=memory.MemoryConfigStore(config.to_dict()),
        events=local.LocalEventBus(),
        authorizer=local.PermissionAuthorizer(),
        tasks=local.AsyncioTaskRunner(),
    )
    instance = runtime.Core(runtime.RuntimeMode.REPLAY, config, services)
    transport = core.adapters.replay.ReplayTransport(messages)
    instance.attach_transport(INSTANCE_ID, transport)
    await instance.start()
    matches = core.adapters.replay._matches
    for recorded in messages:
        clock.now = max(clock.now, recorded.received_at)
        message = core.ports.InboundMessage(
            recorded.topic, recorded.payload, recorded.retained, recorded.received_at
        )
        for pattern, handler in list(transport._subscriptions):
            if matches(pattern, recorded.topic):
                await handler(message)
    # Past the end of the hour, so the 5-minute and hourly intervals are complete.
    clock.now += 2 * 3_600_000
    await storage.flush()
    await instance.stop()
    return clock.now


def _event(core: Any, at: int) -> Any:
    """One stored event, also for versions whose replay raises none."""
    model = core.model
    return model.DiagnosticEvent(
        id="ev-migration-0001",
        instance_id=INSTANCE_ID,
        type=model.EventType.ADDRESS_CHANGED,
        at=at,
        certainty=model.Certainty.OBSERVED,
        summary="address changed",
        devices=(MAP_DEVICE,),
        details={"old_nwk": 4660, "new_nwk": 22136},
    )


async def _add_event(core: Any, folder: Path, config_data: dict[str, Any], at: int) -> None:
    config = core.config.parse_config(config_data)
    storage = core.storage.SqliteStorage(folder / "azd.db", ManualClock(at), config.storage)
    await storage.open()
    await storage.append_events([_event(core, at)])
    await storage.flush()
    await storage.close()


async def _state_files(core: Any, folder: Path, at: int) -> None:
    """Stored energy scan and network map, written by the old stores themselves."""
    try:
        store_mod = __import__("azd_core.energy_scan.store", fromlist=["ScanStore"])
        state_mod = __import__("azd_core.networkmap.state", fromlist=["MapState"])
    except ImportError:
        return
    scans = store_mod.ScanStore(folder / store_mod.STATE_FILE)
    await scans.load()
    scans.scans.append(
        {
            "id": SCAN_ID,
            "instance_id": INSTANCE_ID,
            "name": "Vor dem Umbau",
            "at": at,
            "local_hour": 12,
            "channel": 15,
            "coordinator_type": "zStack3x0",
            "values": {str(c): (c * 3) % 100 for c in range(11, 27)},
            "sweeps": 4,
            "duration_exp": 5,
            "network": None,
            "task_id": None,
            "offline_ms": 900,
            "z2m_restored": True,
        }
    )
    await scans.save()
    maps = state_mod.MapState(folder / state_mod.STATE_FILE)
    await maps.load()
    entry = maps.of(INSTANCE_ID)
    entry.positions[MAP_DEVICE] = [120.5, -40.0, True]
    entry.layout_version = 3
    tables = __import__("azd_core.networkmap.tables", fromlist=["Table"])
    neighbor = {"ieee": MAP_DEVICE, "nwk": 4660, "type": "Router", "relationship": "sibling"}
    entry.tables[COORDINATOR] = tables.Table(
        owner=COORDINATOR,
        at=at,
        source=tables.SOURCE_SCAN,
        neighbors=[{**neighbor, "lqi": 180, "depth": 1}],
    )
    maps.dirty = True
    await maps.save()


def _dump(path: Path) -> str:
    """SQL text of the database with its schema version as the first statement."""
    with sqlite3.connect(path) as db:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        lines = [f"PRAGMA user_version = {version};", *db.iterdump()]
    db.close()
    return "\n".join(lines) + "\n"


class _Modules:
    """The old ``azd_core`` modules used here, imported after ``sys.path`` is set."""

    def __init__(self) -> None:
        import azd_core.adapters.local
        import azd_core.adapters.memory
        import azd_core.adapters.replay
        import azd_core.config
        import azd_core.model
        import azd_core.ports
        import azd_core.runtime
        import azd_core.storage

        self.adapters = azd_core.adapters
        self.config = azd_core.config
        self.model = azd_core.model
        self.ports = azd_core.ports
        self.runtime = azd_core.runtime
        self.storage = azd_core.storage


async def _generate(core: Any, tree: Path, work: Path, config_data: dict[str, Any]) -> int:
    """Run the old core into ``work``; returns the time the data end."""
    end = await _run(core, tree, work, config_data)
    await _add_event(core, work, config_data, end - 3_600_000)
    await _state_files(core, work, end - 1_800_000)
    return end


def _write_results(
    out: Path, work: Path, version: str, end: int, config_data: dict[str, Any], profiles: bool
) -> None:
    out.mkdir(parents=True, exist_ok=True)
    (out / "azd.sql").write_text(_dump(work / "azd.db"), encoding="utf-8")
    # Every state file the old core wrote next to the database (routing, operations ...).
    files = sorted(p.name for p in work.glob("azd-*.json"))
    for name in files:
        (out / name).write_text((work / name).read_text(encoding="utf-8"), encoding="utf-8")
    # What the HA store of that version kept: only storage before the profiles, then
    # the sections of ``STORED_SECTIONS`` in ``custom_components/azd/hub.py``.
    sections = STORED_SECTIONS if profiles else ("storage",)
    stored = {k: config_data[k] for k in sections if k in config_data}
    settings = {"version": 1, "minor_version": 1, "key": "azd.settings", "data": stored}
    (out / "azd.settings.json").write_text(json.dumps(settings, indent=2) + "\n", "utf-8")
    meta = {
        "version": version,
        "time_ms": end,
        "entry": {"base_topic": BASE_TOPIC, "instance_id": INSTANCE_ID},
        "state_files": files,
    }
    (out / "stand.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--tree", type=Path, required=True, help="unpacked older version")
    parser.add_argument("--version", required=True, help="its version, e.g. 0.0.60")
    parser.add_argument("--out", type=Path, required=True, help="target folder")
    args = parser.parse_args()
    tree = args.tree.resolve()
    sys.path.insert(0, str(tree / "core" / "src"))
    core = _Modules()
    profiles = (tree / "core" / "src" / "azd_core" / "profiles").is_dir()
    config_data = _config(core, profiles)
    # A new folder below the current one (tmp/ with scripts/im-tmp.sh); nothing is deleted.
    work = Path(tempfile.mkdtemp(prefix=f"migration-{args.version}-", dir=Path.cwd()))
    end = asyncio.run(_generate(core, tree, work, config_data))
    _write_results(args.out.resolve(), work, args.version, end, config_data, profiles)


if __name__ == "__main__":
    main()
