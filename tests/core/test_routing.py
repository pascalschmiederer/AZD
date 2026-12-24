"""Hops, last hop, router usage, path and parent.

Pure rules are checked directly; the behaviour over the ingest path with collector
batches fed into an in-memory core (test mode, nothing is sent anywhere). The replay
data sets (``router_nutzung``, ``routing_wechsel``, ``schwache_router``) are compared
through ``tests/testdaten/erwartet/`` in ``test_testdaten.py``.
"""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore
from azd_core.api import ApiRequest, CommandKind, Impact
from azd_core.diagnosis.rules import (
    add_reasons,
    assess,
    rate,
    relay_reasons,
)
from azd_core.diagnosis.settings import EngineSettings
from azd_core.ports import InboundMessage
from azd_core.routing.catalog import ROUTING_METRICS
from azd_core.routing.chains import (
    Chain,
    hop_witnesses,
    lqi_level,
    max_in_window,
    parse_chain,
    radius_confirmed,
)
from azd_core.routing.history import HistoryInput, chain_history
from azd_core.routing.precedence import (
    Claim,
    Rank,
    active_routes,
    child_claims,
    resolve,
    resolve_parent,
)
from azd_core.routing.state import STATE_VERSION, RoutingState
from azd_core.routing.usage import NO_TRAFFIC_NOTE, DependencyLimits, DeviceHops, router_usage
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_core.storage.sqlite import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, CoreFactory, make_config
from .test_diagnosis import T0, T1, _device

REPO = Path(__file__).resolve().parents[2]
MINUTE = 60_000
HOUR = 60 * MINUTE
COORD = "0x00124b0000000000"
R1, R2, R3 = "0x00124b00000000a1", "0x00124b00000000a2", "0x00124b00000000a3"
E1, E2, E3 = "0x00124b00000000e1", "0x00124b00000000e2", "0x00124b00000000e3"
NWK = {COORD: 0, R1: 0x1001, R2: 0x1002, R3: 0x1003, E1: 0x2001, E2: 0x2002, E3: 0x2003}
NAMES = {
    R1: "Flur Router",
    R2: "Küche Router",
    R3: "Bad Router",
    E1: "Sensor 1",
    E2: "Sensor 2",
    E3: "Sensor 3",
}
ENG = EngineSettings()


# -- pure rules -----------------------------------------------------------------------------


def test_relay_lists_drop_coordinator_and_duplicates() -> None:
    """0x0000 (also as coordinator IEEE) and repeats are removed and counted."""
    chain = parse_chain(f"{R1},nwk:0x0000,{R1},{R2},{COORD}", COORD)
    assert chain is not None
    assert chain.relays == (R1, R2)
    assert (chain.removed_coordinator, chain.removed_duplicates) == (2, 1)
    assert chain.hops == 3
    assert chain.last_relay == R2
    direct = parse_chain("direct")
    assert direct is not None
    assert direct.relays == ()
    assert direct.last_relay == "self"
    assert parse_chain(None) is None


@pytest.mark.parametrize(
    ("lqi", "level"),
    [
        (49, "weak"),
        (50, "medium"),
        (99, "medium"),
        (100, "good"),
        (149, "good"),
        (150, "strong"),
        (None, None),
    ],
)
def test_lqi_levels_are_fixed(lqi: int | None, level: str | None) -> None:
    """One function, fixed limits 50/100/150."""
    assert lqi_level(lqi) == level


def test_sliding_window_counts_events_within_the_window() -> None:
    times = [0, 1, 2, 10 * MINUTE - 1, 10 * MINUTE, 30 * MINUTE]
    assert max_in_window(times, 10 * MINUTE) == (4, 0, 10 * MINUTE - 1)
    assert max_in_window([], 10 * MINUTE) == (0, None, None)


def test_precedence_newer_wins_at_equal_rank() -> None:
    """Source precedence: at equal rank the newer claim wins."""
    old, new = Claim(Rank.LAST_HOP, R1, 100), Claim(Rank.LAST_HOP, R2, 200)
    result = resolve([old, new])
    assert (result.value, result.reliability.value) == (R2, "confirmed")


def test_precedence_higher_rank_wins_when_not_older() -> None:
    """Source precedence: a route record beats a last hop of the same time or older."""
    assert resolve([Claim(Rank.ROUTE_RECORD, R1, 200), Claim(Rank.LAST_HOP, R2, 200)]).value == R1
    assert resolve([Claim(Rank.ROUTE_RECORD, R1, 200), Claim(Rank.LAST_HOP, R2, 100)]).value == R1


def test_precedence_older_higher_rank_is_contradictory_with_both() -> None:
    """Source precedence: an older route record against a newer last hop: both shown."""
    result = resolve([Claim(Rank.ROUTE_RECORD, R1, 100), Claim(Rank.LAST_HOP, R2, 200)])
    data = result.to_dict()
    assert data["value"] is None
    assert data["reliability"] == "contradictory"
    assert {c["value"] for c in data["claims"]} == {R1, R2}
    assert [c["source"] for c in data["conflicts"]] == ["last_hop"]
    # Agreeing statements only confirm.
    same = resolve([Claim(Rank.ROUTE_RECORD, R1, 100), Claim(Rank.LAST_HOP, R1, 200)])
    assert same.reliability.value == "confirmed"
    assert resolve([]).reliability.value == "unknown"


def test_routing_table_uses_active_entries_only() -> None:
    """Source precedence: only ACTIVE entries of Mgmt_Rtg count."""
    table = {
        "owner": R1,
        "at": 5,
        "routes": [
            {"destination": R2, "status": "ACTIVE", "next_hop": R3},
            {"destination": R3, "status": "DISCOVERY_FAILED", "next_hop": R2},
            {"destination": E1, "status": "INACTIVE", "next_hop": R2},
        ],
    }
    routes = active_routes(table)
    assert set(routes) == {R2}
    assert routes[R2].rank is Rank.ROUTING_TABLE
    assert routes[R2].value == R3


def test_parent_child_entries_of_two_routers_are_contradictory() -> None:
    """Several routers report the child: not guessed unless newer record decides."""
    children = [
        Claim(Rank.NEIGHBOR_TABLE, R1, 100, reporter=R1),
        Claim(Rank.NEIGHBOR_TABLE, R2, 300, reporter=R2),
    ]
    result = resolve_parent(children)
    assert result.value is None
    assert result.reliability.value == "contradictory"
    assert {c.value for c in result.conflicts} == {R1, R2}
    older_record = resolve_parent([*children, Claim(Rank.ROUTE_RECORD, R2, 200)])
    assert older_record.reliability.value == "contradictory"
    newer_record = resolve_parent([*children, Claim(Rank.ROUTE_RECORD, R1, 400)])
    assert (newer_record.value, newer_record.reliability.value) == (R1, "confirmed")
    newer_join = resolve_parent([*children, Claim(Rank.JOIN, R2, 500)])
    assert newer_join.value == R2


def test_child_entry_alone_never_beats_a_newer_route_record() -> None:
    """A child entry can be arbitrarily old (no child aging)."""
    record = Claim(Rank.ROUTE_RECORD, R1, 200)
    child = Claim(Rank.NEIGHBOR_TABLE, R2, 100, reporter=R2)
    assert resolve_parent([record, child]).value == R1
    # A child entry read later than the record contradicts it (shown, not guessed).
    late = Claim(Rank.NEIGHBOR_TABLE, R2, 300, reporter=R2)
    assert resolve_parent([record, late]).reliability.value == "contradictory"


def test_neighbor_tables_follow_the_owner_and_never_make_an_end_device_parent() -> None:
    """Parent relations in the direction of the table owner."""
    router_table = {
        "owner": R1,
        "owner_type": "router",
        "at": 10,
        "neighbors": [
            {"ieee": E1, "type": "end_device", "relationship": "child"},
            {"ieee": R2, "type": "router", "relationship": "sibling"},
            {"ieee": R3, "type": "router", "relationship": "parent"},
        ],
    }
    end_table = {
        "owner": E2,
        "owner_type": "end_device",
        "at": 10,
        "neighbors": [
            {"ieee": E3, "type": "end_device", "relationship": "child"},
            {"ieee": E1, "type": "end_device", "relationship": "parent"},
            {"ieee": R2, "type": "router", "relationship": "parent"},
        ],
    }
    claims = child_claims(router_table) + child_claims(end_table)
    pairs = {(child, claim.value) for child, claim in claims}
    assert pairs == {(E1, R1), (R1, R3), (E2, R2)}
    parents = {claim.value for _child, claim in claims}
    assert not parents & {E1, E2, E3}
    assert all(c.rank is Rank.NEIGHBOR_TABLE for _x, c in claims)


def _usage(devices: list[DeviceHops], routers: list[str], **limits: int) -> dict[str, Any]:
    return router_usage(devices, routers, DependencyLimits(**limits), 14 * 24 * HOUR, NAMES.get)


def test_device_with_70_30_split_is_listed_under_both_routers() -> None:
    """Shares, absolute count, total and last use per device and router."""
    end = 14 * 24 * HOUR
    split = DeviceHops(E1, {R1: 70, R2: 30}, {R1: end - HOUR, R2: end - 2 * HOUR})
    result = _usage([split], [R1, R2])
    by = {r["ieee"]: r["devices"][0] for r in result["routers"]}
    assert (by[R1]["share"], by[R1]["count"], by[R1]["total"]) == (0.7, 70, 100)
    assert (by[R2]["share"], by[R2]["count"], by[R2]["total"]) == (0.3, 30, 100)
    assert by[R1]["dependency"] == "dependent"
    assert by[R2]["dependency"] == "occasional"
    assert by[R1]["last_used"] == end - HOUR
    assert by[R1]["name"] == "Sensor 1"


def test_single_use_in_14_days_is_no_dependency() -> None:
    """Once in 14 days is occasional; the raw data stays visible."""
    end = 14 * 24 * HOUR
    once = DeviceHops(E1, {R1: 1}, {R1: end - 13 * 24 * HOUR})
    old = DeviceHops(E2, {R1: 50}, {R1: end - 25 * HOUR})
    fresh = DeviceHops(E3, {R1: 10, "self": 10}, {R1: end - HOUR, "self": end})
    result = _usage([once, old, fresh], [R1])
    (router,) = result["routers"]
    rows = {d["ieee"]: d["dependency"] for d in router["devices"]}
    assert rows == {E1: "occasional", E2: "occasional", E3: "dependent"}
    assert (router["uses"], router["occasional"], router["observed"]) == (1, 2, 3)
    # Limits are configurable: 9 messages are not enough by default, enough with 9.
    nine = DeviceHops(E1, {R1: 9}, {R1: end})
    assert _usage([nine], [R1])["routers"][0]["uses"] == 0
    assert _usage([nine], [R1], min_messages=9)["routers"][0]["uses"] == 1


def test_relay_with_five_dependents_shows_uses_5_and_bottleneck_limit() -> None:
    """Router usage: more than 60 % of the devices is a bottleneck."""
    end = 14 * 24 * HOUR
    dependents = [DeviceHops(f"0x00124b00000001{i:02x}", {R1: 20}, {R1: end}) for i in range(5)]
    others = [DeviceHops(f"0x00124b00000002{i:02x}", {"self": 20}, {"self": end}) for i in range(3)]
    result = _usage([*dependents, *others], [R1])
    (router,) = result["routers"]
    assert router["uses"] == 5
    assert router["bottleneck"] is True  # 5 of 8 = 62.5 %
    assert result["bottlenecks"] == [R1]
    # 3 of 5 = exactly 60 %: not more than 60 %.
    edge = _usage([*dependents[:3], *others[:2]], [R1])
    assert edge["routers"][0]["bottleneck"] is False
    # Every dependent device has no alternative: critical dependency.
    assert len(result["critical_dependencies"]) == 5
    assert result["critical_dependencies"][0]["router_name"] == "Flur Router"
    # Role unknown: kept as a finding (only known end devices are downgraded).
    assert {c["level"] for c in result["critical_dependencies"]} == {"finding"}
    assert router["critical_dependents"] == 5


def test_critical_dependency_of_an_end_device_is_only_a_hint() -> None:
    """With the decision of 2026-12-23: an end device with its one parent is the
    normal case (hint); a router depending on a single router stays a finding."""
    end = 14 * 24 * HOUR
    roles = {E1: "end_device", R2: "router"}
    devices = [DeviceHops(E1, {R1: 20}, {R1: end}), DeviceHops(R2, {R1: 20}, {R1: end})]
    result = router_usage(devices, [R1, R2], DependencyLimits(), end, NAMES.get, roles.get)
    levels = {c["ieee"]: (c["level"], c["role"]) for c in result["critical_dependencies"]}
    assert levels == {E1: ("hint", "end_device"), R2: ("finding", "router")}
    (router,) = result["routers"]
    assert (router["critical_dependents"], router["critical_hints"]) == (1, 1)
    # Each device in the router's list carries its own level (real test 2026-12-23).
    assert {d["ieee"]: d["critical"] for d in router["devices"]} == {E1: "hint", R2: "finding"}


def test_even_distribution_has_no_bottleneck_and_no_critical_dependency() -> None:
    """Devices using both routers (alternatives observed) give no finding."""
    end = 14 * 24 * HOUR
    devices = [
        DeviceHops(
            f"0x00124b00000001{i:02x}",
            {R1: 12, R2: 8} if i % 2 else {R1: 8, R2: 12},
            {R1: end, R2: end},
        )
        for i in range(6)
    ]
    result = _usage(devices, [R1, R2])
    assert result["bottlenecks"] == []
    assert result["critical_dependencies"] == []
    # A route record with another last relay is an alternative as well.
    alone = DeviceHops(E1, {R1: 20}, {R1: end}, frozenset({R2}))
    assert _usage([alone], [R1])["critical_dependencies"] == []


def test_routers_without_traffic_never_say_they_do_not_route() -> None:
    """Own section with "no forwarded traffic observed"."""
    end = 14 * 24 * HOUR
    result = _usage([DeviceHops(E1, {R1: 20}, {R1: end})], [R1, R2, R3])
    assert [r["ieee"] for r in result["without_observed_traffic"]] == [R3, R2]
    assert all(r["note"] == NO_TRAFFIC_NOTE for r in result["without_observed_traffic"])
    text = json.dumps(result).lower()
    assert "does not route" not in text
    assert "routet nicht" not in text
    assert NO_TRAFFIC_NOTE == "no_forwarded_traffic_observed"


def test_unresolved_last_hops_are_listed_but_never_attributed() -> None:
    """An address without device stays unknown."""
    end = 14 * 24 * HOUR
    result = _usage([DeviceHops(E1, {"nwk:0x7ff1": 15, R1: 5}, {"nwk:0x7ff1": end, R1: end})], [R1])
    assert [u["label"] for u in result["unresolved"]] == ["nwk:0x7ff1"]
    assert [r["ieee"] for r in result["routers"]] == [R1]
    assert result["routers"][0]["devices"][0]["share"] == 0.25


def test_chain_history_shares_rare_paths_and_banner() -> None:
    """Time share per chain, rare chains, deviation share of minutes."""
    a, b = Chain((R1,)), Chain((R2, R1))
    data = HistoryInput(
        start=0,
        end=100 * MINUTE,
        routes=[(0, a), (99 * MINUTE, b), (99 * MINUTE + 30_000, a)],
        frames=[(m * MINUTE + 1, R1) for m in range(100)],
    )
    result = chain_history(data)
    chains = {tuple(c["relays"]): c for c in result["chains"]}
    assert chains[(R1,)]["records"] == 2
    assert chains[(R1,)]["hops"] == 2
    assert chains[(R2, R1)]["rare"] is True
    assert result["rare_count"] == 1
    assert result["minutes_deviating"] == 0
    assert result["banner"] is False

    def banner(deviating: int) -> bool:
        frames = [(m * MINUTE + 1, R2 if m < deviating else R1) for m in range(100)]
        return bool(chain_history(HistoryInput(0, 100 * MINUTE, [(0, a)], frames))["banner"])

    assert banner(20) is False  # exactly 20 % of the minutes: only the stripe
    assert banner(21) is True


def test_history_lists_spans_records_and_last_hops_for_the_timeline() -> None:
    """Each chain carries its time spans and record times, the current
    chain is marked, the time before the first record is unknown, and every last hop
    has its minutes with frames (rows of the view without route records)."""
    a, b = Chain((R1,)), Chain((R2, R1))
    data = HistoryInput(
        start=0,
        end=60 * MINUTE,
        routes=[(10 * MINUTE, a), (20 * MINUTE, b), (30 * MINUTE, a), (31 * MINUTE, a)],
        frames=[(11 * MINUTE, R1), (11 * MINUTE + 5, R1), (40 * MINUTE, R3)],
    )
    result = chain_history(data)
    chains = {tuple(c["relays"]): c for c in result["chains"]}
    assert chains[(R1,)]["spans"] == [
        {"start": 10 * MINUTE, "end": 20 * MINUTE},
        {"start": 30 * MINUTE, "end": 60 * MINUTE},
    ]
    assert chains[(R1,)]["record_times"] == [10 * MINUTE, 30 * MINUTE, 31 * MINUTE]
    assert (chains[(R1,)]["current"], chains[(R2, R1)]["current"]) == (True, False)
    assert result["unknown_before"] == 10 * MINUTE
    rows = {r["value"]: r for r in result["last_hops"]}
    assert (rows[R1]["count"], rows[R1]["minutes"]) == (2, [11 * MINUTE])
    assert (rows[R3]["first"], rows[R3]["last"]) == (40 * MINUTE, 40 * MINUTE)
    assert chain_history(HistoryInput(0, MINUTE, [], []))["unknown_before"] is None


def test_route_records_confirm_the_assumed_radius() -> None:
    """Three agreeing witnesses within 2 s confirm the estimates."""
    chain = Chain((R2, R1))
    routes = [(t, chain) for t in (1_000, 10_000, 20_000)]
    frames = [(t + 500, R1, 3, True) for t in (1_000, 10_000, 20_000)]
    agree, differ = hop_witnesses(routes, frames)
    assert (agree, differ) == (3, 0)
    assert radius_confirmed(agree, differ)
    late = [(t + 2_500, R1, 3, True) for t in (1_000, 10_000, 20_000)]
    assert hop_witnesses(routes, late) == (0, 0)
    assert not radius_confirmed(2, 0)
    assert not radius_confirmed(3, 2)


def test_dependency_and_rare_limits_are_inclusive_where_documented() -> None:
    """50 % and 24 h count as dependent; a chain with exactly 2 % is not rare."""
    end = 14 * 24 * HOUR
    half = DeviceHops(E1, {R1: 10, R2: 10}, {R1: end - 24 * HOUR, R2: end})
    rows = {r["ieee"]: r for r in _usage([half], [R1, R2])["routers"]}
    assert rows[R1]["uses"] == 1
    assert rows[R2]["uses"] == 1
    older = DeviceHops(E1, {R1: 20}, {R1: end - 24 * HOUR - 1})
    assert _usage([older], [R1])["routers"][0]["uses"] == 0
    a, b = Chain((R1,)), Chain((R2,))

    def rare(at: int) -> bool:
        result = chain_history(HistoryInput(0, 100 * MINUTE, [(0, a), (at, b)], []))
        return bool({tuple(c["relays"]): c for c in result["chains"]}[(R2,)]["rare"])

    assert rare(98 * MINUTE) is False
    assert rare(98 * MINUTE + 6_000) is True


def test_broken_state_file_never_stops_the_start(tmp_path: Path) -> None:
    """Broken, deeply nested or incomplete files are set aside or
    their invalid entries dropped; the start goes on."""
    path = tmp_path / "azd-routing.json"
    for text in (
        "{",
        "[" * 5000 + "]" * 5000,
        '{"version": 1, "instances": {"x": {"devices": [1]}}}',
    ):
        path.write_text(text, encoding="utf-8")
        state = RoutingState(path)
        asyncio.run(state.load())
        assert state.load_error is not None
        assert state.devices == {}
        assert (tmp_path / "azd-routing.json.broken").is_file()
        assert not path.exists()
    good_route = {"relays": [R1], "at": 5, "first_seen": 1, "records": 1}
    data = {
        "version": STATE_VERSION,
        "instances": {
            INSTANCE_ID: {
                "devices": {
                    E1: {"route": good_route, "parents": [{}, {"parent": R1}], "changes": [{}]},
                    E2: {"route": {"relays": [R1], "at": 5}},
                    E3: [],
                }
            }
        },
    }
    path.write_text(json.dumps(data), encoding="utf-8")
    state = RoutingState(path)
    asyncio.run(state.load())
    assert state.load_error is None
    assert set(state.devices) == {(INSTANCE_ID, E1)}
    device = state.devices[(INSTANCE_ID, E1)]
    assert device.parents == []
    assert device.changes == []
    # Writing is atomic: no temporary file stays behind.
    state.dirty = True
    asyncio.run(state.save())
    assert not (tmp_path / "azd-routing.json.tmp").exists()
    assert json.loads(path.read_text(encoding="utf-8"))["version"] == STATE_VERSION


# -- diagnosis rules -----------------------------------------------------------------


def _rated(**extra: Any) -> dict[str, Any]:
    device = _device(answers=[30.0] * 10, lqi=200, lqi_n=10, **extra)
    a = assess(device, ENG, start=T0, end=T1, now=T1)
    return rate(a, ENG, {})


def test_route_changes_limit_holds_per_sliding_hour() -> None:
    """User decision: 20 per sliding hour; 19 in one hour within 24 h are not enough."""

    def changes(peak: int) -> dict[str, Any]:
        return {"changes": peak, "max_per_hour": peak, "start": T0, "complete": True}

    below = _rated(route_changes=changes(19))
    at = _rated(route_changes=changes(20))
    assert "route_unstable" not in below["flags"]
    assert "route_unstable" in at["flags"]
    reason = next(r for r in at["reasons"] if r["code"] == "route_unstable")
    assert reason["reference"]["window"] == "sliding_hour"
    assert reason["severity"] == "watch"


def test_flapping_is_a_hint_from_12_changes_in_10_minutes() -> None:
    """11 changes give no hint; the hint never changes the category."""

    def flapping(count: int) -> dict[str, Any]:
        return {"changes": count, "max_per_hour": count, "flapping": count, "start": T0}

    assert "route_flapping" not in _rated(route_changes=flapping(11))["notes"]
    rated = _rated(route_changes=flapping(12))
    assert "route_flapping" in rated["notes"]
    assert rated["category"] == "ok"


def test_path_varies_needs_20_frames_and_no_last_hop_over_70_percent() -> None:
    """60/40 gives the hint, 19 frames do not, 70/30 does not."""

    def notes(counts: dict[str, int]) -> list[str]:
        return list(_rated(routing={"last_hops": counts})["notes"])

    assert "path_varies" in notes({R1: 12, R2: 8})
    assert "path_varies" not in notes({R1: 11, R2: 8})
    assert "path_varies" not in notes({R1: 14, R2: 6})


def test_far_only_from_measured_hops() -> None:
    """Estimated hops never trigger far; confirmed estimates do."""
    hops = {"state": "ok", "n": 20, "mean": 5.0, "estimated": 20, "direct": 0}

    def rated(routing: dict[str, Any] | None) -> dict[str, Any]:
        device = _device(answers=[30.0] * 10, lqi=200, lqi_n=10, routing=routing)
        device.metrics["hop_count"] = hops  # type: ignore[index]
        return rate(assess(device, ENG, start=T0, end=T1, now=T1), ENG, {})

    estimated = rated({"last_hops": {R1: 20}, "hop_basis": "assumed", "hop_mode": 5})
    assert "far" not in estimated["flags"]
    assert {"aspect": "far", "reason": "hops_estimated"} in estimated["unrated"]
    confirmed = rated({"last_hops": {R1: 20}, "hop_basis": "route", "hop_mode": 5})
    assert "far" in confirmed["flags"]


def test_weak_signal_never_from_a_relay_link() -> None:
    """Frames via a relay measure the relay's link."""
    via_relay = _device(answers=[30.0] * 10, lqi=20, lqi_n=10, routing={"last_hops": {R1: 10}})
    direct = _device(answers=[30.0] * 10, lqi=20, lqi_n=10, routing={"last_hops": {"self": 10}})
    assert "weak_signal" not in {
        r["code"] for r in assess(via_relay, ENG, start=T0, end=T1, now=T1).reasons
    }
    weak = next(
        r
        for r in assess(direct, ENG, start=T0, end=T1, now=T1).reasons
        if r["code"] == "weak_signal"
    )
    assert weak["certainty"] == "observed"


def test_slow_route_and_behind_weak_relay_name_the_relay() -> None:
    """``slow_route`` carries the relay's id and name, never a raw address."""
    relay = {
        "ieee": R1,
        "name": "Flur Router",
        "category": "critical",
        "flags": ["failing"],
        "reasons": [
            {
                "code": "weak_signal",
                "certainty": "observed",
                "values": {"lqi_mean": 30},
                "reference": {"min_lqi": 50},
            }
        ],
    }
    reasons = relay_reasons(relay, "route_record", T0, T1)
    slow = next(r for r in reasons if r["code"] == "slow_route")
    assert slow["values"]["relay"] == R1
    assert slow["values"]["relay_name"] == "Flur Router"
    rating = _rated()
    assert rating["category"] == "ok"
    add_reasons(rating, reasons, [])
    assert rating["category"] == "watch"
    assert "slow_route" in rating["flags"]
    assert "behind_weak_relay" in rating["notes"]
    excluded = _rated()
    add_reasons(excluded, reasons, ["slow_route", "behind_weak_relay"])
    assert excluded["category"] == "ok"
    assert len(excluded["excluded"]) == 2


# -- over the ingest path ---------------------------------------------------------------------


class Net:
    """A small simulated network fed through the collector contract."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.clock: ManualClock = core.services.clock  # type: ignore[assignment]
        self.start = self.clock.now_ms()
        self.seq = 0

    async def inventory(self, end_devices: tuple[str, ...] = (E1, E2, E3)) -> None:
        def device(ieee: str, kind: str) -> dict[str, Any]:
            return {
                "ieee_address": ieee,
                "friendly_name": NAMES.get(ieee, "Coordinator"),
                "network_address": NWK[ieee],
                "type": kind,
                "power_source": "Battery" if kind == "EndDevice" else "Mains (single phase)",
                "supported": True,
                "disabled": False,
                "interview_state": "SUCCESSFUL",
                "definition": {
                    "model": "SIM",
                    "vendor": "AZD-Sim",
                    "description": "x",
                    "exposes": [],
                },
                "endpoints": {},
            }

        devices = [device(COORD, "Coordinator")]
        devices += [device(r, "Router") for r in (R1, R2, R3)]
        devices += [device(e, "EndDevice") for e in end_devices]
        info = {"version": "2.7.1", "coordinator": {"type": "zStack3x0", "ieee_address": COORD}}
        now = self.clock.now_ms()
        for topic, payload in (("bridge/info", info), ("bridge/devices", devices)):
            self.core.ingest_bridge(
                INSTANCE_ID,
                InboundMessage(f"zigbee2mqtt/{topic}", json.dumps(payload).encode(), True, now),
            )

    async def send(self, at: int, events: list[dict[str, Any]]) -> None:
        payload = {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": "run-1", "version": "0.0.52"},
            "seq": self.seq,
            "sent_at": at,
            "events": [{"t": at, **e} for e in events],
        }
        self.seq += 1
        await self.core.ingest(
            INSTANCE_ID,
            InboundMessage(
                "zigbee2mqtt/bridge/azd/events", json.dumps(payload).encode(), False, at
            ),
        )

    async def hello(self, hops: str = "available") -> None:
        caps = {
            "frames": "available",
            "hops": hops,
            "route_records": "available",
            "join_parent": "available",
        }
        await self.send(self.start, [{"type": "capabilities", "caps": caps}])
        await self.send(
            self.start,
            [{"type": "address_seen", "ieee": i, "nwk": NWK[i]} for i in (R1, R2, R3, E1, E2, E3)],
        )

    @staticmethod
    def frame(device: str, last_hop: str | None, relays: int = 0, lqi: int = 120) -> dict[str, Any]:
        event: dict[str, Any] = {"type": "frame_rx", "nwk": NWK[device], "ieee": device, "lqi": lqi}
        if last_hop is not None:
            event["last_hop"] = NWK[last_hop] if last_hop in NWK else int(last_hop, 16)
            event["radius"] = 30 - relays
        return event

    @staticmethod
    def route(device: str, relays: Sequence[str | int]) -> dict[str, Any]:
        return {
            "type": "route_record",
            "nwk": NWK[device],
            "relays": [NWK[r] if isinstance(r, str) else r for r in relays],
        }

    async def call(self, command: str, **params: Any) -> Any:
        response = await self.core.api.handle(
            ApiRequest("t", command, {"instance_id": INSTANCE_ID, **params}), READER
        )
        assert response.ok, response.error
        return response.result


def _run(make_core: CoreFactory, scenario: Any, mode: RuntimeMode = RuntimeMode.TEST) -> Any:
    core = make_core(mode)

    async def run() -> Any:
        await core.start()
        net = Net(core)
        await net.inventory()
        try:
            return await scenario(net)
        finally:
            await core.stop()

    return asyncio.run(run())


def test_commands_are_registered_read_only_and_passive(make_core: CoreFactory) -> None:
    """Query, read permission, no effect on the network; listed in system/info."""
    core = make_core()
    specs = {s["name"]: s for s in core.api.commands()}
    for name in ("routing/routers", "routing/device"):
        assert specs[name]["kind"] == CommandKind.QUERY.value
        assert specs[name]["permission"] == "read"
        assert specs[name]["impact"] == Impact.NONE.value


def test_hop_counts_are_exact_and_equal_with_and_without_route_record(
    make_core: CoreFactory,
) -> None:
    """Known radii give exact counts; route record and frames agree."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        for n in range(4):
            # E1 behind R2 -> R1 (3 hops), with route record just ahead of the frame.
            await net.send(t + n * 10_000, [net.route(E1, [R2, R1])])
            await net.send(t + n * 10_000 + 500, [net.frame(E1, R1, relays=2)])
        # E2: same path, no route record at all.
        for n in range(4):
            await net.send(t + n * 10_000 + 700, [net.frame(E2, R1, relays=2)])
        net.clock.advance(10 * MINUTE)
        return await net.call("routing/device", ieee=E1), await net.call("routing/device", ieee=E2)

    with_route, without = _run(make_core, scenario)
    assert with_route["hops"]["distribution"] == [
        {"hops": 3, "count": 4, "direct": 0, "estimated": 4}
    ]
    assert with_route["hops"]["route_record_hops"] == 3
    assert with_route["hops"]["value"] == without["hops"]["value"] == 3
    # Four records within 2 s of their frames confirm the assumed radius.
    assert with_route["hops"]["basis"] == "route"
    assert with_route["hops"]["estimated"] is False
    assert without["hops"]["basis"] == "assumed"
    assert without["hops"]["estimated"] is True
    assert without["hops"]["provenance"] == "estimated"
    # The coordinator's table never mixes in.
    assert with_route["hops"]["table_hops"]["state"] == "not_supported"


def test_without_last_hop_capability_usage_is_not_supported(make_core: CoreFactory) -> None:
    """Ember-like collector without hops; the rest keeps working."""

    async def scenario(net: Net) -> Any:
        await net.hello(hops="unsupported")
        await net.send(net.start + 1_000, [net.frame(E1, None)])
        net.clock.advance(5 * MINUTE)
        routers = await net.call("routing/routers")
        device = await net.call("routing/device", ieee=E1)
        ratings = await net.call("diagnostics/evaluate")
        return routers, device, ratings

    routers, device, ratings = _run(make_core, scenario)
    assert routers["state"] == "not_supported"
    assert "hops" in routers["reason"]
    assert routers["without_observed_traffic"] == []
    assert all(r["devices"] is None for r in routers["routers"])
    assert device["hops"]["state"] == "not_supported"
    assert device["last_hop"]["state"] == "not_supported"
    assert ratings["devices"]


def test_last_hop_names_only_the_last_relay_and_keeps_unknown_addresses(
    make_core: CoreFactory,
) -> None:
    """A frame over two relays names the last one; an unknown address stays
    unknown and is not matched to a device that takes the address later."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [net.frame(E1, R1, relays=2)])
        await net.send(t + 1_000, [net.frame(E2, "0x7ff1", relays=1)])
        # Later a device announces 0x7ff1: the old frame stays unresolved.
        await net.send(t + 2_000, [{"type": "address_seen", "ieee": E3, "nwk": 0x7FF1}])
        net.clock.advance(5 * MINUTE)
        return (
            await net.call("routing/device", ieee=E1),
            await net.call("routing/device", ieee=E2),
            await net.call("routing/routers"),
        )

    e1, e2, routers = _run(make_core, scenario)
    assert [s["value"] for s in e1["last_hop"]["shares"]] == [R1]
    assert [s["kind"] for s in e2["last_hop"]["shares"]] == ["unresolved"]
    assert e2["last_hop"]["shares"][0]["name"] is None
    assert [u["label"] for u in routers["unresolved"]] == ["nwk:0x7ff1"]
    assert E3 not in {r["ieee"] for r in routers["routers"]}


def test_path_without_route_record_invents_no_relays(make_core: CoreFactory) -> None:
    """Only the last hop and the hop count: "unknown (n hops)"."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        for n in range(3):
            await net.send(net.start + 1_000 + n * 1_000, [net.frame(E1, R1, relays=3)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E1)

    result = _run(make_core, scenario)
    path = result["path"]
    assert path["kind"] == "last_hop"
    assert [n["kind"] for n in path["nodes"]] == ["device", "router", "coordinator"]
    unknown, last = path["segments"]
    assert unknown["unknown"] is True
    # 4 hops: device -> R1 are 3 unknown hops, R1 -> coordinator is one.
    assert unknown["unknown_hops"] == 3
    assert unknown["reliability"] == "unknown"
    assert last["source"] == "last_hop"
    assert last["reliability"] == "confirmed"
    for segment in path["segments"]:
        assert segment["direction"] == "device_to_coordinator"
        assert set(segment) >= {"source", "observed_at", "age_ms", "reliability", "link"}
    assert path["reverse"] == "presumed_reverse"
    assert result["route"] is None


def test_path_from_route_record_with_sources_and_stale_marking(
    make_core: CoreFactory,
) -> None:
    """Route record sections; a later different last hop makes
    the route possibly stale and the last section contradictory."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [net.route(E1, [R2, R1]), net.frame(E1, R1, relays=2)])
        net.clock.advance(5 * MINUTE)
        fresh = await net.call("routing/device", ieee=E1)
        await net.send(t + 60_000, [net.frame(E1, R3, relays=1)])
        net.clock.advance(MINUTE)
        stale = await net.call("routing/device", ieee=E1)
        return fresh, stale

    fresh, stale = _run(make_core, scenario)
    segments = fresh["path"]["segments"]
    assert [(s["from"], s["to"]) for s in segments] == [(E1, R2), (R2, R1), (R1, "coordinator")]
    assert {s["source"] for s in segments} == {"route_record"}
    assert all(s["reliability"] == "confirmed" for s in segments)
    assert fresh["route"]["reliability"] == "confirmed"
    assert stale["route"]["reliability"] == "possibly_stale"
    assert stale["route"]["stale_reason"] == "later_last_hop_differs"
    first, middle, last = stale["path"]["segments"]
    # The later frame over R3 has only an estimated hop count: it names no parent.
    assert first["reliability"] == "possibly_stale"
    assert middle["reliability"] == "possibly_stale"
    assert last["reliability"] == "contradictory"
    assert {c["source"] for c in last["claims"]} == {"route_record", "last_hop"}


def test_parent_sources_and_contradiction(make_core: CoreFactory) -> None:
    """Last hop = device itself -> coordinator; route record index 0; a newer
    join against an older route record is contradictory; history kept."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [net.frame(E1, E1)])
        await net.send(t, [net.route(E2, [R2, R1])])
        await net.send(
            t + 1_000, [{"type": "device_join", "ieee": E3, "nwk": NWK[E3], "parent": NWK[R3]}]
        )
        await net.send(t + 2_000, [net.route(E3, [R2])])
        await net.send(
            t + 3_000, [{"type": "device_join", "ieee": E3, "nwk": NWK[E3], "parent": NWK[R1]}]
        )
        net.clock.advance(5 * MINUTE)
        return [await net.call("routing/device", ieee=i) for i in (E1, E2, E3, R1)]

    e1, e2, e3, r1 = _run(make_core, scenario)
    assert (e1["parent"]["value"], e1["parent"]["source"]) == ("coordinator", "last_hop")
    assert (e2["parent"]["value"], e2["parent"]["source"]) == (R2, "route_record")
    assert e2["parent"]["node"]["name"] == "Küche Router"
    assert e3["parent"]["value"] is None
    assert e3["parent"]["reliability"] == "contradictory"
    assert {c["value"] for c in e3["parent"]["claims"]} == {R2, R1}
    assert [p["parent"] for p in e3["parent"]["history"]] == [R1, R2, R3]
    assert e3["path"]["segments"][0]["reliability"] == "contradictory"
    assert r1["parent"]["applicable"] is False


def test_missing_parent_is_only_a_hint(make_core: CoreFactory) -> None:
    """No parent entry -> unknown with a hint and the time last heard."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        await net.send(net.start + 1_000, [net.frame(E1, R1, relays=3)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E1)

    result = _run(make_core, scenario)
    parent = result["parent"]
    assert parent["value"] is None
    assert parent["reliability"] == "unknown"
    assert parent["certainty"] is None
    assert parent["hint"] == {
        "code": "parent_unknown",
        "last_heard": result["last_hop"]["latest"]["observed_at"],
    }


def test_parent_without_route_record_is_presumed_from_two_estimated_hops(
    make_core: CoreFactory,
) -> None:
    """Decision of 2026-12-23: a battery device without route record whose last frame
    came over one relay by its estimated hop count gets that relay as presumed parent
    (never a fact): no confirmed reliability, no parent history, no hint."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        for n in range(3):
            await net.send(net.start + 1_000 + n * 1_000, [net.frame(E1, R1, relays=1)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E1)

    result = _run(make_core, scenario)
    parent = result["parent"]
    assert (parent["value"], parent["source"]) == (R1, "last_hop")
    assert parent["reliability"] == "suspected"
    assert parent["certainty"] == "suspected"
    assert parent["estimated"] is True
    assert parent["suspected_reason"] == "last_hop_estimated_two_hops"
    assert parent["node"]["name"] == "Flur Router"
    assert "hint" not in parent
    assert parent["history"] == []
    first, last = result["path"]["segments"]
    assert (first["from"], first["to"], first["reliability"]) == (E1, R1, "suspected")
    assert first["estimated"] is True
    assert last["reliability"] == "confirmed"


def test_device_path_accepts_the_short_view_as_a_period(make_core: CoreFactory) -> None:
    """The short view "2h" can be chosen in the view; with from/to it is refused."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        await net.send(net.start + 1_000, [net.frame(E1, E1)])
        net.clock.advance(5 * MINUTE)
        short = await net.call("routing/device", ieee=E1, period="2h")
        bad = await net.core.api.handle(
            ApiRequest(
                "t",
                "routing/device",
                {"instance_id": INSTANCE_ID, "ieee": E1, "period": "2h", "from": 0, "to": 1},
            ),
            READER,
        )
        return short, bad

    short, bad = _run(make_core, scenario)
    assert short["period"] == "2h"
    assert short["auto_period"] is None
    assert short["requested_end"] - short["requested_start"] == 2 * HOUR
    assert not bad.ok
    assert bad.error is not None
    assert bad.error.code == "invalid_request"


def test_last_route_survives_a_restart(tmp_path: Path) -> None:
    """The last route is kept (no new record needed) and survives a restart;
    an unresolved relay stays unknown; cleaning counters are kept per instance."""
    path = tmp_path / "azd.db"

    def make() -> Core:
        clock = ManualClock()
        cfg = make_config()
        services = CoreServices(
            clock=clock,
            storage=SqliteStorage(path, clock),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        )
        return Core(RuntimeMode.TEST, cfg, services)

    async def first() -> None:
        core = make()
        await core.start()
        net = Net(core)
        await net.inventory()
        await net.hello()
        await net.send(net.start + 1_000, [net.route(E1, [R2, 0x7FF1, 0, R2])])
        await core.stop()

    async def second() -> Any:
        core = make()
        await core.start()
        net = Net(core)
        await net.inventory()
        net.clock.advance(3 * 24 * HOUR)  # raw values are long gone
        result = await net.call("routing/device", ieee=E1)
        await core.stop()
        return result

    asyncio.run(first())
    assert (tmp_path / "azd-routing.json").is_file()
    result = asyncio.run(second())
    route = result["route"]
    assert [n["kind"] for n in route["relays"]] == ["router", "unresolved"]
    assert route["relays"][1]["ieee"] is None
    assert route["relays"][1]["name"] is None
    assert route["hops"] == 3
    assert result["relay_cleaning"]["coordinator_removed"] == 1
    assert result["relay_cleaning"]["duplicates_removed"] == 1


def test_routing_state_writes_progress_seldom_and_changes_soon(tmp_path: Path) -> None:
    """Newer times of a known route and a router's new last hop wait 15 min; a new
    route or an end device's new last hop goes out after a minute; stopping writes
    everything."""
    path = tmp_path / "azd.db"
    state_file = tmp_path / "azd-routing.json"
    clock = ManualClock()
    cfg = make_config()
    services = CoreServices(
        clock=clock,
        storage=SqliteStorage(path, clock),
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    core = Core(RuntimeMode.TEST, cfg, services)

    def stored_route() -> dict[str, Any]:
        data = json.loads(state_file.read_text(encoding="utf-8"))
        route: dict[str, Any] = data["instances"][INSTANCE_ID]["devices"][E1]["route"]
        return route

    async def settle() -> None:
        for _ in range(5):
            await asyncio.sleep(0)
        await asyncio.gather(*core.routing._tasks)

    async def scenario() -> None:
        await core.start()
        net = Net(core)
        await net.inventory()
        await net.hello()
        await net.send(
            net.start + 1_000, [net.route(E1, [R2]), net.frame(E1, R2), net.frame(R1, R2)]
        )
        await settle()
        assert stored_route()["records"] == 1  # the first state goes out at once
        # Progress only, also a new last hop of a router.
        for step, hop in ((2, R2), (3, R2), (9, R3)):
            clock.advance(step * MINUTE)
            await net.send(
                clock.now_ms(), [net.route(E1, [R2]), net.frame(E1, R2), net.frame(R1, hop)]
            )
            await settle()
        assert stored_route()["records"] == 1
        clock.advance(2 * MINUTE)  # 16 min after the last write
        await net.send(clock.now_ms(), [net.route(E1, [R2])])
        await settle()
        assert stored_route()["records"] == 5
        stored = json.loads(state_file.read_text(encoding="utf-8"))
        assert stored["instances"][INSTANCE_ID]["devices"][R1]["last_hop"]["value"] == R3
        clock.advance(MINUTE + 1)  # a new last hop of an end device may name a new parent
        await net.send(clock.now_ms(), [net.frame(E1, R3)])
        await settle()
        stored = json.loads(state_file.read_text(encoding="utf-8"))
        assert stored["instances"][INSTANCE_ID]["devices"][E1]["last_hop"]["value"] == R3
        clock.advance(MINUTE + 1)
        await net.send(clock.now_ms(), [net.route(E1, [R1])])  # a new route
        await settle()
        assert stored_route()["relays"] == [R1]
        clock.advance(MINUTE + 1)
        await net.send(clock.now_ms(), [net.route(E1, [R1])])
        await settle()
        assert stored_route()["records"] == 1
        await core.stop()  # stopping writes the progress, too
        assert stored_route()["records"] == 2

    asyncio.run(scenario())


def test_route_searches_count_only_for_the_target_device(make_core: CoreFactory) -> None:
    """NWK_NO_ROUTE confirms count for the device they were sent to."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        request = {
            "type": "request_done",
            "ieee": E1,
            "outcome": "ok",
            "rtt_ms": 7000,
            "confirms": [{"ms": 6500, "status": 0xCD}, {"ms": 40, "status": 0}],
        }
        await net.send(net.start + 1_000, [request, dict(request)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E1), await net.call("routing/device", ieee=E2)

    e1, e2 = _run(make_core, scenario)
    assert e1["route_searches"]["count"] == 2
    assert e2["route_searches"]["count"] == 0


def test_mostly_direct_device_shows_no_relay_as_its_path(make_core: CoreFactory) -> None:
    """99 % direct; a relay with 1 % is never "the" path."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t - 500, [net.route(E1, [R2])])  # older route via R2
        await net.send(t, [net.frame(E1, E1) for _ in range(99)])
        await net.send(t + 1_000, [net.frame(E1, R1, relays=1)])  # the latest frame
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E1)

    result = _run(make_core, scenario)
    path = result["path"]
    assert [n["kind"] for n in path["nodes"]] == ["device", "coordinator"]
    assert path["last_hop_share"] == 0.99
    assert result["last_hop"]["latest"]["value"] == R1
    # The older route record is only the last known route, not the path (review).
    assert path["kind"] == "last_hop"
    assert path["route_superseded"] is True
    assert result["route"]["reliability"] == "possibly_stale"


def test_slow_route_for_a_single_device_behind_a_failing_router(make_core: CoreFactory) -> None:
    """Evaluating only the end device still rates its relay."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        failed = {"type": "request_done", "ieee": R1, "outcome": "timeout", "retries": 0}
        for n in range(8):
            await net.send(t + n * 5 * MINUTE, [failed, net.route(E1, [R1]), net.frame(E1, R1, 1)])
        net.clock.advance(50 * MINUTE)
        return await net.call("diagnostics/evaluate", ieee=E1)

    result = _run(make_core, scenario)
    (device,) = result["devices"]
    slow = next(r for r in device["reasons"] if r["code"] == "slow_route")
    assert slow["values"]["relay"] == R1
    assert slow["values"]["relay_name"] == "Flur Router"
    assert slow["values"]["via"] == "route_record"
    assert "failing" in slow["values"]["relay_flags"]


def test_path_view_switches_to_2h_on_very_frequent_changes(make_core: CoreFactory) -> None:
    """20 changes in 2 h switch to 2 h with a reason; 19 do not."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        for n in range(21):
            relays = [R1] if n % 2 == 0 else [R2]
            await net.send(t + n * MINUTE, [net.route(E1, relays)])
            await net.send(t + n * MINUTE + 10, [net.route(E2, relays)] if n < 20 else [])
        net.clock.advance(30 * MINUTE)
        return await net.call("routing/device", ieee=E1), await net.call("routing/device", ieee=E2)

    many, fewer = _run(make_core, scenario)
    assert many["period"] == "2h"
    assert many["auto_period"]["reason"] == "frequent_route_changes"
    assert many["auto_period"]["changes"] == 20
    assert fewer["auto_period"] is None
    assert fewer["period"] == "24h"
    assert len(many["history"]["changes"]) == 20


def test_route_unstable_per_sliding_hour_through_the_engine(make_core: CoreFactory) -> None:
    """User decision: 20 changes inside one hour of a 24 h period count (the mean over
    24 h would be below 1 per hour); 19 do not."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        for n in range(21):
            relays = [R1] if n % 2 == 0 else [R2]
            await net.send(t + n * 2 * MINUTE, [net.route(E1, relays)])
            if n < 20:
                await net.send(t + n * 2 * MINUTE + 10, [net.route(E2, relays)])
        net.clock.advance(20 * HOUR)
        ratings = await net.call("diagnostics/evaluate", period="24h")
        return {d["ieee"]: d for d in ratings["devices"]}

    ratings = _run(make_core, scenario)
    assert "route_unstable" in ratings[E1]["flags"]
    assert "route_unstable" not in ratings[E2]["flags"]
    reason = next(r for r in ratings[E1]["reasons"] if r["code"] == "route_unstable")
    assert reason["values"]["max_per_hour"] == 20


def test_records_only_on_change_count_from_the_route_before(make_core: CoreFactory) -> None:
    """With ZeroStack >= 1.0.1 records come only on change; the first
    record of the window is a change against the route known before. 20 such records
    in 2 h switch the path view to 2 h and are 20 changes in one hour."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        await net.send(net.start + 1_000, [net.route(E1, [R1])])
        net.clock.advance(3 * HOUR)
        t = net.clock.now_ms()
        for n in range(20):
            await net.send(t + n * MINUTE, [net.route(E1, [R2] if n % 2 == 0 else [R1])])
        net.clock.advance(30 * MINUTE)
        device = await net.call("routing/device", ieee=E1)
        ratings = await net.call("diagnostics/evaluate", ieee=E1, period="1h")
        return device, ratings

    device, ratings = _run(make_core, scenario)
    assert device["period"] == "2h"
    assert device["auto_period"]["changes"] == 20
    (rating,) = ratings["devices"]
    reason = next(r for r in rating["reasons"] if r["code"] == "route_unstable")
    assert reason["values"]["max_per_hour"] == 20


def test_relays_seen_only_in_route_records_are_not_without_traffic(
    make_core: CoreFactory,
) -> None:
    """A relay in the middle of route records forwarded something."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [net.route(E1, [R2, R1])])
        await net.send(t + 100, [net.frame(E1, R1, relays=2) for _ in range(10)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/routers")

    result = _run(make_core, scenario)
    notes = {r["ieee"]: r["note"] for r in result["without_observed_traffic"]}
    assert notes == {R2: "seen_only_in_route_records", R3: "no_forwarded_traffic_observed"}


def test_replay_mode_serves_the_routing_commands(make_core: CoreFactory) -> None:
    """Read-only commands work in replay as well."""

    async def scenario(net: Net) -> Any:
        return await net.call("routing/routers")

    result = _run(make_core, scenario, RuntimeMode.REPLAY)
    assert result["state"] == "no_data"


# -- documentation ----------------------------------------------------------


#: The data model in English and German: file, routing section and its metrics table.
DOC_VERSIONS = (
    ("DATENMODELL.md", "Routing analysis", "Routing metrics"),
    ("DATENMODELL.de.md", "Routing-Analyse", "Routing-Kennzahlen"),
)


def _section(file: str, title: str) -> str:
    text = (REPO / "docs" / file).read_text(encoding="utf-8")
    return text.split(f"\n## {title}", 1)[1].split("\n## ", 1)[0]


@pytest.mark.parametrize(("file", "title", "metrics"), DOC_VERSIONS)
def test_every_routing_measure_is_documented(file: str, title: str, metrics: str) -> None:
    section = _section(file, title)
    table = section.split(f"### {metrics}", 1)[1].split("\n### ", 1)[0]
    documented = set(re.findall(r"^\| `([a-z_]+)` \|", table, flags=re.MULTILINE))
    assert documented == set(ROUTING_METRICS)


def test_documentation_describes_route_records_tables_and_direction() -> None:
    section = _section("DATENMODELL.de.md", "Routing-Analyse")
    assert "ab ZeroStack 1.0.1" in section
    assert "kein Verkehrsmaß" in section
    assert "Momentaufnahme" in section  # a snapshot, not a measure of traffic
    assert "systematisch zu niedrig" not in section.replace("nicht „systematisch zu niedrig“", "")
    assert "vermutlich Umkehrung" in section  # direction
    assert "Child Aging" in section  # child aging explains vanished children
    english = _section("DATENMODELL.md", "Routing analysis")
    assert "from ZeroStack 1.0.1" in english
    assert "not a traffic measure" in english
    assert "snapshot" in english
    assert "systematically too low" not in english.replace('not "systematically too low"', "")
    assert "presumably the reverse" in english
    assert "Child aging" in english


def test_hop_count_too_small_for_join_parent_and_relay_gives_no_number(
    make_core: CoreFactory,
) -> None:
    """Join parent R3, last hop R1 at 2 hops leaves no room for a
    section R3 -> R1; the gap is unknown, never "unknown (0 hops)"."""

    async def scenario(net: Net) -> Any:
        await net.hello()
        t = net.start + 1_000
        await net.send(t, [{"type": "device_join", "ieee": E3, "nwk": NWK[E3], "parent": NWK[R3]}])
        await net.send(t + 1_000, [net.frame(E3, R1, relays=1)])
        net.clock.advance(5 * MINUTE)
        return await net.call("routing/device", ieee=E3)

    result = _run(make_core, scenario)
    segments = result["path"]["segments"]
    gaps = [s for s in segments if s.get("unknown")]
    assert gaps
    assert [s["unknown_hops"] for s in gaps] == [None]
    assert result["parent"]["source"] == "join"
