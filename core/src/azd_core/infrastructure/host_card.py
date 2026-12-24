"""Coordinator card from entities of the host platform.

Only Home Assistant has such entities (for example those of an SLZB board); other
runtimes (replay, tests) report the card as ``unsupported``. Nothing is hard-wired: the
user picks the coordinator's HA device, :func:`suggest_roles` proposes entities for each role from
their metadata (domain, device class, unit, key) and the user may change every one.
The board temperature is never proposed; it appears only when the user assigns it
explicitly (shown only after explicit confirmation).

Only diagnostic values of the coordinator board are read, through a positive list:
the state, the unit and, for ``update`` entities, the installed and latest version.
Switches, lights, buttons and other controls are never accepted (Z. 114). The
platform adapter reads the entities; this module checks and normalises what it got,
so that the card looks the same whatever adapter delivers it.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

#: Roles of the card, in display order.
ROLES = ("connection_mode", "uptime", "firmware", "firmware_update", "board_temperature")
#: Roles :func:`suggest_roles` may fill; the board temperature needs an explicit choice.
SUGGESTED_ROLES = ("connection_mode", "uptime", "firmware", "firmware_update")
#: Entity domains that may be assigned at all: read-only diagnostic values.
ALLOWED_DOMAINS = frozenset({"sensor", "binary_sensor", "update"})
#: Domains each role accepts.
ROLE_DOMAINS: Mapping[str, frozenset[str]] = {
    "connection_mode": frozenset({"sensor", "binary_sensor"}),
    "uptime": frozenset({"sensor"}),
    "firmware": frozenset({"sensor", "update"}),
    "firmware_update": frozenset({"update"}),
    "board_temperature": frozenset({"sensor"}),
}
#: States the platform uses for "no value".
_NO_VALUE = frozenset({"unavailable", "unknown", "none", ""})
#: Longest text taken from a state or attribute.
MAX_TEXT = 64
_DURATION_UNITS = {"s": 1, "sec": 1, "min": 60, "h": 3600, "d": 86400, "ms": 0.001}
_TEMPERATURE_UNITS = frozenset({"°C", "°F", "K"})


@dataclass(frozen=True, slots=True)
class EntityInfo:
    """Metadata of one entity of the chosen device (for the suggestion)."""

    entity_id: str
    domain: str
    device_class: str | None = None
    unit: str | None = None
    #: Translation key or the original name; only used to tell roles apart.
    key: str | None = None
    diagnostic: bool = False


@dataclass(frozen=True, slots=True)
class EntityReading:
    """State of one assigned entity as the platform adapter read it."""

    role: str
    entity_id: str
    domain: str
    name: str | None
    state: str | None
    unit: str | None = None
    device_class: str | None = None
    #: ``installed_version`` and ``latest_version`` of an ``update`` entity, else empty.
    attributes: Mapping[str, Any] = field(default_factory=dict)
    #: Time of the last change of the state (ms since the epoch).
    changed_at: int | None = None


#: Platform adapter: readings of an instance; ``None`` = nothing assigned yet.
type HostCardProvider = Callable[[str], list[EntityReading] | None]


def _key(info: EntityInfo) -> str:
    return (info.key or info.entity_id).lower()


def _matches(info: EntityInfo, role: str) -> int:
    """Score of ``info`` for ``role``; 0 = not suitable."""
    if info.domain not in ROLE_DOMAINS[role]:
        return 0
    key = _key(info)
    # The radio chip is the coordinator: its entities win over those of the board.
    bonus = (1 if info.diagnostic else 0) + (2 if "zigbee" in key else 0)
    if role == "firmware_update":
        return 2 + bonus + (1 if "firmware" in key else 0)
    if role == "uptime":
        if "uptime" in key:
            return 5 + bonus
        if info.device_class == "duration" and ("up" in key or "run" in key):
            return 3 + bonus
        return 0
    if role == "firmware":
        if info.domain == "sensor" and ("firmware" in key or "version" in key):
            return 4 + bonus
        return 0
    if role == "connection_mode":
        if "connection" in key or "mode" in key or "ethernet" in key or "link" in key:
            return 3 + bonus
        return 0
    return 0


def suggest_roles(entities: Iterable[EntityInfo]) -> dict[str, str]:
    """Entity per role from the metadata of one device (no fixed entity ids).

    Every role takes the best-scoring entity; an entity is used for one role only.
    The board temperature is never suggested.
    """
    candidates = [e for e in entities if e.domain in ALLOWED_DOMAINS]
    chosen: dict[str, str] = {}
    used: set[str] = set()
    for role in SUGGESTED_ROLES:
        best = max(
            (e for e in candidates if e.entity_id not in used),
            key=lambda e: (_matches(e, role), e.entity_id),
            default=None,
        )
        if best is not None and _matches(best, role) > 0:
            chosen[role] = best.entity_id
            used.add(best.entity_id)
    if "firmware" not in chosen and "firmware_update" in chosen:
        # An update entity also tells the installed version.
        chosen["firmware"] = chosen["firmware_update"]
    return chosen


def valid_assignment(role: str, entity_id: object) -> bool:
    """Whether ``entity_id`` may be assigned to ``role`` (domain check only)."""
    if role not in ROLE_DOMAINS or not isinstance(entity_id, str) or "." not in entity_id:
        return False
    return entity_id.split(".", 1)[0] in ROLE_DOMAINS[role]


def _text(value: object) -> str | None:
    if isinstance(value, str) and value.strip().lower() not in _NO_VALUE:
        return value.strip()[:MAX_TEXT]
    return None


def _number(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        number = float(value)  # type: ignore[arg-type]
    except TypeError, ValueError:
        return None
    return number if math.isfinite(number) else None


def _timestamp_ms(value: str) -> int | None:
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return int(parsed.timestamp() * 1000)


def _value(reading: EntityReading, now_ms: int) -> tuple[str, Any, str | None]:
    """``(kind, value, unit)`` of a reading; value ``None`` = no usable value."""
    role, state = reading.role, _text(reading.state)
    if role == "firmware_update":
        installed = _text(reading.attributes.get("installed_version"))
        latest = _text(reading.attributes.get("latest_version"))
        if state not in ("on", "off"):
            return "update", None, None
        return (
            "update",
            {"available": state == "on", "installed": installed, "latest": latest},
            None,
        )
    if role == "firmware" and reading.domain == "update":
        return "text", _text(reading.attributes.get("installed_version")), None
    if reading.domain == "binary_sensor":
        # The interface translates on/off (for example "connected"), never raw states.
        return "binary", {"on": True, "off": False}.get(state or ""), None
    if state is None:
        kinds = {"uptime": "duration", "board_temperature": "number"}
        return kinds.get(role, "text"), None, None
    if role == "uptime":
        if reading.device_class == "timestamp":
            since = _timestamp_ms(state)
            # A start up to a minute ahead is clock skew between the hosts.
            if since is None or since > now_ms + 60_000:
                return "duration", None, None
            return "duration", max(0, round((now_ms - since) / 1000)), "s"
        number = _number(state)
        factor = _DURATION_UNITS.get(reading.unit or "")
        if number is None or factor is None or number < 0:
            return "duration", None, None
        return "duration", round(number * factor), "s"
    if role == "board_temperature":
        number = _number(state)
        unit = reading.unit if reading.unit in _TEMPERATURE_UNITS else None
        if number is None or unit is None:
            return "number", None, None
        return "number", round(number, 1), unit
    return "text", state, None


def card(readings: list[EntityReading] | None, now_ms: int, *, supported: bool) -> dict[str, Any]:
    """The ``host_card`` of ``coordinator/info``.

    ``state``: ``unsupported`` (no host entities on this platform), ``not_configured``
    (nothing assigned) or ``available``. Each value carries its origin (an entity of
    the host) and the time of its last change; a missing value is ``null`` with
    ``available: false``.
    """
    if not supported:
        return {"state": "unsupported", "reason": "platform", "values": []}
    if not readings:
        return {"state": "not_configured", "reason": None, "values": []}
    by_role = {r.role: r for r in readings if r.role in ROLE_DOMAINS}
    values = []
    for role in ROLES:
        reading = by_role.get(role)
        if reading is None or not valid_assignment(role, reading.entity_id):
            continue
        kind, value, unit = _value(reading, now_ms)
        item = {
            "role": role,
            "name": _text(reading.name),
            "kind": kind,
            "value": value,
            "unit": unit,
            "available": value is not None,
            "provenance": "host_entity",
            "observed_at": reading.changed_at,
        }
        if kind == "binary":
            item["device_class"] = _text(reading.device_class)
        values.append(item)
    if not values:
        return {"state": "not_configured", "reason": None, "values": []}
    return {"state": "available", "reason": None, "values": values}


__all__ = [
    "ALLOWED_DOMAINS",
    "ROLES",
    "ROLE_DOMAINS",
    "SUGGESTED_ROLES",
    "EntityInfo",
    "EntityReading",
    "HostCardProvider",
    "card",
    "suggest_roles",
    "valid_assignment",
]
