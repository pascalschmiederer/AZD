"""Present availability of every known device in five states.

* ``online``, ``offline``: as the backend (Zigbee2MQTT or ZHA) reports it. AZD sets no
  timeouts of its own and sends nothing.
* ``unknown``: the backend says nothing, or calls a device offline right after a restart.
* ``missing``: known before, gone from the inventory, not removed by the user.
* ``excluded``: the profile does not check the availability or the device is cut from
  power regularly, or it is disabled in the backend.

While the backend or the connection to it is down there is no status at all: the last
known states say nothing about the devices then.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import partial
from typing import TYPE_CHECKING, Any

from .api import ApiNotFoundError, command
from .infrastructure.rules import active_availability
from .outages import GRACE_MS
from .params import instance_param, optional_ieee

if TYPE_CHECKING:
    from .runtime import Core

ONLINE, OFFLINE, UNKNOWN = "online", "offline", "unknown"
MISSING, EXCLUDED = "missing", "excluded"
DEVICE_STATES = (ONLINE, OFFLINE, UNKNOWN, MISSING, EXCLUDED)
#: So many actively checked devices, all offline, are a failure of the whole network.
MIN_ALL_OFFLINE = 3


@dataclass(slots=True)
class DeviceStatus:
    """Devices of one network by state."""

    #: Why there is no status; ``None`` with one.
    reason: str | None = None
    #: State -> devices ``{ieee, name, since}`` by name. ``since`` is the time of the last
    #: known change, ``None`` if unknown.
    devices: dict[str, list[dict[str, Any]]] = field(
        default_factory=lambda: {state: [] for state in DEVICE_STATES}
    )
    #: Every actively checked device is offline.
    all_offline: bool = False


def device_status(core: Core, instance_id: str) -> DeviceStatus:
    """Classify every known device of an instance."""
    mirror = core.inventory(instance_id)
    if not core.outages.watching(instance_id):
        return DeviceStatus(reason="Zigbee2MQTT or ZHA is not reachable")
    if mirror.devices_at is None:
        return DeviceStatus(reason="no device list yet")
    now = core.services.clock.now_ms()
    out = DeviceStatus()
    gone = core.outages.missing(instance_id)
    present = {i: d for i, d in mirror.devices.items() if d.get("type") != "Coordinator"}
    excluded = core.diagnosis.unmonitored_devices(instance_id, {*present, *gone})
    active: list[str] = []
    for ieee, record in present.items():
        found = mirror.availability(ieee)
        if ieee in excluded or record.get("disabled"):
            state = EXCLUDED
        elif found is None or (
            found[0] == OFFLINE and not core.outages.settled(instance_id, ieee, now)
        ):
            state = UNKNOWN
        else:
            state = found[0]
        if state in (ONLINE, OFFLINE) and active_availability(record):
            active.append(state)
        since = core.outages.since(instance_id, ieee) if state in (ONLINE, OFFLINE) else None
        _add(out, state, ieee, record.get("name"), since)
    for ieee, device in gone.items():
        if ieee in excluded:
            _add(out, EXCLUDED, ieee, device.name, device.missing_since)
        else:
            # A device that is removed or paired again is gone for a moment.
            state = MISSING if now - (device.missing_since or 0) >= GRACE_MS else UNKNOWN
            _add(out, state, ieee, device.name, device.missing_since)
    for devices in out.devices.values():
        devices.sort(key=lambda d: (d["name"].casefold(), d["ieee"]))
    out.all_offline = len(active) >= MIN_ALL_OFFLINE and set(active) == {OFFLINE}
    return out


def _add(out: DeviceStatus, state: str, ieee: str, name: object, since: int | None) -> None:
    out.devices[state].append({"ieee": ieee, "name": str(name or ieee), "since": since})


async def _confirm_missing(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    instance_id, ieee = instance_param(core.config, params), optional_ieee(params)
    gone = core.outages.confirm_missing(instance_id, ieee)
    if ieee is not None and not gone:
        raise ApiNotFoundError(f"device {ieee} is not missing")
    return {
        "instance_id": instance_id,
        "devices": [{"ieee": i, "name": name} for i, name in sorted(gone.items())],
    }


def register_device_status_commands(core: Core) -> None:
    """Register ``availability/confirm_missing``."""
    core.api.register_all(
        command(
            "availability/confirm_missing",
            "write",
            "Forget devices that are gone from the inventory (all or one).",
            partial(_confirm_missing, core),
        )
    )


__all__ = [
    "DEVICE_STATES",
    "DeviceStatus",
    "device_status",
    "register_device_status_commands",
]
