"""Actions for automations.

``azd.test_device``, ``azd.test_network`` (impact ``active``), ``azd.evaluate``,
``azd.export`` and ``azd.confirm_missing`` (impact ``none``). No disruptive
operation is an action (no energy scan, no Zigbee2MQTT restart). Every action runs
the core command with the caller's
permission, checked on the server like the panel's: a user needs administrator
rights for tests and exports, reading needs a logged-in user. Automations and scripts
without a user (``context.user_id`` empty) were set up by an administrator and count as
authorized (Z. 417). Tests return the task id and, with ``wait``, the finished task.
"""

from __future__ import annotations

import asyncio
import base64
import secrets
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import probatio as vol  # HA 2026.11+: API-compatible successor of voluptuous
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
    callback,
)
from homeassistant.exceptions import (
    HomeAssistantError,
    ServiceValidationError,
    Unauthorized,
    UnknownUser,
)
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr

from .azd_core.api import ApiEvent, ApiRequest
from .azd_core.automation.values import network_state_of
from .azd_core.operations.model import FINAL_STATES
from .azd_core.ports import Permission, Principal
from .const import DOMAIN, EXPORT_FOLDER
from .hub import HUB_KEY, AzdHub
from .websocket_api import user_principal
from .zha import ZHA, zigbee_address

SERVICE_TEST_DEVICE = "test_device"
SERVICE_TEST_NETWORK = "test_network"
SERVICE_EVALUATE = "evaluate"
SERVICE_EXPORT = "export"
SERVICE_CONFIRM_MISSING = "confirm_missing"
ATTR_ENTRY = "config_entry_id"
ATTR_DEVICE = "device_id"
ATTR_IEEE = "ieee"
ATTR_WAIT = "wait"
ATTR_TIMEOUT = "timeout"
ATTR_PERIOD = "period"
PERIODS = ("1h", "24h", "7d", "14d")
#: Devices listed by ``azd.evaluate`` without ``ieee`` (worst first).
MAX_EVALUATE_DEVICES = 100

_WAIT = {
    vol.Optional(ATTR_WAIT, default=True): cv.boolean,
    vol.Optional(ATTR_TIMEOUT, default=120): vol.All(vol.Coerce(int), vol.Range(min=5, max=900)),
}
_DEVICE = {
    vol.Optional(ATTR_DEVICE): cv.string,
    vol.Optional(ATTR_IEEE): cv.string,
}
TEST_DEVICE_SCHEMA = vol.Schema({vol.Optional(ATTR_ENTRY): cv.string, **_DEVICE, **_WAIT})
TEST_NETWORK_SCHEMA = vol.Schema({vol.Required(ATTR_ENTRY): cv.string, **_WAIT})
EVALUATE_SCHEMA = vol.Schema(
    {
        vol.Required(ATTR_ENTRY): cv.string,
        **_DEVICE,
        vol.Optional(ATTR_PERIOD): vol.In(PERIODS),
    }
)
CONFIRM_MISSING_SCHEMA = vol.Schema(
    {vol.Required(ATTR_ENTRY): cv.string, vol.Optional(ATTR_IEEE): cv.string}
)
EXPORT_SCHEMA = vol.Schema(
    {vol.Required(ATTR_ENTRY): cv.string, vol.Optional(ATTR_PERIOD, default="24h"): vol.In(PERIODS)}
)


def _hub(hass: HomeAssistant) -> AzdHub:
    hub = hass.data.get(HUB_KEY)
    if hub is None or not hub.entries:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")
    return hub


async def _principal(hass: HomeAssistant, call: ServiceCall) -> Principal:
    """Caller as core principal: a user by their rights, an automation as authorized."""
    user_id = call.context.user_id
    if user_id is None:
        return Principal("ha:automation", "Home Assistant automation", frozenset(Permission))
    user = await hass.auth.async_get_user(user_id)
    if user is None:
        raise UnknownUser(context=call.context)
    return user_principal(user)


def _instance(hass: HomeAssistant, hub: AzdHub, entry_id: str) -> str:
    entry = hass.config_entries.async_get_entry(entry_id)
    if (
        entry is None
        or entry.domain != DOMAIN
        or entry.state is not ConfigEntryState.LOADED
        or entry.entry_id not in hub.entries
    ):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="entry_not_loaded",
            translation_placeholders={"entry": entry_id},
        )
    instance_id: str = entry.runtime_data
    return instance_id


def _ieee(hass: HomeAssistant, data: Mapping[str, Any]) -> str | None:
    """IEEE from ``ieee`` or from the Zigbee2MQTT or ZHA device of ``device_id``."""
    if data.get(ATTR_IEEE):
        return str(data[ATTR_IEEE]).strip().lower()
    device_id = data.get(ATTR_DEVICE)
    if not device_id:
        return None
    device = dr.async_get(hass).async_get(device_id)
    for domain, identifier in device.identifiers if device else ():
        if domain == "mqtt" and identifier.startswith("zigbee2mqtt_0x"):
            return identifier.removeprefix("zigbee2mqtt_").lower()
        if domain == ZHA and (address := zigbee_address({(domain, identifier)})) is not None:
            return "0x" + address.replace(":", "")
    raise ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key="not_a_zigbee_device",
        translation_placeholders={"device": str(device_id)},
    )


def _instance_for_device(
    hass: HomeAssistant, hub: AzdHub, data: Mapping[str, Any], ieee: str
) -> str:
    """The entry from ``config_entry_id`` or the only loaded instance that knows ``ieee``."""
    if data.get(ATTR_ENTRY):
        return _instance(hass, hub, data[ATTR_ENTRY])
    found = []
    for entry_id in hub.entries:
        entry = hass.config_entries.async_get_entry(entry_id)
        if entry is not None and ieee in hub.core.inventory(entry.runtime_data).devices:
            found.append(entry.runtime_data)
    if len(found) != 1:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="device_instance_unclear",
            translation_placeholders={"ieee": ieee, "count": str(len(found))},
        )
    instance_id: str = found[0]
    return instance_id


async def _run(
    hub: AzdHub, principal: Principal, call: ServiceCall, command: str, params: Mapping[str, Any]
) -> Any:
    """Run a core command; its error codes become HA errors."""
    response = await hub.core.api.handle(ApiRequest(call.context.id, command, params), principal)
    if response.ok:
        return response.result
    assert response.error is not None
    code, message = response.error.code.value, response.error.message[:300]
    if code == "forbidden":
        raise Unauthorized(context=call.context)
    placeholders = {"command": command, "code": code, "message": message}
    if code in ("invalid_request", "not_found"):
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="command_rejected",
            translation_placeholders=placeholders,
        )
    raise HomeAssistantError(
        translation_domain=DOMAIN,
        translation_key="command_failed",
        translation_placeholders=placeholders,
    )


async def _wait_for_task(hub: AzdHub, task: Mapping[str, Any], timeout_s: int) -> dict[str, Any]:
    """The task once it ended, or its current state after ``timeout_s``."""
    task_id = task["id"]
    done = asyncio.Event()
    latest: dict[str, Any] = dict(task)

    @callback
    def on_update(event: ApiEvent) -> None:
        changed = event.data.get("task") if event.type == "task_changed" else None
        if isinstance(changed, Mapping) and changed.get("id") == task_id:
            latest.clear()
            latest.update(changed)
            if changed.get("state") in FINAL_STATES:
                done.set()

    unsubscribe = hub.core.subscribe_updates(on_update)
    try:
        current = hub.core.operations.get(task_id)
        if current is not None:
            latest = current.to_dict()
            if current.state in FINAL_STATES:
                done.set()
        try:
            await asyncio.wait_for(done.wait(), timeout_s)
        except TimeoutError:
            latest["wait_timed_out"] = True
    finally:
        unsubscribe()
    return latest


async def _start_test(
    hass: HomeAssistant, call: ServiceCall, command: str, params: dict[str, Any], hub: AzdHub
) -> ServiceResponse:
    principal = await _principal(hass, call)
    started = await _run(hub, principal, call, command, params)
    task = started.get("task") or {}
    out: dict[str, Any] = {
        "started": started.get("started"),
        "reason": started.get("reason"),
        "retry_at": started.get("retry_at"),
        "task_id": task.get("id"),
        "task": task,
    }
    if call.data[ATTR_WAIT] and task.get("id"):
        out["task"] = await _wait_for_task(hub, task, call.data[ATTR_TIMEOUT])
    return out


async def _test_device(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    hub = _hub(hass)
    ieee = _ieee(hass, call.data)
    if ieee is None:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="device_missing")
    instance_id = _instance_for_device(hass, hub, call.data, ieee)
    params = {"instance_id": instance_id, "ieee": ieee}
    return await _start_test(hass, call, "test/device/start", params, hub)


async def _test_network(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    hub = _hub(hass)
    params = {"instance_id": _instance(hass, hub, call.data[ATTR_ENTRY])}
    return await _start_test(hass, call, "test/network/start", params, hub)


async def _evaluate(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    hub = _hub(hass)
    instance_id = _instance(hass, hub, call.data[ATTR_ENTRY])
    ieee = _ieee(hass, call.data)
    params: dict[str, Any] = {"instance_id": instance_id}
    if ieee is not None:
        params["ieee"] = ieee
    if call.data.get(ATTR_PERIOD):
        params["period"] = call.data[ATTR_PERIOD]
    principal = await _principal(hass, call)
    result = await _run(hub, principal, call, "diagnostics/evaluate", params)
    incidents = [
        kind
        for kind in hub.core.infrastructure.monitor.state(instance_id).incidents
        if kind != "capture_disturbed"
    ]
    devices = result.get("devices") or []
    if ieee is None:
        devices = [
            {key: d.get(key) for key in ("ieee", "name", "category", "level", "flags")}
            for d in devices
            if d.get("category") in ("critical", "warning", "watch")
        ][:MAX_EVALUATE_DEVICES]
    return {
        "instance_id": instance_id,
        "period": result.get("period"),
        "start": result.get("start"),
        "end": result.get("end"),
        "generated_at": result.get("generated_at"),
        "complete": result.get("complete"),
        "network_state": network_state_of(result.get("counts"), incidents),
        "counts": result.get("counts"),
        "incidents": incidents,
        "devices": devices,
    }


def _write_export(folder: Path, data: str) -> tuple[Path, int]:
    folder.mkdir(parents=True, exist_ok=True)
    raw = base64.b64decode(data)
    # Random name: no date or network name in the file name (as the panel's export).
    path = folder / f"azd-export-{secrets.token_hex(4)}.json.gz"
    path.write_bytes(raw)
    return path, len(raw)


async def _export(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    hub = _hub(hass)
    instance_id = _instance(hass, hub, call.data[ATTR_ENTRY])
    principal = await _principal(hass, call)
    params = {"instance_id": instance_id, "period": call.data[ATTR_PERIOD], "format": "gzip_base64"}
    result = await _run(hub, principal, call, "export/create", params)
    folder = Path(hass.config.path(*EXPORT_FOLDER))
    path, size = await hass.async_add_executor_job(_write_export, folder, result["data"])
    return {"path": str(path), "size": size, "sha256": result["sha256"], "period": params["period"]}


async def _confirm_missing(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    hub = _hub(hass)
    params = {"instance_id": _instance(hass, hub, call.data[ATTR_ENTRY])}
    if (ieee := _ieee(hass, call.data)) is not None:
        params["ieee"] = ieee
    principal = await _principal(hass, call)
    result = await _run(hub, principal, call, "availability/confirm_missing", params)
    return {"devices": result["devices"]}


@callback
def async_register_services(hass: HomeAssistant) -> None:
    """Register the actions once per HA instance."""
    if hass.services.has_service(DOMAIN, SERVICE_EVALUATE):
        return

    async def test_device(call: ServiceCall) -> ServiceResponse:
        return await _test_device(hass, call)

    async def test_network(call: ServiceCall) -> ServiceResponse:
        return await _test_network(hass, call)

    async def evaluate(call: ServiceCall) -> ServiceResponse:
        return await _evaluate(hass, call)

    async def export(call: ServiceCall) -> ServiceResponse:
        return await _export(hass, call)

    async def confirm_missing(call: ServiceCall) -> ServiceResponse:
        return await _confirm_missing(hass, call)

    optional = SupportsResponse.OPTIONAL
    hass.services.async_register(
        DOMAIN, SERVICE_TEST_DEVICE, test_device, TEST_DEVICE_SCHEMA, optional
    )
    hass.services.async_register(
        DOMAIN, SERVICE_TEST_NETWORK, test_network, TEST_NETWORK_SCHEMA, optional
    )
    hass.services.async_register(
        DOMAIN, SERVICE_EVALUATE, evaluate, EVALUATE_SCHEMA, SupportsResponse.ONLY
    )
    hass.services.async_register(DOMAIN, SERVICE_EXPORT, export, EXPORT_SCHEMA, optional)
    hass.services.async_register(
        DOMAIN, SERVICE_CONFIRM_MISSING, confirm_missing, CONFIRM_MISSING_SCHEMA, optional
    )
