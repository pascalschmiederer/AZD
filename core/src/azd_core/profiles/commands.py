"""API commands of the diagnostic profiles (docs/API.md "Diagnosis profiles").

Reading needs ``read``, every change ``write``. Changes are validated as a whole
and saved before they take effect; a failed save keeps the previous configuration.
No command sends anything to Zigbee2MQTT (impact ``none``).
"""

from __future__ import annotations

import copy
import logging
import secrets
from collections.abc import Callable, Mapping
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiEvent,
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from ..params import ieee_param, instance_param, optional_ieee
from .classify import Assignment, classify
from .fields import (
    AUTO,
    BUILTIN_PROFILES,
    MAX_NAME,
    NONE,
    WARNINGS,
    describe_fields,
)
from .former import FormerConfigError, convert_former, merge_former
from .model import (
    DiagnosticsError,
    delete_profile,
    empty,
    instance_layers,
    resolve,
    validate,
    validate_settings,
)
from .suggest import (
    DAY_MS,
    MIN_HISTORY_DAYS,
    WINDOW_DAYS,
    has_history,
    suggest_device,
    suggest_profile,
)

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)
SECTION = "diagnostics"
#: Pushed after every change, so open views show the new effective values at once.
EVENT_CHANGED = "diagnostics_changed"


class ProfileService:
    """Reads and changes the ``diagnostics`` section of the core configuration."""

    def __init__(self, core: Core) -> None:
        self.core = core

    # -- reading ----------------------------------------------------------------------

    @property
    def diag(self) -> dict[str, Any]:
        """Current validated section."""
        return self.core.config.diagnostics or empty()

    def assignment(self, instance_id: str, ieee: str) -> tuple[str | None, str, Assignment]:
        """``(profile id or None, mode, automatic assignment)`` of a device.

        ``mode`` is ``auto``, ``manual`` or ``none``. The automatic assignment is always
        given, so the user sees what "auto" would choose.
        """
        mirror = self.core.bridge_mirror(instance_id)
        record = mirror.devices.get(ieee)
        auto = classify(record, mirror.profile_tokens_of(ieee) if record else ())
        stored = instance_layers(self.diag, instance_id)["devices"].get(ieee)
        choice = (stored or {}).get("profile", AUTO)
        if choice == AUTO:
            return auto.profile, "auto", auto
        if choice == NONE:
            return None, "none", auto
        return choice, "manual", auto

    def device_ids(self, instance_id: str) -> list[str]:
        """Inventory devices (without the coordinator), collector devices and stored ones."""
        mirror = self.core.bridge_mirror(instance_id)
        found = {ieee for ieee, d in mirror.devices.items() if d.get("type") != "Coordinator"}
        found.update(key.ieee for key in self.core.identities.devices(instance_id))
        found -= self.core.hidden_devices(instance_id)
        found.update(instance_layers(self.diag, instance_id)["devices"])
        return sorted(found)

    def device_view(self, instance_id: str, ieee: str) -> dict[str, Any]:
        """Assignment with reason, own settings and effective values with sources."""
        profile, mode, auto = self.assignment(instance_id, ieee)
        stored = instance_layers(self.diag, instance_id)["devices"].get(ieee) or {}
        own = stored.get("settings") or {}
        return {
            "ieee": ieee,
            "name": self.core.bridge_mirror(instance_id).name_of(ieee),
            "profile": {
                "id": profile,
                "mode": mode,
                "automatic": auto.to_dict(),
            },
            "settings": copy.deepcopy(own),
            "effective": resolve(self.diag, instance_id, profile_id=profile, device=own),
        }

    def profile_view(self, instance_id: str, pid: str, members: list[str]) -> dict[str, Any]:
        """One profile: own values, built-in values, effective values with sources."""
        inst = instance_layers(self.diag, instance_id)
        own = inst["profiles"].get(pid) or {}
        builtin = BUILTIN_PROFILES.get(pid)
        return {
            "id": pid,
            "builtin": builtin is not None,
            "kind": builtin.kind if builtin else "own",
            "name": own.get("name"),
            "settings": copy.deepcopy(own.get("settings") or {}),
            "standard_settings": dict(builtin.settings) if builtin else {},
            "standard_origins": dict(builtin.origins) if builtin else {},
            "effective": resolve(self.diag, instance_id, profile_id=pid),
            "devices": members,
        }

    def config_view(self, instance_id: str) -> dict[str, Any]:
        """Everything the profile editor needs for one instance."""
        inst = instance_layers(self.diag, instance_id)
        members: dict[str, list[str]] = {}
        for ieee in self.device_ids(instance_id):
            profile, _, _ = self.assignment(instance_id, ieee)
            if profile is not None:
                members.setdefault(profile, []).append(ieee)
        pids = [
            *BUILTIN_PROFILES,
            *sorted(p for p in inst["profiles"] if p not in BUILTIN_PROFILES),
        ]
        return {
            "instance_id": instance_id,
            "fields": describe_fields(),
            "warnings": list(WARNINGS),
            "global": {
                "settings": copy.deepcopy(self.diag.get("global") or {}),
                "effective": resolve(self.diag, None),
            },
            "instance": {
                "settings": copy.deepcopy(inst["settings"]),
                "effective": resolve(self.diag, instance_id),
            },
            "profiles": [self.profile_view(instance_id, p, members.get(p, [])) for p in pids],
            "devices": copy.deepcopy(inst["devices"]),
        }

    # -- changing ---------------------------------------------------------------------

    async def save(self, change: Callable[[dict[str, Any]], Any], instance_id: str | None) -> Any:
        """Apply ``change`` to the current section, validate, store; returns its result.

        ``change`` runs inside the configuration lock on the section as it is then, so
        concurrent changes cannot overwrite each other. Pushes ``diagnostics_changed``.
        """
        outcome: list[Any] = []

        def apply(old: Any) -> dict[str, Any]:
            new = copy.deepcopy(old) if isinstance(old, dict) else empty()
            outcome.append(change(new))
            try:
                return validate(new)
            except DiagnosticsError as err:
                raise ApiInputError("; ".join(err.problems)) from err

        try:
            await self.core.update_config_section(SECTION, apply)
        except ApiInputError, ApiUnavailableError, ApiNotFoundError:
            raise
        except Exception as err:
            _LOGGER.exception("saving the diagnostic configuration failed")
            raise ApiUnavailableError(
                "the configuration could not be saved; the previous one stays in force"
            ) from err
        self.core.push_update(ApiEvent(EVENT_CHANGED, {"instance_id": instance_id}))
        return outcome[0] if outcome else None

    async def change_instance(
        self, instance_id: str, change: Callable[[dict[str, Any]], Any]
    ) -> Any:
        """Apply ``change`` to the instance layers and save; returns its result."""

        def on_section(diag: dict[str, Any]) -> Any:
            inst = instance_layers(diag, instance_id)
            result = change(inst)
            # Devices on "auto" without own values need no entry.
            inst["devices"] = {
                ieee: d
                for ieee, d in inst["devices"].items()
                if d.get("profile", AUTO) != AUTO or d.get("settings")
            }
            diag.setdefault("instances", {})[instance_id] = inst
            return result

        return await self.save(on_section, instance_id)

    # -- commands ---------------------------------------------------------------------

    async def cmd_get_config(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return self.config_view(instance_param(self.core.config, params))

    async def cmd_get_effective(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ids = (
            [ieee_param(params)] if params.get("ieee") is not None else self.device_ids(instance_id)
        )
        return {
            "instance_id": instance_id,
            "devices": [self.device_view(instance_id, ieee) for ieee in ids],
        }

    async def cmd_update_global(self, params: Mapping[str, Any]) -> dict[str, Any]:
        settings = _settings(params)

        def change(diag: dict[str, Any]) -> None:
            diag["global"] = settings

        await self.save(change, None)
        return {"settings": settings, "effective": resolve(self.diag, None)}

    async def cmd_update_instance(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        settings = _settings(params)

        def change(inst: dict[str, Any]) -> None:
            inst["settings"] = settings

        await self.change_instance(instance_id, change)
        return {"settings": settings, "effective": resolve(self.diag, instance_id)}

    async def cmd_save_profile(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        settings = _settings(params) if "settings" in params else None
        name = params.get("name")
        if name is not None and (not isinstance(name, str) or len(name.strip()) > MAX_NAME):
            raise ApiInputError(f"name: text up to {MAX_NAME} characters required")
        pid = params.get("profile_id")
        if pid is not None and not isinstance(pid, str):
            raise ApiInputError("profile_id must be text")

        def change(inst: dict[str, Any]) -> str:
            nonlocal pid
            if pid is None:
                if not isinstance(name, str) or not name.strip():
                    raise ApiInputError("name: a new profile needs a name")
                pid = "p-" + secrets.token_hex(4)
            elif pid not in BUILTIN_PROFILES and pid not in inst["profiles"]:
                raise ApiNotFoundError(f"unknown profile {pid!r}")
            item = inst["profiles"].setdefault(pid, {"settings": {}})
            if settings is not None:
                item["settings"] = settings
            if isinstance(name, str):
                # An empty name returns a standard profile to its translated name.
                if name.strip():
                    item["name"] = name.strip()
                else:
                    item.pop("name", None)
            return str(pid)

        saved = await self.change_instance(instance_id, change)
        return self.profile_view(instance_id, saved, _members(self, instance_id, saved))

    async def cmd_reset_profile(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        pid = _profile_id(params, instance_layers(self.diag, instance_id))

        def change(inst: dict[str, Any]) -> None:
            if pid in BUILTIN_PROFILES:
                inst["profiles"].pop(pid, None)
            else:
                inst["profiles"][pid]["settings"] = {}

        await self.change_instance(instance_id, change)
        return self.profile_view(instance_id, pid, _members(self, instance_id, pid))

    async def cmd_delete(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        pid = _profile_id(params, instance_layers(self.diag, instance_id))
        if pid in BUILTIN_PROFILES:
            raise ApiInputError(f"profile {pid!r} is built in; reset it instead")
        moved = await self.change_instance(instance_id, lambda inst: delete_profile(inst, pid))
        return {"profile_id": pid, "devices": moved}

    async def cmd_save_device(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ieee = ieee_param(params)
        settings = _settings(params) if "settings" in params else None
        choice = params.get("profile")

        def change(inst: dict[str, Any]) -> None:
            device = inst["devices"].setdefault(ieee, {"profile": AUTO, "settings": {}})
            if choice is not None:
                if not isinstance(choice, str) or (
                    choice not in (AUTO, NONE)
                    and choice not in BUILTIN_PROFILES
                    and choice not in inst["profiles"]
                ):
                    raise ApiNotFoundError(f"unknown profile {choice!r}")
                device["profile"] = choice
            if settings is not None:
                device["settings"] = settings

        await self.change_instance(instance_id, change)
        return self.device_view(instance_id, ieee)

    async def cmd_reset_device(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ieee = ieee_param(params)

        def change(inst: dict[str, Any]) -> None:
            if ieee in inst["devices"]:
                inst["devices"][ieee]["settings"] = {}

        await self.change_instance(instance_id, change)
        return self.device_view(instance_id, ieee)

    async def cmd_suggestions(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        ieee = optional_ieee(params)
        return await _suggestions(self, instance_id, ieee)

    async def cmd_apply_suggestion(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self.core.config, params)
        has_device, has_profile = params.get("ieee") is not None, "profile_id" in params
        if has_device == has_profile:
            raise ApiInputError("give either ieee or profile_id")
        fields = params.get("fields")
        if fields is not None and (
            not isinstance(fields, list) or not all(isinstance(f, str) for f in fields)
        ):
            raise ApiInputError("fields: list of field names required")
        if has_device:
            ieee = ieee_param(params)
            found = await _suggestions(self, instance_id, ieee)
            item = found["devices"][0]
        else:
            pid = _profile_id(params, instance_layers(self.diag, instance_id))
            found = await _suggestions(self, instance_id, None)
            item = next((p for p in found["profiles"] if p["profile_id"] == pid), None)
            if item is None:
                raise ApiInputError(f"no suggestion to apply: profile {pid!r} has no devices")
        values = {
            k: v for k, v in (item.get("suggested") or {}).items() if fields is None or k in fields
        }
        if not values:
            raise ApiInputError(f"no suggestion to apply ({item['state']}: {item['reason']})")

        def change(inst: dict[str, Any]) -> None:
            if has_device:
                device = inst["devices"].setdefault(ieee, {"profile": AUTO, "settings": {}})
                device["settings"] = {**device["settings"], **values}
            else:
                entry = inst["profiles"].setdefault(pid, {"settings": {}})
                entry["settings"] = {**entry.get("settings", {}), **values}

        await self.change_instance(instance_id, change)
        if has_device:
            return {"applied": values, "device": self.device_view(instance_id, ieee)}
        return {
            "applied": values,
            "profile": self.profile_view(instance_id, pid, _members(self, instance_id, pid)),
        }

    async def cmd_import_former(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """Take over the diagnostic configuration of the former project.

        ``former``: its store file ``z2m.latency``, the ``data`` of it or the
        ``diagnostics`` object. Without ``apply: true`` only the preview is returned;
        both check the merged result as a whole.
        """
        instance_id = instance_param(self.core.config, params)
        apply = params.get("apply", False)
        if not isinstance(apply, bool):
            raise ApiInputError("apply: true or false required")
        try:
            converted = convert_former(params.get("former"))
        except FormerConfigError as err:
            raise ApiInputError(str(err)) from err

        def change(inst: dict[str, Any]) -> None:
            merge_former(inst, converted.layers)

        if apply:
            await self.change_instance(instance_id, change)
        else:
            preview = copy.deepcopy(self.diag)
            inst = instance_layers(preview, instance_id)
            change(inst)
            preview.setdefault("instances", {})[instance_id] = inst
            try:
                validate(preview)
            except DiagnosticsError as err:
                raise ApiInputError("; ".join(err.problems)) from err
        return {"instance_id": instance_id, "applied": apply, **converted.summary()}


def _settings(params: Mapping[str, Any], key: str = "settings") -> dict[str, Any]:
    if key not in params:
        raise ApiInputError(f"{key} is required")
    problems: list[str] = []
    settings = validate_settings(params.get(key), key, problems)
    if problems:
        raise ApiInputError("; ".join(problems))
    return settings


def _profile_id(params: Mapping[str, Any], inst: Mapping[str, Any]) -> str:
    pid = params.get("profile_id")
    if not isinstance(pid, str) or (pid not in BUILTIN_PROFILES and pid not in inst["profiles"]):
        raise ApiNotFoundError(f"unknown profile {pid!r}")
    return pid


def register_profile_commands(core: Core) -> ProfileService:
    """Register the ``diagnostics/*`` commands on ``core``."""
    service = ProfileService(core)
    sv = service
    core.api.register_all(
        command("diagnostics/config", "read", "Profiles, fields and layers.", sv.cmd_get_config),
        command("diagnostics/effective", "read", "Effective thresholds.", sv.cmd_get_effective),
        command("diagnostics/suggestions", "read", "Suggestions from history.", sv.cmd_suggestions),
        command("diagnostics/global/update", "write", "Global thresholds.", sv.cmd_update_global),
        command(
            "diagnostics/instance/update", "write", "Instance thresholds.", sv.cmd_update_instance
        ),
        command(
            "diagnostics/profile/save", "write", "Create or replace a profile.", sv.cmd_save_profile
        ),
        command("diagnostics/profile/reset", "write", "Reset a profile.", sv.cmd_reset_profile),
        command("diagnostics/profile/delete", "write", "Delete an own profile.", sv.cmd_delete),
        command(
            "diagnostics/device/save", "write", "Device profile, thresholds.", sv.cmd_save_device
        ),
        command(
            "diagnostics/device/reset", "write", "Reset device thresholds.", sv.cmd_reset_device
        ),
        command(
            "diagnostics/former/import",
            "write",
            "Take over the diagnostic configuration of the former project.",
            sv.cmd_import_former,
        ),
        command(
            "diagnostics/suggestion/apply", "write", "Apply a suggestion.", sv.cmd_apply_suggestion
        ),
    )
    return service


def _members(service: ProfileService, instance_id: str, pid: str) -> list[str]:
    return [
        ieee
        for ieee in service.device_ids(instance_id)
        if service.assignment(instance_id, ieee)[0] == pid
    ]


async def _summary(
    core: Core, instance_id: str, ieee: str | None, start: int, end: int
) -> dict[str, Any]:
    spec = core.api.spec("stats/summary")
    if spec is None:
        raise ApiUnavailableError("key metrics are not available")
    params: dict[str, Any] = {"instance_id": instance_id, "from": start, "to": end}
    if ieee is not None:
        params["ieee"] = ieee
    result: dict[str, Any] = await spec.handler(params)
    return {d["ieee"]: d["metrics"] for d in result["devices"]}


async def _suggestions(
    service: ProfileService, instance_id: str, ieee: str | None
) -> dict[str, Any]:
    """Suggestions per device and per profile; reads only."""
    core = service.core
    now = core.services.clock.now_ms()
    start = now - WINDOW_DAYS * DAY_MS
    recent = await _summary(core, instance_id, ieee, start, now)
    older = await _summary(core, instance_id, ieee, start, now - MIN_HISTORY_DAYS * DAY_MS)
    ids = [ieee] if ieee is not None else service.device_ids(instance_id)
    devices = []
    by_profile: dict[str, list[dict[str, Any]]] = {}
    for device in ids:
        view = service.device_view(instance_id, device)
        result = suggest_device(
            recent.get(device), view["effective"], has_history=has_history(older.get(device))
        )
        result.update(ieee=device, profile_id=view["profile"]["id"])
        devices.append(result)
        if view["profile"]["id"] is not None:
            by_profile.setdefault(view["profile"]["id"], []).append(result)
    profiles = []
    if ieee is None:
        for pid, results in sorted(by_profile.items()):
            effective = resolve(service.diag, instance_id, profile_id=pid)
            profiles.append({"profile_id": pid, **suggest_profile(results, effective)})
    return {
        "instance_id": instance_id,
        "start": start,
        "end": now,
        "devices": devices,
        "profiles": profiles,
    }


__all__ = ["ProfileService", "register_profile_commands"]
