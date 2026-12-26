"""Response times by the way the answer came back (``routing/performance``).

The rules directly, then the command over the ingest path with collector batches.
"""

from __future__ import annotations

from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.routing import performance
from azd_core.routing.performance import (
    Answer,
    attribute,
    changes_of_way,
    comparison,
    quantile,
    times_of,
    timing,
    ways_of,
)
from azd_core.storage import aggregate

from .conftest import INSTANCE_ID, READER, CoreFactory
from .test_routing import E1, E2, E3, MINUTE, R1, R2, Net, _run


def _answers(*runs: tuple[str | None, int, float], start: int = 0) -> list[Answer]:
    """``(last hop, number, rtt)`` one after the other, a second apart."""
    out: list[Answer] = []
    for hop, number, rtt in runs:
        out += [Answer(start + (len(out) + i) * 1000, rtt, hop) for i in range(number)]
    return out


def test_answer_takes_the_last_hop_of_the_frame_that_carried_it() -> None:
    frames = [(1_000, "self"), (5_000, "0xa"), (9_000, "0xa"), (9_010, "0xb")]
    got = attribute(
        [(1_002, 30.0), (5_021, 40.0), (5_020, 41.0), (4_995, 42.0), (9_011, 50.0), (20_000, 60.0)],
        frames,
        {1_000: 1, 5_000: 2},
    )
    assert [(a.at, a.last_hop, a.hops) for a in got] == [
        (1_002, "self", 1),
        (4_995, "0xa", 2),  # frame 5 ms after the answer: clock steps
        (5_020, "0xa", 2),
        (5_021, None, None),  # 21 ms: not the frame of this answer
        (9_011, None, None),  # two different last hops: never guessed
        (20_000, None, None),
    ]


def test_quantiles_are_exact_and_need_ten_answers() -> None:
    assert quantile([1.0, 2.0, 3.0, 4.0], 0.5) == 2.5
    assert timing(range(1, 10)) == {"n": 9, "p50": None, "p95": None}
    assert timing(range(1, 12)) == {"n": 11, "p50": 6.0, "p95": 10.5}
    assert timing([]) == {"n": 0, "p50": None, "p95": None}


@pytest.mark.parametrize(
    ("other", "result", "gain"),
    [(120.0, "usual_is_fastest", 0.0), (91.0, "about_equal", 9.0), (90.0, "other_is_faster", 10.0)],
)
def test_comparison_against_the_most_used_way(other: float, result: str, gain: float) -> None:
    ways = ways_of(times_of(_answers(("0xa", 20, 100.0), ("0xb", 10, other), ("0xc", 9, 1.0))))
    assert [w["last_hop"] for w in ways] == ["0xa", "0xb", "0xc"]
    assert ways[2]["p50"] is None  # too few: no number, and never the fastest
    assert sum(w["share"] for w in ways) == pytest.approx(1)
    best = comparison(ways)
    assert best is not None
    assert (best["result"], best["gain_ms"]) == (result, gain)


def test_one_way_with_enough_answers_is_no_comparison() -> None:
    assert comparison(ways_of(times_of(_answers(("0xa", 20, 100.0), ("0xb", 9, 10.0))))) is None


def test_changes_compare_only_undisturbed_runs() -> None:
    timed, count = changes_of_way(
        _answers(
            ("0xa", 12, 40.0), (None, 1, 999.0), ("0xb", 10, 60.0), ("0xa", 9, 41.0), ("0xb", 30, 5)
        )
    )
    assert count == 3  # an answer without last hop is no change
    assert timed == [
        {"at": 13_000, "from": "0xa", "to": "0xb", "before_ms": 40.0, "after_ms": 60.0}
    ]


# -- over the ingest path --------------------------------------------------------------------


async def _ask(
    net: Net, at: int, device: str, last_hop: str | None, rtt: float, relays: int = 0
) -> None:
    done = {"type": "request_done", "ieee": device, "outcome": "ok", "rtt_ms": rtt, "confirms": []}
    await net.send(at, [net.frame(device, last_hop, relays=relays)])
    await net.send(at + 2, [done])


async def _scenario(net: Net) -> Any:
    await net.hello()
    t = net.start + 1_000
    for n in range(12):
        await _ask(net, t + n * 1_000, E1, R1, 100.0 + n, relays=1)
        await _ask(net, t + 60_000 + n * 1_000, E1, E1, 40.0 + n)
        await _ask(net, t + 100 + n * 1_000, E2, R2, 70.0, relays=1)
    await _ask(net, t + 200, E3, "0x9999", 80.0, relays=1)
    await net.send(
        t + 90_000,
        [
            {
                "type": "request_done",
                "ieee": E3,
                "outcome": "no_route",
                "confirms": [{"status": 0xCD, "ms": 2006}],
            }
        ],
    )
    net.clock.advance(10 * MINUTE)
    return await net.call("routing/performance", period="1h")


def _check(got: dict[str, Any]) -> None:
    assert got["state"] == "ok"
    assert got["period"] == "1h"
    assert got["answers"] == {"total": 37, "with_last_hop": 37, "devices": 3}
    (device,) = got["devices"]
    assert device["ieee"] == E1
    assert [(w["last_hop"]["kind"], w["n"], w["p50"]) for w in device["ways"]] == [
        ("router", 12, 105.5),
        ("direct", 12, 45.5),
    ]
    assert (got["devices_single_way"], got["devices_too_few"]) == (1, 1)
    assert [(h["hops"], h["estimated"], h["n"]) for h in got["hops"]] == [
        (1, False, 12),
        (2, True, 25),
    ]
    by_kind = {(r["last_hop"]["kind"], r["last_hop"]["ieee"]): r for r in got["last_hops"]}
    assert by_kind[("router", R2)]["p50"] == 70.0
    # An address AZD does not know stays an address, and one answer gives no median.
    assert by_kind[("unresolved", None)]["n"] == 1
    assert by_kind[("unresolved", None)]["p50"] is None
    assert got["changes"]["count"] == got["changes"]["timed"] == 1
    change = got["changes"]["items"][0]
    assert (change["from"]["ieee"], change["to"]["kind"]) == (R1, "direct")
    assert (change["before_ms"], change["after_ms"]) == (106.5, 44.5)
    assert got["route_searches"]["count"] == 1
    assert got["route_searches"]["devices"][0]["ieee"] == E3


def test_performance_over_the_ingest_path(make_core: CoreFactory) -> None:
    _check(_run(make_core, _scenario))


def test_values_beyond_one_storage_answer_are_all_read(
    make_core: CoreFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The storage cuts long raw series; the range is then read in halves."""
    monkeypatch.setattr(aggregate, "RAW_POINT_LIMIT", 5)
    _check(_run(make_core, _scenario))


def test_adapter_without_last_hop_gives_the_reason_instead_of_ways(
    make_core: CoreFactory,
) -> None:
    async def scenario(net: Net) -> Any:
        await net.hello(hops="unsupported")
        for n in range(12):
            await _ask(net, net.start + 1_000 + n * 1_000, E1, None, 50.0)
        net.clock.advance(MINUTE)
        return await net.call("routing/performance")

    got = _run(make_core, scenario)
    assert got["state"] == "not_supported"
    assert got["reason"]
    assert got["devices"] == got["last_hops"] == got["hops"] == []
    assert got["answers"]["with_last_hop"] == 0
    assert got["response_time"]["p50"] == 50.0


def test_only_periods_with_raw_values(make_core: CoreFactory) -> None:
    async def scenario(net: Net) -> Any:
        ok = [
            await net.call("routing/performance", period=p)
            for p in ("1h", "24h", performance.RAW_PERIOD)
        ]
        now = net.clock.now_ms()
        refused = []
        for params in (
            {"period": "30d"},
            {"period": "48h", "from": 1, "to": 2},
            {"from": now - 15 * 86_400_000, "to": now},
            {"ieee": E1},
        ):
            answer = await net.core.api.handle(
                ApiRequest("t", "routing/performance", {"instance_id": INSTANCE_ID, **params}),
                READER,
            )
            refused.append(answer.error.code if answer.error else None)
        return ok, refused

    ok, refused = _run(make_core, scenario)
    assert [r["state"] for r in ok] == ["no_data"] * 3
    assert ok[2]["end"] - ok[2]["start"] == performance.RAW_RANGE_MS
    assert [str(code) for code in refused] == ["invalid_request"] * 4
