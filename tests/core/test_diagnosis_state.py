"""Hysteresis state of the diagnosis engine across restarts (``azd-diagnosis.json``)."""

from __future__ import annotations

import asyncio
import json
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.diagnosis import state
from azd_core.diagnosis.engine import DiagnosisEngine
from azd_core.model import Certainty, DiagnosticEvent, EventQuery, EventType
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, make_config

MINUTE = 60_000
IEEE = "0x00124b0000000001"
T0 = 1_797_926_400_000


def _rating(level: str, start: int, end: int) -> dict[str, Any]:
    reasons = (
        [{"code": "failing", "severity": level, "certainty": "observed"}]
        if level != "normal"
        else []
    )
    return {
        "ieee": IEEE,
        "name": "x",
        "category": "critical" if level == "critical" else "ok",
        "level": level,
        "flags": ["failing"] if reasons else [],
        "reasons": reasons,
        "certainty": {"observed": ["failing"] if reasons else [], "suspected": []},
        "start": start,
        "end": end,
    }


class Run:
    """One run of a core on a database in ``folder`` with scripted ratings."""

    def __init__(self, folder: Path | None, clock: ManualClock) -> None:
        cfg = make_config()
        storage: Any = (
            MemoryStorage() if folder is None else SqliteStorage(folder / "azd.db", clock)
        )
        self.core = Core(
            RuntimeMode.TEST,
            cfg,
            CoreServices(
                clock=clock,
                storage=storage,
                config_store=MemoryConfigStore(cfg.to_dict()),
                events=LocalEventBus(),
                authorizer=PermissionAuthorizer(),
                tasks=AsyncioTaskRunner(),
            ),
        )
        self.clock = clock
        self.engine: DiagnosisEngine = self.core.diagnosis

        async def fake(instance_id: str, start: int, end: int, **_: Any) -> Any:
            return {"counts": {}, "devices": [_rating(self.script.pop(0), start, end)]}

        self.script: list[str] = []
        self.engine.evaluate = fake  # type: ignore[method-assign]

    async def ticks(self, *levels: str) -> None:
        self.script.extend(levels)
        for _ in levels:
            self.clock.advance(5 * MINUTE)
            await self.engine.tick(INSTANCE_ID)

    async def changes(self) -> list[tuple[Any, Any]]:
        page = await self.core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RATING_CHANGED,))
        )
        return [(e.details["from_level"], e.details["to_level"]) for e in reversed(page.events)]

    def track(self) -> tuple[str, str | None, int] | None:
        found = self.engine._tracks.get((INSTANCE_ID, IEEE))
        if found is None:
            return None
        return found.confirmed.value, found.candidate and found.candidate.value, found.count


def test_waiting_level_continues_after_a_restart(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def main() -> tuple[list[Any], int]:
        first = Run(tmp_path, clock)
        await first.core.start()
        await first.ticks("critical")  # first of two evaluations
        assert await first.changes() == []
        await first.core.stop()
        writes = first.engine.state_file.writes
        second = Run(tmp_path, clock)
        await second.core.start()
        await second.ticks("critical")  # the second one: reported now
        after = await second.changes()
        await second.core.stop()
        return after, writes

    after, writes = asyncio.run(main())
    assert writes == 1
    assert after == [("normal", "critical")]
    saved = json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))
    assert saved["version"] == 1
    assert saved["instances"][INSTANCE_ID]["tracks"] == {IEEE: ["critical", None, 0]}


def test_open_disturbance_survives_deleted_events(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def main() -> tuple[Any, list[Any], dict[str, Any]]:
        first = Run(tmp_path, clock)
        await first.core.start()
        await first.ticks("critical", "critical")
        await first.core.stop()
        # The size limit or the retention removed the opening event.
        with sqlite3.connect(tmp_path / "azd.db") as db:
            db.execute("DELETE FROM event_devices")
            db.execute("DELETE FROM events")
        second = Run(tmp_path, clock)
        await second.core.start()
        await second.engine._restore(INSTANCE_ID)
        restored = second.track()
        await second.ticks("normal")  # first of two: still disturbed
        stable = await second.engine.stable_since(INSTANCE_ID, clock.now_ms(), [], 0)
        await second.ticks("normal")
        changes = await second.changes()
        await second.core.stop()
        return restored, changes, stable

    restored, changes, stable = asyncio.run(main())
    assert restored == ("critical", None, 0)
    assert stable["stable"] is False
    assert changes == [("critical", "normal")]  # after two evaluations, as before


def test_events_newer_than_the_file_win(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def main() -> Any:
        first = Run(tmp_path, clock)
        await first.core.start()
        await first.ticks("critical", "critical", "normal")  # critical, normal waiting
        await first.core.stop()
        # A crash after a later change: its event is stored, the file is older.
        clock.advance(10 * MINUTE)
        storage = SqliteStorage(tmp_path / "azd.db", clock)
        await storage.open()
        await storage.append_events(
            [
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.RATING_CHANGED,
                    at=clock.now_ms(),
                    certainty=Certainty.OBSERVED,
                    summary="x",
                    devices=(IEEE,),
                    details={"from_level": "critical", "to_level": "warning"},
                )
            ]
        )
        await storage.close()
        second = Run(tmp_path, clock)
        await second.core.start()
        await second.engine._restore(INSTANCE_ID)
        restored = second.track()
        await second.core.stop()
        return restored

    assert asyncio.run(main()) == ("warning", None, 0)


def test_nothing_is_written_without_a_change(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def main() -> list[int]:
        writes = []
        for levels in (("normal", "normal"), ("critical", "critical"), ("critical",), ()):
            run = Run(tmp_path, clock)
            await run.core.start()
            await run.ticks(*levels)
            await run.core.stop()
            writes.append(run.engine.state_file.writes)
        return writes

    # Normal throughout: no file. Then one write for the change, none for the unchanged
    # third and fourth run (the restored state is the stored one).
    assert asyncio.run(main()) == [0, 1, 0, 0]


def test_changes_share_one_delayed_write(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(state, "SAVE_DELAY_S", 0.2)
    clock = ManualClock(T0)

    async def main() -> tuple[int, int]:
        run = Run(tmp_path, clock)
        await run.core.start()
        await run.ticks("critical", "critical", "warning")
        before = run.engine.state_file.writes
        loop = asyncio.get_running_loop()
        end = loop.time() + 10
        while run.engine.state_file.writes == before and loop.time() < end:
            await asyncio.sleep(0.02)
        delayed = run.engine.state_file.writes
        await run.core.stop()  # nothing changed since: no further write
        return before, delayed - before + (run.engine.state_file.writes - delayed)

    before, written = asyncio.run(main())
    assert (before, written) == (0, 1)


def test_broken_file_is_set_aside_and_memory_storage_has_none(tmp_path: Path) -> None:
    (tmp_path / "azd-diagnosis.json").write_text("{nope", "utf-8")
    clock = ManualClock(T0)

    async def main() -> tuple[str | None, Any, Any]:
        run = Run(tmp_path, clock)
        await run.core.start()
        error = run.engine.state_file.load_error
        await run.ticks("critical")
        await run.core.stop()
        memory = Run(None, clock)
        await memory.core.start()
        await memory.ticks("critical")
        await memory.core.stop()
        return error, run.track(), memory.engine.state_file.path

    error, track, memory_path = asyncio.run(main())
    assert error is not None
    assert (tmp_path / "azd-diagnosis.json.broken").exists()
    assert track == ("normal", "critical", 1)
    assert memory_path is None


def test_invalid_entries_are_skipped_and_unconfigured_instances_kept(tmp_path: Path) -> None:
    """HA starts the core without instances: a saved instance not (yet) configured stays."""
    other = "00000000-0000-4000-8000-0000000000ff"
    (tmp_path / "azd-diagnosis.json").write_text(
        json.dumps(
            {
                "version": 1,
                "instances": {
                    INSTANCE_ID: {
                        "saved_at": T0,
                        "tracks": {
                            IEEE: ["warning", "critical", 1],
                            "0x00124b0000000002": ["bad", None, 0],
                            "0x00124b0000000003": ["normal", None, -1],
                        },
                    },
                    other: {"saved_at": T0, "tracks": {IEEE: ["critical", None, 0]}},
                },
            }
        ),
        "utf-8",
    )
    clock = ManualClock(T0 + MINUTE)

    async def main() -> tuple[Any, dict[str, Any]]:
        run = Run(tmp_path, clock)
        await run.core.start()
        await run.engine._restore(INSTANCE_ID)
        keys = set(run.engine._tracks)
        await run.core.stop()
        saved = json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))
        return keys, saved

    keys, saved = asyncio.run(main())
    assert keys == {(INSTANCE_ID, IEEE)}
    assert list(saved["instances"]) == [INSTANCE_ID, other]
    assert saved["instances"][other]["tracks"] == {IEEE: ["critical", None, 0]}
    # Nothing changed, so the file was not rewritten; invalid rows were only skipped.
    assert saved["instances"][INSTANCE_ID]["tracks"][IEEE] == ["warning", "critical", 1]


def test_a_write_during_the_restore_keeps_the_file_entry(tmp_path: Path) -> None:
    """A write while the events are read must not store a partial state as newer."""
    entry = {"saved_at": T0, "tracks": {IEEE: ["critical", None, 0]}}
    (tmp_path / "azd-diagnosis.json").write_text(
        json.dumps({"version": 1, "instances": {INSTANCE_ID: entry}}), "utf-8"
    )
    clock = ManualClock(T0 + MINUTE)

    async def main() -> tuple[Any, Any]:
        run = Run(tmp_path, clock)
        await run.core.start()
        reading = asyncio.Event()
        release = asyncio.Event()
        original = run.engine._rating_events

        async def slow(instance_id: str, start: int | None) -> Any:
            reading.set()
            await release.wait()
            return await original(instance_id, start)

        run.engine._rating_events = slow  # type: ignore[method-assign]
        restore = asyncio.create_task(run.engine._restore(INSTANCE_ID))
        await reading.wait()
        run.engine.state_file.changed()
        await run.engine.state_file.save()
        during = json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))
        release.set()
        await restore
        track = run.track()
        await run.core.stop()
        return during["instances"], track

    during, track = asyncio.run(main())
    assert during == {INSTANCE_ID: entry}
    assert track == ("critical", None, 0)
