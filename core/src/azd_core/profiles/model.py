"""Validation and inheritance of the diagnostic configuration.

The configuration is plain data stored as the section ``diagnostics`` of the core
configuration (docs/DATENMODELL.md, "Diagnoseprofile")::

    {
      "global": {<settings>},
      "instances": {
        "<instance_id>": {
          "settings": {<settings>},
          "profiles": {"<profile_id>": {"name": "...", "settings": {<settings>}}},
          "devices": {"0x...": {"profile": "auto" | "none" | "<profile_id>",
                                "settings": {<settings>}}}
        }
      }
    }

A settings layer only holds what was set on that layer: nothing inherited is stored, so
later changes of a parent still apply. Inheritance runs built-in default →
global → instance → standard profile → profile → device. Pure functions, no I/O.
"""

from __future__ import annotations

import copy
import math
import re
from collections.abc import Iterable, Mapping
from typing import Any

from ..diagnosis.settings import ENGINE_KEY, validate_engine
from ..infrastructure.settings import INFRA_KEY, validate_infra
from ..model.common import ModelError, normalize_ieee, validate_instance_id
from .fields import (
    AUTO,
    BUILTIN_PROFILES,
    EXCLUDED,
    EXCLUDED_INHERIT,
    FIELDS,
    MAX_DEVICES,
    MAX_NAME,
    MAX_PROFILES,
    NONE,
    ORDERED_PAIRS,
    PROFILE_ID_PATTERN,
    RESERVED_PROFILE_IDS,
    SETTING_KEYS,
    WARNINGS,
    WATCH_COUPLING,
    FieldKind,
)

#: Version of the ``diagnostics`` section layout.
DIAGNOSTICS_VERSION = 1

type Settings = dict[str, Any]
type Diagnostics = dict[str, Any]


class DiagnosticsError(ValueError):
    """Invalid diagnostic configuration; ``problems`` names every finding with its path."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("; ".join(problems))
        self.problems = problems


def empty() -> Diagnostics:
    """A fresh installation: no own values, standard profiles built in."""
    return {"version": DIAGNOSTICS_VERSION, "global": {}, "instances": {}}


def empty_instance() -> dict[str, Any]:
    """Layers of an instance without own values."""
    return {"settings": {}, "profiles": {}, "devices": {}}


# -- validation ---------------------------------------------------------------------------


def _number_text(kind: FieldKind, low: Any, high: Any) -> str:
    what = "whole number" if kind is FieldKind.INTEGER else "number"
    return f"{what} {low}..{high} required"


_MISSING = object()


def _setting(key: str, value: Any, where: str, problems: list[str]) -> Any:
    """Checked value of one setting, or ``_MISSING`` after adding a problem."""
    if key == EXCLUDED:
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            problems.append(f"{where}: list of warning names required")
            return _MISSING
        unknown = sorted(set(value) - set(WARNINGS))
        if unknown:
            problems.append(f"{where}: unknown warning {', '.join(unknown)}")
            return _MISSING
        return sorted(set(value), key=WARNINGS.index)
    definition = FIELDS.get(key)
    if key == EXCLUDED_INHERIT or (definition and definition.kind is FieldKind.BOOLEAN):
        if not isinstance(value, bool):
            problems.append(f"{where}: true or false required")
            return _MISSING
        return value
    assert definition is not None
    low, high = definition.minimum, definition.maximum
    text = _number_text(definition.kind, low, high)
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or low is None
        or high is None
        or not low <= value <= high
    ):
        problems.append(f"{where}: {text}")
        return _MISSING
    if definition.kind is FieldKind.INTEGER:
        if value != int(value):
            problems.append(f"{where}: whole number required, got {value}")
            return _MISSING
        return int(value)
    return value


def validate_settings(raw: object, path: str, problems: list[str]) -> Settings:
    """One settings layer; empty values (``None``, ``""``) inherit and are dropped."""
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        problems.append(f"{path}: must be an object")
        return {}
    out: Settings = {}
    for key in sorted(set(raw) - SETTING_KEYS, key=str):
        problems.append(f"{path}.{key}: unknown setting")
    for key, value in raw.items():
        if key not in SETTING_KEYS or value is None or value == "":
            continue
        checked = _setting(key, value, f"{path}.{key}", problems)
        if checked is not _MISSING:
            out[key] = checked
    # The switch only matters next to an own list: without one the layer inherits anyway.
    if EXCLUDED not in out:
        out.pop(EXCLUDED_INHERIT, None)
    elif out.get(EXCLUDED_INHERIT) is False:
        del out[EXCLUDED_INHERIT]
    return out


def _validate_profiles(raw: Mapping[Any, Any], path: str, problems: list[str]) -> dict[str, Any]:
    profiles: dict[str, Any] = {}
    if len([p for p in raw if p not in BUILTIN_PROFILES]) > MAX_PROFILES:
        problems.append(f"{path}: at most {MAX_PROFILES} own profiles")
    for pid, profile in raw.items():
        where = f"{path}.{pid}"
        if (
            not isinstance(pid, str)
            or not re.fullmatch(PROFILE_ID_PATTERN, pid)
            or pid in RESERVED_PROFILE_IDS
        ):
            problems.append(f"{where}: profile id of 1-64 letters, digits, _ or - required")
            continue
        if not isinstance(profile, Mapping):
            problems.append(f"{where}: must be an object")
            continue
        for key in sorted(set(profile) - {"name", "settings"}, key=str):
            problems.append(f"{where}.{key}: unknown key")
        name = profile.get("name")
        if isinstance(name, str):
            name = name.strip() or None
        if name is not None and (not isinstance(name, str) or len(name) > MAX_NAME):
            problems.append(f"{where}.name: text up to {MAX_NAME} characters required")
            name = None
        if name is None and pid not in BUILTIN_PROFILES:
            problems.append(f"{where}.name: a profile needs a name")
        item: dict[str, Any] = {
            "settings": validate_settings(profile.get("settings"), f"{where}.settings", problems)
        }
        if name is not None:
            item["name"] = name
        profiles[pid] = item
    return profiles


def _validate_devices(
    raw: Mapping[Any, Any], known: set[str], path: str, problems: list[str]
) -> dict[str, Any]:
    devices: dict[str, Any] = {}
    if len(raw) > MAX_DEVICES:
        problems.append(f"{path}: at most {MAX_DEVICES} devices")
    for raw_ieee, device in raw.items():
        where = f"{path}.{raw_ieee}"
        try:
            ieee = normalize_ieee(raw_ieee)
        except ModelError:
            problems.append(f"{where}: devices are addressed by IEEE address")
            continue
        if not isinstance(device, Mapping):
            problems.append(f"{where}: must be an object")
            continue
        for key in sorted(set(device) - {"profile", "settings"}, key=str):
            problems.append(f"{where}.{key}: unknown key")
        choice = device.get("profile")
        choice = AUTO if choice is None else choice
        if not isinstance(choice, str) or (
            choice not in RESERVED_PROFILE_IDS and choice not in known
        ):
            problems.append(f"{where}.profile: unknown profile {choice!r}")
            choice = AUTO
        devices[ieee] = {
            "profile": choice,
            "settings": validate_settings(device.get("settings"), f"{where}.settings", problems),
        }
    return devices


def _validate_instance(raw: object, path: str, problems: list[str]) -> dict[str, Any]:
    result = empty_instance()
    if not isinstance(raw, Mapping):
        problems.append(f"{path}: must be an object")
        return result
    for key in sorted(set(raw) - {"settings", "profiles", "devices"}, key=str):
        problems.append(f"{path}.{key}: unknown key")
    result["settings"] = validate_settings(raw.get("settings"), f"{path}.settings", problems)
    profiles = raw.get("profiles") or {}
    devices = raw.get("devices") or {}
    if not isinstance(profiles, Mapping):
        problems.append(f"{path}.profiles: must be an object")
        profiles = {}
    if not isinstance(devices, Mapping):
        problems.append(f"{path}.devices: must be an object")
        devices = {}
    result["profiles"] = _validate_profiles(profiles, f"{path}.profiles", problems)
    known = set(BUILTIN_PROFILES) | set(result["profiles"])
    result["devices"] = _validate_devices(devices, known, f"{path}.devices", problems)
    return result


def validate(raw: object) -> Diagnostics:
    """Validate a whole ``diagnostics`` section; all or nothing.

    Instances that are not configured (yet) are kept: in Home Assistant the instances
    arrive after the configuration is loaded, and a removed instance keeps its profiles
    like its history.
    """
    problems: list[str] = []
    if raw is None:
        return empty()
    if not isinstance(raw, Mapping):
        raise DiagnosticsError(["diagnostics: must be an object"])
    for key in sorted(
        set(raw) - {"version", "global", "instances", ENGINE_KEY, INFRA_KEY}, key=str
    ):
        problems.append(f"diagnostics.{key}: unknown key")
    if raw.get("version", DIAGNOSTICS_VERSION) != DIAGNOSTICS_VERSION:
        problems.append(f"diagnostics.version: expected {DIAGNOSTICS_VERSION}")
    result = empty()
    result["global"] = validate_settings(raw.get("global"), "diagnostics.global", problems)
    # Settings of the diagnosis engine; only stored when something is set.
    engine = validate_engine(raw.get(ENGINE_KEY), f"diagnostics.{ENGINE_KEY}", problems)
    if engine:
        result[ENGINE_KEY] = engine
    # Settings of the infrastructure rules; only stored when something is set.
    infra = validate_infra(raw.get(INFRA_KEY), f"diagnostics.{INFRA_KEY}", problems, stored=True)
    if infra:
        result[INFRA_KEY] = infra
    instances = raw.get("instances") or {}
    if not isinstance(instances, Mapping):
        problems.append("diagnostics.instances: must be an object")
        instances = {}
    for instance_id, item in instances.items():
        path = f"diagnostics.instances.{instance_id}"
        try:
            validate_instance_id(instance_id)
        except ModelError as err:
            problems.append(f"{path}: {err}")
            continue
        result["instances"][instance_id] = _validate_instance(item, path, problems)
    if not problems:
        problems.extend(consistency_problems(result))
    if problems:
        raise DiagnosticsError(problems)
    return result


def consistency_problems(diag: Diagnostics) -> list[str]:
    """Contradicting effective combinations (watch <= response, failed <= failing).

    Checked for the global values, every instance, every profile of an instance and
    every stored device; a device with automatic assignment is checked against every
    standard and fallback profile it could get.
    """
    problems: list[str] = []

    def check(values: Mapping[str, Any], where: str) -> None:
        for low, high in ORDERED_PAIRS:
            a, b = values[low]["value"], values[high]["value"]
            if a is not None and b is not None and a > b:
                problems.append(f"{where}: {low} ({a}) must not exceed {high} ({b})")

    check(resolve(diag, None), "diagnostics.global")
    # Instances without stored layers get the global values plus the standard profiles.
    for pid in BUILTIN_PROFILES:
        check(resolve(diag, None, profile_id=pid), f"diagnostics.global (profile {pid})")
    for instance_id, inst in diag["instances"].items():
        base = f"diagnostics.instances.{instance_id}"
        check(resolve(diag, instance_id), base)
        for pid in (*BUILTIN_PROFILES, *inst["profiles"]):
            check(resolve(diag, instance_id, profile_id=pid), f"{base}.profiles.{pid}")
        for ieee, device in inst["devices"].items():
            if not device["settings"]:
                continue
            choice = device["profile"]
            candidates: Iterable[str | None]
            if choice == AUTO:
                candidates = BUILTIN_PROFILES
            elif choice == NONE:
                candidates = (None,)
            else:
                candidates = (choice,)
            for candidate in candidates:
                values = resolve(diag, instance_id, profile_id=candidate, device=device["settings"])
                suffix = f" (profile {candidate})" if choice == AUTO else ""
                where = f"{base}.devices.{ieee}{suffix}"
                check(values, where)
    return problems


# -- inheritance --------------------------------------------------------------------------


def _layers(
    diag: Mapping[str, Any],
    instance_id: str | None,
    profile_id: str | None,
    device: Mapping[str, Any] | None,
) -> list[tuple[str, Mapping[str, Any]]]:
    """``(source, settings)`` from the least to the most specific layer."""
    layers: list[tuple[str, Mapping[str, Any]]] = [("global", diag.get("global") or {})]
    inst = (diag.get("instances") or {}).get(instance_id) if instance_id else None
    if instance_id is not None:
        layers.append(("instance", (inst or {}).get("settings") or {}))
    if profile_id is not None:
        builtin = BUILTIN_PROFILES.get(profile_id)
        if builtin is not None:
            layers.append(("standard_profile", builtin.settings))
        own = ((inst or {}).get("profiles") or {}).get(profile_id)
        layers.append(("profile", (own or {}).get("settings") or {}))
    if device is not None:
        layers.append(("device", device))
    return layers


def resolve(
    diag: Mapping[str, Any],
    instance_id: str | None,
    *,
    profile_id: str | None = None,
    device: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Effective value and source of every field and of the warning exclusions.

    ``instance_id=None`` gives the global values. Each field is
    ``{"value", "source"}``; ``source`` is ``default``, ``global``, ``instance``,
    ``standard_profile``, ``profile`` or ``device``. An occasional-delay limit that is
    set nowhere follows the effective response limit and then carries
    ``coupled_to``. The exclusions carry ``value`` (list), ``source`` and ``inherited``.
    """
    layers = _layers(diag, instance_id, profile_id, device)
    out: dict[str, Any] = {}
    for key, definition in FIELDS.items():
        value, source = definition.default, "default"
        for name, layer in layers:
            if key in layer:
                value, source = layer[key], name
        out[key] = {"value": value, "source": source}
    for watch, response in WATCH_COUPLING.items():
        if out[watch]["source"] == "default" and out[response]["source"] != "default":
            out[watch] = {**out[response], "coupled_to": response}
    excluded: dict[str, Any] = {"value": [], "source": "default"}
    for name, layer in reversed(layers):
        if EXCLUDED in layer and not layer.get(EXCLUDED_INHERIT):
            excluded = {"value": list(layer[EXCLUDED]), "source": name}
            break
    # Whether the most specific layer itself inherits its list.
    own = layers[-1][1]
    excluded["inherited"] = EXCLUDED not in own or bool(own.get(EXCLUDED_INHERIT))
    out[EXCLUDED] = excluded
    return out


def flat(effective: Mapping[str, Any]) -> dict[str, Any]:
    """Only the effective values of :func:`resolve` (for evaluation)."""
    return {key: item["value"] for key, item in effective.items()}


# -- changes ------------------------------------------------------------------------------


def instance_layers(diag: Mapping[str, Any], instance_id: str) -> dict[str, Any]:
    """Stored layers of one instance (a copy; empty when nothing is stored)."""
    inst = (diag.get("instances") or {}).get(instance_id)
    return copy.deepcopy(inst) if inst is not None else empty_instance()


def delete_profile(inst: dict[str, Any], profile_id: str) -> list[str]:
    """Remove an own profile; its devices fall back to the global values.

    Returns the devices that used it. Their own overrides stay.
    """
    del inst["profiles"][profile_id]
    moved = []
    for ieee, device in inst["devices"].items():
        if device.get("profile") == profile_id:
            device["profile"] = NONE
            moved.append(ieee)
    return sorted(moved)
