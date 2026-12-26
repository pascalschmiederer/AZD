"""Validated, versioned configuration model shared by both runtimes."""

from __future__ import annotations

import copy
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from .backend import Backend
from .energy_scan.settings import EnergyScanSettingsError
from .energy_scan.settings import empty as empty_energy_scan
from .energy_scan.settings import validate as validate_energy_scan
from .model.common import ModelError, validate_instance_id
from .profiles.model import DiagnosticsError
from .profiles.model import empty as empty_diagnostics
from .profiles.model import validate as validate_diagnostics

#: Version of the configuration format. Bump on incompatible changes and add a migration.
CONFIG_SCHEMA_VERSION = 1

_MAX_NAME = 100


class ConfigError(ValueError):
    """Invalid configuration; ``problems`` lists every finding with its path."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("; ".join(problems))
        self.problems = problems


@dataclass(frozen=True, slots=True)
class NormalizerSettings:
    """Tunable limits of event ingestion; defaults are documented in docs/SAMMLER_VERTRAG.md."""

    max_future_skew_ms: int = 5 * 60_000
    max_event_age_ms: int = 24 * 3_600_000
    assumed_initial_radius: int = 30
    dedup_window: int = 4096


@dataclass(frozen=True, slots=True)
class StorageSettings:
    """Retention, size limit and write batching of the history database (docs/DATENMODELL.md)."""

    raw_retention_hours: int = 48
    rollup_5m_retention_days: int = 14
    rollup_1h_retention_days: int = 90
    event_retention_days: int = 90
    max_size_mb: int = 1024
    flush_interval_s: int = 120
    buffer_limit: int = 50_000


#: Named sets of storage settings. "sd_card" writes less often and keeps raw data shorter:
#: on SD cards the write interval is what saves the card (measured: 300 s instead of 60 s
#: about half the writes); a hard crash loses up to that many seconds of data.
STORAGE_PROFILES: dict[str, dict[str, int]] = {
    "standard": {
        "raw_retention_hours": StorageSettings().raw_retention_hours,
        "flush_interval_s": StorageSettings().flush_interval_s,
    },
    "sd_card": {"raw_retention_hours": 24, "flush_interval_s": 300},
}


def storage_profile(settings: StorageSettings) -> str:
    """Name of the profile the settings match, else ``custom``."""
    for name, values in STORAGE_PROFILES.items():
        if all(getattr(settings, key) == value for key, value in values.items()):
            return name
    return "custom"


#: Allowed ranges of :class:`StorageSettings`, inclusive.
STORAGE_LIMITS: dict[str, tuple[int, int]] = {
    "raw_retention_hours": (1, 720),
    "rollup_5m_retention_days": (1, 365),
    "rollup_1h_retention_days": (1, 3650),
    "event_retention_days": (1, 3650),
    "max_size_mb": (16, 1_048_576),
    "flush_interval_s": (1, 300),
    "buffer_limit": (1_000, 1_000_000),
}


@dataclass(frozen=True, slots=True)
class MetricsSettings:
    """Minimum amounts of the key metrics (docs/DATENMODELL.md, "Kennzahlen")."""

    #: Values needed before a percentile or a rate is shown (former project: 5).
    min_samples: int = 5
    #: Report numbering is trusted from this many counted frames on (default 50) ...
    reports_min_counted: int = 50
    #: ... of which at least this share in percent followed on (default 90).
    reports_min_ok_pct: int = 90
    #: History needed before "stable since" is given (default 1 h).
    stable_min_history_min: int = 60


#: Allowed ranges of :class:`MetricsSettings`, inclusive.
METRICS_LIMITS: dict[str, tuple[int, int]] = {
    "min_samples": (1, 1000),
    "reports_min_counted": (1, 100_000),
    "reports_min_ok_pct": (1, 100),
    "stable_min_history_min": (1, 10_080),
}


@dataclass(frozen=True, slots=True)
class OperationsSettings:
    """Limits of the active operations (docs/API.md, "Tasks and history")."""

    #: Tasks waiting or running at the same time (all instances).
    max_active_tasks: int = 20
    #: Battery devices waiting to wake up at the same time (default 5).
    max_wake_waiting: int = 5
    #: Lock after "Vom Gerät abrufen" of the same device ends (0 = none; no lock was decided).
    device_read_min_interval_s: int = 0
    #: Finished tasks kept in the history ("Verlauf").
    history_limit: int = 1000
    #: Lock after a map scan of an instance ends (default 10 min).
    map_scan_min_interval_s: int = 600
    #: "Vom Gerät abrufen" running or waiting at the same time.
    max_active_reads: int = 10
    #: Read queries per device in a device or network test (default 3).
    device_test_queries: int = 3
    #: Time limit for the answer of one test query (s).
    test_answer_timeout_s: int = 10
    #: Lock after a network test of an instance ends (default 5 min); persistent.
    network_test_min_interval_s: int = 300
    #: Longest duration of a wake-up test (default 10 min).
    wake_test_max_s: int = 600
    #: Measurements of a wake-up test (default up to 3).
    wake_test_samples: int = 3
    #: Unanswered queries after which a wake-up test ends with ``no_answer`` (old: 3).
    wake_test_max_no_answer: int = 3
    #: "Vermutlich offline" only if the device was not heard for this long.
    offline_quiet_s: int = 600
    #: Background checks: global switch (0 off, 1 on; default off) and interval.
    background_checks: int = 0
    #: Each device at most this often; hours, not minutes (real test 2026-12-23).
    background_interval_s: int = 3600
    #: Install the shipped collector by itself when another version runs (0 off, 1 on).
    collector_auto_update: int = 0


#: Allowed ranges of :class:`OperationsSettings`, inclusive.
OPERATIONS_LIMITS: dict[str, tuple[int, int]] = {
    "max_active_tasks": (1, 200),
    "max_wake_waiting": (1, 20),
    "device_read_min_interval_s": (0, 3600),
    "history_limit": (100, 10_000),
    "map_scan_min_interval_s": (0, 86_400),
    "max_active_reads": (1, 100),
    "device_test_queries": (1, 10),
    "test_answer_timeout_s": (2, 60),
    "network_test_min_interval_s": (0, 86_400),
    "wake_test_max_s": (60, 1800),
    "wake_test_samples": (1, 10),
    "wake_test_max_no_answer": (1, 10),
    "offline_quiet_s": (60, 86_400),
    "background_checks": (0, 1),
    "background_interval_s": (60, 86_400),
    "collector_auto_update": (0, 1),
}


@dataclass(frozen=True, slots=True)
class InstanceConfig:
    """One instance of a backend, i.e. one Zigbee network."""

    id: str
    name: str
    base_topic: str
    backend: Backend = Backend.ZIGBEE2MQTT

    def to_dict(self) -> dict[str, Any]:
        """Plain data; ``backend`` only if it is not the default, so that stored settings
        stay as they were and older versions read them."""
        data: dict[str, Any] = {"id": self.id, "name": self.name, "base_topic": self.base_topic}
        if self.backend is not Backend.ZIGBEE2MQTT:
            data["backend"] = self.backend.value
        return data


@dataclass(frozen=True, slots=True)
class CoreConfig:
    """Complete core configuration."""

    instances: tuple[InstanceConfig, ...] = ()
    normalizer: NormalizerSettings = NormalizerSettings()
    storage: StorageSettings = StorageSettings()
    metrics: MetricsSettings = MetricsSettings()
    #: Limits of tasks and operations.
    operations: OperationsSettings = OperationsSettings()
    #: Diagnostic profiles and thresholds per instance (docs/DATENMODELL.md).
    diagnostics: dict[str, Any] = field(default_factory=empty_diagnostics)
    #: Energy scan: limits, scan options and management access per instance.
    energy_scan: dict[str, Any] = field(default_factory=empty_energy_scan)

    def instance(self, instance_id: str) -> InstanceConfig | None:
        """Return the instance with ``instance_id``."""
        return next((i for i in self.instances if i.id == instance_id), None)

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data."""
        n = self.normalizer
        return {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [i.to_dict() for i in self.instances],
            "normalizer": {
                "max_future_skew_ms": n.max_future_skew_ms,
                "max_event_age_ms": n.max_event_age_ms,
                "assumed_initial_radius": n.assumed_initial_radius,
                "dedup_window": n.dedup_window,
            },
            "storage": {key: getattr(self.storage, key) for key in STORAGE_LIMITS},
            "metrics": {key: getattr(self.metrics, key) for key in METRICS_LIMITS},
            "operations": {key: getattr(self.operations, key) for key in OPERATIONS_LIMITS},
            "diagnostics": copy.deepcopy(self.diagnostics),
            "energy_scan": copy.deepcopy(self.energy_scan),
        }


def parse_config(data: object) -> CoreConfig:
    """Validate plain data and build a :class:`CoreConfig`; report all problems at once."""
    problems: list[str] = []
    if not isinstance(data, Mapping):
        raise ConfigError(["configuration must be an object"])
    if data.get("schema_version") != CONFIG_SCHEMA_VERSION:
        problems.append(f"schema_version: expected {CONFIG_SCHEMA_VERSION}")
    raw_instances = data.get("instances", [])
    instances: list[InstanceConfig] = []
    if not isinstance(raw_instances, list):
        problems.append("instances: must be a list")
        raw_instances = []
    for index, raw in enumerate(raw_instances):
        inst = _parse_instance(raw, f"instances[{index}]", problems)
        if inst is not None:
            instances.append(inst)
    _check_unique(instances, problems)
    normalizer = _parse_normalizer(data.get("normalizer", {}), problems)
    storage = _parse_storage(data.get("storage", {}), problems)
    metrics = _parse_metrics(data.get("metrics", {}), problems)
    operations = _parse_operations(data.get("operations", {}), problems)
    try:
        diagnostics = validate_diagnostics(data.get("diagnostics"))
    except DiagnosticsError as err:
        problems.extend(err.problems)
        diagnostics = empty_diagnostics()
    try:
        energy_scan = validate_energy_scan(data.get("energy_scan"))
    except EnergyScanSettingsError as err:
        problems.extend(err.problems)
        energy_scan = empty_energy_scan()
    if problems:
        raise ConfigError(problems)
    return CoreConfig(
        instances=tuple(instances),
        normalizer=normalizer,
        storage=storage,
        metrics=metrics,
        operations=operations,
        diagnostics=diagnostics,
        energy_scan=energy_scan,
    )


def _parse_instance(raw: object, path: str, problems: list[str]) -> InstanceConfig | None:
    if not isinstance(raw, Mapping):
        problems.append(f"{path}: must be an object")
        return None
    start = len(problems)
    try:
        inst_id = validate_instance_id(raw.get("id"))
    except ModelError as err:
        problems.append(f"{path}.id: {err}")
        inst_id = ""
    name = raw.get("name")
    if not isinstance(name, str) or not name.strip() or len(name) > _MAX_NAME:
        problems.append(f"{path}.name: non-empty text up to {_MAX_NAME} characters required")
    topic = raw.get("base_topic")
    if (
        not isinstance(topic, str)
        or not topic
        or topic != topic.strip("/")
        or any(c in topic for c in "+#")
    ):
        problems.append(f"{path}.base_topic: MQTT topic without wildcards or edge slashes required")
    backend = raw.get("backend", Backend.ZIGBEE2MQTT.value)
    if not isinstance(backend, str) or backend not in set(Backend):
        problems.append(f"{path}.backend: one of {', '.join(Backend)} required")
    if len(problems) != start or not isinstance(name, str) or not isinstance(topic, str):
        return None
    return InstanceConfig(inst_id, name.strip(), topic, Backend(backend))


def _parse_normalizer(raw: object, problems: list[str]) -> NormalizerSettings:
    defaults = NormalizerSettings()
    if not isinstance(raw, Mapping):
        problems.append("normalizer: must be an object")
        return defaults
    limits = {
        "max_future_skew_ms": (0, 3_600_000),
        "max_event_age_ms": (60_000, 30 * 86_400_000),
        "assumed_initial_radius": (1, 255),
        "dedup_window": (16, 1_000_000),
    }
    values: dict[str, int] = {}
    for key, (low, high) in limits.items():
        value = raw.get(key, getattr(defaults, key))
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"normalizer.{key}: integer {low}..{high} required")
        else:
            values[key] = value
    return NormalizerSettings(**values) if len(values) == len(limits) else defaults


#: Former default write intervals (5 s until December 2026, then 60 s); replaced on load.
LEGACY_FLUSH_INTERVALS_S = frozenset({5, 60})


def upgrade_stored_config(raw: Mapping[str, Any]) -> Mapping[str, Any]:
    """Stored configuration with outdated defaults replaced (on load).

    A stored write interval of exactly 5 s or 60 s was an old default (written for
    every installation); it becomes the current default. Other values were set on purpose
    and stay. Changes through the API are not touched.
    """
    storage = raw.get("storage")
    if not isinstance(storage, Mapping):
        return raw
    value = storage.get("flush_interval_s")
    if isinstance(value, bool) or value not in LEGACY_FLUSH_INTERVALS_S:
        return raw
    upgraded = {**storage, "flush_interval_s": StorageSettings().flush_interval_s}
    return {**raw, "storage": upgraded}


def _parse_storage(raw: object, problems: list[str]) -> StorageSettings:
    defaults = StorageSettings()
    if not isinstance(raw, Mapping):
        problems.append("storage: must be an object")
        return defaults
    values: dict[str, int] = {}
    for key, (low, high) in STORAGE_LIMITS.items():
        value = raw.get(key, getattr(defaults, key))
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"storage.{key}: integer {low}..{high} required")
        else:
            values[key] = value
    return StorageSettings(**values) if len(values) == len(STORAGE_LIMITS) else defaults


def _parse_metrics(raw: object, problems: list[str]) -> MetricsSettings:
    defaults = MetricsSettings()
    if not isinstance(raw, Mapping):
        problems.append("metrics: must be an object")
        return defaults
    values: dict[str, int] = {}
    for key, (low, high) in METRICS_LIMITS.items():
        value = raw.get(key, getattr(defaults, key))
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"metrics.{key}: integer {low}..{high} required")
        else:
            values[key] = value
    return MetricsSettings(**values) if len(values) == len(METRICS_LIMITS) else defaults


def _parse_operations(raw: object, problems: list[str]) -> OperationsSettings:
    defaults = OperationsSettings()
    if not isinstance(raw, Mapping):
        problems.append("operations: must be an object")
        return defaults
    unknown = sorted(set(raw) - set(OPERATIONS_LIMITS))
    if unknown:
        problems.append(f"operations: unknown settings {', '.join(unknown)}")
    values: dict[str, int] = {}
    for key, (low, high) in OPERATIONS_LIMITS.items():
        value = raw.get(key, getattr(defaults, key))
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"operations.{key}: integer {low}..{high} required")
        else:
            values[key] = value
    return OperationsSettings(**values) if len(values) == len(OPERATIONS_LIMITS) else defaults


def _check_unique(instances: list[InstanceConfig], problems: list[str]) -> None:
    ids = [i.id for i in instances]
    for dup in sorted({i for i in ids if ids.count(i) > 1}):
        problems.append(f"instances: id {dup} used more than once")
    topics = [i.base_topic for i in instances]
    for dup_topic in sorted({t for t in topics if topics.count(t) > 1}):
        problems.append(f"instances: base_topic {dup_topic!r} used twice")
