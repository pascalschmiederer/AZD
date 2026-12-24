"""Values an adapter does not deliver never count as a network or device fault.

The collector reports per capability whether the coordinator adapter delivers it
(docs/SAMMLER_VERTRAG.md). One healthy simulated network is replayed once per adapter
profile, each with exactly the events and fields that adapter's collector sends:

* ``zstack_zerostack``: Z-Stack byte stream with last hop and radius (ZeroStack
  firmware), send attempts and AF_DATA_CONFIRM; RSSI only ``limited``.
* ``zstack``: Z-Stack without the last-hop trailer: no hops, no RSSI.
* ``ember``: EmberZNet callbacks: LQI, RSSI, route records and ``message_sent``; no
  hops, no retries, no coordinator reset, no UNPI transport errors.
* ``other`` (deCONZ, ZiGate, ZBOSS, ...): response times and LQI from Zigbee2MQTT
  device messages only.

The network has a router with a weak link to the coordinator that carries every
request; end devices behind it are heard through it. With full data no device is a
problem; with less data no device may become one either: missing inputs are
"not supported" or "insufficient", never 0, never a failure, never a notification.
Everything runs in memory; the replay files are written to the pytest ``tmp_path``.
"""

from __future__ import annotations

import asyncio
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.automation.notifications import Notifier
from azd_core.automation.values import device_values, network_values
from azd_core.model import EventQuery
from azd_core.replay_runner import REPLAY_INSTANCE_ID, build_replay
from azd_testing.datasets import MINUTE, Simulation
from azd_testing.diagnosis_cases import write_jsonl

from .conftest import READER

#: Capability names of the collector contract that the profiles set.
_NAMES = (
    "frames",
    "hops",
    "route_records",
    "round_trips",
    "retries",
    "rssi",
    "send_status",
    "confirm_time",
    "coordinator_reset",
    "join_parent",
    "sequence",
    "z2m_processing",
    "transport_errors",
)
_BASE_FRAME = frozenset({"type", "t", "nwk", "ieee", "lqi"})
_BASE_REQUEST = frozenset({"type", "t", "ieee", "outcome", "rtt_ms"})


@dataclass(frozen=True, slots=True)
class AdapterProfile:
    """What the collector sends with one coordinator adapter."""

    caps: Mapping[str, str]
    #: Fields of ``frame_rx`` and ``request_done`` the adapter delivers.
    frame_keys: frozenset[str]
    request_keys: frozenset[str]
    #: Event types the adapter never produces.
    dropped: frozenset[str] = frozenset()
    #: EmberZNet: the NCP's ``message_sent`` per request instead of AF_DATA_CONFIRM.
    message_sent: bool = False


def _caps(unsupported: set[str], **other: str) -> dict[str, str]:
    caps = {name: "unsupported" if name in unsupported else "available" for name in _NAMES}
    caps.update(other)
    return caps


_ZSTACK_FRAME = _BASE_FRAME | {"src_ep", "zcl_tsn"}
_ZSTACK_REQUEST = _BASE_REQUEST | {"queue_ms", "retries", "confirms"}

PROFILES: dict[str, AdapterProfile] = {
    "zstack_zerostack": AdapterProfile(
        caps=_caps(set(), rssi="limited"),
        frame_keys=_ZSTACK_FRAME | {"last_hop", "radius"},
        request_keys=_ZSTACK_REQUEST,
    ),
    "zstack": AdapterProfile(
        caps=_caps({"hops", "rssi"}),
        frame_keys=_ZSTACK_FRAME,
        request_keys=_ZSTACK_REQUEST,
    ),
    "ember": AdapterProfile(
        caps=_caps({"hops", "retries", "coordinator_reset", "transport_errors"}),
        frame_keys=_BASE_FRAME | {"rssi", "src_ep", "zcl_tsn"},
        request_keys=_BASE_REQUEST,
        dropped=frozenset({"coordinator_reset", "transport_errors"}),
        message_sent=True,
    ),
    "other": AdapterProfile(
        caps=_caps(set(_NAMES) - {"frames", "round_trips"}),
        frame_keys=_BASE_FRAME,
        request_keys=_BASE_REQUEST,
        dropped=frozenset(
            {
                "route_record",
                "state_published",
                "device_join",
                "coordinator_reset",
                "transport_errors",
            }
        ),
    ),
}

#: Metric -> capability it needs (``metrics.compute.METRIC_CAPABILITY``) and the
#: value fields that must stay empty when the capability is unsupported.
_NEEDS = {
    "retries": ("retries", ("total", "rate", "max")),
    "signal_strength": ("rssi", ("mean", "min", "max")),
    "hop_count": ("hops", ("mean", "max", "direct", "estimated")),
    "report_gaps": ("sequence", ("missed", "missed_pct")),
}


class _AdapterSimulation(Simulation):
    """The simulation with the collector events reduced to one adapter profile."""

    def __init__(self, profile: AdapterProfile, seed: int, duration: int) -> None:
        super().__init__(seed, duration)
        self.profile = profile

    def _batches(self) -> None:
        self.events = self._reduce(self.events)
        super()._batches()

    def _reduce(self, events: list[dict[str, Any]]) -> list[dict[str, Any]]:
        p = self.profile
        nwk = {d.ieee: d.nwk for d in self.devices}
        out: list[dict[str, Any]] = []
        for full in events:
            kind = full["type"]
            if kind in p.dropped:
                continue
            event = full
            if kind == "capabilities":
                event = {**full, "caps": dict(p.caps)}
            elif kind == "frame_rx":
                event = {k: v for k, v in full.items() if k in p.frame_keys}
            elif kind == "request_done":
                event = {k: v for k, v in full.items() if k in p.request_keys}
                if p.message_sent:
                    out.append(
                        {
                            "type": "message_sent",
                            "t": full["t"] - 1,
                            "nwk": nwk[full["ieee"]],
                            "ieee": full["ieee"],
                            "status": 0,
                            "ms": 25,
                        }
                    )
            out.append(event)
        return out


def _network(sim: Simulation) -> dict[str, str]:
    """Healthy network; one router with a weak but reliable link, end devices behind it."""
    weak = sim.add_device("repeater", parent=0, link=40)
    strong = sim.add_device("repeater", parent=0, link=215)
    sim.add_device("plug", parent=0, link=200)
    behind = [sim.add_device("climate", parent=weak.index) for _ in range(3)]
    plug = sim.add_device("plug", parent=weak.index, link=190)
    for _ in range(3):
        sim.add_device("climate", parent=strong.index)
    sim.add_device("motion", parent=0, link=180)
    return {"weak": weak.ieee, "weak_plug": plug.ieee, "behind": behind[0].ieee}


async def _call(session: Any, command: str, **params: Any) -> Any:
    request = ApiRequest("t", command, {"instance_id": REPLAY_INSTANCE_ID, **params})
    response = await session.core.api.handle(request, READER)
    assert response.error is None, (command, response.error)
    return response.result


async def _observe(path: Path) -> dict[str, Any]:
    session = build_replay(path)
    await session.core.start()
    try:
        await session.transport.run()
        core = session.core
        status = await _call(session, "system/status")
        (instance,) = status["instances"]
        summary = await _call(session, "stats/summary", period="1h")
        ratings = await _call(session, "diagnostics/evaluate")
        routers = await _call(session, "routing/routers", period="1h")
        values = await network_values(core, REPLAY_INSTANCE_ID)
        devices = [d["ieee"] for d in ratings["devices"]]
        per_device = await device_values(core, REPLAY_INSTANCE_ID, devices)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=REPLAY_INSTANCE_ID, limit=10_000)
        )
        monitor = core.infrastructure.monitor
        return {
            "caps": {c["name"]: c["state"] for c in instance["capabilities"]},
            "summary": summary,
            "ratings": {d["ieee"]: d for d in ratings["devices"]},
            "routers": routers,
            "values": values,
            "device_values": per_device,
            "events": list(page.events),
            "incidents": sorted(monitor.state(REPLAY_INSTANCE_ID).incidents),
            "coordinator": monitor.coordinator_state(REPLAY_INSTANCE_ID),
            "now": core.services.clock.now_ms(),
        }
    finally:
        await session.core.stop()


_RESULTS: dict[str, dict[str, Any]] = {}


def _result(name: str, tmp_path_factory: pytest.TempPathFactory) -> dict[str, Any]:
    """Replay of the network with adapter profile ``name`` (once per test run)."""
    if name not in _RESULTS:
        sim = _AdapterSimulation(PROFILES[name], 5901, 45 * MINUTE)
        ids = _network(sim)
        path = write_jsonl(sim.run(), tmp_path_factory.mktemp("adapter") / f"{name}.jsonl")
        _RESULTS[name] = {"ids": ids, **asyncio.run(_observe(path))}
    return _RESULTS[name]


#: Order of the categories; ``insufficient`` (too few data) is no problem.
_RANK = {"insufficient": 0, "ok": 0, "watch": 1, "warning": 2, "critical": 3}
_FULL = "zstack_zerostack"


def test_full_data_is_the_reference(tmp_path_factory: pytest.TempPathFactory) -> None:
    """Reference: with every value only the slow routers on the weak link are a problem
    (response times are measured with every adapter); the end devices behind it none."""
    full = _result(_FULL, tmp_path_factory)
    assert full["caps"]["hops"] == "available"
    ratings, ids = full["ratings"], full["ids"]
    problems = {i for i, d in ratings.items() if _RANK[d["category"]]}
    assert problems == {ids["weak"], ids["weak_plug"]}, {i: ratings[i]["flags"] for i in problems}
    assert all(ratings[i]["flags"] == ["watch"] for i in problems)
    assert ratings[ids["behind"]]["category"] in ("ok", "insufficient")
    # The weak link carries every request: only a note.
    assert "weak_signal" in ratings[full["ids"]["weak"]]["notes"]
    assert full["routers"]["state"] == "ok"


@pytest.mark.parametrize("name", sorted(PROFILES))
def test_capabilities_reach_the_core_as_reported(
    name: str, tmp_path_factory: pytest.TempPathFactory
) -> None:
    result = _result(name, tmp_path_factory)
    for capability, state in PROFILES[name].caps.items():
        assert result["caps"][capability] == state, capability


@pytest.mark.parametrize("name", sorted(PROFILES))
def test_unsupported_metrics_are_not_supported_never_zero(
    name: str, tmp_path_factory: pytest.TempPathFactory
) -> None:
    result = _result(name, tmp_path_factory)
    caps = PROFILES[name].caps
    summary = result["summary"]
    scopes = [("network", summary["network"])]
    scopes += [(d["ieee"], d["metrics"]) for d in summary["devices"]]
    checked = 0
    for scope, metrics in scopes:
        for key, (capability, fields) in _NEEDS.items():
            metric = metrics.get(key)
            if metric is None or caps[capability] != "unsupported":
                continue
            checked += 1
            assert metric["state"] == "not_supported", (scope, key, metric)
            assert capability in str(metric["reason"])
            for field in fields:
                assert metric.get(field) is None, (scope, key, field)
    if any(caps[c] == "unsupported" for c, _f in _NEEDS.values()):
        assert checked
    # What the adapter delivers is still measured.
    assert summary["network"]["response_time"]["state"] == "ok"
    assert summary["network"]["requests"]["success_rate"] == 100.0


@pytest.mark.parametrize("name", sorted(PROFILES))
def test_missing_values_make_no_device_a_problem(
    name: str, tmp_path_factory: pytest.TempPathFactory
) -> None:
    """No device is rated worse or has another problem flag than with full data."""
    result = _result(name, tmp_path_factory)
    full = _result(_FULL, tmp_path_factory)["ratings"]
    caps = PROFILES[name].caps
    for ieee, rating in result["ratings"].items():
        reference = full[ieee]
        assert _RANK[rating["category"]] <= _RANK[reference["category"]], (
            ieee,
            rating["category"],
            rating["reasons"],
        )
        assert set(rating["flags"]) <= set(reference["flags"]), (ieee, rating["flags"])
        unrated = {(u["aspect"], u["reason"]) for u in rating.get("unrated") or ()}
        if caps["sequence"] == "unsupported" and rating["evidence"]["n"]:
            assert ("losing_reports", "not_supported") in unrated, (ieee, unrated)
    behind = result["ratings"][result["ids"]["behind"]]
    if caps["hops"] == "unsupported":
        # The coordinator heard the weak relay, not the device: at most a note.
        weak = [r for r in behind["reasons"] if r["code"] == "weak_signal"]
        assert weak, behind["reasons"]
        assert all(r["certainty"] == "suspected" and r["severity"] == "info" for r in weak)


@pytest.mark.parametrize("name", sorted(PROFILES))
def test_router_view_without_last_hops_is_not_supported_not_unused(
    name: str, tmp_path_factory: pytest.TempPathFactory
) -> None:
    result = _result(name, tmp_path_factory)
    routers = result["routers"]
    if PROFILES[name].caps["hops"] != "unsupported":
        assert routers["state"] == "ok"
        return
    assert routers["state"] == "not_supported"
    assert routers["without_observed_traffic"] == []
    assert routers["bottlenecks"] == []
    assert routers["critical_dependencies"] == []
    for row in routers["routers"]:
        assert row["uses"] is None, row
        assert row["devices"] is None, row
    # Entities: no "0 uses" and no "0 bottlenecks" claimed.
    assert result["values"]["bottleneck_routers"]["value"] is None
    assert result["values"]["bottleneck_routers"]["state"] == "not_supported"
    for values in result["device_values"].values():
        assert values["router_uses"]["value"] is None


@pytest.mark.parametrize("name", sorted(PROFILES))
def test_entities_and_notifications_show_no_fault(
    name: str, tmp_path_factory: pytest.TempPathFactory
) -> None:
    result = _result(name, tmp_path_factory)
    values = result["values"]
    full = _result(_FULL, tmp_path_factory)["values"]
    state = values["network_state"]["value"]
    assert _RANK[state or "ok"] <= _RANK[full["network_state"]["value"]]
    assert values["conspicuous_devices"]["value"] in (0, None)
    retry = values["retry_rate"]
    if PROFILES[name].caps["retries"] == "unsupported":
        assert retry["value"] is None
        assert retry["state"] == "not_supported"
    else:
        assert retry["state"] == "ok"
    assert values["coordinator"]["value"] is not False
    assert result["coordinator"]["state"] != "unresponsive"
    assert result["incidents"] == []
    notifier = Notifier()
    for event in result["events"]:
        notifier.add(event, result["now"])
    sent = notifier.flush(result["now"] + 24 * 60 * MINUTE)
    assert sent == [], [n.to_dict() for n in sent]
