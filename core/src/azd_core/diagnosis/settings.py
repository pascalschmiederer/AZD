"""Settings of the diagnosis engine (docs/DATENMODELL.md, "Diagnose-Engine").

They are stored as ``engine`` inside the ``diagnostics`` section of the core
configuration, next to the profiles, so they are kept
with the profiles. Only values that differ from the default are stored. Every
value names its origin like the profile fields: ``former`` (former project), ``decision``
(user decision, see output/ABNAHMEKRITERIEN_T007_T014.md) or ``new``.

This module imports nothing from the rest of the package, so the profile validation can
use it without an import cycle.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from ..setting_fields import SettingField, describe_fields, validate_fields

#: Key of the engine settings inside the ``diagnostics`` section.
ENGINE_KEY = "engine"
#: Periods a rating can be computed for (same as ``stats/summary``).
PERIOD_CHOICES = ("1h", "24h", "7d", "14d")
PERIOD_MS = {"1h": 3_600_000, "24h": 86_400_000, "7d": 7 * 86_400_000, "14d": 14 * 86_400_000}
#: Devices the collector saw but Zigbee2MQTT does not list: shown or left out everywhere.
OUTSIDE_CHOICES = ("show", "hide")
_CHOICES = {"period": PERIOD_CHOICES, "outside_devices": OUTSIDE_CHOICES}

_FORMER = "former project const.py"


FIELDS: dict[str, SettingField] = {
    f.key: f
    for f in (
        SettingField(
            "period",
            "24h",
            None,
            None,
            None,
            "new",
            "same default period as stats/summary, so a view shows one period",
        ),
        SettingField(
            "evaluate_every_min",
            5,
            1,
            60,
            "min",
            "new",
            "evaluation interval of the background rating; 5 min = one storage interval",
        ),
        SettingField(
            "hysteresis_evaluations",
            2,
            1,
            10,
            "count",
            "decision",
            "a rating change is reported after the new state held 2 evaluations",
        ),
        SettingField(
            "persist_min",
            30,
            5,
            1440,
            "min",
            "decision",
            "a disturbance becomes a warning after 30 min (assumption)",
        ),
        SettingField(
            "settle_min",
            15,
            0,
            240,
            "min",
            "decision",
            "settling time after a restart, 15 min (assumption)",
        ),
        SettingField(
            "route_search_ms",
            6000,
            1000,
            60_000,
            "ms",
            "decision",
            "confirm time over 6000 ms with NWK_NO_ROUTE is a route search "
            "(ZeroStack heuristic RULE_D_CONFIRM_LATENCY)",
        ),
        SettingField(
            "pairing_leave_min_s",
            12,
            1,
            600,
            "s",
            "decision",
            "a leave 12 to 20 s after the join means a failed key exchange (ZeroStack)",
        ),
        SettingField(
            "pairing_leave_max_s",
            20,
            1,
            600,
            "s",
            "decision",
            "upper end of the window, see pairing_leave_min_s",
        ),
        SettingField(
            "held_back_ms",
            100,
            1,
            60_000,
            "ms",
            "former",
            f"{_FORMER} (LATENCY_HELD_BACK_P50_MS); not per profile",
        ),
        SettingField(
            "held_back_min_reports",
            5,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_HELD_BACK_MIN_SAMPLES)",
        ),
        SettingField(
            "failing_min_attempts",
            4,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_FAILING_MIN_ATTEMPTS); an own min_samples replaces it",
        ),
        SettingField(
            "unreliable_min_attempts",
            5,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_UNRELIABLE_MIN_ATTEMPTS); an own min_samples replaces it",
        ),
        SettingField(
            "losing_min_missed",
            3,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_LOSING_MIN_MISSED)",
        ),
        SettingField(
            "route_events_min",
            12,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_ROUTE_EVENTS_MIN); an own min_samples replaces it",
        ),
        SettingField(
            "far_min_samples",
            10,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_FAR_MIN_SAMPLES); an own min_samples replaces it",
        ),
        SettingField(
            "dup_min",
            30,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (LATENCY_DUP_MIN)",
        ),
        # Routing analysis.
        SettingField(
            "dependency_min_share_pct",
            50,
            1,
            100,
            "%",
            "decision",
            "a device depends on a router from this share of its frames",
        ),
        SettingField(
            "dependency_min_messages",
            10,
            1,
            100_000,
            "count",
            "decision",
            "and from this many frames through the router",
        ),
        SettingField(
            "dependency_max_age_h",
            24,
            1,
            336,
            "h",
            "decision",
            "and when the router was last used at most this long before the end",
        ),
        SettingField(
            "bottleneck_pct",
            60,
            1,
            100,
            "%",
            "former",
            "a router carrying more than this share of the devices with path data is a bottleneck",
        ),
        SettingField(
            "flapping_changes",
            12,
            2,
            1000,
            "count",
            "decision",
            "route changes within flapping_window_min that make the hint "
            "route_flapping (11 in 10 min give none, former project)",
        ),
        SettingField(
            "flapping_window_min",
            10,
            1,
            1440,
            "min",
            "decision",
            "sliding window of flapping_changes",
        ),
        SettingField(
            "path_varies_min_frames",
            20,
            1,
            100_000,
            "count",
            "former",
            f"{_FORMER} (path_varies): frames with a last hop needed",
        ),
        SettingField(
            "path_varies_share_pct",
            70,
            1,
            100,
            "%",
            "former",
            f"{_FORMER} (path_varies): hint when no last hop reaches this share",
        ),
        SettingField(
            "short_view_changes",
            20,
            1,
            10_000,
            "count",
            "decision",
            "route changes in the last 2 h that switch the path view to 2 h",
        ),
        SettingField(
            "outside_devices",
            "show",
            None,
            None,
            None,
            "decision",
            "devices Zigbee2MQTT does not list: shown, or left out of lists and counts "
            "(recording goes on)",
        ),
    )
}


@dataclass(frozen=True, slots=True)
class EngineSettings:
    """Effective engine settings (defaults where nothing is stored)."""

    period: str = "24h"
    evaluate_every_min: int = 5
    hysteresis_evaluations: int = 2
    persist_min: int = 30
    settle_min: int = 15
    route_search_ms: int = 6000
    pairing_leave_min_s: int = 12
    pairing_leave_max_s: int = 20
    held_back_ms: int = 100
    held_back_min_reports: int = 5
    failing_min_attempts: int = 4
    unreliable_min_attempts: int = 5
    losing_min_missed: int = 3
    route_events_min: int = 12
    far_min_samples: int = 10
    dup_min: int = 30
    dependency_min_share_pct: int = 50
    dependency_min_messages: int = 10
    dependency_max_age_h: int = 24
    bottleneck_pct: int = 60
    flapping_changes: int = 12
    flapping_window_min: int = 10
    path_varies_min_frames: int = 20
    path_varies_share_pct: int = 70
    short_view_changes: int = 20
    outside_devices: str = "show"

    @property
    def period_ms(self) -> int:
        """Length of the default rating period."""
        return PERIOD_MS[self.period]


def validate_engine(raw: object, path: str, problems: list[str]) -> dict[str, Any]:
    """Validated stored engine values (only those given); problems name the field."""
    out = validate_fields(raw, path, problems, FIELDS, _CHOICES)
    if not isinstance(raw, Mapping):
        return out
    low = out.get("pairing_leave_min_s", FIELDS["pairing_leave_min_s"].default)
    high = out.get("pairing_leave_max_s", FIELDS["pairing_leave_max_s"].default)
    if isinstance(low, int) and isinstance(high, int) and low > high:
        problems.append(f"{path}: pairing_leave_min_s must not exceed pairing_leave_max_s")
    return out


def effective(diagnostics: Mapping[str, Any] | None) -> EngineSettings:
    """Engine settings of a validated ``diagnostics`` section."""
    stored = (diagnostics or {}).get(ENGINE_KEY) or {}
    return EngineSettings(**{k: v for k, v in stored.items() if k in FIELDS})


def describe(diagnostics: Mapping[str, Any] | None) -> dict[str, Any]:
    """Stored values, effective values and field descriptions for the API."""
    stored = (diagnostics or {}).get(ENGINE_KEY) or {}
    return describe_fields(stored, effective(diagnostics), FIELDS, _CHOICES)
