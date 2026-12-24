"""EmberZNet events of collector contract v1 in the core.

Covers compatibility in both directions (for the new types), the SLStatus value
range of the send status (never mixed with Z-Stack codes), route records with
the last hop's LQI and RSSI (1), RSSI per frame (2), ASH errors and serial link failures
as transport problems, never as device failures (4), stack status and network
status (5), the join parent (6), an Ember replay that ends with Zigbee2MQTT offline
and a replay without the extended telemetry.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from azd_core.adapters.memory import MemoryStorage
from azd_core.adapters.replay import RecordedMessage, ReplayTransport
from azd_core.config import NormalizerSettings
from azd_core.ingest.contract import (
    AshErrors,
    DeviceJoin,
    MessageSent,
    NcpError,
    NetworkStatus,
    RouteRecord,
    StackStatus,
    parse_batch,
)
from azd_core.ingest.normalizer import IngestResult, Normalizer, stack_status_name
from azd_core.model import (
    CapabilitySet,
    DeviceKey,
    EventType,
    IdentityRegistry,
    ObservationKind,
    SendStatusGroup,
)
from azd_core.model.send_status import (
    catalog_id,
    group_of,
    slstatus_label,
    summarize,
    zstack_label,
)
from azd_core.ports import InboundMessage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, CoreFactory
from .legacy import contract_v1_0_0_51 as old_contract

REPO = Path(__file__).resolve().parents[2]
IEEE = "0x00124b0000000001"
ROUTER = "0x00124b00000000aa"
NEW_DEVICE = "0x00124b00000000ee"
NWK = 0x1A2B
NWK_ROUTER = 0x3C4D
NOW = 1_797_390_000_000
KEY = DeviceKey(INSTANCE_ID, IEEE)
SL_OK = 0x0000
SL_DELIVERY_FAILED = 0x0C02
SL_NETWORK_DOWN = 0x0016
TOPIC = "zigbee2mqtt/bridge/azd/events"


def _batch(
    events: list[dict[str, Any]], seq: int = 0, sent_at: int = NOW, run: str = "run-1"
) -> bytes:
    return json.dumps(
        {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": run, "version": "0.0.52"},
            "seq": seq,
            "sent_at": sent_at,
            "events": events,
        }
    ).encode()


#: One event of every kind the EmberZNet support adds or extends, with every new field set.
EMBER_EVENTS: list[dict[str, Any]] = [
    {"type": "address_seen", "t": NOW - 1000, "ieee": IEEE, "nwk": NWK},
    {"type": "address_seen", "t": NOW - 1000, "ieee": ROUTER, "nwk": NWK_ROUTER},
    {
        "type": "route_record",
        "t": NOW - 900,
        "nwk": NWK,
        "relays": [NWK_ROUTER],
        "last_hop_lqi": 188,
        "last_hop_rssi": -55,
    },
    {"type": "frame_rx", "t": NOW - 850, "nwk": NWK, "ieee": IEEE, "lqi": 144, "rssi": -67},
    {"type": "message_sent", "t": NOW - 800, "nwk": NWK, "ieee": IEEE, "status": 3074, "ms": 37.0},
    {"type": "ash_errors", "t": NOW - 700, "counts": {"rxCrcErrors": 3, "rxNakFrames": 1}},
    {"type": "ncp_error", "t": NOW - 600, "source": "ash", "status": 0x52},
    {"type": "stack_status", "t": NOW - 500, "status": SL_NETWORK_DOWN},
    {"type": "network_status", "t": NOW - 400, "nwk": NWK_ROUTER, "ieee": ROUTER, "code": 0x0B},
    {
        "type": "device_join",
        "t": NOW - 300,
        "ieee": NEW_DEVICE,
        "nwk": 0x6A6A,
        "parent": NWK_ROUTER,
        "source": "ember",
    },
]

NEW_TYPES = ["ash_errors", "message_sent", "ncp_error", "network_status", "stack_status"]


def _normalizer() -> Normalizer:
    return Normalizer(
        INSTANCE_ID, IdentityRegistry(), CapabilitySet(), ManualClock(), NormalizerSettings()
    )


def _ingest(normalizer: Normalizer, events: list[dict[str, Any]], seq: int = 0) -> IngestResult:
    return normalizer.ingest(InboundMessage(TOPIC, _batch(events, seq), False, NOW))


def _obs(result: IngestResult, kind: ObservationKind) -> list[Any]:
    return [o for o in result.observations if o.kind is kind]


# -- compatibility ------------------------------------------------------------------


def test_ember_batch_through_old_core_parser() -> None:
    """New collector -> core 0.0.51: nothing is rejected, new types are counted as unknown."""
    batch = old_contract.parse_batch(_batch(EMBER_EVENTS))
    assert batch.invalid_events == 0
    unknown = sorted(e.type for e in batch.events if isinstance(e, old_contract.UnknownEvent))
    assert unknown == sorted([*NEW_TYPES, "device_join"])
    known = [type(e).__name__ for e in batch.events if not isinstance(e, old_contract.UnknownEvent)]
    assert known == ["AddressSeen", "AddressSeen", "RouteRecord", "FrameReceived"]


def test_every_ember_event_is_accepted_by_the_new_core() -> None:
    batch = parse_batch(_batch(EMBER_EVENTS))
    assert batch.invalid_events == 0
    types = {type(e) for e in batch.events}
    assert {MessageSent, AshErrors, NcpError, StackStatus, NetworkStatus, DeviceJoin} <= types
    normalizer = _normalizer()
    _ingest(normalizer, EMBER_EVENTS)
    assert normalizer.stats.events_accepted == len(EMBER_EVENTS)
    assert normalizer.stats.events_invalid == 0
    assert normalizer.stats.events_unknown_type == 0


def test_route_record_without_ember_fields_reads_as_before() -> None:
    (route,) = parse_batch(
        _batch([{"type": "route_record", "t": NOW, "nwk": NWK, "relays": []}])
    ).events
    assert isinstance(route, RouteRecord)
    assert (route.last_hop_lqi, route.last_hop_rssi) == (None, None)


@pytest.mark.parametrize(
    "event",
    [
        {"type": "route_record", "t": NOW, "nwk": NWK, "relays": [], "last_hop_lqi": 256},
        {"type": "route_record", "t": NOW, "nwk": NWK, "relays": [], "last_hop_rssi": -129},
        {"type": "message_sent", "t": NOW, "nwk": NWK},
        {"type": "message_sent", "t": NOW, "nwk": NWK, "status": 2**32},
        {"type": "message_sent", "t": NOW, "nwk": NWK, "status": 0, "ms": -1},
        {"type": "ash_errors", "t": NOW, "counts": {"rxCrcErrors": -1}},
        {"type": "ash_errors", "t": NOW, "counts": {"": 1}},
        {"type": "ash_errors", "t": NOW, "counts": {f"c{i}": 1 for i in range(33)}},
        {"type": "ash_errors", "t": NOW},
        {"type": "ncp_error", "t": NOW, "source": "uart", "status": 1},
        {"type": "ncp_error", "t": NOW, "source": "ash", "status": 256},
        {"type": "stack_status", "t": NOW},
        {"type": "network_status", "t": NOW, "nwk": NWK},
        {"type": "network_status", "t": NOW, "nwk": NWK, "code": 300},
        {"type": "device_join", "t": NOW, "ieee": IEEE, "nwk": NWK, "parent": 0, "source": 1},
    ],
)
def test_invalid_ember_events_are_dropped_and_counted(event: dict[str, Any]) -> None:
    batch = parse_batch(_batch([event]))
    assert batch.invalid_events == 1
    assert batch.events == ()


def test_schema_accepts_the_ember_events() -> None:
    jsonschema = pytest.importorskip("jsonschema")
    schema_path = REPO / "core" / "src" / "azd_core" / "schemas" / "collector_batch_v1.json"
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    validator = jsonschema.Draft202012Validator(schema)
    validator.validate(json.loads(_batch(EMBER_EVENTS)))
    bad = json.loads(_batch([{"type": "ncp_error", "t": NOW, "source": "uart", "status": 1}]))
    assert list(validator.iter_errors(bad))


# -- (1) route records, (2) RSSI ---------------------------------------------------------------


def test_route_record_and_rssi_observations() -> None:
    result = _ingest(_normalizer(), EMBER_EVENTS)
    (route,) = _obs(result, ObservationKind.ROUTE_RECORD)
    assert route.device == KEY
    assert route.value == ROUTER
    # The last hop's LQI of a route record is no frame of the device.
    assert [o.value for o in _obs(result, ObservationKind.LINK_QUALITY)] == [144]
    (rssi,) = _obs(result, ObservationKind.SIGNAL_STRENGTH)
    assert (rssi.device, rssi.value, rssi.unit.value, rssi.method) == (
        KEY,
        -67,
        "dBm",
        "coordinator_frame_rssi",
    )


# -- (3) send status in the SLStatus range ---------------------------------------------------


def test_message_sent_has_its_own_value_range() -> None:
    normalizer = _normalizer()
    result = _ingest(normalizer, EMBER_EVENTS)
    (status,) = _obs(result, ObservationKind.SEND_STATUS)
    assert (status.device, status.value, status.method) == (
        KEY,
        "slstatus:0x0c02",
        "ember_message_sent",
    )
    (confirm,) = _obs(result, ObservationKind.CONFIRM_TIME)
    assert (confirm.value, confirm.method) == (37.0, "collector_message_sent_timer")
    assert normalizer.stats.send_status_counts == {"slstatus:0x0c02": 1}


def test_slstatus_never_falls_into_zstack_groups() -> None:
    # 0x11 is BUFFER_FULL for Z-Stack, 0xE9 MAC_NO_ACK: in SLStatus they mean nothing of it.
    for code in (0x11, 0xE1, 0xE9, 0xF0, SL_DELIVERY_FAILED):
        assert group_of(slstatus_label(code)) is SendStatusGroup.OTHER
        assert slstatus_label(code) != zstack_label(code & 0xFF)
        assert catalog_id(slstatus_label(code)) is None
    assert group_of(slstatus_label(SL_OK)) is SendStatusGroup.SUCCESS
    assert group_of(zstack_label(0xE9)) is SendStatusGroup.DEVICE_PROBLEM
    summary = summarize({"slstatus:0x0c02": 4, "zstack:0xe9": 2, "slstatus:0x0000": 1})
    assert summary["device_problem"] == 2
    assert summary["other"] == 4
    assert summary["success"] == 1


def test_message_sent_without_time_or_known_device() -> None:
    normalizer = _normalizer()
    events = [{"type": "message_sent", "t": NOW, "nwk": 0x7777, "status": SL_OK}]
    result = _ingest(normalizer, events)
    assert result.observations == []
    assert normalizer.stats.events_unresolved_device == 1
    # Counted network-wide all the same.
    assert normalizer.stats.send_status_counts == {"slstatus:0x0000": 1}


# -- (4) ASH errors and serial link failures: transport, never a device ----------------------


def test_ash_errors_and_ncp_errors_are_transport_problems() -> None:
    normalizer = _normalizer()
    events = [
        {"type": "ash_errors", "t": NOW - 20, "counts": {"rxCrcErrors": 3, "rxNakFrames": 1}},
        {"type": "ash_errors", "t": NOW - 10, "counts": {"rxCrcErrors": 2}},
        {"type": "ncp_error", "t": NOW - 5, "source": "ash", "status": 0x52},
        {"type": "ncp_error", "t": NOW - 1, "source": "ezsp", "status": 0x31},
    ]
    result = _ingest(normalizer, events)
    assert result.observations == [], "nothing is put on a device"
    assert normalizer.stats.ash_error_counts == {"rxCrcErrors": 5, "rxNakFrames": 1}
    assert normalizer.stats.ncp_errors == 2
    failures = [e for e in result.events if e.type is EventType.TRANSPORT_FAILURE]
    assert [(e.details["source"], e.details["status"]) for e in failures] == [
        ("ash", 0x52),
        ("ezsp", 0x31),
    ]
    assert all(e.devices == () for e in result.events)
    assert all(e.certainty.value == "observed" for e in failures)


# -- (5) stack status and network status ---------------------------------------------------------


def test_stack_status_event_and_network_status_counts() -> None:
    normalizer = _normalizer()
    result = _ingest(normalizer, EMBER_EVENTS)
    (stack,) = [e for e in result.events if e.type is EventType.STACK_STATUS]
    assert stack.details == {"status": SL_NETWORK_DOWN, "status_name": "network_down"}
    assert stack.devices == ()
    assert normalizer.stats.network_status_counts == {"zigbee_nwk:0x0b": 1}


@pytest.mark.parametrize(
    ("status", "name"),
    [(0x0015, "network_up"), (0x0016, "network_down"), (0x0C18, "network_opened"), (7, "unknown")],
)
def test_stack_status_names(status: int, name: str) -> None:
    assert stack_status_name(status) == name


# -- (6) join parent --------------------------------------------------------------------------


def test_join_parent_from_ember() -> None:
    result = _ingest(_normalizer(), EMBER_EVENTS)
    (parent,) = _obs(result, ObservationKind.JOIN_PARENT)
    assert parent.device == DeviceKey(INSTANCE_ID, NEW_DEVICE)
    assert (parent.value, parent.method) == (ROUTER, "ember_trust_center_join")


# -- Ember replay, without extended telemetry ---------------------------------------


def _run_replay(core: Any, messages: list[RecordedMessage]) -> MemoryStorage:
    transport = ReplayTransport(messages)
    core.attach_transport(INSTANCE_ID, transport)

    async def run() -> None:
        await core.start()
        await transport.run()
        await core.stop()

    asyncio.run(run())
    storage = core.services.storage
    assert isinstance(storage, MemoryStorage)
    return storage


def _message(topic: str, payload: bytes, at: int) -> RecordedMessage:
    return RecordedMessage(topic, payload, False, at)


def test_ember_replay_link_failure_then_z2m_offline_is_no_device_failure(
    make_core: CoreFactory,
) -> None:
    """ASH errors, a fatal link error, then Zigbee2MQTT goes offline and stays silent.

    An EZSP version conflict looks the same from here: no collector batch, only
    ``bridge/state``. Neither is put on a device.
    """
    core = make_core()
    t0 = core.services.clock.now_ms()
    caps = {
        "type": "capabilities",
        "t": t0,
        "caps": {"frames": "available", "rssi": "available", "hops": "unsupported"},
        "reasons": {"hops": "EmberZNet reports no last hop or radius per frame"},
    }
    first = [
        caps,
        {"type": "address_seen", "t": t0, "ieee": IEEE, "nwk": NWK},
        {"type": "frame_rx", "t": t0 + 1, "nwk": NWK, "ieee": IEEE, "lqi": 140, "rssi": -60},
        {"type": "request_done", "t": t0 + 2, "ieee": IEEE, "outcome": "ok", "rtt_ms": 40.0},
    ]
    second = [
        {"type": "ash_errors", "t": t0 + 5000, "counts": {"rxCrcErrors": 9, "rxAckTimeouts": 4}},
        {"type": "ncp_error", "t": t0 + 5001, "source": "ash", "status": 0x52},
    ]
    messages = [
        _message("zigbee2mqtt/bridge/state", b'{"state":"online"}', t0),
        _message(TOPIC, _batch(first, 0, t0 + 3), t0 + 3),
        _message(TOPIC, _batch(second, 1, t0 + 5002), t0 + 5002),
        _message("zigbee2mqtt/bridge/state", b'{"state":"offline"}', t0 + 6000),
    ]
    storage = _run_replay(core, messages)
    status = core.status()["instances"][0]
    assert status["bridge"]["state"] == "offline"
    ingest = status["ingest"]
    assert ingest["ncp_errors"] == 1
    assert ingest["ash_error_counts"] == {"rxCrcErrors": 9, "rxAckTimeouts": 4}
    types = [e.type for e in storage.events]
    assert EventType.TRANSPORT_FAILURE in types
    # No event names a device, and the device's only outcome is its one success.
    assert all(e.devices == () for e in storage.events if e.type is not EventType.ADDRESS_CHANGED)
    outcomes = [o.value for o in storage.observations if o.kind is ObservationKind.REQUEST_OUTCOME]
    assert outcomes == ["ok"]


def test_ember_replay_without_extended_telemetry(make_core: CoreFactory) -> None:
    """An EmberAdapter whose EZSP layer the collector cannot read (or an old collector)."""
    core = make_core()
    t0 = core.services.clock.now_ms()
    caps = {
        "type": "capabilities",
        "t": t0,
        "caps": {
            "frames": "available",
            "round_trips": "available",
            "rssi": "unsupported",
            "send_status": "unsupported",
            "route_records": "unsupported",
            "ash_errors": "unsupported",
        },
        "reasons": {"rssi": "zigbee-herdsman's EmberAdapter has no ezsp layer"},
    }
    events = [
        caps,
        {"type": "address_seen", "t": t0, "ieee": IEEE, "nwk": NWK},
        {"type": "frame_rx", "t": t0 + 1, "nwk": NWK, "ieee": IEEE, "lqi": 77},
        {"type": "request_done", "t": t0 + 2, "ieee": IEEE, "outcome": "ok", "rtt_ms": 52.0},
    ]
    storage = _run_replay(core, [_message(TOPIC, _batch(events, 0, t0 + 3), t0 + 3)])
    kinds = {o.kind for o in storage.observations}
    assert kinds == {
        ObservationKind.LINK_QUALITY,
        ObservationKind.REQUEST_OUTCOME,
        ObservationKind.ROUND_TRIP_TIME,
    }
    capabilities = {c["name"]: c for c in core.status()["instances"][0]["capabilities"]}
    assert capabilities["rssi"]["state"] == "unsupported"
    assert capabilities["rssi"]["reason"]
    assert capabilities["ash_errors"]["state"] == "unsupported"
    # The EmberZNet counters stay out of the status until an EmberZNet event came.
    assert "ncp_errors" not in core.status()["instances"][0]["ingest"]
