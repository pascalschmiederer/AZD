"""Fields, warnings and standard profiles of the diagnostic configuration.

Every default names its origin: ``former`` values come from
the former project (``diagnostic_policy.py``), ``decision`` values from a documented
user decision, ``z2m`` values from a documented Zigbee2MQTT default and ``new`` values
are new with a reason. Nothing else is set: a field without a sourced value has the
default ``None`` and is not evaluated. docs/DATENMODELL.md, "Diagnoseprofile", lists
the same table for people.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum


class FieldKind(StrEnum):
    """Value type of a field."""

    NUMBER = "number"
    INTEGER = "integer"
    BOOLEAN = "boolean"


@dataclass(frozen=True, slots=True)
class FieldDef:
    """One threshold or switch of a diagnostic profile."""

    key: str
    kind: FieldKind
    #: Built-in default; ``None`` means "not set, not evaluated".
    default: float | int | bool | None
    minimum: float | int | None
    maximum: float | int | None
    unit: str | None
    #: Group of fields in the profile editor the field belongs to.
    group: str
    #: ``former``, ``decision``, ``z2m`` or ``new``.
    origin: str
    #: Where the default comes from, for docs/DATENMODELL.md and the API.
    origin_note: str


_N, _I, _B = FieldKind.NUMBER, FieldKind.INTEGER, FieldKind.BOOLEAN
_FORMER = "former project diagnostic_policy.py"

FIELDS: dict[str, FieldDef] = {
    f.key: f
    for f in (
        FieldDef(
            "response_ms",
            _N,
            400,
            0,
            60_000,
            "ms",
            "response_time",
            "former",
            f"{_FORMER} (LATENCY_SLOW_P50_MS)",
        ),
        FieldDef(
            "response_p95_ms",
            _N,
            1000,
            0,
            60_000,
            "ms",
            "response_time",
            "former",
            f"{_FORMER} (LATENCY_SLOW_P95_MS)",
        ),
        FieldDef(
            "watch_ms",
            _N,
            200,
            0,
            60_000,
            "ms",
            "response_time",
            "former",
            f"{_FORMER} (LATENCY_WATCH_P50_MS)",
        ),
        FieldDef(
            "watch_p95_ms",
            _N,
            500,
            0,
            60_000,
            "ms",
            "response_time",
            "former",
            f"{_FORMER} (LATENCY_WATCH_P95_MS)",
        ),
        FieldDef(
            "failed_pct",
            _N,
            10,
            0,
            100,
            "%",
            "loss",
            "former",
            f"{_FORMER} (LATENCY_UNRELIABLE_FAIL_RATIO)",
        ),
        FieldDef(
            "failing_pct",
            _N,
            50,
            0,
            100,
            "%",
            "loss",
            "former",
            f"{_FORMER} (LATENCY_FAILING_RATIO)",
        ),
        FieldDef(
            "lost_pct", _N, 2, 0, 100, "%", "loss", "former", f"{_FORMER} (LATENCY_LOSING_MIN_PCT)"
        ),
        FieldDef(
            "retry_pct",
            _N,
            20,
            0,
            100,
            "%",
            "retries",
            "former",
            f"{_FORMER} (LATENCY_UNRELIABLE_RETRY_RATIO)",
        ),
        FieldDef(
            "link_retry_pct",
            _N,
            30,
            0,
            100,
            "%",
            "retries",
            "former",
            f"{_FORMER} (LATENCY_ZS_RETRY_RATIO)",
        ),
        FieldDef(
            "min_rssi",
            _N,
            -85,
            -130,
            0,
            "dBm",
            "signal",
            "former",
            f"{_FORMER} (LATENCY_ZS_WEAK_RSSI)",
        ),
        FieldDef(
            "min_lqi",
            _I,
            50,
            0,
            255,
            "lqi",
            "signal",
            "decision",
            "fixed LQI levels, user decision 2026-12-23 (TODO.md: below 50 is weak); "
            "the former project used 55",
        ),
        FieldDef(
            "max_hops", _I, 4, 1, 32, "hops", "hops", "former", f"{_FORMER} (LATENCY_FAR_HOPS)"
        ),
        FieldDef(
            "report_interval_min",
            _I,
            None,
            1,
            43_200,
            "min",
            "report_interval",
            "new",
            "not set globally: the expected report interval depends on the device "
            "type; battery standard profiles use the Zigbee2MQTT default",
        ),
        FieldDef(
            "rejoins",
            _I,
            1,
            1,
            1_000_000,
            "count",
            "rejoins",
            "former",
            f"{_FORMER} (rejoins per sliding hour)",
        ),
        FieldDef(
            "route_changes",
            _I,
            20,
            0,
            1_000_000,
            "count/h",
            "routing",
            "former",
            f"{_FORMER} (LATENCY_ROUTE_EVENTS_PER_HOUR)",
        ),
        FieldDef(
            "availability_check",
            _B,
            True,
            None,
            None,
            None,
            "availability",
            "new",
            "the Zigbee2MQTT availability state is evaluated unless switched off "
            "(REQUIREMENTS Z. 162: monitoring can be disabled)",
        ),
        FieldDef(
            "min_availability_pct",
            _N,
            None,
            0,
            100,
            "%",
            "availability",
            "new",
            "not set: a share of intervals with a sign of life depends on the device "
            "type (docs/DATENMODELL.md, availability)",
        ),
        FieldDef(
            "regularly_unpowered",
            _B,
            False,
            None,
            None,
            None,
            "availability",
            "decision",
            "set by hand only (user decision 2026-12-26): a device behind a wall switch; "
            "times without a sign of life do not count against it",
        ),
        FieldDef(
            "min_samples",
            _I,
            5,
            1,
            1_000_000,
            "count",
            "samples",
            "former",
            f"{_FORMER} (LATENCY_MIN_SAMPLES)",
        ),
        FieldDef(
            "background",
            _B,
            True,
            None,
            None,
            None,
            "checks",
            "decision",
            "included in the background checks once the global switch is on; the switch "
            "itself is off by default (real test 2026-12-23: all mains devices)",
        ),
    )
}

#: Settings key of the warning exclusions and of its inheritance switch.
EXCLUDED = "excluded_warnings"
EXCLUDED_INHERIT = "excluded_warnings_inherit"
#: Every key a settings layer may hold.
SETTING_KEYS = frozenset(FIELDS) | {EXCLUDED, EXCLUDED_INHERIT}

#: Occasional-delay field -> response field it follows when not set itself.
WATCH_COUPLING = {"watch_ms": "response_ms", "watch_p95_ms": "response_p95_ms"}
#: Pairs that must hold ``low <= high`` in every effective combination.
ORDERED_PAIRS = (
    ("watch_ms", "response_ms"),
    ("watch_p95_ms", "response_p95_ms"),
    ("failed_pct", "failing_pct"),
)

#: Warnings that can be excluded (former project, 19 keys).
WARNINGS: tuple[str, ...] = (
    "slow",
    "watch",
    "failing",
    "unreliable",
    "losing_reports",
    "held_back",
    "slow_route",
    "route_unstable",
    "path_varies",
    "far",
    "behind_weak_relay",
    "link_retries",
    "weak_signal",
    "dup_repeats",
    "rejoins",
    "address_changes",
    "silent",
    "offline",
    "not_answering",
)


@dataclass(frozen=True, slots=True)
class BuiltinProfile:
    """A standard or fallback profile shipped with AZD."""

    id: str
    #: ``standard`` (REQUIREMENTS Z. 160) or ``fallback``.
    kind: str
    settings: dict[str, object] = field(default_factory=dict)
    #: Field -> origin of a value set here.
    origins: dict[str, str] = field(default_factory=dict)


#: Zigbee2MQTT ``availability.passive.timeout`` default (minutes) for battery devices.
Z2M_PASSIVE_TIMEOUT_MIN = 1500
_Z2M_PASSIVE = "Zigbee2MQTT default availability.passive.timeout (1500 min) for battery devices"
_THERMOSTAT = (
    "new: example thermostat limits of the former project (DIAGNOSTIC_PROFILES.md check 9); "
    "the former standard profile had no own values"
)


def _battery(id_: str, **extra: object) -> BuiltinProfile:
    settings: dict[str, object] = {"report_interval_min": Z2M_PASSIVE_TIMEOUT_MIN, **extra}
    origins = {"report_interval_min": _Z2M_PASSIVE}
    if extra:
        origins.update({key: _THERMOSTAT for key in extra})
    return BuiltinProfile(id_, "standard", settings, origins)


#: Standard profiles (REQUIREMENTS Z. 160) and fallback profiles. Profile ids avoid
#: sensor names on purpose: no API answer carries one.
BUILTIN_PROFILES: dict[str, BuiltinProfile] = {
    p.id: p
    for p in (
        BuiltinProfile("router", "standard"),
        BuiltinProfile("light", "standard"),
        # Assigned by hand only (see ``classify``): AZD cannot know about a wall switch.
        BuiltinProfile(
            "switched_light",
            "standard",
            {"regularly_unpowered": True},
            {"regularly_unpowered": "decision: lamp behind a wall switch, chosen by hand"},
        ),
        BuiltinProfile("plug", "standard"),
        _battery("motion"),
        _battery("climate_sensor"),
        _battery("door_window"),
        # Remotes only send when pressed: no expected report interval.
        BuiltinProfile("remote", "standard"),
        _battery("thermostat", response_ms=1500, response_p95_ms=25000),
        BuiltinProfile("fallback_router", "fallback"),
        BuiltinProfile("fallback_mains", "fallback"),
        BuiltinProfile(
            "fallback_battery",
            "fallback",
            {"report_interval_min": Z2M_PASSIVE_TIMEOUT_MIN},
            {"report_interval_min": _Z2M_PASSIVE},
        ),
    )
}

#: Device profile choices that are no profile id.
AUTO, NONE = "auto", "none"
RESERVED_PROFILE_IDS = frozenset({AUTO, NONE})
#: Limits per instance (former project: 100 profiles, 2000 devices).
MAX_PROFILES = 100
MAX_DEVICES = 2000
MAX_NAME = 100
PROFILE_ID_PATTERN = r"[a-zA-Z0-9_-]{1,64}"


def describe_fields() -> dict[str, dict[str, object]]:
    """Field descriptions for the API (type, default, range, unit, origin)."""
    return {
        f.key: {
            "kind": f.kind.value,
            "default": f.default,
            "min": f.minimum,
            "max": f.maximum,
            "unit": f.unit,
            "group": f.group,
            "origin": f.origin,
            "origin_note": f.origin_note,
        }
        for f in FIELDS.values()
    }
