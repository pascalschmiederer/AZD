"""The core with the SQLite storage: restart safety, API commands, status, event loop."""

from __future__ import annotations

import asyncio
import logging
import sqlite3
import threading
import time
from importlib import resources
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore
from azd_core.adapters.replay import ReplayTransport, load_jsonl
from azd_core.api import ApiRequest, ErrorCode
from azd_core.config import CoreConfig, StorageSettings
from azd_core.model import DeviceKey, EventType, Observation, ObservationKind, Provenance, Unit
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage import SqliteStorage, StorageError, database
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, WRITER, make_config

#: Shortly after the timestamps of the replay example.
NOW = 1_797_926_500_000
HOUR = 3_600_000


def _core(path: Path, clock: ManualClock, config: CoreConfig | None = None) -> Core:
    cfg = config or make_config()
    services = CoreServices(
        clock=clock,
        storage=SqliteStorage(path, clock),
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    return Core(RuntimeMode.TEST, cfg, services)


async def _call(core: Core, command: str, **params: Any) -> Any:
    response = await core.api.handle(ApiRequest("1", command, params), READER)
    assert response.error is None, response.error
    return response.result


async def _code(core: Core, command: str, **params: Any) -> ErrorCode | None:
    response = await core.api.handle(ApiRequest("1", command, params), READER)
    return response.error.code if response.error else None


def _example() -> ReplayTransport:
    path = Path(str(resources.files("azd_core") / "examples" / "sample_batches.jsonl"))
    return ReplayTransport(load_jsonl(path))


def test_history_and_address_timeline_survive_a_restart(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)

    async def first_run() -> dict[str, Any]:
        core = _core(path, clock)
        transport = _example()
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await transport.run()
        seen = {
            "devices": await _call(core, "device/list", instance_id=INSTANCE_ID),
            "events": await _call(core, "event/list", instance_id=INSTANCE_ID),
            "stats": await _call(core, "stats/query", instance_id=INSTANCE_ID, period="1h"),
        }
        await core.stop()
        return seen

    async def second_run() -> dict[str, Any]:
        core = _core(path, clock)
        await core.start()
        seen = {
            "devices": await _call(core, "device/list", instance_id=INSTANCE_ID),
            "events": await _call(core, "event/list", instance_id=INSTANCE_ID),
            "stats": await _call(core, "stats/query", instance_id=INSTANCE_ID, period="1h"),
            "status": core.status()["storage"],
        }
        sensor = DeviceKey(INSTANCE_ID, "0x00124b0000000002")
        seen["history"] = core.identities.history(sensor)
        await core.stop()
        return seen

    before = asyncio.run(first_run())
    after = asyncio.run(second_run())
    assert after["devices"] == before["devices"]
    assert any(d["address_changes"] == 1 for d in after["devices"])
    assert len(after["history"]) == 2
    assert after["history"][0].valid_to == after["history"][1].valid_from
    assert after["events"] == before["events"]
    assert {e["type"] for e in after["events"]["events"]} >= {"data_gap", "address_changed"}
    assert after["stats"] == before["stats"]
    assert after["stats"]["series"]
    assert after["status"]["backend"] == "sqlite"
    assert after["status"]["rows"]["devices"] == len(after["devices"])


def test_api_commands_validate_their_parameters(tmp_path: Path) -> None:
    async def main() -> None:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        bad_requests: list[dict[str, Any]] = [
            {"limit": 0},
            {"type": "nope"},
            {"type": ["data_gap"] * (len(EventType) + 1)},
            {"type": [1]},
            {"cursor": "garbage"},
            {"ieee": "0x12"},
            {"from": 10, "to": 5},
        ]
        for params in bad_requests:
            assert await _code(core, "event/list", **params) is ErrorCode.INVALID_REQUEST, params
        assert await _code(core, "event/list", instance_id=INSTANCE_ID[:-1] + "9") is (
            ErrorCode.NOT_FOUND
        )
        stats_bad: list[dict[str, Any]] = [
            {},
            {"instance_id": INSTANCE_ID, "period": "3h"},
            {"instance_id": INSTANCE_ID, "kind": "temperature"},
            {"instance_id": INSTANCE_ID, "resolution": "10m"},
            {"instance_id": INSTANCE_ID, "resolution": "raw"},
            {"instance_id": INSTANCE_ID, "period": "1h", "from": 1, "to": 2},
            {"instance_id": INSTANCE_ID, "from": 1},
        ]
        for params in stats_bad:
            assert await _code(core, "stats/query", **params) is ErrorCode.INVALID_REQUEST, params
        for period, span in (("1h", 1), ("24h", 24), ("7d", 168), ("14d", 336)):
            result = await _call(core, "stats/query", instance_id=INSTANCE_ID, period=period)
            assert result["requested_end"] - result["requested_start"] == span * HOUR
            assert result["resolution"] == ("5m" if span <= 24 else "1h")
        month = {"from": NOW - 30 * 24 * HOUR, "to": NOW}
        free = await _call(core, "stats/query", instance_id=INSTANCE_ID, **month)
        assert free["resolution"] == "1h"
        too_long = {"from": 0, "to": NOW}
        assert await _code(core, "stats/query", instance_id=INSTANCE_ID, **too_long) is (
            ErrorCode.INVALID_REQUEST
        )
        page = await _call(core, "event/list", type=["data_gap", "data_gap"], limit=5)
        assert page == {"events": [], "next_cursor": None}
        names = {c["name"]: c for c in (await _call(core, "system/info"))["commands"]}
        assert names["stats/query"]["permission"] == "read"
        assert names["event/list"]["kind"] == "query"
        await core.stop()

    asyncio.run(main())


def test_storage_settings_come_from_the_configuration(tmp_path: Path) -> None:
    config = make_config()
    data = config.to_dict()
    assert data["storage"]["raw_retention_hours"] == 48
    custom = CoreConfig(config.instances, config.normalizer, StorageSettings(flush_interval_s=2))
    core = _core(tmp_path / "azd.db", ManualClock(NOW), custom)
    assert core.status()["storage"]["settings"]["flush_interval_s"] == 2


def test_newer_database_stops_the_start(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA user_version = 99")
    core = _core(path, ManualClock(NOW))
    transport = _example()
    core.attach_transport(INSTANCE_ID, transport)
    with pytest.raises(StorageError, match="newer"):
        asyncio.run(core.start())
    assert transport._subscriptions == []
    assert core.status()["storage"]["state"] == "failed"


def test_event_loop_keeps_running_during_large_writes_and_cleanup(tmp_path: Path) -> None:
    """REQUIREMENTS: database work must never block the event loop."""
    clock = ManualClock(NOW)
    storage = SqliteStorage(tmp_path / "azd.db", clock, StorageSettings(buffer_limit=1_000_000))
    devices = [DeviceKey(INSTANCE_ID, f"0x00124b{i:010x}") for i in range(500)]
    observations = [
        Observation(
            devices[i % 500],
            ObservationKind.LINK_QUALITY,
            NOW - 2 * HOUR + i * 20,
            i % 255,
            Unit.LQI,
            Provenance.COORDINATOR,
            "coordinator_frame_lqi",
        )
        for i in range(200_000)
    ]

    async def main() -> tuple[float, float, int]:
        await storage.open()
        loop_lags: list[tuple[float, float]] = []
        thread_lags: list[tuple[float, float]] = []
        running = True

        async def ticker() -> None:
            while running:
                started = time.perf_counter()
                await asyncio.sleep(0.005)
                loop_lags.append((started, time.perf_counter() - started - 0.005))

        def reference() -> None:
            # Same tick outside the event loop: what the machine (other processes, the
            # GIL) delays both of them is no blocking by AZD.
            while running:
                started = time.perf_counter()
                time.sleep(0.005)
                thread_lags.append((started, time.perf_counter() - started - 0.005))

        tick = asyncio.create_task(ticker())
        other = threading.Thread(target=reference, name="reference-ticker")
        other.start()
        await asyncio.sleep(0.05)
        began = time.perf_counter()
        for start in range(0, len(observations), 10_000):
            await storage.append_observations(observations[start : start + 10_000])
        await storage.flush()
        clock.advance(3 * 24 * HOUR)
        await storage.maintain()  # deletes all 200 000 raw rows in small transactions
        busy = time.perf_counter() - began
        running = False
        await tick
        await asyncio.to_thread(other.join)
        rows = storage.stats()["rows"]["observations"]
        await storage.close()
        return _loop_blocked(loop_lags, thread_lags), busy, rows

    worst, busy, rows = asyncio.run(main())
    assert rows == 0
    assert busy > 1.0, "the workload is too small to show anything"
    assert worst < 0.25, f"event loop blocked for {worst:.3f} s during {busy:.1f} s of work"


def _loop_blocked(
    loop_lags: list[tuple[float, float]], thread_lags: list[tuple[float, float]]
) -> float:
    """Longest delay of the event loop that the reference thread did not see as well.

    A loop blocked by database work in its own thread delays only the loop ticker; a
    machine under load delays both tickers in the same time span. Limit: a worker
    thread holding the GIL for long would delay both as well and is not seen here.
    """
    worst = 0.0
    for started, lag in loop_lags:
        ended = started + 0.005 + lag
        seen = max(
            (other for at, other in thread_lags if at < ended and at + 0.005 + other > started),
            default=0.0,
        )
        worst = max(worst, lag - seen)
    return worst


def test_blocked_loop_is_told_from_a_busy_machine() -> None:
    """The check above still sees a blocked loop while the machine is idle."""
    ticks = [(i * 0.01, 0.0) for i in range(100)]
    assert _loop_blocked([(0.5, 0.4)], ticks) == 0.4
    assert _loop_blocked([(0.5, 0.4)], [(0.45, 0.45)]) == 0.0


def test_stats_pages_keep_the_time_window_of_the_first_page(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(database, "BUCKET_LIMIT", 10)  # one device per page
    clock = ManualClock(NOW)
    devices = [DeviceKey(INSTANCE_ID, f"0x00124b{i:010x}") for i in range(3)]
    observations = [
        Observation(
            d,
            ObservationKind.LINK_QUALITY,
            NOW - m * 60_000,
            100,
            Unit.LQI,
            Provenance.COORDINATOR,
            "m",
        )
        for d in devices
        for m in range(5, 55, 5)
    ]

    async def main() -> None:
        core = _core(tmp_path / "azd.db", clock)
        await core.start()
        await core.services.storage.append_observations(observations)
        await core.services.storage.flush()
        params: dict[str, Any] = {"instance_id": INSTANCE_ID, "period": "1h"}
        first = await _call(core, "stats/query", **params)
        pages, cursor = [first], first["next_cursor"]
        while cursor is not None:
            clock.advance(30 * 60_000)  # the clock moves on between the pages
            page = await _call(core, "stats/query", **params, cursor=cursor)
            pages.append(page)
            cursor = page["next_cursor"]
        assert len(pages) == 3
        for page in pages:
            assert page["requested_start"] == NOW - HOUR
            assert page["requested_end"] == NOW
            assert page["resolution"] == "5m"
            assert page["series"][0]["summary"]["count"] == 10
        assert sorted(p["series"][0]["ieee"] for p in pages) == sorted(d.ieee for d in devices)
        # A cursor only fits the query it came from.
        cursor = first["next_cursor"]
        mismatches: list[dict[str, Any]] = [
            {"kind": "link_quality"},
            {"ieee": devices[0].ieee},
            {"resolution": "1h"},
            {"cursor": "s1.garbage"},
            {"cursor": cursor[:-4]},
        ]
        for extra in mismatches:
            request = {**params, "cursor": cursor, **extra}
            assert await _code(core, "stats/query", **request) is ErrorCode.INVALID_REQUEST, extra
        # from/to of a follow-up request are ignored as well; resolution may repeat.
        same = await _call(
            core,
            "stats/query",
            instance_id=INSTANCE_ID,
            cursor=cursor,
            resolution="5m",
            **{"from": 0, "to": 1},
        )
        assert same == pages[1]
        await core.stop()

    asyncio.run(main())


def test_background_open_holds_ingest_until_identities_are_restored(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)

    async def first_run() -> list[Any]:
        core = _core(path, clock)
        transport = _example()
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await transport.run()
        devices: list[Any] = await _call(core, "device/list", instance_id=INSTANCE_ID)
        await core.stop()
        return devices

    async def second_run() -> tuple[list[Any], dict[str, Any]]:
        core = _core(path, clock)
        storage = core.services.storage
        assert isinstance(storage, SqliteStorage)
        gate = asyncio.Event()
        real_open = storage.open

        async def slow_open() -> Any:
            await gate.wait()
            return await real_open()

        storage.open = slow_open  # type: ignore[method-assign]
        transport = _example()
        core.attach_transport(INSTANCE_ID, transport)
        await core.start(wait_for_storage=False)
        assert core.status()["storage"]["ready"] is False
        live = asyncio.create_task(transport.run())
        await asyncio.sleep(0.05)
        assert core.identities.devices(INSTANCE_ID) == []  # waits for the restore
        response = await core.api.handle(ApiRequest("1", "event/list", {}), READER)
        assert response.error is not None
        assert response.error.code is ErrorCode.UNAVAILABLE
        assert "not ready" in response.error.message
        gate.set()
        await live
        devices = await _call(core, "device/list", instance_id=INSTANCE_ID)
        status = core.status()["storage"]
        await core.stop()
        return devices, status

    before = asyncio.run(first_run())
    after, status = asyncio.run(second_run())
    assert status["ready"] is True
    assert status["failure"] is None
    # Same replay again after the restore: no device or address change counted twice.
    assert after == before


def test_failed_background_open_keeps_live_data(tmp_path: Path) -> None:
    path = tmp_path / "azd.db"
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA user_version = 99")
    before = path.read_bytes()

    async def main() -> tuple[dict[str, Any], list[Any], Any]:
        core = _core(path, ManualClock(NOW))
        transport = _example()
        core.attach_transport(INSTANCE_ID, transport)
        await core.start(wait_for_storage=False)
        await core.storage_ready()
        await transport.run()
        status = core.status()["storage"]
        devices = await _call(core, "device/list", instance_id=INSTANCE_ID)
        events = await _call(core, "event/list")
        await core.stop()
        return status, devices, (core.storage_failure, core.storage_too_new, events)

    status, devices, (failure, too_new, events) = asyncio.run(main())
    assert status["backend"] == "memory"
    assert status["ready"] is True
    assert "newer" in status["failure"]
    assert failure.endswith(status["failure"])  # status without the folder
    assert str(tmp_path) not in status["failure"]
    assert too_new is True
    assert devices  # live data keeps working
    assert events["events"]  # history in memory
    assert path.read_bytes() == before


def test_storage_settings_commands(tmp_path: Path) -> None:
    async def main() -> None:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        await core.start()
        current = await _call(core, "storage/settings")
        assert current["settings"]["raw_retention_hours"] == 48
        assert current["limits"]["max_size_mb"] == {"min": 16, "max": 1_048_576}
        # Nothing cut by the size limit yet: every configured retention holds.
        assert set(current["effective_retention"].values()) == {None}
        request = ApiRequest("2", "storage/settings/update", {"raw_retention_hours": 24})
        assert (await core.api.handle(request, READER)).error.code is ErrorCode.FORBIDDEN  # type: ignore[union-attr]
        response = await core.api.handle(request, WRITER)
        assert response.error is None, response.error
        assert core.config.storage.raw_retention_hours == 24
        stored = await core.services.config_store.load()
        assert stored is not None
        assert stored["storage"]["raw_retention_hours"] == 24
        assert core.status()["storage"]["settings"]["raw_retention_hours"] == 24
        # Profiles: the defaults are "standard", the SD card set is named, anything else custom.
        assert current["profiles"]["sd_card"] == {
            "raw_retention_hours": 24,
            "flush_interval_s": 300,
        }
        for values, profile in (
            ({"raw_retention_hours": 48, "flush_interval_s": 120}, "standard"),
            ({"raw_retention_hours": 24, "flush_interval_s": 300}, "sd_card"),
            ({"flush_interval_s": 200}, "custom"),
        ):
            change = ApiRequest("4", "storage/settings/update", values)
            assert (await core.api.handle(change, WRITER)).error is None
            assert (await _call(core, "storage/settings"))["profile"] == profile
        for params in ({}, {"nope": 1}, {"raw_retention_hours": 0}, {"max_size_mb": "x"}):
            bad = ApiRequest("3", "storage/settings/update", params)
            error = (await core.api.handle(bad, WRITER)).error
            assert error is not None
            assert error.code is ErrorCode.INVALID_REQUEST, params
        await core.stop()

    asyncio.run(main())


def test_stop_during_a_slow_open_closes_the_file_quietly(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    real_open = database.Database.open

    def slow_open(self: database.Database, now_ms: int) -> Any:
        time.sleep(0.5)  # longer than the stop timeout below
        return real_open(self, now_ms)

    monkeypatch.setattr(database.Database, "open", slow_open)

    async def main() -> tuple[SqliteStorage, Core]:
        core = _core(tmp_path / "azd.db", ManualClock(NOW))
        storage = core.services.storage
        assert isinstance(storage, SqliteStorage)
        await core.start(wait_for_storage=False)
        await asyncio.sleep(0.05)
        await core.stop(timeout_s=0.05)
        await asyncio.sleep(0.8)  # the open job finishes and cleans up
        assert core.services.tasks.running() == []
        return storage, core

    with caplog.at_level(logging.DEBUG):
        storage, core = asyncio.run(main())
    assert storage.state.value == "closed"
    assert storage._db._db is None  # connection closed
    assert storage._executor is None
    assert core.storage_failure is None  # no fallback after the stop
    assert core.status()["storage"]["backend"] == "sqlite"
    assert [r for r in caplog.records if r.levelno >= logging.ERROR] == []


def test_default_interval_writes_early_when_half_full_and_everything_on_stop(
    tmp_path: Path,
) -> None:
    """120 s write interval: a large burst is written at once, the rest on stop."""
    path = tmp_path / "azd.db"
    clock = ManualClock(NOW)
    core = _core(path, clock)
    settings = core.config.storage
    assert settings.flush_interval_s == 120
    storage = core.services.storage
    assert isinstance(storage, SqliteStorage)
    device = DeviceKey(INSTANCE_ID, "0x00124b0000000001")

    def lqi(i: int) -> Observation:
        return Observation(
            device,
            ObservationKind.LINK_QUALITY,
            NOW - i,
            i % 255,
            Unit.LQI,
            Provenance.COORDINATOR,
            "coordinator_frame_lqi",
        )

    async def main() -> tuple[int, int]:
        await core.start()
        # min(5000, buffer_limit / 2) observations wake the writer without waiting 60 s.
        await storage.append_observations([lqi(i) for i in range(5_000)])
        for _ in range(200):
            await asyncio.sleep(0.01)
            if storage.stats()["rows"]["observations"] == 5_000:
                break
        early = storage.stats()["rows"]["observations"]
        # A few more, shortly before stopping: written by stop, not by the timer.
        await storage.append_observations([lqi(i) for i in range(5_000, 5_010)])
        await core.stop()
        return early, _count(path)

    early, stored = asyncio.run(main())
    assert early == 5_000
    assert stored == 5_010


def _count(path: Path) -> int:
    db = sqlite3.connect(path)
    try:
        return int(db.execute("SELECT count(*) FROM observations").fetchone()[0])
    finally:
        db.close()
