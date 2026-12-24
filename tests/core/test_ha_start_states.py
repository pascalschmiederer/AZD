"""Saved diagnosis and infrastructure state over a start like in Home Assistant.

HA starts the core without instances and adds them afterwards (``add_instance`` with
``persist=False``). The waiting levels of the diagnosis and the open infrastructure
incidents must survive that, and the ``azd_stopped`` gap must appear for an instance
added after the start, as in a start with configured instances.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore
from azd_core.config import CoreConfig, InstanceConfig
from azd_core.model import EventQuery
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


def _core(folder: Path, clock: ManualClock, *, ha_like: bool) -> tuple[Core, list[str]]:
    cfg = CoreConfig() if ha_like else make_config()
    core = Core(
        RuntimeMode.TEST,
        cfg,
        CoreServices(
            clock=clock,
            storage=SqliteStorage(folder / "azd.db", clock),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        ),
    )
    script: list[str] = []

    async def fake(instance_id: str, start: int, end: int, **_: Any) -> Any:
        return {"counts": {}, "devices": [_rating(script.pop(0), start, end)]}

    core.diagnosis.evaluate = fake  # type: ignore[method-assign]
    return core, script


async def _tick(core: Core, script: list[str], clock: ManualClock, level: str) -> None:
    script.append(level)
    clock.advance(5 * MINUTE)
    await core.diagnosis.tick(INSTANCE_ID)


def _run(tmp_path: Path, ha_like: bool) -> tuple[Any, Any]:
    clock = ManualClock(T0)

    async def main() -> tuple[Any, Any]:
        first, script = _core(tmp_path, clock, ha_like=False)
        await first.start()
        await _tick(first, script, clock, "critical")  # waiting level, count 1
        await first.stop()
        saved_before = json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))
        second, _script2 = _core(tmp_path, clock, ha_like=ha_like)
        await second.start()
        if ha_like:
            await second.add_instance(make_config().instances[0], persist=False)
        await second.diagnosis._restore(INSTANCE_ID)
        track = second.diagnosis._tracks.get((INSTANCE_ID, IEEE))
        await second.stop()
        saved_after = json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))
        return (saved_before["instances"], track), saved_after["instances"]

    return asyncio.run(main())


@pytest.mark.parametrize("ha_like", [False, True])
def test_waiting_level_survives_the_start(tmp_path: Path, ha_like: bool) -> None:
    (before, track), after = _run(tmp_path, ha_like)
    assert before[INSTANCE_ID]["tracks"], before
    assert track is not None, after
    assert track.candidate is not None, (track, after)
    assert after[INSTANCE_ID]["tracks"], after


def test_unconfigured_instance_stays_in_the_file(tmp_path: Path) -> None:
    clock = ManualClock(T0)

    async def main() -> Any:
        first, script = _core(tmp_path, clock, ha_like=False)
        await first.start()
        await _tick(first, script, clock, "critical")
        await first.stop()
        second, _script = _core(tmp_path, clock, ha_like=True)
        await second.start()  # never gets the instance in this run
        second.diagnosis.state_file.changed()
        await second.stop()
        return json.loads((tmp_path / "azd-diagnosis.json").read_text("utf-8"))

    saved = asyncio.run(main())
    assert saved["instances"][INSTANCE_ID]["tracks"]


def _infra(tmp_path: Path, ha_like: bool) -> Any:
    clock = ManualClock(T0)
    state_file = tmp_path / "azd-infrastructure.json"
    state_file.write_text(
        json.dumps(
            {
                "version": 1,
                "alive_at": T0 - 3_600_000,
                "instances": {
                    INSTANCE_ID: {
                        "group": None,
                        "incidents": {
                            "z2m_offline": {
                                "since": T0 - 7_200_000,
                                "correlation_id": "c1",
                                "devices": [],
                            }
                        },
                    }
                },
            }
        )
    )

    async def main() -> Any:
        core, _ = _core(tmp_path, clock, ha_like=ha_like)
        await core.start()
        if ha_like:
            await core.add_instance(make_config().instances[0], persist=False)
        st = core.infrastructure.monitor._states.get(INSTANCE_ID)
        incidents = None if st is None else dict(st.incidents)
        await core.storage_ready()
        page = await core.services.storage.list_events(EventQuery(instance_id=INSTANCE_ID))
        types = [e.type.value for e in page.events]
        details = [e.details.get("source") for e in page.events]
        await core.stop()
        return incidents, types, details, json.loads(state_file.read_text())

    return asyncio.run(main())


@pytest.mark.parametrize("ha_like", [False, True])
def test_open_incident_and_stop_gap_survive_the_start(tmp_path: Path, ha_like: bool) -> None:
    incidents, types, details, saved = _infra(tmp_path, ha_like)
    assert incidents is not None
    assert "z2m_offline" in incidents
    assert types.count("data_gap") == 1
    assert details.count("azd_stopped") == 1
    assert INSTANCE_ID in saved["instances"]


def test_unknown_instance_gets_no_stop_gap(tmp_path: Path) -> None:
    clock = ManualClock(T0)
    (tmp_path / "azd-infrastructure.json").write_text(
        json.dumps({"version": 1, "alive_at": T0 - 3_600_000, "instances": {}})
    )
    other = InstanceConfig("00000000-0000-4000-8000-0000000000fe", "New", "z2m_new")

    async def main() -> list[str]:
        core, _ = _core(tmp_path, clock, ha_like=True)
        await core.start()
        await core.add_instance(other, persist=False)
        await core.remove_instance(other.id, persist=False)
        await core.add_instance(other, persist=False)  # a reload: still no gap
        await core.storage_ready()
        page = await core.services.storage.list_events(EventQuery(instance_id=other.id))
        await core.stop()
        return [e.type.value for e in page.events]

    assert "data_gap" not in asyncio.run(main())
