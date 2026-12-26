"""Collector contract v1: parsing and validating batches sent by ``azd_collector``.

The authoritative description is ``schemas/collector_batch_v1.json`` together with
docs/SAMMLER_VERTRAG.md. A batch is rejected as a whole only if its envelope is
invalid; invalid single events are dropped and counted, unknown event types are
kept as :class:`UnknownEvent` for forward compatibility.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, TypeIs

from ..model import ModelError, normalize_ieee, validate_nwk
from ..model.common import validate_epoch_ms
from ..zerostack.wire import KINDS as ZEROSTACK_KINDS
from ..zerostack.wire import ZeroStackEvent, parse_zerostack_event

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
    #: Source endpoint and ZCL transaction sequence number of a frame the device
    #: originated itself (both set or both ``None``); for report numbering.
    src_ep: int | None = None
    zcl_tsn: int | None = None


class ConfirmFailure(StrEnum):
    """Why a data request ended without an AF_DATA_CONFIRM status."""

    NO_CONFIRM = "no_confirm"
    SRSP_TIMEOUT = "srsp_timeout"
    SRSP_REJECTED = "srsp_rejected"
    ERROR = "error"


@dataclass(frozen=True, slots=True)
class Confirm:
    """One data request of a send attempt and its AF_DATA_CONFIRM (Z-Stack range).

    Exactly one of ``status`` and ``failure`` is set.
    """

    ms: float
    status: int | None
    failure: ConfirmFailure | None
    #: With ``srsp_rejected``: status of the SRSP that rejected the data request.
    srsp_status: int | None = None


@dataclass(frozen=True, slots=True)
class RequestDone:
    """A request to a device finished (answered or failed)."""

    t: int
    ieee: str
    outcome: RequestOutcome
    rtt_ms: float | None
    queue_ms: float | None
    retries: int | None
    #: One entry per data request of this request, in order (Z-Stack only).
    confirms: tuple[Confirm, ...] = ()
    #: Last hop and radius of the frame that carried the answer (newer collectors, Z-Stack).
    last_hop: int | None = None
    radius: int | None = None


@dataclass(frozen=True, slots=True)
class RouteRecord:
    """Route record reported by the coordinator; relays nearest the source first."""

    t: int
    nwk: int
    relays: tuple[int, ...]
    #: EmberZNet: LQI and RSSI (dBm) of the hop that handed the record to the coordinator.
    last_hop_lqi: int | None = None
    last_hop_rssi: int | None = None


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
class CoordinatorReset:
    """The coordinator reported a restart (Z-Stack SYS_RESET_IND)."""

    t: int
    reason: int
    transport_rev: int | None
    product_id: int | None
    major_rel: int | None
    minor_rel: int | None
    hw_rev: int | None
    #: Whether zigbee-herdsman expected the reset; ``None`` when not known.
    expected: bool | None


@dataclass(frozen=True, slots=True)
class DeviceJoin:
    """The coordinator reported a device joining through a parent (ZDO_TC_DEV_IND)."""

    t: int
    ieee: str
    nwk: int
    parent: int
    #: Where the join was reported: ``None`` (Z-Stack ZDO_TC_DEV_IND) or ``"ember"``.
    source: str | None = None


@dataclass(frozen=True, slots=True)
class StatePublished:
    """Zigbee2MQTT published a device state after a received report frame."""

    t: int
    ieee: str
    proc_ms: float


@dataclass(frozen=True, slots=True)
class TransportErrors:
    """UNPI frames the collector dropped since its previous report."""

    t: int
    fcs: int
    length: int


#: Upper bound of EmberZNet SLStatus values (32 bit).
SL_STATUS_MAX = 0xFFFF_FFFF
#: Upper bound of a counter value reported by the collector.
COUNT_MAX = 2**31 - 1
#: Upper bound of named counters in one ``ash_errors`` event.
MAX_ASH_COUNTERS = 32


@dataclass(frozen=True, slots=True)
class MessageSent:
    """EmberZNet: the NCP's verdict on one unicast (messageSent), SLStatus value range."""

    t: int
    nwk: int
    ieee: str | None
    status: int
    ms: float | None


@dataclass(frozen=True, slots=True)
class AshErrors:
    """EmberZNet: growth of the host's ASH error counters since the previous report."""

    t: int
    counts: Mapping[str, int]


class NcpErrorSource(StrEnum):
    """Which layer reported the failure of the serial link to the NCP."""

    ASH = "ash"
    EZSP = "ezsp"


@dataclass(frozen=True, slots=True)
class NcpError:
    """EmberZNet: the serial link to the NCP failed (EzspStatus value)."""

    t: int
    source: NcpErrorSource
    status: int


@dataclass(frozen=True, slots=True)
class StackStatus:
    """EmberZNet: stack status callback (SLStatus value range)."""

    t: int
    status: int


@dataclass(frozen=True, slots=True)
class NetworkStatus:
    """EmberZNet: network status command about ``nwk`` (Zigbee specification code)."""

    t: int
    nwk: int
    ieee: str | None
    code: int


@dataclass(frozen=True, slots=True)
class UnknownEvent:
    """An event type this core version does not know; counted, not interpreted."""

    type: str


type CollectorEvent = (
    FrameReceived
    | RequestDone
    | RouteRecord
    | AddressSeen
    | CapabilitiesReport
    | CoordinatorReset
    | DeviceJoin
    | StatePublished
    | TransportErrors
    | MessageSent
    | AshErrors
    | NcpError
    | StackStatus
    | NetworkStatus
    | ZeroStackEvent
    | UnknownEvent
)

#: Upper bound of ``confirms`` per request.
MAX_CONFIRMS = 16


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


def _opt_strict_bool(raw: Mapping[str, Any], key: str) -> bool | None:
    value = raw.get(key)
    if value is None:
        return None
    if not isinstance(value, bool):
        raise ValueError(f"{key} must be a boolean")
    return value


def _req_int(raw: Mapping[str, Any], key: str, low: int, high: int) -> int:
    value = _opt_int(raw, key, low, high)
    if value is None:
        raise ValueError(f"{key} is required")
    return value


def _req_ms(raw: Mapping[str, Any], key: str) -> float:
    value = _opt_ms(raw, key)
    if value is None:
        raise ValueError(f"{key} is required")
    return value


def _confirms(raw: Mapping[str, Any]) -> tuple[Confirm, ...]:
    value = raw.get("confirms")
    if value is None:
        return ()
    if not isinstance(value, list) or len(value) > MAX_CONFIRMS:
        raise ValueError(f"confirms must be a list of at most {MAX_CONFIRMS} entries")
    out = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError("confirm must be an object")
        if any(k in item and item[k] is None for k in ("status", "failure", "srsp_status")):
            raise ValueError("confirm fields must not be null")
        status = _opt_int(item, "status", 0, 255)
        failure = item.get("failure")
        if (status is None) == (failure is None):
            raise ValueError("a confirm has either a status or a failure")
        if failure is not None and not isinstance(failure, str):
            raise ValueError("failure must be text")
        srsp_status = _opt_int(item, "srsp_status", 0, 255)
        if srsp_status is not None and status is not None:
            raise ValueError("srsp_status belongs to a failure")
        out.append(Confirm(_req_ms(item, "ms"), status, _failure(failure), srsp_status))
    return tuple(out)


def _failure(value: str | None) -> ConfirmFailure | None:
    # A failure kind of a newer collector is kept as a plain error, not rejected.
    if value is None:
        return None
    try:
        return ConfirmFailure(value)
    except ValueError:
        return ConfirmFailure.ERROR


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
    parser = _PARSERS.get(kind)
    if parser is not None:
        return parser(t, raw)
    if kind in _EMBER:
        return _parse_ember(kind, t, raw)
    if kind in ZEROSTACK_KINDS:
        return parse_zerostack_event(kind, t, raw)
    return _parse_capabilities(t, raw)


def _parse_frame_rx(t: int, raw: dict[str, Any]) -> CollectorEvent:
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
        **_report_numbering(raw),
    )


def _parse_request_done(t: int, raw: dict[str, Any]) -> CollectorEvent:
    return RequestDone(
        t=t,
        ieee=_wire_ieee(raw.get("ieee")),
        outcome=RequestOutcome(raw["outcome"]),
        rtt_ms=_opt_ms(raw, "rtt_ms"),
        queue_ms=_opt_ms(raw, "queue_ms"),
        retries=_opt_int(raw, "retries", 0, 255),
        confirms=_confirms(raw),
        last_hop=_opt_int(raw, "last_hop", 0, 0xFFFF),
        radius=_opt_int(raw, "radius", 0, 255),
    )


def _parse_route_record(t: int, raw: dict[str, Any]) -> CollectorEvent:
    relays = raw.get("relays")
    if not isinstance(relays, list) or len(relays) > 32:
        raise ValueError("relays must be a list of at most 32 addresses")
    return RouteRecord(
        t,
        validate_nwk(raw.get("nwk")),
        tuple(validate_nwk(r) for r in relays),
        last_hop_lqi=_opt_int(raw, "last_hop_lqi", 0, 255),
        last_hop_rssi=_opt_int(raw, "last_hop_rssi", -128, 127),
    )


def _parse_address_seen(t: int, raw: dict[str, Any]) -> CollectorEvent:
    return AddressSeen(t, _wire_ieee(raw.get("ieee")), validate_nwk(raw.get("nwk")))


def _parse_coordinator_reset(t: int, raw: dict[str, Any]) -> CollectorEvent:
    return CoordinatorReset(
        t=t,
        reason=_req_int(raw, "reason", 0, 255),
        transport_rev=_opt_int(raw, "transport_rev", 0, 255),
        product_id=_opt_int(raw, "product_id", 0, 255),
        major_rel=_opt_int(raw, "major_rel", 0, 255),
        minor_rel=_opt_int(raw, "minor_rel", 0, 255),
        hw_rev=_opt_int(raw, "hw_rev", 0, 255),
        expected=_opt_strict_bool(raw, "expected"),
    )


def _parse_device_join(t: int, raw: dict[str, Any]) -> CollectorEvent:
    source = raw.get("source")
    if source is not None and not isinstance(source, str):
        raise ValueError("source must be text")
    return DeviceJoin(
        t,
        _wire_ieee(raw.get("ieee")),
        validate_nwk(raw.get("nwk")),
        validate_nwk(raw.get("parent")),
        source,
    )


def _parse_state_published(t: int, raw: dict[str, Any]) -> CollectorEvent:
    return StatePublished(t, _wire_ieee(raw.get("ieee")), _req_ms(raw, "proc_ms"))


def _parse_transport_errors(t: int, raw: dict[str, Any]) -> CollectorEvent:
    return TransportErrors(
        t, _req_int(raw, "fcs", 0, 2**31 - 1), _req_int(raw, "length", 0, 2**31 - 1)
    )


def _parse_capabilities(t: int, raw: dict[str, Any]) -> CollectorEvent:
    states, reasons = raw.get("caps"), raw.get("reasons", {})
    if not isinstance(states, dict) or not isinstance(reasons, dict):
        raise ValueError("caps and reasons must be objects")
    allowed = {"available", "limited", "unsupported", "unknown"}
    if not all(isinstance(k, str) and k and v in allowed for k, v in states.items()):
        raise ValueError("invalid capability state")
    return CapabilitiesReport(t, dict(states), {str(k): str(v) for k, v in reasons.items()})


#: Parser per event type; Ember events and the capability report are handled apart.
_PARSERS: dict[str, Callable[[int, dict[str, Any]], CollectorEvent]] = {
    "frame_rx": _parse_frame_rx,
    "request_done": _parse_request_done,
    "route_record": _parse_route_record,
    "address_seen": _parse_address_seen,
    "coordinator_reset": _parse_coordinator_reset,
    "device_join": _parse_device_join,
    "state_published": _parse_state_published,
    "transport_errors": _parse_transport_errors,
}


def _opt_ieee(raw: Mapping[str, Any]) -> str | None:
    value = raw.get("ieee")
    return _wire_ieee(value) if value is not None else None


def _parse_ember(kind: str, t: int, raw: Mapping[str, Any]) -> CollectorEvent:
    """EmberZNet event types."""
    if kind == "message_sent":
        return MessageSent(
            t,
            validate_nwk(raw.get("nwk")),
            _opt_ieee(raw),
            _req_int(raw, "status", 0, SL_STATUS_MAX),
            _opt_ms(raw, "ms"),
        )
    if kind == "ash_errors":
        counts = raw.get("counts")
        if not isinstance(counts, dict) or len(counts) > MAX_ASH_COUNTERS:
            raise ValueError(f"counts must be an object of at most {MAX_ASH_COUNTERS} counters")
        if not all(isinstance(k, str) and k for k in counts):
            raise ValueError("counter names must be non-empty text")
        return AshErrors(t, {k: _req_int(counts, k, 0, COUNT_MAX) for k in counts})
    if kind == "ncp_error":
        return NcpError(t, NcpErrorSource(str(raw["source"])), _req_int(raw, "status", 0, 255))
    if kind == "stack_status":
        return StackStatus(t, _req_int(raw, "status", 0, SL_STATUS_MAX))
    return NetworkStatus(
        t, validate_nwk(raw.get("nwk")), _opt_ieee(raw), _req_int(raw, "code", 0, 255)
    )


def _report_numbering(raw: Mapping[str, Any]) -> dict[str, int | None]:
    src_ep = _opt_int(raw, "src_ep", 0, 255)
    zcl_tsn = _opt_int(raw, "zcl_tsn", 0, 255)
    if (src_ep is None) != (zcl_tsn is None):
        raise ValueError("src_ep and zcl_tsn come together")
    return {"src_ep": src_ep, "zcl_tsn": zcl_tsn}


#: EmberZNet event types.
_EMBER = frozenset({"message_sent", "ash_errors", "ncp_error", "stack_status", "network_status"})

_KNOWN = {
    "frame_rx",
    "request_done",
    "route_record",
    "address_seen",
    "capabilities",
    "coordinator_reset",
    "device_join",
    "state_published",
    "transport_errors",
    *_EMBER,
    *ZEROSTACK_KINDS,
}
