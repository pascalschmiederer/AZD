"""Past outages: changes of the availability, blind spots, rating and history."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any, cast

from azd_core.outages import GRACE_MS, STATE_FILE, AvailabilityLog, summary

MINUTE = 60_000
HOUR = 60 * MINUTE
T0 = 1_800_000_000_000
NET, DEV = "net", "0x00124b0000000001"


class _Clock:
    now = T0

    def now_ms(self) -> int:
        return self.now


def _log(path: Path | None = None) -> tuple[AvailabilityLog, _Clock]:
    clock = _Clock()
    core = SimpleNamespace(
        services=SimpleNamespace(
            clock=clock, storage=SimpleNamespace(path=path / "azd.db" if path else None)
        ),
        config=SimpleNamespace(
            storage=SimpleNamespace(rollup_5m_retention_days=14), instance=lambda _i: None
        ),
    )
    return AvailabilityLog(cast(Any, core)), clock


def _watched() -> tuple[AvailabilityLog, _Clock]:
    """A log that has been watching a device that is online since well before ``T0``."""
    log, clock = _log()
    log.pause(NET, T0 - 2 * HOUR)
    log.resume(NET, T0 - 2 * HOUR)
    log.observe(NET, DEV, ("online", T0 - 2 * HOUR + 1))
    return log, clock


def test_outage_stays_known_after_the_return() -> None:
    log, clock = _watched()
    log.observe(NET, DEV, ("offline", T0))
    clock.now = T0 + HOUR
    (lasting,) = log.outages(NET, DEV, T0 - HOUR, clock.now)
    assert (lasting.end, lasting.duration_ms) == (None, HOUR)
    log.observe(NET, DEV, ("offline", T0 + HOUR))  # the same state again is no change
    log.observe(NET, DEV, ("online", T0 + 5 * HOUR))
    clock.now = T0 + 6 * HOUR
    found = log.outages(NET, DEV, T0 - HOUR, clock.now)
    assert [(o.start, o.end, o.duration_ms) for o in found] == [(T0, T0 + 5 * HOUR, 5 * HOUR)]
    values = summary(found)
    assert values is not None
    assert (values["count"], values["total_ms"]) == (1, 5 * HOUR)
    # Over before the period, or later than it.
    assert log.outages(NET, DEV, T0 + 5 * HOUR, clock.now) == []
    assert log.outages(NET, DEV, T0 - HOUR, T0) == []
    assert summary([]) is None


def test_time_nobody_watched_is_no_outage() -> None:
    log, clock = _watched()
    log.observe(NET, DEV, ("offline", T0))
    log.pause(NET, T0 + HOUR)
    log.resume(NET, T0 + 4 * HOUR)
    clock.now = T0 + 5 * HOUR
    # Still offline afterwards: one outage without the blind three hours.
    assert log.outages(NET, DEV, T0, clock.now)[0].duration_ms == 2 * HOUR
    # Found online right afterwards: known offline only until the blind spot.
    log.observe(NET, DEV, ("online", T0 + 4 * HOUR + 1_000))
    (outage,) = log.outages(NET, DEV, T0, clock.now)
    assert (outage.end, outage.duration_ms) == (T0 + HOUR, HOUR)


def test_state_found_after_a_blind_spot_is_no_new_outage() -> None:
    log, clock = _watched()
    log.pause(NET, T0)
    log.resume(NET, T0 + 3 * HOUR)
    log.observe(NET, DEV, ("offline", T0 + 3 * HOUR + GRACE_MS - 1))
    log.observe(NET, DEV, ("online", T0 + 4 * HOUR))
    clock.now = T0 + 5 * HOUR
    assert log.outages(NET, DEV, T0, clock.now) == []
    assert [(c["state"], c["exact"]) for c in log.changes(NET, DEV, T0, clock.now)] == [
        ("offline", False),
        ("online", True),
    ]
    # Later than that it is a change like any other.
    log.observe(NET, DEV, ("offline", T0 + 4 * HOUR + MINUTE))
    assert len(log.outages(NET, DEV, T0, clock.now)) == 1


def test_log_survives_a_restart_and_drops_old_changes(tmp_path: Path) -> None:
    async def scenario() -> None:
        log, clock = _log(tmp_path)
        await log.load(None)  # no file yet
        log.pause(NET, T0 - 2 * HOUR)
        log.resume(NET, T0 - 2 * HOUR)
        log.observe(NET, DEV, ("online", T0 - 2 * HOUR + 1))
        log.observe(NET, DEV, ("offline", T0))
        clock.now = T0 + HOUR
        await log.close()

        again, clock = _log(tmp_path)
        clock.now = T0 + 3 * HOUR
        await again.load(T0 + HOUR)
        again.resume(NET, clock.now)
        again.observe(NET, DEV, ("offline", clock.now))
        again.observe(NET, DEV, ("online", clock.now + HOUR))
        clock.now += 2 * HOUR
        (outage,) = again.outages(NET, DEV, T0 - HOUR, clock.now)
        # One hour before the stop, one after it.
        assert (outage.start, outage.duration_ms) == (T0, 2 * HOUR)
        clock.now += 20 * 24 * HOUR
        again.observe(NET, DEV, ("offline", clock.now))
        await again.close()
        stored = json.loads((tmp_path / STATE_FILE).read_text())["instances"][NET]
        assert [s for _at, s in stored["changes"][DEV]] == ["online", "offline"]
        assert stored["blind"] == []
        assert await again.remove_instance(NET) == 2
        assert again.instance_ids() == set()

    asyncio.run(scenario())


def test_broken_file_is_set_aside(tmp_path: Path) -> None:
    (tmp_path / STATE_FILE).write_text('{"version":1,"instances":{"net":{}}}')
    log, _clock = _log(tmp_path)
    asyncio.run(log.load(None))
    assert log.instance_ids() == set()
    assert (tmp_path / f"{STATE_FILE}.broken").is_file()
