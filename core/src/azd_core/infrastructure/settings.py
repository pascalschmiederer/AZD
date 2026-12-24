"""Settings of the infrastructure rules (docs/DATENMODELL.md, "Infrastruktur").

Stored as ``infrastructure`` inside the ``diagnostics`` section of the core
configuration, next to the profiles and the engine settings, so they are kept in the
same place. Only values that differ from the default are
stored. Every value names its origin: ``former`` (former project), ``decision`` (user
decision, see output/ABNAHMEKRITERIEN_T007_T014.md) or ``new`` (own assumption).

This module imports nothing from the rest of the package, so the profile validation can
use it without an import cycle.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from ..setting_fields import IntField, describe_fields, validate_fields

#: Key of the infrastructure settings inside the ``diagnostics`` section.
INFRA_KEY = "infrastructure"

_FORMER = "former project const.py"
#: How long the monitor keeps the path samples (min); the flag window cannot be longer.
SAMPLE_MAX_AGE_MIN = 60


FIELDS: dict[str, IntField] = {
    f.key: f
    for f in (
        # -- coordinator hangs although reachable --------------------------
        IntField(
            "hang_window_min",
            5,
            1,
            60,
            "min",
            "decision",
            "window of the failed sends and the frame rate",
        ),
        IntField(
            "hang_min_sends",
            20,
            1,
            100_000,
            "count",
            "decision",
            "sends in the window needed before the share counts",
        ),
        IntField(
            "hang_failed_pct",
            90,
            1,
            100,
            "%",
            "decision",
            "share of failed sends (0xE1, 0xE9, SRSP timeout, no answer)",
        ),
        IntField(
            "hang_srsp_timeouts",
            5,
            1,
            100_000,
            "count",
            "new",
            "SRSP timeouts in the window that count as 'piling up' (assumption)",
        ),
        IntField(
            "hang_frame_rate_pct",
            10,
            1,
            100,
            "%",
            "decision",
            "frame rate below this share of the mean of the hour before",
        ),
        IntField(
            "hang_baseline_min",
            60,
            10,
            240,
            "min",
            "decision",
            "length of the comparison period before the window",
        ),
        IntField(
            "hang_baseline_min_frames",
            30,
            1,
            100_000,
            "count",
            "new",
            "frames in the comparison period needed for a frame rate (assumption)",
        ),
        # -- mass outage ---------------------------------------------------
        IntField(
            "mass_outage_pct",
            30,
            1,
            100,
            "%",
            "decision",
            "share of the devices that go offline together",
        ),
        IntField(
            "mass_outage_min_devices",
            5,
            2,
            100_000,
            "count",
            "decision",
            "and at least this many devices",
        ),
        IntField(
            "mass_outage_window_s",
            720,
            10,
            3600,
            "s",
            "decision",
            "load measurement: within this time; at least the active "
            "availability timeout of Zigbee2MQTT plus jitter (bridge/info)",
        ),
        # -- host and transport -------------------------------------------
        IntField(
            "host_window_min",
            5,
            1,
            60,
            "min",
            "new",
            "window of the parameter rejections and APS duplicates (assumption)",
        ),
        IntField(
            "host_rejections_min",
            10,
            1,
            100_000,
            "count",
            "new",
            "INVALID_PARAMETER (Z-Stack 0x02) in the window (assumption)",
        ),
        IntField(
            "host_duplicates_min",
            10,
            1,
            100_000,
            "count",
            "new",
            "APS_DUPLICATE_ENTRY (Z-Stack 0xB8) in the window (assumption)",
        ),
        # -- network-wide flags -------------------------------------------
        IntField(
            "flags_window_min",
            15,
            1,
            SAMPLE_MAX_AGE_MIN,
            "min",
            "new",
            "sliding window of the network-wide flags (assumption)",
        ),
        IntField(
            "bridge_late_p95_ms",
            50,
            1,
            60_000,
            "ms",
            "former",
            f"{_FORMER} (LATENCY_BRIDGE_LATE_P95_MS): p95 of the Z2M processing time",
        ),
        IntField(
            "bridge_late_min_samples",
            20,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_BRIDGE_LATE_MIN_SAMPLES)",
        ),
        IntField(
            "bridge_busy_p99_ms",
            100,
            1,
            60_000,
            "ms",
            "former",
            f"{_FORMER} (LATENCY_BRIDGE_BUSY_P99_MS): p99 of the loop delay estimate",
        ),
        IntField(
            "mqtt_slow_p95_ms",
            100,
            1,
            60_000,
            "ms",
            "former",
            f"{_FORMER} (LATENCY_MQTT_SLOW_P95_MS): p95 of the MQTT transit estimate",
        ),
        IntField(
            "mqtt_slow_min_samples",
            5,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_MQTT_SLOW_MIN_SAMPLES)",
        ),
        # -- capture, stabilisation, collector setup --------------
        IntField(
            "capture_silence_s",
            180,
            30,
            3600,
            "s",
            "new",
            "no collector batch (heartbeat every 60 s) for this long while "
            "Zigbee2MQTT is online means the capture is disturbed (assumption)",
        ),
        IntField(
            "collector_setup_s",
            180,
            30,
            3600,
            "s",
            "former",
            "'installed, but no data' after this long without a batch",
        ),
        IntField(
            "stabilization_min",
            15,
            1,
            1440,
            "min",
            "decision",
            "stabilisation after this long without a new disturbance",
        ),
        IntField(
            "azd_gap_min_s",
            120,
            10,
            86_400,
            "s",
            "new",
            "data_gap 'AZD stopped' when AZD ran no longer than this before the start",
        ),
        IntField(
            "health_stale_min",
            25,
            1,
            1440,
            "min",
            "new",
            "bridge/health is stale after this long (Z2M default interval 10 min)",
        ),
        IntField(
            "health_check_timeout_s",
            10,
            1,
            120,
            "s",
            "new",
            "deadline of health_check; no answer means not reachable",
        ),
        IntField(
            "coordinator_check_timeout_s",
            120,
            10,
            600,
            "s",
            "former",
            "deadline of coordinator_check (measured 43 s)",
        ),
    )
}


@dataclass(frozen=True, slots=True)
class InfraSettings:
    """Effective infrastructure settings (defaults where nothing is stored)."""

    hang_window_min: int = 5
    hang_min_sends: int = 20
    hang_failed_pct: int = 90
    hang_srsp_timeouts: int = 5
    hang_frame_rate_pct: int = 10
    hang_baseline_min: int = 60
    hang_baseline_min_frames: int = 30
    mass_outage_pct: int = 30
    mass_outage_min_devices: int = 5
    mass_outage_window_s: int = 720
    host_window_min: int = 5
    host_rejections_min: int = 10
    host_duplicates_min: int = 10
    flags_window_min: int = 15
    bridge_late_p95_ms: int = 50
    bridge_late_min_samples: int = 20
    bridge_busy_p99_ms: int = 100
    mqtt_slow_p95_ms: int = 100
    mqtt_slow_min_samples: int = 5
    capture_silence_s: int = 180
    collector_setup_s: int = 180
    stabilization_min: int = 15
    azd_gap_min_s: int = 120
    health_stale_min: int = 25
    health_check_timeout_s: int = 10
    coordinator_check_timeout_s: int = 120


def validate_infra(
    raw: object, path: str, problems: list[str], *, stored: bool = False
) -> dict[str, Any]:
    """Validated values (only those given); problems name the field.

    ``stored``: values read from the saved configuration. A flag window saved before
    its range was limited to the kept samples (up to 240 min) is then taken as the
    longest window that still has samples; a new value is checked strictly.
    """
    if stored and isinstance(raw, Mapping):
        window = raw.get("flags_window_min")
        if (
            isinstance(window, int)
            and not isinstance(window, bool)
            and SAMPLE_MAX_AGE_MIN < window <= 240
        ):
            raw = {**raw, "flags_window_min": SAMPLE_MAX_AGE_MIN}
    return validate_fields(raw, path, problems, FIELDS)


def effective(diagnostics: Mapping[str, Any] | None) -> InfraSettings:
    """Infrastructure settings of a validated ``diagnostics`` section."""
    stored = (diagnostics or {}).get(INFRA_KEY) or {}
    return InfraSettings(**{k: v for k, v in stored.items() if k in FIELDS})


def describe(diagnostics: Mapping[str, Any] | None) -> dict[str, Any]:
    """Stored values, effective values and field descriptions for the API."""
    stored = (diagnostics or {}).get(INFRA_KEY) or {}
    return describe_fields(stored, effective(diagnostics), FIELDS)
