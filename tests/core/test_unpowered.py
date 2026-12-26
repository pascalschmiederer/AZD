"""Devices that are cut from power regularly (profile field ``regularly_unpowered``).

The rules directly, then the ratings, the routers and the performance page over the
ingest path: a lamp behind a wall switch that is asked while it has no power.
"""

from __future__ import annotations

import json
from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.diagnosis.power import LONG_SILENT_MS, powered_metrics, silent_ranges
from azd_core.ports import InboundMessage

from .conftest import INSTANCE_ID, WRITER, CoreFactory
from .test_diagnosis import T1, _codes, _device, _rate
from .test_routing import E1, MINUTE, R1, R2, Net, _run

FIVE = 5 * MINUTE
HOUR = 60 * MINUTE
OPTION = {"regularly_unpowered": True}


# -- rules ----------------------------------------------------------------------------------


def test_silence_counts_from_fifteen_minutes_and_includes_its_borders() -> None:
    # Heard in the intervals 0, 3 and 7: two empty intervals are none, three are.
    heard = [0, 3 * FIVE, 7 * FIVE]
    assert silent_ranges(heard, 0, 8 * FIVE, FIVE) == [(3 * FIVE, 8 * FIVE)]
    # The end of the period: open silence.
    assert silent_ranges(heard, 0, 11 * FIVE, FIVE)[-1] == (7 * FIVE, 11 * FIVE)
    assert silent_ranges([], 0, HOUR, FIVE) == [(0, HOUR)]
    assert silent_ranges([], 0, 2 * FIVE, FIVE) == []


def test_only_failures_leave_the_metrics() -> None:
    device = _device(answers=[30.0] * 10, failed=20, retries=40, classes={"no_route": 20})
    silent = {"failed": {"no_route": 18}, "requests": 18, "retries": 36}
    kept = powered_metrics(device.metrics, silent, 5)
    assert (kept["requests"]["attempts"], kept["requests"]["ok"]) == (12, 10)
    assert kept["error_classes"]["counts"] == {"no_route": 2}
    assert (kept["retries"]["requests"], kept["retries"]["total"]) == (12, 4)
    assert kept["link_quality"] == device.metrics["link_quality"]
    # The measured values themselves stay as they were.
    assert device.metrics["requests"]["attempts"] == 30


def _lamp(silent_ms: int | None, *, since: int | None = None, **extra: Any) -> dict[str, Any]:
    return _rate(
        _device(
            lqi=200,
            lqi_n=10,
            last_seen=None if silent_ms is None else T1 - silent_ms,
            own=OPTION,
            silent={"failed": {"no_route": 12}, "open": True, "since": since},
            **extra,
        )
    )


def test_out_of_reach_is_a_note_and_a_week_of_silence_is_worth_a_look() -> None:
    lamp = _lamp(LONG_SILENT_MS - 1, availability=("offline", T1 - HOUR))
    assert (lamp["category"], lamp["notes"]) == ("ok", ["unpowered"])
    reason = lamp["reasons"][0]
    assert (reason["values"]["now"], reason["values"]["failed"]) == (True, 12)
    long = _lamp(LONG_SILENT_MS)
    assert (long["category"], _codes(long)) == ("watch", {"long_silent"})
    # After a restart only the storage knows since when.
    assert _codes(_lamp(None, since=T1 - LONG_SILENT_MS)) == {"long_silent"}
    # Without any known time nothing is claimed.
    assert _codes(_lamp(None)) == set()


def test_operation_is_still_rated() -> None:
    slow = _rate(_device(answers=[3000.0] * 20, own=OPTION, silent={"failed": {}}))
    assert "slow" in _codes(slow)
    failing = _rate(_device(answers=[30.0] * 4, failed=8, own=OPTION, silent={"failed": {}}))
    assert failing["category"] == "critical"


# -- over the ingest path -------------------------------------------------------------------


async def _set(net: Net, ieee: str) -> None:
    params = {"instance_id": INSTANCE_ID, "ieee": ieee, "settings": OPTION}
    saved = await net.core.api.handle(ApiRequest("s", "diagnostics/device/save", params), WRITER)
    assert saved.ok, saved.error


async def _lamp_day(net: Net) -> None:
    """R1 answers for an hour, is then without power for two and asked every 5 minutes.
    While it has power, E1 sends through it."""
    await net.hello()
    ok = {"type": "request_done", "ieee": R1, "outcome": "ok", "rtt_ms": 40.0, "confirms": []}
    failed = {
        "type": "request_done",
        "ieee": R1,
        "outcome": "no_route",
        "retries": 0,
        "confirms": [{"status": 0xCD, "ms": 2006}],
    }
    for n in range(12):
        at = net.start + n * FIVE + 1_000
        await net.send(at, [net.frame(R1, R1), net.frame(E1, R1, relays=1)])
        await net.send(at + 2, [ok])
    for n in range(12, 36):
        await net.send(net.start + n * FIVE + 60_000, [failed])
    net.clock.advance(3 * HOUR)


@pytest.mark.parametrize("option", [False, True])
def test_a_lamp_without_power_over_the_ingest_path(make_core: CoreFactory, option: bool) -> None:
    async def scenario(net: Net) -> Any:
        await _lamp_day(net)
        if option:
            await _set(net, R1)
        one = await net.call("diagnostics/evaluate", ieee=R1)
        return (
            await net.call("diagnostics/evaluate"),
            one["devices"][0],
            await net.call("routing/performance"),
            await net.call("routing/routers"),
        )

    every, one, page, routers = _run(make_core, scenario)
    lamp = next(d for d in every["devices"] if d["ieee"] == R1)
    assert lamp == one  # asked alone or with all: the same rating
    searches = page["route_searches"]
    (row,) = searches["devices"]
    # Stored and shown in full either way; the option only says how to read it.
    assert (searches["count"], row["count"], row["silent"]) == (24, 24, 24)
    router = next(r for r in routers["routers"] if r["ieee"] == R1)
    assert router["regularly_unpowered"] is row["regularly_unpowered"] is option
    if not option:
        assert (lamp["category"], lamp["flags"]) == ("critical", ["failing"])
        assert searches["unpowered"] == 0
        return
    assert (lamp["category"], lamp["flags"]) == ("ok", [])
    assert set(lamp["notes"]) == {"unpowered", "unpowered_router"}
    values = {r["code"]: r["values"] for r in lamp["reasons"]}
    assert (values["unpowered"]["failed"], values["unpowered"]["no_route"]) == (24, 24)
    assert values["unpowered"]["now"] is True
    assert values["unpowered_router"]["devices"] == 1
    assert searches["unpowered"] == 24


def test_failures_while_the_lamp_is_heard_still_count(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        await net.hello()
        failed = {"type": "request_done", "ieee": R1, "outcome": "no_ack", "confirms": []}
        for n in range(12):
            at = net.start + n * FIVE + 1_000
            await net.send(at, [net.frame(R1, R1)])
            await net.send(at + 2, [failed])
        net.clock.advance(HOUR)
        await _set(net, R1)
        return (await net.call("diagnostics/evaluate", ieee=R1))["devices"][0]

    lamp = _run(make_core, scenario)
    assert (lamp["category"], lamp["flags"]) == ("critical", ["failing"])


def test_a_dead_lamp_is_found_after_a_restart(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        await _lamp_day(net)
        await _set(net, R1)
        net.core.diagnosis._alive.clear()  # a restart forgets the last sign of life
        out = []
        for days in (6, 1):
            net.clock.advance(days * 24 * HOUR)
            out.append((await net.call("diagnostics/evaluate", ieee=R1))["devices"][0]["flags"])
        return out

    assert _run(make_core, scenario) == [[], ["long_silent"]]


def test_the_option_is_found_per_device(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        before = net.core.diagnosis.unpowered_devices(INSTANCE_ID)
        await _set(net, R2)
        return before, net.core.diagnosis.unpowered_devices(INSTANCE_ID)

    assert _run(make_core, scenario) == (set(), {R2})


def test_the_profile_for_a_wall_switch_sets_the_option(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        params = {"instance_id": INSTANCE_ID, "ieee": R1, "profile": "switched_light"}
        request = ApiRequest("s", "diagnostics/device/save", params)
        saved = await net.core.api.handle(request, WRITER)
        assert saved.ok, saved.error
        chosen = net.core.diagnosis.unpowered_devices(INSTANCE_ID)
        # The device's own value still wins over the profile.
        request = ApiRequest(
            "s", "diagnostics/device/save", {**params, "settings": {"regularly_unpowered": False}}
        )
        assert (await net.core.api.handle(request, WRITER)).ok
        return (
            saved.result["effective"]["regularly_unpowered"],
            chosen,
            net.core.diagnosis.unpowered_devices(INSTANCE_ID),
        )

    effective, chosen, after = _run(make_core, scenario)
    assert effective == {"value": True, "source": "standard_profile"}
    assert (chosen, after) == ({R1}, set())


def test_mass_outage_ignores_regularly_unpowered_devices(make_core: CoreFactory) -> None:
    """Six lamps go offline together: an outage, unless all of them are switched."""

    async def scenario(net: Net, option: bool) -> Any:
        lamps = [f"0x00124b00000000{n:02x}" for n in range(0xA0, 0xA6)]
        devices = [
            {
                "ieee_address": ieee,
                "friendly_name": f"Lamp {n}",
                "network_address": 0x5000 + n,
                "type": "Router",
                "power_source": "Mains (single phase)",
                "supported": True,
                "disabled": False,
                "interview_state": "SUCCESSFUL",
                "definition": {"model": "S", "vendor": "S", "description": "x", "exposes": []},
                "endpoints": {},
            }
            for n, ieee in enumerate(lamps)
        ]

        async def bridge(topic: str, payload: Any, retained: bool = False) -> None:
            net.core.ingest_bridge(
                INSTANCE_ID,
                InboundMessage(
                    f"zigbee2mqtt/{topic}",
                    json.dumps(payload).encode(),
                    retained,
                    net.clock.now_ms(),
                ),
            )

        await bridge("bridge/devices", devices, True)
        if option:
            for ieee in lamps:
                await _set(net, ieee)
        for state in ("online", "offline"):
            net.clock.advance(20 * MINUTE)
            for n in range(6):
                await bridge(f"Lamp {n}/availability", {"state": state})
        monitor = net.core.infrastructure.monitor
        st = monitor._states[INSTANCE_ID]
        assert len(st.offline_since) == 6
        events: list[Any] = []
        monitor._check_network(
            INSTANCE_ID,
            monitor.settings,
            st,
            net.core.bridge_mirror(INSTANCE_ID),
            net.clock.now_ms(),
            events,
        )
        return any("offline_together" in e.details for e in events)

    assert _run(make_core, lambda net: scenario(net, False)) is True
    assert _run(make_core, lambda net: scenario(net, True)) is False
