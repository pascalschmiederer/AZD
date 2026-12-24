"""Optional fields and event types of collector contract v1 (Z-Stack).

Covers compatibility in both directions, send status codes and their cause
groups, coordinator restarts, coordinator timeouts and UNPI errors, join parent,
confirm time, report numbering and Zigbee2MQTT processing time, and that none of it carries
sensor data.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import pytest

from azd_core.api import ApiRequest, CommandKind
from azd_core.config import NormalizerSettings
from azd_core.ingest.contract import FrameReceived, RequestDone, parse_batch
from azd_core.ingest.normalizer import (
    COORDINATOR_TIMEOUT,
    SEQ_MAX_GAP,
    SEQ_SILENCE_MS,
    IngestResult,
    Normalizer,
    reset_reason_name,
)
from azd_core.model import (
    CapabilitySet,
    DeviceKey,
    EventType,
    IdentityRegistry,
    ObservationKind,
    Provenance,
    Quality,
    SendStatusGroup,
)
from azd_core.model.send_status import ZSTACK_GROUPS, catalog_id, group_of, summarize
from azd_core.ports import InboundMessage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID, READER, CoreFactory
from .legacy import contract_v1_0_0_51 as old_contract

REPO = Path(__file__).resolve().parents[2]
IEEE = "0x00124b0000000001"
ROUTER = "0x00124b00000000aa"
NWK = 0x1A2B
NWK_ROUTER = 0x3C4D
NOW = 1_797_390_000_000
KEY = DeviceKey(INSTANCE_ID, IEEE)


def _batch(events: list[dict[str, Any]], seq: int = 0, sent_at: int = NOW) -> bytes:
    return json.dumps(
        {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": "run-1", "version": "0.0.52"},
            "seq": seq,
            "sent_at": sent_at,
            "events": events,
        }
    ).encode()


#: One event of every kind the extensions add, with every new field set.
NEW_EVENTS: list[dict[str, Any]] = [
    {
        "type": "frame_rx",
        "t": NOW - 900,
        "nwk": NWK,
        "ieee": IEEE,
        "lqi": 120,
        "src_ep": 1,
        "zcl_tsn": 7,
    },
    {
        "type": "request_done",
        "t": NOW - 800,
        "ieee": IEEE,
        "outcome": "ok",
        "rtt_ms": 812.5,
        "confirms": [{"ms": 6400.0, "status": 0xCD}, {"ms": 31.5, "status": 0x00}],
    },
    {
        "type": "coordinator_reset",
        "t": NOW - 700,
        "reason": 2,
        "transport_rev": 2,
        "product_id": 1,
        "major_rel": 2,
        "minor_rel": 7,
        "hw_rev": 1,
        "expected": False,
    },
    {"type": "device_join", "t": NOW - 600, "ieee": IEEE, "nwk": NWK, "parent": NWK_ROUTER},
    {"type": "state_published", "t": NOW - 500, "ieee": IEEE, "proc_ms": 42.5},
    {"type": "transport_errors", "t": NOW - 400, "fcs": 3, "length": 1},
]


def _normalizer() -> Normalizer:
    return Normalizer(
        INSTANCE_ID, IdentityRegistry(), CapabilitySet(), ManualClock(), NormalizerSettings()
    )


def _ingest(normalizer: Normalizer, events: list[dict[str, Any]], seq: int = 0) -> IngestResult:
    return normalizer.ingest(
        InboundMessage("zigbee2mqtt/bridge/azd/events", _batch(events, seq), False, NOW)
    )


def _values(result: IngestResult, kind: ObservationKind) -> list[Any]:
    return [o.value for o in result.observations if o.kind is kind]


# -- compatibility ------------------------------------------------------------------


def test_new_batch_through_old_core_parser() -> None:
    """New collector -> old core: nothing is rejected, new types are counted as unknown."""
    batch = old_contract.parse_batch(_batch(NEW_EVENTS))
    assert batch.invalid_events == 0
    unknown = [e for e in batch.events if isinstance(e, old_contract.UnknownEvent)]
    assert sorted(e.type for e in unknown) == [
        "coordinator_reset",
        "device_join",
        "state_published",
        "transport_errors",
    ]
    known = [e for e in batch.events if not isinstance(e, old_contract.UnknownEvent)]
    assert [type(e).__name__ for e in known] == ["FrameReceived", "RequestDone"]


def test_old_batch_through_new_core() -> None:
    """Old collector -> new core: the same events, the new fields simply absent."""
    old_events = [
        {"type": "frame_rx", "t": NOW - 10, "nwk": NWK, "ieee": IEEE, "lqi": 99},
        {"type": "request_done", "t": NOW - 5, "ieee": IEEE, "outcome": "timeout"},
    ]
    batch = parse_batch(_batch(old_events))
    assert batch.invalid_events == 0
    frame, request = batch.events
    assert isinstance(frame, FrameReceived)
    assert isinstance(request, RequestDone)
    assert frame.src_ep is None
    assert frame.zcl_tsn is None
    assert request.confirms == ()
    result = _ingest(_normalizer(), old_events)
    kinds = {o.kind for o in result.observations}
    assert kinds == {
        ObservationKind.LINK_QUALITY,
        ObservationKind.REQUEST_OUTCOME,
        ObservationKind.ROUND_TRIP_TIME,
    }
    assert _values(result, ObservationKind.REQUEST_OUTCOME) == ["timeout"]


def test_every_new_event_is_accepted_by_the_new_core() -> None:
    normalizer = _normalizer()
    _ingest(normalizer, NEW_EVENTS)
    stats = normalizer.stats
    assert stats.events_accepted == len(NEW_EVENTS)
    assert stats.events_invalid == 0
    assert stats.events_unknown_type == 0


@pytest.mark.parametrize(
    "event",
    [
        {"type": "frame_rx", "t": NOW, "nwk": NWK, "src_ep": 1},  # TSN missing
        {"type": "frame_rx", "t": NOW, "nwk": NWK, "src_ep": 1, "zcl_tsn": 256},
        {
            "type": "request_done",
            "t": NOW,
            "ieee": IEEE,
            "outcome": "ok",
            "confirms": [{"ms": 1, "status": 0, "failure": "no_confirm"}],
        },
        {
            "type": "request_done",
            "t": NOW,
            "ieee": IEEE,
            "outcome": "ok",
            "confirms": [{"status": 0}],
        },
        {"type": "request_done", "t": NOW, "ieee": IEEE, "outcome": "ok", "confirms": [{}] * 17},
        {
            "type": "request_done",
            "t": NOW,
            "ieee": IEEE,
            "outcome": "ok",
            "confirms": [{"ms": 1, "status": None, "failure": "error"}],
        },
        {
            "type": "request_done",
            "t": NOW,
            "ieee": IEEE,
            "outcome": "ok",
            "confirms": [{"ms": 1, "status": 0, "srsp_status": 0x11}],
        },
        {"type": "coordinator_reset", "t": NOW},
        {"type": "coordinator_reset", "t": NOW, "reason": 0, "expected": 1},
        {"type": "device_join", "t": NOW, "ieee": IEEE, "nwk": NWK},
        {"type": "state_published", "t": NOW, "ieee": IEEE, "proc_ms": -1},
        {"type": "transport_errors", "t": NOW, "fcs": 1},
    ],
)
def test_invalid_new_events_are_dropped_and_counted(event: dict[str, Any]) -> None:
    batch = parse_batch(_batch([event]))
    assert batch.invalid_events == 1
    assert batch.events == ()


def test_unknown_confirm_failure_is_read_as_error() -> None:
    event = {
        "type": "request_done",
        "t": NOW,
        "ieee": IEEE,
        "outcome": "other",
        "confirms": [{"ms": 5.0, "failure": "radio_on_fire"}],
    }
    (request,) = parse_batch(_batch([event])).events
    assert isinstance(request, RequestDone)
    failure = request.confirms[0].failure
    assert failure is not None
    assert failure.value == "error"


def test_schema_accepts_the_new_events() -> None:
    jsonschema = pytest.importorskip("jsonschema")
    schema_path = REPO / "core" / "src" / "azd_core" / "schemas" / "collector_batch_v1.json"
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    validator = jsonschema.Draft202012Validator(schema)
    validator.validate(json.loads(_batch(NEW_EVENTS)))
    bad = json.loads(_batch([{"type": "frame_rx", "t": NOW, "nwk": NWK, "zcl_tsn": 3}]))
    assert list(validator.iter_errors(bad))


# -- send status ----------------------------------------------------------------------


def _request(t: int, statuses: list[int], outcome: str = "ok") -> dict[str, Any]:
    return {
        "type": "request_done",
        "t": t,
        "ieee": IEEE,
        "outcome": outcome,
        "confirms": [{"ms": 10.0 + i, "status": s} for i, s in enumerate(statuses)],
    }


def test_mixed_codes_give_three_separate_cause_groups() -> None:
    normalizer = _normalizer()
    events = [
        _request(NOW - 100, [0x11, 0x00]),  # buffer full, then sent
        _request(NOW - 90, [0xE1, 0xE1, 0x00]),  # channel busy twice
        _request(NOW - 80, [0xE9], "no_ack"),
        _request(NOW - 70, [0xF0], "expired"),
        _request(NOW - 60, [0xC7, 0xB2, 0x10, 0xF1], "other"),
        _request(NOW - 50, [0xB7], "other"),  # APS no ack: not one of the three groups
    ]
    _ingest(normalizer, events)
    counts = normalizer.stats.send_status_counts
    assert counts["zstack:0xe1"] == 2
    assert counts["zstack:0x00"] == 2
    groups = summarize(counts)
    assert groups == {
        "success": 2,
        "coordinator_congestion": 5,
        "radio_interference": 2,
        "device_problem": 2,
        "other": 1,
    }


def test_value_ranges_are_never_mixed() -> None:
    assert group_of("zstack:0xe9") is SendStatusGroup.DEVICE_PROBLEM
    # The same byte in another range is not a Z-Stack code.
    assert group_of("ember:0xe9") is SendStatusGroup.OTHER
    assert group_of("zigbee:0xa7") is SendStatusGroup.OTHER
    assert catalog_id("zigbee:0xa7") is None
    assert catalog_id("zstack:0xb7") == "status.zstack_aps.0xB7"


def test_every_grouped_code_has_a_neutral_explanation_in_both_languages() -> None:
    catalog = json.loads(
        (REPO / "data" / "zerostack" / "zerostack-katalog.json").read_text("utf-8")
    )
    entries = {e["id"]: e for e in catalog["status_codes"]}
    for code, group in ZSTACK_GROUPS.items():
        if group is SendStatusGroup.SUCCESS:
            continue
        entry = entries[catalog_id(f"zstack:0x{code:02x}") or ""]
        for field in ("title", "explanation"):
            assert entry[field]["de"].strip()
            assert entry[field]["en"].strip()
    assert "Apache" in (REPO / "data" / "zerostack" / "NOTICE").read_text("utf-8")


def test_confirm_observations_and_route_search_time() -> None:
    result = _ingest(_normalizer(), [NEW_EVENTS[1]])
    assert _values(result, ObservationKind.SEND_STATUS) == ["zstack:0xcd", "zstack:0x00"]
    assert _values(result, ObservationKind.CONFIRM_TIME) == [6400.0, 31.5]
    # only the confirm with NWK_NO_ROUTE counts as route search time.
    assert _values(result, ObservationKind.NO_ROUTE_CONFIRM_TIME) == [6400.0]
    status = next(o for o in result.observations if o.kind is ObservationKind.SEND_STATUS)
    assert status.provenance is Provenance.COORDINATOR


# -- coordinator timeout and transport errors ----------------------------------------


def test_srsp_timeout_is_not_a_device_failure() -> None:
    normalizer = _normalizer()
    event = {
        "type": "request_done",
        "t": NOW - 10,
        "ieee": IEEE,
        "outcome": "other",
        "confirms": [{"ms": 6000.0, "failure": "srsp_timeout"}],
    }
    result = _ingest(normalizer, [event])
    assert _values(result, ObservationKind.REQUEST_OUTCOME) == [COORDINATOR_TIMEOUT]
    rtt = next(o for o in result.observations if o.kind is ObservationKind.ROUND_TRIP_TIME)
    assert rtt.value is None
    assert rtt.unavailable_reason == f"request ended with {COORDINATOR_TIMEOUT}"
    # No confirm, no status: nothing is stored as 0.
    assert _values(result, ObservationKind.SEND_STATUS) == [None]
    assert _values(result, ObservationKind.CONFIRM_TIME) == [None]
    assert normalizer.stats.requests_coordinator_timeout == 1
    assert normalizer.stats.send_status_counts == {}


def test_srsp_rejection_status_is_counted() -> None:
    normalizer = _normalizer()
    event = {
        "type": "request_done",
        "t": NOW - 10,
        "ieee": IEEE,
        "outcome": "other",
        "confirms": [{"ms": 3.0, "failure": "srsp_rejected", "srsp_status": 0x11}],
    }
    result = _ingest(normalizer, [event])
    assert _values(result, ObservationKind.SEND_STATUS) == ["zstack:0x11"]
    assert _values(result, ObservationKind.CONFIRM_TIME) == [None]
    assert normalizer.stats.send_status_counts == {"zstack:0x11": 1}
    assert summarize(normalizer.stats.send_status_counts)["coordinator_congestion"] == 1


def test_missing_confirm_alone_stays_the_reported_outcome() -> None:
    event = {
        "type": "request_done",
        "t": NOW - 10,
        "ieee": IEEE,
        "outcome": "timeout",
        "confirms": [{"ms": 9999.0, "failure": "no_confirm"}],
    }
    assert _values(_ingest(_normalizer(), [event]), ObservationKind.REQUEST_OUTCOME) == ["timeout"]


def test_transport_errors_are_summed() -> None:
    normalizer = _normalizer()
    _ingest(normalizer, [NEW_EVENTS[5]])
    _ingest(normalizer, [{**NEW_EVENTS[5], "fcs": 2, "length": 0}], seq=1)
    assert normalizer.stats.transport_fcs_errors == 5
    assert normalizer.stats.transport_length_errors == 1


# -- coordinator restart ------------------------------------------------------------


def test_coordinator_reset_becomes_an_event_with_reason() -> None:
    normalizer = _normalizer()
    result = _ingest(normalizer, [NEW_EVENTS[2]])
    (event,) = result.events
    assert event.type is EventType.COORDINATOR_RESET
    assert event.at == NOW - 700
    assert event.details["reason"] == 2
    assert event.details["reason_name"] == "watchdog"
    assert event.details["expected"] is False
    assert normalizer.stats.coordinator_resets == 1
    without = {"type": "coordinator_reset", "t": NOW - 5, "reason": 0}
    (event,) = _ingest(normalizer, [without], seq=1).events
    assert event.details["expected"] is None
    assert event.details["major_rel"] is None


@pytest.mark.parametrize(
    ("reason", "name"),
    [(0, "power_up"), (1, "external"), (2, "watchdog"), (0x72, "watchdog"), (0x03, "unknown")],
)
def test_reset_reason_names(reason: int, name: str) -> None:
    assert reset_reason_name(reason) == name


# -- join parent, report numbering, processing time ------------------------------


def test_join_parent() -> None:
    normalizer = _normalizer()
    router = DeviceKey(INSTANCE_ID, ROUTER)
    normalizer.identities.observe_address(router, NWK_ROUTER, NOW - 10_000)
    result = _ingest(normalizer, [NEW_EVENTS[3]])
    (parent,) = [o for o in result.observations if o.kind is ObservationKind.JOIN_PARENT]
    assert parent.value == ROUTER
    assert parent.quality is Quality.GOOD
    assert parent.method == "zdo_tc_dev_ind"
    assert normalizer.identities.resolve(INSTANCE_ID, NWK, NOW) == KEY
    via_coordinator = {**NEW_EVENTS[3], "parent": 0}
    result = _ingest(normalizer, [via_coordinator], seq=1)
    assert _values(result, ObservationKind.JOIN_PARENT) == ["coordinator"]
    unknown = {**NEW_EVENTS[3], "parent": 0x7777}
    result = _ingest(normalizer, [unknown], seq=2)
    (parent,) = [o for o in result.observations if o.kind is ObservationKind.JOIN_PARENT]
    assert parent.value == "nwk:0x7777"
    assert parent.quality is Quality.LIMITED


def _frame(t: int, tsn: int, ep: int = 1, **extra: Any) -> dict[str, Any]:
    return {
        "type": "frame_rx",
        "t": t,
        "nwk": NWK,
        "ieee": IEEE,
        "src_ep": ep,
        "zcl_tsn": tsn,
        **extra,
    }


def test_report_numbering() -> None:
    normalizer = _normalizer()
    t = NOW - 600_000
    frames = [
        _frame(t, 250),  # seeds
        _frame(t + 1_000, 251),  # ok
        _frame(t + 2_000, 251),  # repeat
        _frame(t + 3_000, 255),  # gap, 3 missed
        _frame(t + 4_000, 0),  # ok across the wrap
        _frame(t + 5_000, 0 + SEQ_MAX_GAP + 1),  # other counter
        _frame(t + 6_000, 9, ep=2),  # another endpoint: seeds its own counter
        _frame(t + 7_000, 10, ep=2),  # ok
        _frame(t + 8_000, 99, broadcast=True),  # broadcast: never counted
    ]
    result = _ingest(normalizer, frames)
    assert _values(result, ObservationKind.REPORT_SEQUENCE) == [
        "ok",
        "repeat",
        "gap",
        "ok",
        "other",
        "ok",
    ]
    assert _values(result, ObservationKind.REPORTS_MISSED) == [3]
    missed = next(o for o in result.observations if o.kind is ObservationKind.REPORTS_MISSED)
    assert missed.provenance is Provenance.DERIVED


def test_report_numbering_after_silence_and_out_of_order() -> None:
    normalizer = _normalizer()
    t = NOW - SEQ_SILENCE_MS - 60_000
    first = _ingest(normalizer, [_frame(t, 1)])
    late = _ingest(normalizer, [_frame(t + SEQ_SILENCE_MS + 1, 40)], seq=1)
    assert _values(first, ObservationKind.REPORT_SEQUENCE) == []
    assert _values(late, ObservationKind.REPORT_SEQUENCE) == []  # seeded again, no "other"
    older = _ingest(normalizer, [_frame(t + 10, 2)], seq=2)
    assert _values(older, ObservationKind.REPORT_SEQUENCE) == []
    assert normalizer.stats.report_frames_out_of_order == 1


def test_frames_without_numbering_produce_no_sequence_values() -> None:
    frames = [{"type": "frame_rx", "t": NOW - i, "nwk": NWK, "ieee": IEEE} for i in range(3)]
    assert _values(_ingest(_normalizer(), frames), ObservationKind.REPORT_SEQUENCE) == []


def test_processing_time() -> None:
    result = _ingest(_normalizer(), [NEW_EVENTS[4]])
    (proc,) = [o for o in result.observations if o.kind is ObservationKind.Z2M_PROCESSING_TIME]
    assert proc.value == 42.5
    assert proc.device == KEY
    assert proc.method == "collector_publish_timer"


# -- no sensor data ----------------------------------------------------------------------

SENSOR = {"temperature": 21.437, "humidity": 55.913, "occupancy": True, "contact": False}


def test_new_events_carry_no_sensor_data_into_any_answer(make_core: CoreFactory) -> None:
    core = make_core()
    now = core.services.clock.now_ms()
    events = [{**event, "t": now - 1000 + i, **SENSOR} for i, event in enumerate(NEW_EVENTS)]
    events[1]["confirms"][0]["temperature"] = 21.437  # also inside a nested object
    message = InboundMessage(
        "zigbee2mqtt/bridge/azd/events", _batch(events, sent_at=now), False, now
    )

    async def run() -> list[str]:
        await core.start()
        await core.ingest(INSTANCE_ID, message)
        answers = []
        for spec in core.api.commands():
            if spec["kind"] != CommandKind.QUERY.value:
                continue
            params: dict[str, Any] = {}
            if spec["name"] in {"device/get", "device/state", "device/bindings", "scene/list"}:
                params = {"instance_id": INSTANCE_ID, "ieee": IEEE}
            elif spec["name"] in {"binding/list", "group/list", "bridge/summary", "device/list"}:
                params = {"instance_id": INSTANCE_ID}
            elif spec["name"] == "stats/query":
                params = {
                    "instance_id": INSTANCE_ID,
                    "ieee": IEEE,
                    "resolution": "raw",
                    "period": "1h",
                }
            response = await core.api.handle(ApiRequest("1", spec["name"], params), READER)
            answers.append(json.dumps(response.to_dict()))
        await core.stop()
        return answers

    answers = asyncio.run(run())
    text = "\n".join(answers)
    assert "z2m_processing_time" in text  # the new values did arrive
    for name in SENSOR:
        assert name not in text
    for value in ("21.437", "55.913"):
        assert value not in text
