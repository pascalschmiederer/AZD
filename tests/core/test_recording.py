"""Full recording (docs/API.md, "Vollaufzeichnung").

Raw observations of a recording survive retention, size limit and a restart; the
limits stop it with an event; afterwards it is kept at most 7 days, until it is
exported or discarded; every changing command needs write permission.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore
from azd_core.api import ApiRequest
from azd_core.config import CONFIG_SCHEMA_VERSION, parse_config
from azd_core.export.recording import STATE_FILE
from azd_core.model import (
    DeviceKey,
    EventQuery,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Resolution,
    StatsQuery,
    Unit,
)
from azd_core.ports import Principal
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, WRITER

NOW = 1_797_926_500_000
HOUR = 3_600_000
DAY = 24 * HOUR
A = "0x00158d0000000a01"
B = "0x00158d0000000a02"


SECOND = "00000000-0000-4000-8000-0000000000b2"


def _core(path: Path, clock: ManualClock, *, two: bool = False) -> Core:
    instances = [{"id": INSTANCE_ID, "name": "Test", "base_topic": "zigbee2mqtt"}]
    if two:
        instances.append({"id": SECOND, "name": "Second", "base_topic": "z2m-two"})
    cfg = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": instances,
            "storage": {"raw_retention_hours": 1},
        }
    )
    services = CoreServices(
        clock=clock,
        storage=SqliteStorage(path, clock),
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


async def _call(core: Core, command: str, who: Principal = WRITER, **params: Any) -> Any:
    response = await core.api.handle(ApiRequest("1", command, params), who)
    assert response.error is None, response.error
    return response.result


async def _error(core: Core, command: str, who: Principal = WRITER, **params: Any) -> str:
    response = await core.api.handle(ApiRequest("1", command, params), who)
    assert response.error is not None
    return response.error.code.value


def _obs(ieee: str, at: int) -> Observation:
    return Observation(
        DeviceKey(INSTANCE_ID, ieee),
        ObservationKind.LINK_QUALITY,
        at,
        120,
        Unit.LQI,
        Provenance.COORDINATOR,
        "coordinator_frame_lqi",
    )


async def _add(core: Core, *observations: Observation) -> None:
    await core.services.storage.append_observations(list(observations))
    await core.services.storage.flush()


async def _raw(core: Core, ieee: str) -> list[int]:
    result = await core.services.storage.query_stats(
        StatsQuery(INSTANCE_ID, NOW - DAY, NOW + DAY, ieee=ieee, resolution=Resolution.RAW)
    )
    return [p["at"] for s in result["series"] for p in s["points"]]


async def _maintain(core: Core) -> None:
    storage = core.services.storage
    assert isinstance(storage, SqliteStorage)
    await storage.maintain(None)


def test_changing_commands_need_write_permission(tmp_path: Path) -> None:
    async def run() -> list[str]:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        codes = [
            await _error(core, f"recording/{name}", READER, **params)
            for name, params in (
                ("start", {}),
                ("stop", {}),
                ("discard", {}),
                ("export", {"instance_id": INSTANCE_ID}),
            )
        ]
        status = await _call(core, "recording/status", READER)
        await core.stop()
        return [*codes, status["state"]]

    assert asyncio.run(run()) == ["forbidden"] * 4 + ["idle"]


def test_recorded_raw_data_survive_retention_and_restart(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)

    async def first() -> None:
        core = _core(path, clock)
        await core.start()
        await _add(core, _obs(A, NOW - HOUR // 2))
        status = await _call(core, "recording/start", duration_h=48)
        assert status["state"] == "recording"
        assert status["ends_at"] == NOW + 48 * HOUR
        assert status["max_bytes"] == 1024 * 1024 * 1024 // 2  # half of the 1 GB default
        await _add(core, _obs(A, NOW + 1000), _obs(B, NOW + 2000))
        await core.stop()

    async def second() -> dict[str, Any]:
        clock.advance(3 * HOUR)  # far beyond the raw retention of one hour
        core = _core(path, clock)
        await core.start()
        await _maintain(core)
        result = {
            "a": await _raw(core, A),
            "b": await _raw(core, B),
            "status": await _call(core, "recording/status", READER),
        }
        await core.stop()
        return result

    asyncio.run(first())
    assert (path.parent / STATE_FILE).is_file()
    result = asyncio.run(second())
    assert result["a"] == [NOW + 1000]  # the older value went by retention
    assert result["b"] == [NOW + 2000]
    assert result["status"]["state"] == "recording"
    assert result["status"]["observations"] == 2
    assert result["status"]["used_bytes"] > 0
    assert result["status"]["persistent"] is True


def test_only_selected_devices_are_protected(tmp_path: Path) -> None:
    clock = ManualClock(NOW)

    async def run() -> tuple[list[int], list[int], str]:
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        await _call(core, "recording/start", devices=[{"instance_id": INSTANCE_ID, "ieee": A}])
        await _add(core, _obs(A, NOW + 1000), _obs(B, NOW + 1000))
        clock.advance(3 * HOUR)
        await _maintain(core)
        a, b = await _raw(core, A), await _raw(core, B)
        bad = await _error(
            core, "recording/export", instance_id="00000000-0000-4000-8000-0000000000ff"
        )
        await core.stop()
        return a, b, bad

    a, b, bad = asyncio.run(run())
    assert a == [NOW + 1000]
    assert b == []
    assert bad == "invalid_request"


def test_limits_stop_report_and_expire(tmp_path: Path) -> None:
    clock = ManualClock(NOW)

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        seen: dict[str, Any] = {}
        await _call(core, "recording/start", duration_h=1)
        await _add(core, _obs(A, NOW + 1000))
        assert await _error(core, "recording/start") == "invalid_request"  # one at a time
        clock.advance(HOUR)
        await core.recording.check()
        seen["duration"] = await _call(core, "recording/status", READER)
        # The data stay protected for 7 days after the stop, then the retention applies.
        clock.advance(6 * DAY)
        await _maintain(core)
        seen["kept"] = await _raw(core, A)
        clock.advance(DAY)
        await core.recording.check()
        seen["expired"] = await _call(core, "recording/status", READER)
        await _maintain(core)
        seen["after"] = await _raw(core, A)
        # Size limit.
        await _call(core, "recording/start")
        await _add(core, _obs(A, clock.now_ms() + 10))
        core.recording.state.max_bytes = 1
        await core.recording.check()
        seen["size"] = await _call(core, "recording/status", READER)
        await core.services.storage.flush()
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.RECORDING_STOPPED,))
        )
        seen["events"] = [e.details["reason"] for e in page.events]
        await core.stop()
        return seen

    seen = asyncio.run(run())
    assert seen["duration"]["state"] == "stopped"
    assert seen["duration"]["stop_reason"] == "duration"
    assert seen["duration"]["keep_until"] == NOW + HOUR + 7 * DAY
    assert seen["kept"] == [NOW + 1000]
    assert seen["expired"]["state"] == "idle"
    assert seen["expired"]["last"]["outcome"] == "expired"
    assert seen["after"] == []
    assert seen["size"]["state"] == "stopped"
    assert seen["size"]["stop_reason"] == "size"
    assert seen["events"] == ["size", "duration"]


def test_export_and_discard_hand_the_data_back(tmp_path: Path) -> None:
    clock = ManualClock(NOW)

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        seen: dict[str, Any] = {}
        await _call(core, "recording/start")
        await _add(core, _obs(A, NOW + 1000))
        clock.advance(HOUR)
        await _call(core, "recording/stop")
        assert await _error(core, "recording/stop") == "invalid_request"
        assert await _error(core, "recording/export", instance_id=INSTANCE_ID, to=1) == (
            "invalid_request"
        )
        doc = await _call(core, "recording/export", instance_id=INSTANCE_ID, include_presence=True)
        seen["doc"] = doc
        seen["after_export"] = await _call(core, "recording/status", READER)
        await _call(core, "recording/start")
        seen["discard"] = await _call(core, "recording/discard")
        assert await _error(core, "recording/discard") == "invalid_request"
        await core.stop()
        return seen

    seen = asyncio.run(run())
    doc = seen["doc"]
    # The export says where its data come from (not "live").
    assert doc["selection"]["origin"] == "recording"
    assert doc["time"]["end"] == HOUR + 1
    series = doc["observations"]
    assert [p["value"] for s in series for p in s["points"]] == [120]
    assert seen["after_export"]["state"] == "idle"
    assert seen["after_export"]["last"]["outcome"] == "exported"
    assert seen["discard"]["state"] == "idle"
    assert seen["discard"]["last"]["outcome"] == "discarded"


def test_invalid_start_parameters(tmp_path: Path) -> None:
    async def run() -> list[str]:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        cases: tuple[dict[str, Any], ...] = (
            {"duration_h": 0},
            {"duration_h": 169},
            {"duration_h": "24"},
            {"devices": []},
            {"devices": [{"instance_id": "x", "ieee": A}]},
            {"devices": [{"instance_id": INSTANCE_ID, "ieee": "nope"}]},
        )
        codes = [await _error(core, "recording/start", **params) for params in cases]
        await core.stop()
        return codes

    assert asyncio.run(run()) == ["invalid_request"] * 6


def test_broken_state_file_does_not_stop_the_core(tmp_path: Path) -> None:
    (tmp_path / STATE_FILE).write_text("{not json")

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        status = await _call(core, "recording/status", READER)
        await core.stop()
        return dict(status)

    status = asyncio.run(run())
    assert status["state"] == "idle"
    assert status["load_error"]


def test_export_rules_of_the_recording(tmp_path: Path) -> None:
    """Not while running; parts allowed but kept; released after every instance."""
    clock = ManualClock(NOW)

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", clock, two=True)
        await core.start()
        seen: dict[str, Any] = {}
        await _call(core, "recording/start")
        await _add(core, _obs(A, NOW + 1000))
        seen["running"] = await _error(core, "recording/export", instance_id=INSTANCE_ID)
        clock.advance(HOUR)
        await _call(core, "recording/stop")
        part: dict[str, Any] = {"instance_id": INSTANCE_ID, "include_presence": True}
        await _call(core, "recording/export", **part, to=NOW + HOUR // 2)
        seen["outside"] = await _error(core, "recording/export", **part, to=NOW + 2 * HOUR)
        seen["after_parts"] = (await _call(core, "recording/status", READER))["state"]
        token = core.recording.state.started_at
        assert token is not None
        # An export of an older recording (other start) never releases this one.
        seen["stale"] = await core.recording.mark_exported(token - 1, INSTANCE_ID)
        await _call(core, "recording/export", instance_id=INSTANCE_ID)
        seen["one"] = await _call(core, "recording/status", READER)
        await _call(core, "recording/export", instance_id=SECOND)
        seen["both"] = await _call(core, "recording/status", READER)
        await core.stop()
        return seen

    seen = asyncio.run(run())
    assert seen["running"] == "invalid_request"
    assert seen["outside"] == "invalid_request"
    assert seen["after_parts"] == "stopped"
    assert seen["stale"] is False
    assert seen["one"]["state"] == "stopped"
    assert seen["one"]["exported"] == [INSTANCE_ID]
    assert seen["both"]["state"] == "idle"
    assert seen["both"]["last"]["outcome"] == "exported"


def test_downtime_ends_the_range_at_the_planned_end(tmp_path: Path) -> None:
    clock = ManualClock(NOW)

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        await _call(core, "recording/start", duration_h=1)
        await _add(core, _obs(A, NOW + 1000))
        usage = await _call(core, "recording/status", READER)
        await core.stop()
        clock.advance(3 * DAY)  # the core was off
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        await core.recording.check()
        status = await _call(core, "recording/status", READER)
        await core.stop()
        return {"usage": usage, "status": status}

    seen = asyncio.run(run())
    assert seen["usage"]["observations"] == 1
    assert seen["usage"]["used_bytes"] > 0
    status = seen["status"]
    assert status["stop_reason"] == "duration"
    assert status["stopped_at"] == NOW + HOUR
    assert status["keep_until"] == NOW + 3 * DAY + 7 * DAY


def test_state_file_with_wrong_types_is_set_aside(tmp_path: Path) -> None:
    state = {"version": 1, "state": "recording", "started_at": NOW, "max_bytes": "500"}
    (tmp_path / STATE_FILE).write_text(json.dumps(state))

    async def run() -> dict[str, Any]:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        status = await _call(core, "recording/status", READER)
        await core.stop()
        return dict(status)

    status = asyncio.run(run())
    assert status["state"] == "idle"
    assert status["load_error"]
    assert (tmp_path / (STATE_FILE + ".broken")).exists()
