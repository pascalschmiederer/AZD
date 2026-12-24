"""Frozen copy of the collector contract parser of AZD 0.0.51 (before the optional
extensions), used as the "old core" in compatibility tests. Do not change.

Collector contract v1: parsing and validating batches sent by ``azd_collector``.

The authoritative description is ``schemas/collector_batch_v1.json`` together with
docs/SAMMLER_VERTRAG.md. A batch is rejected as a whole only if its envelope is
invalid; invalid single events are dropped and counted, unknown event types are
kept as :class:`UnknownEvent` for forward compatibility.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, TypeIs

from azd_core.model import ModelError, normalize_ieee, validate_nwk
from azd_core.model.common import validate_epoch_ms

BATCH_SCHEMA = "azd.collector.batch"
BATCH_VERSION = 1
#: MQTT topic of collector batches, relative to the Zigbee2MQTT base topic.
EVENTS_TOPIC = "bridge/azd/events"
# Upper bound for one batch; larger payloads are rejected before parsing.
MAX_BATCH_BYTES = 1_048_576


class ContractError(ValueError):
    """The batch envelope violates the collector contract."""


class RequestOutcome(StrEnum):
    """Result of a request sent by Zigbee2MQTT, as classified by the collector."""

    OK = "ok"
    TIMEOUT = "timeout"
    NO_ROUTE = "no_route"
    NO_ACK = "no_ack"
    EXPIRED = "expired"
    BUSY = "busy"
    OTHER = "other"


@dataclass(frozen=True, slots=True)
class FrameReceived:
    """A frame the coordinator received from a device."""

    t: int
    nwk: int
    ieee: str | None
    lqi: int | None
    rssi: int | None
    last_hop: int | None
    radius: int | None
    broadcast: bool


@dataclass(frozen=True, slots=True)
class RequestDone:
    """A request to a device finished (answered or failed)."""

    t: int
    ieee: str
    outcome: RequestOutcome
    rtt_ms: float | None
    queue_ms: float | None
    retries: int | None


@dataclass(frozen=True, slots=True)
class RouteRecord:
    """Route record reported by the coordinator; relays nearest the source first."""

    t: int
    nwk: int
    relays: tuple[int, ...]


@dataclass(frozen=True, slots=True)
class AddressSeen:
    """The collector learned the network address of a device."""

    t: int
    ieee: str
    nwk: int


@dataclass(frozen=True, slots=True)
class CapabilitiesReport:
    """Capabilities detected by the collector."""

    t: int
    states: Mapping[str, str]
    reasons: Mapping[str, str]


@dataclass(frozen=True, slots=True)
class UnknownEvent:
    """An event type this core version does not know; counted, not interpreted."""

    type: str


type CollectorEvent = (
    FrameReceived | RequestDone | RouteRecord | AddressSeen | CapabilitiesReport | UnknownEvent
)


@dataclass(frozen=True, slots=True)
class CollectorBatch:
    """A parsed batch with its envelope and valid events."""

    collector_id: str
    collector_version: str
    seq: int
    sent_at: int
    dropped: int
    events: tuple[CollectorEvent, ...]
    invalid_events: int


def parse_batch(payload: bytes) -> CollectorBatch:
    """Parse and validate a batch payload."""
    if len(payload) > MAX_BATCH_BYTES:
        raise ContractError(f"payload larger than {MAX_BATCH_BYTES} bytes")
    try:
        data = json.loads(payload, parse_constant=_reject_constant)
    except (UnicodeDecodeError, ValueError, RecursionError) as err:
        raise ContractError(f"payload is not valid JSON: {err}") from err
    if not isinstance(data, dict):
        raise ContractError("batch must be a JSON object")
    if data.get("schema") != BATCH_SCHEMA:
        raise ContractError(f"schema must be {BATCH_SCHEMA!r}")
    if data.get("version") != BATCH_VERSION:
        raise ContractError(f"unsupported batch version {data.get('version')!r}")
    collector = data.get("collector")
    if not isinstance(collector, dict):
        raise ContractError("collector must be an object")
    collector_id, collector_version = collector.get("id"), collector.get("version")
    if not isinstance(collector_id, str) or not collector_id:
        raise ContractError("collector.id must be non-empty text")
    if not isinstance(collector_version, str):
        raise ContractError("collector.version must be text")
    seq, dropped, events = data.get("seq"), data.get("dropped", 0), data.get("events")
    if not _is_int(seq) or seq < 0:
        raise ContractError("seq must be a non-negative integer")
    if not _is_int(dropped) or dropped < 0:
        raise ContractError("dropped must be a non-negative integer")
    try:
        sent_at = validate_epoch_ms(data.get("sent_at"))
    except ModelError as err:
        raise ContractError(f"sent_at: {err}") from err
    if not isinstance(events, list):
        raise ContractError("events must be a list")
    parsed: list[CollectorEvent] = []
    invalid = 0
    for raw in events:
        try:
            parsed.append(_parse_event(raw))
        except ModelError, ValueError, TypeError, KeyError:
            invalid += 1
    return CollectorBatch(
        collector_id, collector_version, seq, sent_at, dropped, tuple(parsed), invalid
    )


def _reject_constant(name: str) -> object:
    raise ValueError(f"{name} is not allowed")


def _is_int(value: object) -> TypeIs[int]:
    return isinstance(value, int) and not isinstance(value, bool)


def _opt_int(raw: Mapping[str, Any], key: str, low: int, high: int) -> int | None:
    value = raw.get(key)
    if value is None:
        return None
    if not _is_int(value) or not low <= value <= high:
        raise ValueError(f"{key} out of range")
    return int(value)


def _opt_bool(raw: Mapping[str, Any], key: str) -> bool:
    value = raw.get(key, False)
    if not isinstance(value, bool):
        raise ValueError(f"{key} must be a boolean")
    return value


def _wire_ieee(value: object) -> str:
    # The wire format is stricter than the model: always a lowercase "0x" prefix.
    if not isinstance(value, str) or not value.startswith("0x"):
        raise ValueError("ieee must start with 0x")
    return normalize_ieee(value)


def _opt_ms(raw: Mapping[str, Any], key: str) -> float | None:
    value = raw.get(key)
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int | float) or value < 0:
        raise ValueError(f"{key} must be a non-negative number")
    return float(value)


def _parse_event(raw: object) -> CollectorEvent:
    if not isinstance(raw, dict) or not isinstance(raw.get("type"), str):
        raise ValueError("event must be an object with a type")
    kind = raw["type"]
    if kind not in _KNOWN:
        return UnknownEvent(kind)
    t = validate_epoch_ms(raw.get("t"))
    if kind == "frame_rx":
        ieee = raw.get("ieee")
        return FrameReceived(
            t=t,
            nwk=validate_nwk(raw.get("nwk")),
            ieee=_wire_ieee(ieee) if ieee is not None else None,
            lqi=_opt_int(raw, "lqi", 0, 255),
            rssi=_opt_int(raw, "rssi", -128, 127),
            last_hop=_opt_int(raw, "last_hop", 0, 0xFFFF),
            radius=_opt_int(raw, "radius", 0, 255),
            broadcast=_opt_bool(raw, "broadcast"),
        )
    if kind == "request_done":
        return RequestDone(
            t=t,
            ieee=_wire_ieee(raw.get("ieee")),
            outcome=RequestOutcome(raw["outcome"]),
            rtt_ms=_opt_ms(raw, "rtt_ms"),
            queue_ms=_opt_ms(raw, "queue_ms"),
            retries=_opt_int(raw, "retries", 0, 255),
        )
    if kind == "route_record":
        relays = raw.get("relays")
        if not isinstance(relays, list) or len(relays) > 32:
            raise ValueError("relays must be a list of at most 32 addresses")
        return RouteRecord(t, validate_nwk(raw.get("nwk")), tuple(validate_nwk(r) for r in relays))
    if kind == "address_seen":
        return AddressSeen(t, _wire_ieee(raw.get("ieee")), validate_nwk(raw.get("nwk")))
    states, reasons = raw.get("caps"), raw.get("reasons", {})
    if not isinstance(states, dict) or not isinstance(reasons, dict):
        raise ValueError("caps and reasons must be objects")
    allowed = {"available", "limited", "unsupported", "unknown"}
    if not all(isinstance(k, str) and k and v in allowed for k, v in states.items()):
        raise ValueError("invalid capability state")
    return CapabilitiesReport(t, dict(states), {str(k): str(v) for k, v in reasons.items()})


_KNOWN = {"frame_rx", "request_done", "route_record", "address_seen", "capabilities"}
