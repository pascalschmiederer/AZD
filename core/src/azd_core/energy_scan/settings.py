"""Section ``energy_scan`` of the configuration model (docs/DATENMODELL.md).

Numbers with their ranges and, per instance, the explicitly set up management access:
how Zigbee2MQTT is stopped and started and, optionally, the coordinator address.
Nothing here has a built-in default for an add-on or host: without a setup the energy
scan is "not available".
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

#: Numbers of the section with default and inclusive range (old project).
LIMITS: dict[str, tuple[int, int, int]] = {
    # Scans kept; the oldest unnamed one goes first.
    "max_scans": (50, 5, 500),
    # Recommendation only from this many scans ...
    "recommend_min_scans": (3, 2, 50),
    # ... in at least this many windows of the day ...
    "recommend_min_windows": (2, 1, 24),
    # ... out of this many equal windows per day (4 x 6 h).
    "day_windows": (4, 1, 24),
    # Waiting for Zigbee2MQTT to stop and release the coordinator (old project: 15 s).
    "stop_timeout_s": (30, 5, 300),
    # Coordinator connection plus measuring (old project: 120 s).
    "radio_timeout_s": (120, 10, 600),
    # Start until bridge/state says online again (old project: 120 s).
    "restart_timeout_s": (120, 10, 900),
    # ZDO Mgmt_NWK_Update_req ScanDuration exponent (old project: 4).
    "duration_exp": (4, 0, 5),
    # Sweeps over all channels, averaged (old project: 3).
    "sweeps": (3, 1, 10),
}

#: Ways to stop and start Zigbee2MQTT and their parameters.
KIND_SUPERVISOR = "ha_supervisor"
KINDS = (KIND_SUPERVISOR,)
#: Keys of earlier versions that stored configurations may still hold; read and dropped
#: (``allow_api_disruptive`` belonged to the API tokens of the removed standalone server).
_LEGACY_KEYS = frozenset({"allow_api_disruptive"})

_SLUG = re.compile(r"^[a-z0-9_]{1,64}$")
_MAX_PATH = 200


class EnergyScanSettingsError(ValueError):
    """Invalid section; ``problems`` names every finding with its path."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("; ".join(problems))
        self.problems = problems


def empty() -> dict[str, Any]:
    """Defaults: no instance set up."""
    data: dict[str, Any] = {key: default for key, (default, _lo, _hi) in LIMITS.items()}
    data["instances"] = {}
    return data


def validate(raw: object) -> dict[str, Any]:
    """Checked copy of the section; missing values take the defaults."""
    if raw is None:
        return empty()
    if not isinstance(raw, Mapping):
        raise EnergyScanSettingsError(["energy_scan: must be an object"])
    problems: list[str] = []
    known = {*LIMITS, *_LEGACY_KEYS, "instances"}
    unknown = sorted(set(raw) - known)
    if unknown:
        problems.append(f"energy_scan: unknown settings {', '.join(unknown)}")
    data = empty()
    for key, (default, low, high) in LIMITS.items():
        value = raw.get(key, default)
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"energy_scan.{key}: integer {low}..{high} required")
        else:
            data[key] = value
    if 24 % data["day_windows"]:
        problems.append("energy_scan.day_windows: must divide 24 (1, 2, 3, 4, 6, 8, 12, 24)")
    if data["recommend_min_windows"] > data["day_windows"]:
        problems.append("energy_scan.recommend_min_windows: at most day_windows")
    instances = raw.get("instances", {})
    if not isinstance(instances, Mapping):
        problems.append("energy_scan.instances: must be an object")
        instances = {}
    for instance_id, setup in instances.items():
        checked = validate_setup(setup, f"energy_scan.instances.{instance_id}", problems)
        if checked is not None:
            data["instances"][str(instance_id)] = checked
    if problems:
        raise EnergyScanSettingsError(problems)
    return data


def validate_setup(raw: object, path: str, problems: list[str]) -> dict[str, Any] | None:
    """One instance: ``{"service": {...}, "coordinator": address or None}``."""
    if not isinstance(raw, Mapping):
        problems.append(f"{path}: must be an object")
        return None
    start = len(problems)
    unknown = sorted(set(raw) - {"service", "coordinator"})
    if unknown:
        problems.append(f"{path}: unknown keys {', '.join(unknown)}")
    service = raw.get("service")
    checked_service: dict[str, Any] = {}
    if not isinstance(service, Mapping):
        problems.append(f"{path}.service: must be an object")
    else:
        kind = service.get("kind")
        if kind == KIND_SUPERVISOR:
            addon = service.get("addon")
            if not isinstance(addon, str) or not _SLUG.match(addon):
                problems.append(f"{path}.service.addon: add-on slug required")
            checked_service = {"kind": kind, "addon": addon}
            extra = set(service) - {"kind", "addon"}
        else:
            problems.append(f"{path}.service.kind: one of {', '.join(KINDS)} required")
            extra = set()
        if extra:
            problems.append(f"{path}.service: unknown keys {', '.join(sorted(extra))}")
    coordinator = raw.get("coordinator")
    if coordinator is not None and (
        not isinstance(coordinator, str) or parse_coordinator(coordinator) is None
    ):
        problems.append(f"{path}.coordinator: tcp://host:port, /dev/... or null required")
    if len(problems) != start:
        return None
    return {"service": checked_service, "coordinator": coordinator}


@dataclass(frozen=True, slots=True)
class CoordinatorAddress:
    """Where the coordinator is reached: a TCP host and port or a serial device."""

    host: str | None = None
    port: int | None = None
    device: str | None = None

    def describe(self) -> str:
        return self.device if self.device else f"tcp://{self.host}:{self.port}"


def parse_coordinator(address: str) -> CoordinatorAddress | None:
    """Coordinator address from ``tcp://host:port``, ``socket://host:port`` or ``/dev/...``.

    Zigbee2MQTT writes network coordinators as ``tcp://host:port``; pyserial spells the
    same ``socket://host:port``. Serial coordinators are device paths below ``/dev/``.
    """
    text = address.strip()
    if text.startswith("/dev/") and ".." not in text and len(text) <= _MAX_PATH:
        return CoordinatorAddress(device=text)
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme in ("tcp", "socket") and parts.hostname and port is not None:
        return CoordinatorAddress(host=parts.hostname, port=port)
    return None
