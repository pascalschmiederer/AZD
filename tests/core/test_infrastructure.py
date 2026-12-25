"""Infrastructure rules, self-diagnosis and coordinator view.

Rules are checked directly at their limits; behaviour over time with the replay
cases of ``azd_testing.infrastructure_cases`` (JSON lines written to tmp). The
checks that send a request run against a simulated Zigbee2MQTT (test transport). Nothing
reaches a network.
"""

from __future__ import annotations

import asyncio
import json
import os
from collections.abc import Awaitable, Callable, Mapping
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.replay import RecordedMessage
from azd_core.api import ApiRequest
from azd_core.infrastructure import coordinator as coord
from azd_core.infrastructure import medium as med
from azd_core.infrastructure import override, rules
from azd_core.infrastructure.monitor import SAMPLE_MAX_AGE_MS, STATE_FILE
from azd_core.infrastructure.rules import MINUTE_MS, MinuteBucket
from azd_core.infrastructure.settings import FIELDS, InfraSettings, effective, validate_infra
from azd_core.model import DeviceKey, EventQuery, EventType, ObservationKind, Provenance, Unit
from azd_core.model.observation import Observation
from azd_core.ports import InboundMessage, Permission, Principal, TransportState
from azd_core.replay_runner import REPLAY_INSTANCE_ID, build_replay
from azd_core.runtime import Core
from azd_testing import RecordingTransport
from azd_testing.infrastructure_cases import CASES, START, write_jsonl
from azd_testing.z2m_sim import SimulatedZ2M

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory

S = InfraSettings()
NOW = 1_000 * MINUTE_MS
MINUTE = MINUTE_MS
NETWORK_KEY = [1, 3, 5, 7, 9, 11, 13, 15, 0, 2, 4, 6, 8, 10, 12, 13]
ADMIN = Principal("w", "writer", frozenset({Permission.READ, Permission.WRITE}))


# -- coordinator hang: limits ------------------------------------------------------


def _hang_buckets(
    *, sends: int, failed: int, frames_now: int, srsp: int = 0, baseline: int = 10
) -> dict[int, MinuteBucket]:
    """Baseline of ``baseline`` frames per minute; the 5-min window gets the rest."""
    current = rules.minute_of(NOW)
    first = current - S.hang_window_min + 1
    buckets = {m: MinuteBucket(frames=baseline) for m in range(first - S.hang_baseline_min, first)}
    buckets[current] = MinuteBucket(
        frames=frames_now, sends=sends, failed=failed, srsp_timeouts=srsp
    )
    return buckets


def test_hang_needs_ninety_percent_of_twenty_sends() -> None:
    low = 4  # 4 frames in 5 min = 0.8/min = 8 % of 10/min
    assert rules.coordinator_hang(_hang_buckets(sends=20, failed=18, frames_now=low), NOW, S)["met"]
    below = rules.coordinator_hang(_hang_buckets(sends=20, failed=17, frames_now=low), NOW, S)
    assert not below["met"]
    assert below["values"]["failed_pct"] == 85.0
    few = rules.coordinator_hang(_hang_buckets(sends=19, failed=19, frames_now=low), NOW, S)
    assert not few["met"]
    assert not few["signals"]["sends_failing"]


def test_hang_frame_rate_must_be_below_ten_percent() -> None:
    # 5 frames in 5 min = 1/min = exactly 10 % of the baseline: not below.
    at_limit = rules.coordinator_hang(_hang_buckets(sends=20, failed=20, frames_now=5), NOW, S)
    assert at_limit["values"]["frame_rate_pct"] == 10.0
    assert not at_limit["met"]
    assert not at_limit["signals"]["frame_rate_low"]
    below = rules.coordinator_hang(_hang_buckets(sends=20, failed=20, frames_now=4), NOW, S)
    assert below["met"]


def test_hang_srsp_timeouts_from_five() -> None:
    four = rules.coordinator_hang(_hang_buckets(sends=0, failed=0, frames_now=0, srsp=4), NOW, S)
    five = rules.coordinator_hang(_hang_buckets(sends=0, failed=0, frames_now=0, srsp=5), NOW, S)
    assert not four["met"]
    assert five["met"]
    assert five["signals"] == {
        "sends_failing": False,
        "srsp_timeouts_piling": True,
        "frame_rate_low": True,
        "e2e_failed": False,
        "e2e_answered": False,
    }


def test_hang_takes_the_end_to_end_test_as_an_independent_size() -> None:
    """A failed e2e test in the window counts like failing sends."""
    quiet = _hang_buckets(sends=0, failed=0, frames_now=0)
    window_start = (rules.minute_of(NOW) - S.hang_window_min + 1) * MINUTE
    assert not rules.coordinator_hang(quiet, NOW, S)["met"]  # silence alone is no hang
    failed = rules.coordinator_hang(
        quiet, NOW, S, {"at": window_start, "ok": False, "code": "timeout"}
    )
    assert failed["met"]
    assert failed["signals"]["e2e_failed"]
    # one millisecond before the window the test no longer counts.
    old = rules.coordinator_hang(
        quiet, NOW, S, {"at": window_start - 1, "ok": False, "code": "timeout"}
    )
    assert not old["met"]
    # A test that got its answer in the window shows the path works: no hang.
    failing = _hang_buckets(sends=20, failed=20, frames_now=0)
    assert rules.coordinator_hang(failing, NOW, S)["met"]
    answered = rules.coordinator_hang(failing, NOW, S, {"at": NOW - 1000, "ok": True})
    assert not answered["met"]
    assert answered["signals"]["e2e_answered"]
    # The frame rate condition still applies: a failed test alone is not enough.
    busy = _hang_buckets(sends=0, failed=0, frames_now=50)
    assert not rules.coordinator_hang(busy, NOW, S, {"at": NOW, "ok": False, "code": "timeout"})[
        "met"
    ]
    # A failure of the device or its route is no coordinator signal (no single device errors).
    for code in ("no_route", "mac_no_ack", "unsupported_attribute", "not_in_inventory", None):
        route = rules.coordinator_hang(quiet, NOW, S, {"at": NOW, "ok": False, "code": code})
        assert not route["met"], code
        assert not route["signals"]["e2e_failed"]


def test_hang_never_without_known_earlier_frame_rate() -> None:
    # Baseline 29 frames in an hour: rate unknown; failing sends alone are not enough.
    buckets = _hang_buckets(sends=50, failed=50, frames_now=0, srsp=20, baseline=0)
    first = rules.minute_of(NOW) - S.hang_window_min + 1
    buckets[first - 1] = MinuteBucket(frames=S.hang_baseline_min_frames - 1)
    result = rules.coordinator_hang(buckets, NOW, S)
    assert not result["met"]
    assert result["values"]["baseline_frames_per_min"] is None
    buckets[first - 1] = MinuteBucket(frames=S.hang_baseline_min_frames)
    assert rules.coordinator_hang(buckets, NOW, S)["met"]


# -- mass outage: limits --------------------------------------------------------------


def _offline(count: int, *, spread_s: int = 0) -> dict[str, int]:
    step = spread_s * 1000 // max(count - 1, 1)
    return {f"0x{i:016x}": NOW + i * step for i in range(count)}


def test_mass_outage_needs_thirty_percent_and_five_devices() -> None:
    # 20 devices: 30 % = 6 devices.
    assert not rules.mass_outage(_offline(5), 20, NOW, S)["met"]
    six = rules.mass_outage(_offline(6), 20, NOW, S)
    assert six["met"]
    assert six["values"]["needed"] == 6
    # 10 devices: 30 % = 3, but at least 5.
    assert not rules.mass_outage(_offline(4), 10, NOW, S)["met"]
    assert rules.mass_outage(_offline(5), 10, NOW, S)["met"]


def test_mass_outage_within_the_window_only() -> None:
    # Default window 12 min (active timeout of Zigbee2MQTT plus jitter).
    assert S.mass_outage_window_s == 720
    assert rules.mass_outage(_offline(6, spread_s=720), 20, NOW, S)["met"]
    late = rules.mass_outage(_offline(6, spread_s=721), 20, NOW, S)
    assert not late["met"]
    assert late["values"]["offline_together"] == 5
    assert not rules.mass_outage({}, 0, NOW, S)["met"]


def test_mass_outage_window_follows_the_active_timeout_of_zigbee2mqtt() -> None:
    # Unknown or shorter timeout: the setting; longer: timeout + jitter + 60 s.
    assert rules.mass_outage_window_s(S, None) == 720
    assert rules.mass_outage_window_s(S, 630) == 720
    assert rules.mass_outage_window_s(S, 15 * 60 + 30) == 990
    spread = rules.mass_outage(_offline(6, spread_s=990), 20, NOW, S, 990)
    assert spread["met"]
    assert spread["values"]["window_s"] == 990
    assert not rules.mass_outage(_offline(6, spread_s=991), 20, NOW, S, 990)["met"]


def test_active_availability_like_zigbee2mqtt() -> None:
    assert rules.active_availability({"type": "Router", "power_source": "Mains (single phase)"})
    assert rules.active_availability({"type": "Router", "power_source": None})
    assert rules.active_availability({"type": "EndDevice", "power_source": "Mains (single phase)"})
    assert not rules.active_availability({"type": "Router", "power_source": "Battery"})
    assert not rules.active_availability({"type": "EndDevice", "power_source": "Battery"})
    assert not rules.active_availability({"type": "EndDevice", "power_source": "DC Source"})


def test_parse_info_reads_active_timeout_and_debounce() -> None:
    info = coord.parse_info(json.dumps(BRIDGE_INFO).encode())
    assert info is not None
    assert info["active_timeout_s"] is None
    assert info["debounce"] == {"all": False, "devices": [], "except": []}
    config = {
        **BRIDGE_INFO["config"],  # type: ignore[dict-item]
        "availability": {"enabled": True, "active": {"timeout": 15, "max_jitter": 20_000}},
        "devices": {
            "0x00124B0000000001": {"friendly_name": "a", "debounce": 1},
            "0x00124b0000000002": {"friendly_name": "b", "debounce": 0},
            "0x00124b0000000003": {"friendly_name": "c"},
        },
    }
    info = coord.parse_info(json.dumps(dict(BRIDGE_INFO, config=config)).encode())
    assert info is not None
    assert info["active_timeout_s"] == 15 * 60 + 20
    assert info["debounce"] == {
        "all": False,
        "devices": ["0x00124b0000000001"],
        "except": ["0x00124b0000000002"],
    }
    defaults = dict(config, availability={"enabled": True}, device_options={"debounce": 0.5})
    info = coord.parse_info(json.dumps(dict(BRIDGE_INFO, config=defaults)).encode())
    assert info is not None
    assert info["active_timeout_s"] == 10 * 60 + 30
    assert info["debounce"]["all"] is True
    off = dict(config, availability={"enabled": False})
    info = coord.parse_info(json.dumps(dict(BRIDGE_INFO, config=off)).encode())
    assert info is not None
    assert info["active_timeout_s"] is None
    # Zigbee2MQTT 1.x: an object with "active" but without "enabled" is switched on.
    legacy = dict(config, availability={"active": {"timeout": 20}})
    info = coord.parse_info(json.dumps(dict(BRIDGE_INFO, config=legacy)).encode())
    assert info is not None
    assert info["active_timeout_s"] == 20 * 60 + 30


def _router(index: int, *, battery: bool = False) -> dict[str, Any]:
    return {
        "ieee_address": f"0x00124b00000001{index:02x}",
        "friendly_name": f"dev-{index}",
        "type": "EndDevice" if battery else "Router",
        "power_source": "Battery" if battery else "Mains (single phase)",
    }


def test_mass_outage_counts_only_live_changes_of_active_devices(make_core: CoreFactory) -> None:
    """Unchanged states, states republished after a restart and battery devices
    are no new outage; the window follows the active timeout from bridge/info."""

    async def main() -> None:
        core = make_core()
        core.attach_transport(INSTANCE_ID, RecordingTransport())
        await core.start()
        clock = core.services.clock
        monitor = core.infrastructure.monitor
        devices = [_router(i) for i in range(7)] + [_router(i, battery=True) for i in (7, 8)]

        def send(topic: str, payload: Any, *, retained: bool = False) -> None:
            raw = json.dumps(payload).encode()
            core.ingest_bridge(
                INSTANCE_ID,
                InboundMessage(f"zigbee2mqtt/{topic}", raw, retained, clock.now_ms()),
            )

        def availability(index: int, state: str, *, retained: bool = False) -> None:
            send(f"dev-{index}/availability", {"state": state}, retained=retained)

        config = {"availability": {"enabled": True, "active": {"timeout": 15}}}
        send("bridge/info", dict(BRIDGE_INFO, config=config), retained=True)
        send("bridge/devices", devices, retained=True)
        send("bridge/state", {"state": "online"}, retained=True)
        availability(0, "offline", retained=True)
        for index in range(1, 9):
            availability(index, "online", retained=True)
        st = monitor.state(INSTANCE_ID)
        clock.advance(MINUTE)  # type: ignore[attr-defined]
        # Unchanged: dev-0 was offline already.
        availability(0, "offline")
        # Zigbee2MQTT restarts and publishes every state again: no new outage.
        send("bridge/state", {"state": "offline"})
        send("bridge/state", {"state": "online"})
        clock.advance(59_000)  # type: ignore[attr-defined]
        availability(1, "offline")
        assert st.offline_since == {}
        clock.advance(1_000)  # type: ignore[attr-defined]
        # Battery devices are checked passively: tracked, but not part of the reference.
        availability(7, "offline")
        availability(8, "offline")
        for index in range(2, 7):
            availability(index, "offline")
            clock.advance(225_000)  # type: ignore[attr-defined]
        # dev-2 .. dev-6 within 900 s: beyond 12 min, inside 15 min + jitter + 60 s.
        await monitor.evaluate(INSTANCE_ID)
        incident = st.incidents["mass_outage"]
        assert sorted(incident.devices) == [d["ieee_address"] for d in devices[2:7]]
        assert incident.details["devices"] == 7
        assert incident.details["offline_together"] == 5
        assert incident.details["window_s"] == 15 * 60 + 30 + 60
        await core.stop()

    asyncio.run(main())


def test_debounced_devices_leave_the_processing_times(make_core: CoreFactory) -> None:
    """The processing time of a debounced device contains the debounce."""

    async def main() -> None:
        core = make_core()
        core.attach_transport(INSTANCE_ID, RecordingTransport())
        await core.start()
        clock = core.services.clock
        monitor = core.infrastructure.monitor
        config = {"devices": {"0x00124b0000000101": {"friendly_name": "slow", "debounce": 1}}}
        raw = json.dumps(dict(BRIDGE_INFO, config=config)).encode()
        core.ingest_bridge(
            INSTANCE_ID, InboundMessage("zigbee2mqtt/bridge/info", raw, True, clock.now_ms())
        )
        st = monitor.state(INSTANCE_ID)
        now = clock.now_ms()
        message = InboundMessage("zigbee2mqtt/bridge/azd/telemetry", b"{}", False, now)
        observations = [
            Observation(
                DeviceKey(INSTANCE_ID, ieee),
                ObservationKind.Z2M_PROCESSING_TIME,
                now,
                value,
                Unit.MILLISECONDS,
                Provenance.MEASURED,
                "collector_publish_timer",
            )
            for ieee, value in (("0x00124b0000000101", 900.0), ("0x00124b0000000102", 3.0))
        ]
        monitor.on_ingest(INSTANCE_ID, message, observations, 1.0)
        assert [v for _, v in st.sample("z2m")] == [3.0]
        # debounce for every device, one switches it off: only that one is left.
        options = {
            "devices": {"0x00124b0000000102": {"friendly_name": "fast", "debounce": 0}},
            "device_options": {"debounce": 0.5},
        }
        raw = json.dumps(dict(BRIDGE_INFO, config=options)).encode()
        core.ingest_bridge(
            INSTANCE_ID, InboundMessage("zigbee2mqtt/bridge/info", raw, True, clock.now_ms())
        )
        monitor.on_ingest(INSTANCE_ID, message, observations, 1.0)
        assert [v for _, v in st.sample("z2m")] == [3.0, 3.0]
        assert monitor.debounced(INSTANCE_ID, "0x00124b0000000101")
        assert not monitor.debounced(INSTANCE_ID, "0x00124b0000000102")
        await core.stop()

    asyncio.run(main())


# -- host and transport: limits -------------------------------------------------------


def test_host_rejections_and_duplicates_from_ten() -> None:
    current = rules.minute_of(NOW)
    nine = {current: MinuteBucket(rejections=9, duplicates=9)}
    ten = {current: MinuteBucket(rejections=10)}
    dup = {current - 4: MinuteBucket(duplicates=10)}
    old = {current - 5: MinuteBucket(rejections=50)}
    assert not rules.host_transport(nine, NOW, S)["met"]
    assert rules.host_transport(ten, NOW, S)["signals"]["invalid_parameter"]
    assert rules.host_transport(dup, NOW, S)["signals"]["aps_duplicates"]
    assert not rules.host_transport(old, NOW, S)["met"]


# -- network-wide flags: limits ---------------------------------------------------------


def _samples(values: list[float]) -> list[tuple[int, float]]:
    """Samples spread over the last 10 minutes (inside the 15-min flag window)."""
    step = 10 * MINUTE // len(values)
    return [(NOW - 10 * MINUTE + i * step, v) for i, v in enumerate(values)]


def test_bridge_late_needs_twenty_samples_and_p95_from_fifty_ms() -> None:
    flags = rules.network_flags(_samples([60.0] * 19), [], NOW, S)
    assert "bridge_late" not in flags["flags"]
    assert "bridge_late" in rules.network_flags(_samples([50.0] * 20), [], NOW, S)["flags"]
    assert "bridge_late" not in rules.network_flags(_samples([49.0] * 20), [], NOW, S)["flags"]


def test_bridge_busy_from_p99_hundred_ms_and_one_peak_raises_only_the_max() -> None:
    quiet = [(NOW - 10 * MINUTE + m * MINUTE + k, 10.0 + k) for m in range(10) for k in range(3)]
    base = rules.network_flags(quiet, [], NOW, S)
    assert "bridge_busy" not in base["flags"]
    peak = [*quiet, (NOW - 10 * MINUTE + 5 * MINUTE + 10, 300.0)]
    spiked = rules.network_flags(peak, [], NOW, S)["values"]["loop_lag"]
    assert spiked["max"] == pytest.approx(290.0)
    assert spiked["p50"] == base["values"]["loop_lag"]["p50"]
    lag99 = [(NOW - MINUTE + 1, 0.0), (NOW - MINUTE + 2, 99.0)]
    lag100 = [(NOW - MINUTE + 1, 0.0), (NOW - MINUTE + 2, 100.0)]
    assert "bridge_busy" not in rules.network_flags(lag99, [], NOW, S)["flags"]
    assert "bridge_busy" in rules.network_flags(lag100, [], NOW, S)["flags"]
    assert rules.network_flags(lag100, [], NOW, S)["values"]["loop_lag"]["estimated"] is True


def test_mqtt_slow_needs_five_samples() -> None:
    assert "mqtt_slow" not in rules.network_flags([], _samples([200.0] * 4), NOW, S)["flags"]
    assert "mqtt_slow" in rules.network_flags([], _samples([100.0] * 5), NOW, S)["flags"]
    assert "mqtt_slow" not in rules.network_flags([], _samples([99.0] * 5), NOW, S)["flags"]


# -- segments --------------------------------------------------------------------------


def test_segment_states_and_provenance() -> None:
    ha = rules.segment("ha", [], NOW, MINUTE, provenance="not_measured", method="none")
    assert ha["state"] == "not_measured"
    assert ha["p95"] is None
    empty = rules.segment("z2m", [], NOW, MINUTE, provenance="measured", method="x")
    assert empty["state"] == "no_data"
    down = rules.segment(
        "mqtt",
        [(NOW, 5.0)],
        NOW,
        MINUTE,
        provenance="estimated",
        method="x",
        disturbed="mqtt_disconnected",
    )
    assert down["state"] == "disturbed"
    assert down["reason"] == "mqtt_disconnected"
    ok = rules.segment(
        "azd", [(NOW - 1, 3.0), (NOW, 5.0)], NOW, MINUTE, provenance="measured", method="x"
    )
    assert ok["state"] == "ok"
    assert ok["p50"] == 3.0
    assert ok["p95"] == 5.0
    names = [name for name, _p, _m in rules.SEGMENTS]
    assert names == ["radio", "coordinator_queue", "z2m", "mqtt", "azd", "ha"]


# -- override of ratings -----------------------------------------------------------------------


def _rating(category: str, *codes: str) -> dict[str, Any]:
    return {
        "ieee": "0x1",
        "category": category,
        "reasons": [
            {"code": c, "category": category, "severity": "critical", "certainty": "observed"}
            for c in codes
        ],
        "suppressed": [],
    }


def test_full_override_makes_unrateable_and_partial_only_suppresses() -> None:
    full = {"kind": "coordinator_unresponsive", "since": 5, "correlation_id": "c", "scope": "all"}
    ratings = [_rating("critical", "failing")]
    override.apply(ratings, [full])
    rating = ratings[0]
    assert rating["category"] == "insufficient"
    assert rating["reasons"][0]["code"] == "coordinator_unresponsive"
    assert "failing" in rating["suppressed"]
    assert rating["infrastructure"]["correlation_id"] == "c"
    host = {
        "kind": "host_transport",
        "since": 5,
        "correlation_id": "h",
        "scope": "all",
        "suppress": ["failing", "unreliable"],
    }
    ratings = [_rating("critical", "failing")]
    override.apply(ratings, [host])
    assert ratings[0]["category"] != "critical"
    assert "failing" in ratings[0]["suppressed"]


# -- settings ----------------------------------------------------------------------------


def test_settings_defaults_and_validation() -> None:
    assert effective({}) == S
    problems: list[str] = []
    validate_infra({"hang_failed_pct": 101, "nope": 1}, "diagnostics.infrastructure", problems)
    assert any("hang_failed_pct" in p for p in problems)
    assert any("nope" in p for p in problems)
    for field in FIELDS.values():
        assert field.minimum <= field.default <= field.maximum
        assert field.origin


def test_flag_window_is_limited_to_the_kept_samples() -> None:
    """The flag window cannot be longer than the samples the monitor keeps (60 min)."""
    assert FIELDS["flags_window_min"].maximum * MINUTE == SAMPLE_MAX_AGE_MS
    problems: list[str] = []
    assert validate_infra({"flags_window_min": 60}, "x", problems) == {"flags_window_min": 60}
    # Stored before the limit (up to 240 min): taken as the longest possible window.
    old = {"flags_window_min": 240}
    assert validate_infra(old, "x", problems, stored=True) == {"flags_window_min": 60}
    assert problems == []
    validate_infra({"flags_window_min": 241}, "x", problems, stored=True)
    assert problems == ["x.flags_window_min: whole number 1..60 required"]
    # A new value (settings update) is checked strictly.
    problems.clear()
    validate_infra({"flags_window_min": 120}, "x", problems)
    assert problems == ["x.flags_window_min: whole number 1..60 required"]


# -- coordinator facts and the network key ---------------------------------------------

BRIDGE_INFO = {
    "version": "2.14.4",
    "zigbee_herdsman": {"version": "6.0.0"},
    "coordinator": {
        "type": "zStack3x0",
        "ieee_address": "0x00124b00000000c0",
        "meta": {"revision": 20240710, "majorrel": 2, "minorrel": 7, "maintrel": 1, "product": 1},
    },
    "network": {"channel": 15, "pan_id": 6754, "extended_pan_id": "0xdddddddddddddddd"},
    "config": {
        "serial": {"adapter": "zstack", "port": "tcp://192.0.2.7:6638"},
        "advanced": {"network_key": NETWORK_KEY, "pan_id": 6754},
    },
}


def test_parse_info_reads_a_positive_list_only() -> None:
    info = coord.parse_info(json.dumps(BRIDGE_INFO).encode())
    assert info is not None
    assert info["coordinator"]["firmware_release"] == "2.7.1"
    assert info["network"]["channel"] == 15
    assert info["mode"] == {"adapter": "zstack", "connection": "tcp"}
    assert info["zerostack"] is None
    text = json.dumps(info)
    assert "network_key" not in text
    assert "192.0.2.7" not in text
    zs = dict(BRIDGE_INFO, coordinator={"type": "ZeroStack", "meta": {"majorrel": 0}})
    assert coord.parse_info(json.dumps(zs).encode())["zerostack"] == "suspected"  # type: ignore[index]
    # ZeroStack under the plain Z-Stack type: its own release 1.x instead of TI's 2.x.
    meta = {"revision": 20261218, "majorrel": 1, "minorrel": 0, "maintrel": 4, "product": 1}
    zs = dict(BRIDGE_INFO, coordinator={"type": "ZStack3x0", "meta": meta})
    assert coord.parse_info(json.dumps(zs).encode())["zerostack"] == "suspected"  # type: ignore[index]
    assert coord.parse_info(b"not json") is None


def test_missing_routers_and_unreadable_answer() -> None:
    assert coord.missing_routers({"missing_routers": []}) == []
    assert coord.missing_routers(
        {"missing_routers": [{"ieee_address": "0xAB", "friendly_name": "R"}]}
    ) == [{"ieee": "0xab", "name": "R"}]
    assert coord.missing_routers({}) is None


# -- storage medium ------------------------------------------------------------------------


def _fake_sys(root: Path, name: str, *, parts: str = "", **files: str) -> tuple[int, int]:
    block = root / "devices" / parts / name if parts else root / "devices" / "x" / name
    block.mkdir(parents=True)
    for rel, value in files.items():
        target = block / rel.replace("__", "/")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(value)
    (block / "stat").write_text("1 0 2 3 4 0 4096 0 0 0 0")
    links = root / "dev" / "block"
    links.mkdir(parents=True, exist_ok=True)
    os.symlink(block, links / "8:0")
    return (8, 0)


@pytest.mark.parametrize(
    ("name", "files", "parts", "medium", "certain"),
    [
        ("mmcblk0", {"device__type": "SD"}, "", "sd_card", True),
        ("mmcblk1", {"device__type": "MMC"}, "", "emmc", True),
        ("nvme0n1", {}, "", "nvme", True),
        ("sda", {"queue__rotational": "1"}, "", "hdd", True),
        ("sdb", {"queue__rotational": "0"}, "", "ssd", True),
        ("sdc", {"queue__rotational": "0"}, "usb1/1-1", "usb", False),
        ("vda", {}, "", "virtual", False),
    ],
)
def test_medium_detection(
    tmp_path: Path, name: str, files: dict[str, str], parts: str, medium: str, certain: bool
) -> None:
    dev = _fake_sys(tmp_path, name, parts=parts, **files)
    found = med.detect(None, sys_root=tmp_path, dev=dev)
    assert (found.medium, found.certain) == (medium, certain)
    assert med.sectors_written(found.stat_path) == 4096
    hint = med.hint(found, 168)
    question = med.setup_retention(found)
    if medium in ("sd_card", "usb"):
        assert hint is not None
        assert hint["code"] == "sd_card_profile"
        assert hint["suggested"] == {"raw_retention_hours": 24, "flush_interval_s": 300}
        # only here the first setup preselects a shorter retention.
        assert question is not None
        assert question["suggested"] == 24
        assert question["suggested"] in question["choices"]
        assert question["flush_interval_s"] == 300
    else:
        assert hint is None
        assert question is None


def test_medium_before_the_first_start_looks_at_the_nearest_folder(tmp_path: Path) -> None:
    """At the first setup neither the database nor its folder exist yet."""
    missing = tmp_path / "config" / "azd" / "azd.db"
    found = med.detect(missing, sys_root=tmp_path / "sys")
    # The device of tmp_path was read (the rebuilt /sys just does not know it).
    assert found.reason == "no_block_device"
    assert not missing.parent.exists()


def test_medium_on_btrfs_follows_the_mount_source(tmp_path: Path) -> None:
    """btrfs gives files anonymous device numbers (0:xx) that /sys/dev/block does not
    know; the mount source of the folder names the partition."""
    sys_root = tmp_path / "sys"
    part = sys_root / "devices" / "pci" / "nvme9n9" / "nvme9n9p9"
    part.mkdir(parents=True)
    (part / "partition").write_text("9")
    (part.parent / "stat").write_text("1 0 2 3 4 0 4096 0 0 0 0")
    (sys_root / "class" / "block").mkdir(parents=True)
    os.symlink(part, sys_root / "class" / "block" / "nvme9n9p9")
    data = tmp_path / "data dir"
    data.mkdir()
    point = str(data.resolve()).replace(" ", "\\040")
    mountinfo = tmp_path / "mountinfo"
    mountinfo.write_text(
        "34 2 0:29 /@ / rw,noatime shared:1 - btrfs /dev/sda9 rw,ssd\n"
        f"249 34 0:47 / {point} rw,noatime shared:216 - btrfs /dev/nvme9n9p9 rw,ssd\n"
    )
    found = med.detect(data / "azd" / "azd.db", sys_root=sys_root, mountinfo=mountinfo)
    assert (found.medium, found.certain, found.disk) == ("nvme", True, "nvme9n9")
    assert med.sectors_written(found.stat_path) == 4096
    assert med.setup_retention(found) is None
    # A container overlay has no block device: still unknown.
    mountinfo.write_text(f"1 0 0:50 / {point} rw - overlay overlay rw\n")
    found = med.detect(data / "azd.db", sys_root=sys_root, mountinfo=mountinfo)
    assert (found.medium, found.reason) == ("unknown", "no_block_device")


def test_medium_without_block_device_is_unknown_with_hint(tmp_path: Path) -> None:
    found = med.detect(None, sys_root=tmp_path, dev=(0, 99))
    assert (found.medium, found.reason) == ("unknown", "no_block_device")
    assert med.hint(found, 168) is not None
    assert med.write_rate((0, 0), (5 * MINUTE, 10))["reason"] == "too_little_data"
    rate = med.write_rate((0, 0), (86_400_000, 2))
    assert rate["bytes_per_day"] == 1024
    assert rate["scope"] == "device"


# -- replay cases ----------------------------------------------------------------------------------

type Step = Callable[[Any, int], Awaitable[None]]


async def _replay(path: Path, *, at: Mapping[int, Step] | None = None) -> Any:
    pending = dict(sorted((at or {}).items()))
    holder: dict[str, Any] = {}

    async def step(_index: int, message: RecordedMessage) -> bool:
        while pending and message.received_at - START >= next(iter(pending)):
            offset = next(iter(pending))
            await pending.pop(offset)(holder["session"], offset)
        return True

    session = build_replay(path, step=step)
    holder["session"] = session
    await session.core.start()
    await session.transport.run()
    return session


def _case(name: str, tmp_path: Path) -> tuple[Path, dict[str, str]]:
    messages, ids = CASES[name]()
    return write_jsonl(messages, tmp_path / f"{name}.jsonl"), ids


async def _call(session_or_core: Any, command: str, user: Principal = READER, **params: Any) -> Any:
    core = getattr(session_or_core, "core", session_or_core)
    response = await core.api.handle(ApiRequest("t", command, params), user)
    assert response.error is None, response.error
    return response.result


async def _events(session: Any) -> list[Any]:
    page = await session.core.services.storage.list_events(
        EventQuery(instance_id=REPLAY_INSTANCE_ID, limit=1000)
    )
    return sorted(
        (e for e in page.events if e.type is not EventType.CAPABILITY_CHANGED), key=lambda e: e.at
    )


def _of(events: list[Any], kind: EventType) -> list[Any]:
    return [e for e in events if e.type is kind]


def test_coordinator_hang_gives_one_suspected_event_and_no_device_changes(tmp_path: Path) -> None:
    path, ids = _case("coordinator_haengt", tmp_path)
    during: dict[str, Any] = {}

    async def check(session: Any, _offset: int) -> None:
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        during["ratings"] = {d["ieee"]: d for d in result["devices"]}
        during["status"] = await _call(session, "system/status")
        during["path"] = await _call(session, "infrastructure/path", instance_id=REPLAY_INSTANCE_ID)
        summary = await _call(session, "stats/summary", instance_id=REPLAY_INSTANCE_ID)
        during["stable"] = summary["network"]["stable_since"]

    async def run() -> None:
        session = await _replay(path, at={80 * MINUTE: check})
        events = await _events(session)
        problems = _of(events, EventType.INFRASTRUCTURE_PROBLEM)
        assert [e.details["phase"] for e in problems] == ["start", "end"]
        assert all(e.certainty.value == "suspected" for e in problems)
        assert problems[0].details["kind"] == "coordinator_unresponsive"
        assert problems[0].correlation_id == problems[1].correlation_id
        assert problems[1].details["to"] > problems[1].details["from"]
        assert _of(events, EventType.RATING_CHANGED) == []
        stabilized = _of(events, EventType.STABILIZED)
        assert stabilized
        assert stabilized[0].at > problems[1].at
        # During the hang no device is rated worse; every rating names the incident.
        rating = during["ratings"][ids["router"]]
        assert rating["category"] == "insufficient"
        assert rating["reasons"][0]["code"] == "coordinator_unresponsive"
        instance = during["status"]["instances"][0]["self_diagnosis"]
        assert instance["coordinator"]["state"] == "unresponsive"
        assert any(i["kind"] == "coordinator_unresponsive" for i in during["path"]["incidents"])
        # "Stable since" names the open incident and when it began (window start).
        stable = during["stable"]
        assert stable["stable"] is False
        assert stable["open"] == [
            {
                "type": "infrastructure",
                "kind": "coordinator_unresponsive",
                "since": problems[1].details["from"],
            }
        ]
        assert stable["disturbed_since"] == problems[1].details["from"]
        # nothing is sent to the coordinator by itself (the replay transport
        # counts every attempt to send).
        assert session.transport.refused_publishes == 0
        await session.core.stop()

    asyncio.run(run())


def test_silence_alone_is_no_hang(tmp_path: Path) -> None:
    path, _ids = _case("nur_stille", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        events = await _events(session)
        assert _of(events, EventType.INFRASTRUCTURE_PROBLEM) == []
        await session.core.stop()

    asyncio.run(run())


def test_mass_outage_one_event_instead_of_many(tmp_path: Path) -> None:
    path, ids = _case("massenausfall", tmp_path)
    during: dict[str, Any] = {}

    async def check(session: Any, _offset: int) -> None:
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        during.update({d["ieee"]: d for d in result["devices"]})

    async def run() -> None:
        session = await _replay(path, at={40 * MINUTE: check})
        events = await _events(session)
        outages = _of(events, EventType.MASS_OUTAGE)
        assert [e.details["phase"] for e in outages] == ["start", "end"]
        assert outages[0].certainty.value == "observed"
        assert outages[0].correlation_id == outages[1].correlation_id
        offline = ids["offline"].split(",")
        assert set(outages[1].devices) == set(offline)
        assert _of(events, EventType.RATING_CHANGED) == []
        assert _of(events, EventType.STABILIZED)
        assert during[offline[0]]["category"] == "insufficient"
        assert during[offline[0]]["reasons"][0]["code"] == "mass_outage"
        # a mass outage sends nothing either.
        assert session.transport.refused_publishes == 0
        await session.core.stop()

    asyncio.run(run())


def test_few_devices_offline_are_device_problems(tmp_path: Path) -> None:
    path, _ids = _case("wenige_offline", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        events = await _events(session)
        assert _of(events, EventType.MASS_OUTAGE) == []
        assert _of(events, EventType.RATING_CHANGED)
        await session.core.stop()

    asyncio.run(run())


def test_capture_outage_is_not_a_device_failure(tmp_path: Path) -> None:
    path, ids = _case("erfassung_gestoert", tmp_path)
    during: dict[str, Any] = {}

    async def check(session: Any, _offset: int) -> None:
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        during.update({d["ieee"]: d for d in result["devices"]})
        status = await _call(session, "system/status")
        during["collector"] = status["instances"][0]["self_diagnosis"]["interfaces"]["diagnostics"]

    async def run() -> None:
        session = await _replay(path, at={28 * MINUTE: check})
        events = await _events(session)
        capture = _of(events, EventType.CAPTURE_DISTURBED)
        assert [e.details["phase"] for e in capture] == ["start", "end"]
        assert capture[0].details["cause"] == "no_collector_batch"
        assert _of(events, EventType.RATING_CHANGED) == []
        assert during[ids["sensor"]]["category"] == "insufficient"
        assert during["collector"]["state"] == "quiet"
        await session.core.stop()

    asyncio.run(run())


def test_z2m_offline_correlates_restart_and_collector(tmp_path: Path) -> None:
    path, _ids = _case("z2m_offline", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        events = await _events(session)
        interrupted = _of(events, EventType.COMMUNICATION_INTERRUPTED)
        assert [e.details["phase"] for e in interrupted] == ["start", "end"]
        restarted = _of(events, EventType.Z2M_RESTARTED)
        collector = _of(events, EventType.COLLECTOR_RESTARTED)
        assert restarted
        assert collector
        group = {interrupted[0].correlation_id}
        assert {e.correlation_id for e in [*interrupted, *restarted, *collector]} == group
        assert _of(events, EventType.CAPTURE_DISTURBED) == []
        assert _of(events, EventType.RATING_CHANGED) == []
        await session.core.stop()

    asyncio.run(run())


def test_host_rejections_are_named_and_suppress_failures(tmp_path: Path) -> None:
    path, ids = _case("host_ablehnungen", tmp_path)
    during: dict[str, Any] = {}

    async def check(session: Any, _offset: int) -> None:
        result = await _call(session, "diagnostics/evaluate", instance_id=REPLAY_INSTANCE_ID)
        during.update({d["ieee"]: d for d in result["devices"]})

    async def run() -> None:
        session = await _replay(path, at={28 * MINUTE: check})
        events = await _events(session)
        host = _of(events, EventType.INFRASTRUCTURE_PROBLEM)
        assert [e.details["kind"] for e in host] == ["host_transport", "host_transport"]
        assert host[0].certainty.value == "suspected"
        rating = during[ids["router"]]
        assert all(r["code"] not in ("failing", "unreliable") for r in rating["reasons"])
        assert rating["infrastructure"]["kind"] == "host_transport"
        await session.core.stop()

    asyncio.run(run())


def test_replay_without_extended_telemetry_has_no_flags_and_no_events(tmp_path: Path) -> None:
    # the export test data set has no request telemetry of the coordinator.
    path, _ids = _case("nur_stille", tmp_path)

    async def run() -> None:
        session = await _replay(path)
        view = await _call(session, "infrastructure/path", instance_id=REPLAY_INSTANCE_ID)
        assert view["segments"][-1]["state"] == "not_measured"
        assert view["flags"] == []
        await session.core.stop()

    asyncio.run(run())


# -- live core: checks, permissions, gaps -------------------------------------------------


class Harness:
    def __init__(self, core: Core) -> None:
        self.core = core
        self.z2m = SimulatedZ2M("zigbee2mqtt")
        core.attach_transport(INSTANCE_ID, self.z2m)
        core.infrastructure.time_scale = 0.01
        core.management.time_scale = 0.002

    async def call(
        self, command: str, principal: Principal = WRITER, **params: Any
    ) -> tuple[Any, str | None]:
        params.setdefault("instance_id", INSTANCE_ID)
        response = await self.core.api.handle(ApiRequest("1", command, params), principal)
        return response.result, (response.error.code.value if response.error else None)


def _live(make_core: CoreFactory, body: Callable[[Harness], Awaitable[None]]) -> None:
    async def main() -> None:
        harness = Harness(make_core())
        await harness.core.start()
        await harness.z2m.send("bridge/state", {"state": "online"}, retained=True)
        await harness.z2m.send("bridge/info", BRIDGE_INFO, retained=True)
        await asyncio.sleep(0)
        try:
            await body(harness)
        finally:
            await harness.core.stop()

    asyncio.run(main())


def test_coordinator_info_never_contains_the_network_key(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        info, err = await h.call("coordinator/info", READER)
        assert err is None
        assert info["coordinator"]["type"] == "zStack3x0"
        assert info["zerostack_telemetry"]["state"] == "unavailable"
        everything = json.dumps(info) + json.dumps(h.core.status())
        events = await h.core.services.storage.list_events(EventQuery(instance_id=INSTANCE_ID))
        everything += json.dumps([e.to_dict() for e in events.events])
        assert "network_key" not in everything
        assert "11, 13, 15" not in everything
        assert "192.0.2.7" not in everything

    _live(make_core, body)


def test_bridge_health_is_write_only_and_marks_stale(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send(
            "bridge/health",
            {"healthy": True, "devices": {"0x00124b0000000001": {"messages": 4, "leave_count": 1}}},
        )
        _result, err = await h.call("bridge/health", READER)
        assert err == "forbidden"
        result, err = await h.call("bridge/health")
        assert err is None
        assert result["stale"] is False
        assert result["health"]["devices"]["0x00124b0000000001"]["leave_count"] == 1
        # exactly 25 min is still current, one second more is outdated.
        h.core.services.clock.advance(25 * MINUTE)  # type: ignore[attr-defined]
        result, _ = await h.call("bridge/health")
        assert result["stale"] is False
        h.core.services.clock.advance(1000)  # type: ignore[attr-defined]
        result, _ = await h.call("bridge/health")
        assert result["stale"] is True

    _live(make_core, body)


def test_health_check_answer_and_no_answer(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        _r, err = await h.call("bridge/health_check", READER)
        assert err == "forbidden"
        h.z2m.answers["health_check"] = lambda _b: ("ok", {"healthy": True}, None)
        result, err = await h.call("bridge/health_check")
        assert err is None
        assert result["reachable"] is True
        assert result["healthy"] is True
        h.z2m.answers["health_check"] = lambda _b: None
        result, err = await h.call("bridge/health_check")
        assert err is None
        assert result["reachable"] is False
        assert result["reason"] == "no_answer"
        page = await h.core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.TEST_FAILED,))
        )
        assert [e.details["test"] for e in page.events] == ["health_check"]

    _live(make_core, body)


async def _check(h: Harness) -> dict[str, Any]:
    task, err = await h.call("coordinator/check")
    assert err is None, err
    assert task["impact"] == "active"
    for _ in range(500):
        current, _ = await h.call("task/get", id=task["id"])
        if current["state"] in ("succeeded", "failed", "cancelled"):
            return dict(current)
        await asyncio.sleep(0.01)
    raise AssertionError("coordinator check did not finish")


@pytest.mark.parametrize(
    ("answer", "state", "outcome"),
    [
        (lambda _b: ("ok", {"missing_routers": []}, None), "succeeded", "healthy"),
        (
            lambda _b: (
                "ok",
                {"missing_routers": [{"ieee_address": "0x00124B0000000002", "friendly_name": "L"}]},
                None,
            ),
            "succeeded",
            "missing_routers",
        ),
        (lambda _b: ("error", {}, "failed"), "failed", "read_failed"),
        (lambda _b: ("ok", {}, None), "failed", "read_failed"),
        (lambda _b: None, "failed", "timeout"),
    ],
)
def test_coordinator_check_outcomes(
    make_core: CoreFactory, answer: Any, state: str, outcome: str
) -> None:
    async def body(h: Harness) -> None:
        h.z2m.answers["coordinator_check"] = answer
        task = await _check(h)
        assert task["state"] == state
        result, err = await h.call("coordinator/check/result", READER)
        assert err is None
        assert result["state"] == outcome
        if outcome == "missing_routers":
            assert result["missing_routers"] == [{"ieee": "0x00124b0000000002", "name": "L"}]
        if state == "failed":
            assert result["missing_routers"] is None  # never an empty success

    _live(make_core, body)


def test_a_coordinator_check_cut_off_replaces_the_last_result(make_core: CoreFactory) -> None:
    """A check that loses Zigbee2MQTT never leaves an old "healthy" standing."""

    async def body(h: Harness) -> None:
        h.z2m.answers["coordinator_check"] = lambda _b: ("ok", {"missing_routers": []}, None)
        assert (await _check(h))["state"] == "succeeded"
        service = h.core.infrastructure
        original = service._requester
        calls: list[str] = []

        def gone(instance_id: str) -> Any:
            # The start still finds Zigbee2MQTT, the task no longer does.
            calls.append(instance_id)
            if len(calls) > 1:
                raise RuntimeError("bridge closed")
            return original(instance_id)

        service._requester = gone  # type: ignore[method-assign]
        assert (await _check(h))["state"] == "failed"
        result, _ = await h.call("coordinator/check/result", READER)
        assert result["state"] == "unavailable"
        assert result["missing_routers"] is None
        page = await h.core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.TEST_FAILED,))
        )
        assert [e.details["reason"] for e in page.events] == ["unavailable"]

    _live(make_core, body)


def test_checks_are_unavailable_in_replay(tmp_path: Path) -> None:
    path, _ids = _case("nur_stille", tmp_path)

    async def run() -> None:
        session = build_replay(path)
        await session.core.start()
        for command in ("bridge/health_check", "coordinator/check"):
            response = await session.core.api.handle(
                ApiRequest("t", command, {"instance_id": REPLAY_INSTANCE_ID}), ADMIN
            )
            assert response.error is not None
            assert response.error.code.value == "unavailable"
        assert session.transport.refused_publishes == 0
        await session.core.stop()

    asyncio.run(run())


def test_command_classification(make_core: CoreFactory) -> None:
    expected = {
        "infrastructure/path": ("query", "read", "none"),
        "coordinator/info": ("query", "read", "none"),
        "bridge/health": ("query", "write", "none"),
        "coordinator/check/result": ("query", "read", "none"),
        "infrastructure/settings": ("query", "read", "none"),
        "infrastructure/settings/update": ("action", "write", "none"),
        "bridge/health_check": ("action", "write", "passive"),
        "coordinator/check": ("action", "write", "active"),
    }

    async def body(h: Harness) -> None:
        info, _ = await h.call("system/info", READER)
        commands = {c["name"]: c for c in info["commands"]}
        for name, (kind, perm, impact) in expected.items():
            c = commands[name]
            assert (c["kind"], c["permission"], c["impact"]) == (kind, perm, impact), name

    _live(make_core, body)


def test_settings_update_validates_and_resets(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        _r, err = await h.call(
            "infrastructure/settings/update", READER, settings={"hang_failed_pct": 80}
        )
        assert err == "forbidden"
        _r, err = await h.call("infrastructure/settings/update", settings={"hang_failed_pct": 500})
        assert err == "invalid_request"
        _r, err = await h.call("infrastructure/settings/update", settings={"unknown": 1})
        assert err == "invalid_request"
        result, err = await h.call(
            "infrastructure/settings/update", settings={"hang_failed_pct": 80}
        )
        assert err is None
        assert h.core.infrastructure.monitor.settings.hang_failed_pct == 80
        assert result
        await h.call("infrastructure/settings/update", settings={"hang_failed_pct": None})
        assert h.core.infrastructure.monitor.settings.hang_failed_pct == S.hang_failed_pct

    _live(make_core, body)


class _Flaky(RecordingTransport):
    def __init__(self) -> None:
        super().__init__()
        self.current = TransportState(connected=True)

    def state(self) -> TransportState:
        return self.current


def test_broker_disconnect_and_dropped_messages_become_data_gaps(make_core: CoreFactory) -> None:
    async def main() -> None:
        core = make_core()
        transport = _Flaky()
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        clock = core.services.clock
        monitor = core.infrastructure.monitor
        await monitor.evaluate(INSTANCE_ID)
        transport.current = TransportState(connected=False, since=clock.now_ms())
        clock.advance(3 * MINUTE)  # type: ignore[attr-defined]
        await monitor.evaluate(INSTANCE_ID)
        view = monitor.path_view(INSTANCE_ID)
        mqtt = next(s for s in view["segments"] if s["segment"] == "mqtt")
        assert mqtt["state"] == "disturbed"
        transport.current = TransportState(connected=True)
        clock.advance(MINUTE)  # type: ignore[attr-defined]
        await monitor.evaluate(INSTANCE_ID)
        transport.current = TransportState(connected=True, dropped=7)
        clock.advance(MINUTE)  # type: ignore[attr-defined]
        await monitor.evaluate(INSTANCE_ID)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.DATA_GAP,))
        )
        sources = sorted(str(e.details["source"]) for e in page.events)
        assert sources == ["mqtt_disconnected", "transport_queue"]
        dropped = next(e for e in page.events if e.details["source"] == "transport_queue")
        assert dropped.details["dropped_messages"] == 7
        assert transport.published == []
        await core.stop()

    asyncio.run(main())


def test_messages_dropped_before_the_first_evaluation_count_too(make_core: CoreFactory) -> None:
    """The transport counter starts at 0, so early drops are a gap as well."""

    async def main() -> None:
        core = make_core()
        transport = _Flaky()
        transport.current = TransportState(connected=True, dropped=3)
        core.attach_transport(INSTANCE_ID, transport)
        await core.start()
        await core.infrastructure.monitor.evaluate(INSTANCE_ID)
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.DATA_GAP,))
        )
        gaps = [e for e in page.events if e.details["source"] == "transport_queue"]
        assert [e.details["dropped_messages"] for e in gaps] == [3]
        await core.stop()

    asyncio.run(main())


def test_azd_stop_becomes_a_data_gap(make_core: CoreFactory, tmp_path: Path) -> None:
    async def main() -> None:
        core = make_core()
        core.services.storage.path = tmp_path / "azd.sqlite"  # type: ignore[attr-defined]
        alive = core.services.clock.now_ms() - 10 * MINUTE
        (tmp_path / STATE_FILE).write_text(json.dumps({"version": 1, "alive_at": alive}))
        await core.start()
        page = await core.services.storage.list_events(
            EventQuery(instance_id=INSTANCE_ID, types=(EventType.DATA_GAP,))
        )
        assert [e.details["source"] for e in page.events] == ["azd_stopped"]
        assert page.events[0].details["from"] == alive
        await core.stop()
        assert json.loads((tmp_path / STATE_FILE).read_text())["alive_at"] >= alive

    asyncio.run(main())


def test_stabilized_exactly_after_the_stabilization_time(make_core: CoreFactory) -> None:
    """For ``stabilization_min``: 1 s before it no event, at it exactly one."""

    async def main() -> None:
        core = make_core()
        core.attach_transport(INSTANCE_ID, RecordingTransport())
        await core.start()
        clock = core.services.clock
        monitor = core.infrastructure.monitor
        st = monitor.state(INSTANCE_ID)
        st.group_id, st.group_last = "group-1", clock.now_ms()

        async def stabilized() -> int:
            await monitor.evaluate(INSTANCE_ID)
            page = await core.services.storage.list_events(
                EventQuery(instance_id=INSTANCE_ID, types=(EventType.STABILIZED,))
            )
            return len(page.events)

        clock.advance(S.stabilization_min * MINUTE - 1000)  # type: ignore[attr-defined]
        assert await stabilized() == 0
        clock.advance(1000)  # type: ignore[attr-defined]
        assert await stabilized() == 1
        await core.stop()

    asyncio.run(main())


def test_collector_data_states(make_core: CoreFactory) -> None:
    async def main() -> None:
        core = make_core()
        core.attach_transport(INSTANCE_ID, RecordingTransport())
        await core.start()
        monitor = core.infrastructure.monitor
        assert monitor.collector_data(INSTANCE_ID)["state"] == "unknown"
        monitor.state(INSTANCE_ID).collector_installed_at = core.services.clock.now_ms()
        assert monitor.collector_data(INSTANCE_ID)["state"] == "setting_up"
        # one second before the end of the setup time it is still setting up.
        core.services.clock.advance((S.collector_setup_s - 1) * 1000)  # type: ignore[attr-defined]
        assert monitor.collector_data(INSTANCE_ID)["state"] == "setting_up"
        core.services.clock.advance(1000)  # type: ignore[attr-defined]
        data = monitor.collector_data(INSTANCE_ID)
        assert data["state"] == "installed_no_data"
        assert data["cause"] == "no_batch_since_install"
        status = core.status()
        assert "self_diagnosis" in status
        assert status["instances"][0]["self_diagnosis"]["interfaces"]["diagnostics"]["state"] == (
            "installed_no_data"
        )
        await core.stop()

    asyncio.run(main())


def test_every_field_of_the_self_diagnosis_is_reported(make_core: CoreFactory) -> None:
    """Each field is there, filled where data exists, ``None`` where it does not."""

    async def body(h: Harness) -> None:
        await h.core.infrastructure.monitor.evaluate(INSTANCE_ID)
        status, err = await h.call("system/status", READER)
        assert err is None
        instance = status["instances"][0]["self_diagnosis"]
        assert set(instance) == {
            "broker", "z2m", "coordinator", "interfaces", "messages_per_min",
            "last_telemetry_at", "processing_ms", "gaps", "incidents", "flags", "errors",
            "warnings", "versions",
        }  # fmt: skip
        assert set(instance["broker"]) == {
            "connected", "since", "problem", "dropped", "queued", "queue_limit",
        }  # fmt: skip
        # The simulated transport has no own queue: unknown, not 0.
        assert instance["broker"]["queued"] is None
        assert instance["broker"]["connected"] is True
        assert instance["broker"]["dropped"] == 0
        assert instance["z2m"]["state"] == "online"
        assert set(instance["interfaces"]) == {"diagnostics", "management"}
        assert set(instance["messages_per_min"]) == {
            "mqtt", "collector_observations", "window_min", "covered_min", "state",
        }  # fmt: skip
        assert set(instance["processing_ms"]) == {"n", "p50", "p95", "window_min"}
        # Without a collector batch there is no processing time: missing, not 0.
        assert instance["processing_ms"]["p95"] is None
        assert instance["last_telemetry_at"] is None
        assert set(instance["gaps"]) == {
            "batches_lost", "collector_dropped_events", "transport_dropped", "last_gap_at",
        }  # fmt: skip
        assert set(instance["errors"]) == {
            "ingest_internal", "infrastructure_failures", "diagnosis_failures",
        }  # fmt: skip
        assert set(instance["versions"]) == {
            "collector", "z2m", "herdsman", "coordinator_firmware", "coordinator",
        }  # fmt: skip
        assert instance["versions"]["z2m"] == BRIDGE_INFO["version"]
        # Everything known about the coordinator for the settings tab "Info".
        assert {"type", "ieee", "firmware_revision", "adapter", "connection", "zerostack"} <= set(
            instance["versions"]["coordinator"]
        )
        assert status["platform"]["python"]
        assert status["platform"]["sqlite"]
        core = status["self_diagnosis"]
        assert {"medium", "writes", "hint", "disk_life", "evaluations", "failures"} <= set(core)
        assert core["evaluations"] >= 1
        assert core["failures"] == 0

    _live(make_core, body)


def test_status_has_no_sensor_values(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        await h.z2m.send("Bad Sensor", {"temperature": 21.437, "humidity": 55.5})
        status, err = await h.call("system/status", READER)
        assert err is None
        text = json.dumps(status)
        assert "21.437" not in text
        assert "55.5" not in text

    _live(make_core, body)


def test_monitor_hands_the_last_end_to_end_test_to_the_hang_rule(
    make_core: CoreFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen: list[Any] = []
    original = rules.coordinator_hang

    def spy(*args: Any) -> dict[str, Any]:
        seen.append(args[3] if len(args) > 3 else None)
        return original(*args)

    monkeypatch.setattr(rules, "coordinator_hang", spy)

    async def body(h: Harness) -> None:
        await h.core.infrastructure.monitor.evaluate(INSTANCE_ID)
        assert seen[-1] is None
        h.core.active_tests.last_e2e[INSTANCE_ID] = {
            "at": 5,
            "ok": False,
            "code": "timeout",
            "task_id": "t-1",
        }
        await h.core.infrastructure.monitor.evaluate(INSTANCE_ID)
        # Only the small read interface: time and outcome, not the task.
        assert seen[-1] == {"at": 5, "ok": False, "code": "timeout"}

    _live(make_core, body)


def test_messages_per_minute_need_five_full_minutes(make_core: CoreFactory) -> None:
    """Right after the start the rate is "too little data", not 0."""

    async def body(h: Harness) -> None:
        clock = h.core.services.clock
        monitor = h.core.infrastructure.monitor
        since = monitor.state(INSTANCE_ID).observed_since
        assert since is not None

        def rates() -> dict[str, Any]:
            found: dict[str, Any] = monitor.instance_status(INSTANCE_ID)["messages_per_min"]
            return found

        assert rates()["state"] == "too_little_data"
        assert rates()["mqtt"] is None
        # Up to the end of the 5th full minute after the start: still too little.
        first_full = (rules.minute_of(since) + 1) * MINUTE
        clock.advance(first_full + 5 * MINUTE - 1 - clock.now_ms())  # type: ignore[attr-defined]
        assert rates()["covered_min"] == 4
        assert rates()["state"] == "too_little_data"
        clock.advance(1)  # type: ignore[attr-defined]
        assert rates()["state"] == "ok"
        assert rates()["covered_min"] == 5
        assert isinstance(rates()["mqtt"], float)

    _live(make_core, body)
