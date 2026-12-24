"""Diagnostic configuration of the former project, converted to AZD layers.

The former project (``z2m`` integration) keeps its diagnostic preferences in the Home
Assistant store ``.storage/z2m.latency`` under ``diagnostics``::

    {"defaults": {<settings>},
     "profiles": {"<id>": {"name": "...", "settings": {<settings>}}},
     "devices": {"0x...": {"profile": "<id>" | null, "settings": {<settings>}}}}

Taken over: thresholds, profiles, device assignments and warning exclusions. The
measurement history is not taken over (other measurement basis), neither is the global
switch of background checks (AZD keeps them off unless switched on). The result is
the layers of one AZD instance (``settings``, ``profiles``, ``devices``); nothing is
saved here (pure functions).

Mapping:

- ``defaults`` become the instance values (they applied to the one network of the
  former integration, AZD keeps profiles per instance).
- The six built-in profiles of the former project map to AZD's standard profiles
  (``thermostats`` -> ``thermostat`` ...). Their own values and a changed name are
  kept on that standard profile; an untouched one leaves no entry. A device assigned to
  it is assigned to the standard profile, which may bring AZD's own values for that
  device type (e.g. the expected report interval of battery devices).
- Own profiles keep id and name; an id that AZD reserves gets the prefix ``former_``.
- A device without a profile (``null``) gets ``auto``, like every device the former
  project had no entry for; AZD's automatic assignment may then add the values of a
  standard profile (documented in docs/MIGRATION_ALTPROJEKT.md).
- If background checks were switched off globally, no ``background: true`` is taken
  over (AZD has no global switch; the value would start checks).
- A field or value AZD does not accept is left out and named in ``skipped``.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from ..model.common import ModelError, normalize_ieee
from .fields import AUTO, BUILTIN_PROFILES, MAX_NAME, PROFILE_ID_PATTERN, RESERVED_PROFILE_IDS
from .model import validate_settings

#: Built-in profiles of the former project -> AZD standard profile.
FORMER_PRESETS: dict[str, str] = {
    "routers": "router",
    "plugs": "plug",
    "lights": "light",
    "presence": "motion",
    "temperature": "climate_sensor",
    "thermostats": "thermostat",
}
#: Their names in the former project; a different name was chosen by the user.
FORMER_PRESET_NAMES: dict[str, str] = {
    "routers": "Dedicated routers",
    "plugs": "Smart plugs",
    "lights": "Lights",
    "presence": "Motion and presence sensors",
    "temperature": "Temperature sensors",
    "thermostats": "Thermostats",
}
#: Prefix of an own profile whose id AZD reserves (standard profile, ``auto``, ``none``).
RENAMED_PREFIX = "former_"
#: Store key and file of the former project (below ``.storage/``).
FORMER_STORE_KEY = "z2m.latency"
#: Largest store file read (the former store also holds hourly and daily buckets).
MAX_FORMER_BYTES = 32 * 1024 * 1024


class FormerConfigError(ValueError):
    """The given data is no diagnostic configuration of the former project."""


@dataclass(slots=True)
class FormerImport:
    """Converted layers of one instance and what was (not) taken over."""

    layers: dict[str, Any]
    #: ``{"settings": n, "profiles": n, "devices": n}``: values and entries taken over.
    taken: dict[str, int] = field(default_factory=dict)
    #: One line per left-out field, value, profile or device, with its path.
    skipped: list[str] = field(default_factory=list)
    #: Own profile ids that were renamed: former id -> AZD id.
    renamed: dict[str, str] = field(default_factory=dict)

    def summary(self) -> dict[str, Any]:
        """Plain data for the API."""
        return {
            "taken": dict(self.taken),
            "skipped": list(self.skipped),
            "renamed": dict(self.renamed),
            "profiles": sorted(self.layers["profiles"]),
        }


def former_diagnostics(data: object) -> Mapping[str, Any]:
    """The ``diagnostics`` object from a store file, its ``data`` or the object itself."""
    if isinstance(data, Mapping) and isinstance(data.get("data"), Mapping) and "key" in data:
        data = data["data"]  # whole store file: {"version", "key", "data": {...}}
    if isinstance(data, Mapping) and isinstance(data.get("diagnostics"), Mapping):
        data = data["diagnostics"]
    if not isinstance(data, Mapping) or not set(data) & {"defaults", "profiles", "devices"}:
        raise FormerConfigError("no diagnostic configuration of the former project found")
    return data


def background_switch(data: object) -> bool | None:
    """The former global switch of background checks, if the store file has one."""
    if isinstance(data, Mapping) and isinstance(data.get("data"), Mapping) and "key" in data:
        data = data["data"]
    config = data.get("config") if isinstance(data, Mapping) else None
    value = config.get("background") if isinstance(config, Mapping) else None
    return value if isinstance(value, bool) else None


def _settings(raw: object, path: str, result: FormerImport) -> dict[str, Any]:
    """Take each setting on its own: one bad value does not drop the others."""
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        result.skipped.append(f"{path}: not an object")
        return {}
    out: dict[str, Any] = {}
    for key, value in raw.items():
        problems: list[str] = []
        checked = validate_settings({key: value}, path, problems)
        if problems:
            result.skipped.extend(problems)
        out.update(checked)
    result.taken["settings"] += len(out)
    return out


def _profile_target(pid: str, result: FormerImport) -> str:
    if pid in FORMER_PRESETS:
        return FORMER_PRESETS[pid]
    if pid in BUILTIN_PROFILES or pid in RESERVED_PROFILE_IDS:
        target = (RENAMED_PREFIX + pid)[:64]
        result.renamed[pid] = target
        return target
    return pid


def _profiles(raw: Mapping[Any, Any], result: FormerImport) -> dict[str, str]:
    """Convert the profiles; returns former id -> AZD id of every usable profile."""
    targets: dict[str, str] = {}
    profiles = result.layers["profiles"]
    for pid, profile in raw.items():
        where = f"profiles.{pid}"
        if not isinstance(pid, str) or not re.fullmatch(PROFILE_ID_PATTERN, pid):
            result.skipped.append(f"{where}: invalid profile id")
            continue
        if not isinstance(profile, Mapping):
            result.skipped.append(f"{where}: not an object")
            continue
        target = _profile_target(pid, result)
        if target in targets.values():
            result.renamed.pop(pid, None)
            result.skipped.append(f"{where}: id {target!r} already used by another profile")
            continue
        targets[pid] = target
        settings = _settings(profile.get("settings"), f"{where}.settings", result)
        name = profile.get("name")
        name = name.strip()[:MAX_NAME] if isinstance(name, str) and name.strip() else None
        if pid in FORMER_PRESETS:
            if name == FORMER_PRESET_NAMES[pid]:
                name = None  # the standard name: AZD shows its own translated one
            if not settings and name is None:
                continue  # untouched built-in profile: AZD's standard profile is used
        elif name is None:
            name = pid
        entry: dict[str, Any] = {"settings": settings}
        if name is not None:
            entry["name"] = name
        profiles[target] = entry
        result.taken["profiles"] += 1
    return targets


def _devices(raw: Mapping[Any, Any], targets: Mapping[str, str], result: FormerImport) -> None:
    devices = result.layers["devices"]
    for raw_ieee, device in raw.items():
        where = f"devices.{raw_ieee}"
        try:
            ieee = normalize_ieee(raw_ieee)
        except ModelError:
            result.skipped.append(f"{where}: no IEEE address")
            continue
        if not isinstance(device, Mapping):
            result.skipped.append(f"{where}: not an object")
            continue
        profile = device.get("profile")
        choice = AUTO
        if isinstance(profile, str):
            if profile in targets:
                choice = targets[profile]
            else:
                result.skipped.append(f"{where}.profile: unknown profile {profile!r}, set to auto")
        settings = _settings(device.get("settings"), f"{where}.settings", result)
        if choice == AUTO and not settings:
            continue
        devices[ieee] = {"profile": choice, "settings": settings}
        result.taken["devices"] += 1


def convert_former(data: object) -> FormerImport:
    """Convert the former diagnostic configuration to the layers of one AZD instance.

    ``data`` is the store file ``z2m.latency``, its ``data`` or the ``diagnostics``
    object. Raises :class:`FormerConfigError` if none of them is given. The layers are
    checked per value here; the consistency of the whole is checked when saved.
    """
    diag = former_diagnostics(data)
    result = FormerImport(
        layers={"settings": {}, "profiles": {}, "devices": {}},
        taken={"settings": 0, "profiles": 0, "devices": 0},
    )
    for key in sorted(set(diag) - {"defaults", "profiles", "devices"}, key=str):
        result.skipped.append(f"{key}: unknown part")
    result.layers["settings"] = _settings(diag.get("defaults"), "defaults", result)
    profiles = diag.get("profiles") or {}
    devices = diag.get("devices") or {}
    targets: dict[str, str] = {}
    if isinstance(profiles, Mapping):
        targets = _profiles(profiles, result)
    else:
        result.skipped.append("profiles: not an object")
    if isinstance(devices, Mapping):
        _devices(devices, targets, result)
    else:
        result.skipped.append("devices: not an object")
    if background_switch(data) is False:
        _drop_background(result)
    elif background_switch(data) is not None:
        result.skipped.append(
            "config.background: global switch of background checks not taken over"
        )
    return result


def _drop_background(result: FormerImport) -> None:
    """Background checks were switched off as a whole: no layer may switch them on.

    In the former project the global switch stops every check, whatever a profile or
    device says; AZD has no such switch, so ``background: true`` would start checks.
    """
    layers = result.layers
    places = [("defaults", layers["settings"])]
    places += [(f"profiles.{p}", v["settings"]) for p, v in layers["profiles"].items()]
    places += [(f"devices.{d}", v["settings"]) for d, v in layers["devices"].items()]
    for where, settings in places:
        if settings.get("background") is True:
            del settings["background"]
            result.taken["settings"] -= 1
            result.skipped.append(
                f"{where}.background: not taken over, background checks were switched off"
            )
    result.skipped.append("config.background: background checks were switched off globally")


def merge_former(inst: dict[str, Any], layers: Mapping[str, Any]) -> None:
    """Add converted layers to the layers of an instance; imported values win.

    Values, profiles and devices that exist only in AZD stay. A device taken over gets
    the assignment and values of the former project.
    """
    inst["settings"] = {**inst.get("settings", {}), **layers["settings"]}
    profiles = inst.setdefault("profiles", {})
    for pid, profile in layers["profiles"].items():
        current = profiles.get(pid, {})
        merged = {**current, **profile}
        merged["settings"] = {**current.get("settings", {}), **profile["settings"]}
        profiles[pid] = merged
    devices = inst.setdefault("devices", {})
    for ieee, device in layers["devices"].items():
        devices[ieee] = {"profile": device["profile"], "settings": dict(device["settings"])}
