"""Collector contract v1: JSON schema and parser agree; examples are valid."""

from __future__ import annotations

import json
from importlib import resources
from typing import Any

import jsonschema
import pytest

from azd_core.ingest.contract import (
    ContractError,
    FrameReceived,
    UnknownEvent,
    parse_batch,
)

SCHEMA = json.loads(
    (resources.files("azd_core") / "schemas" / "collector_batch_v1.json").read_text()
)
T0 = 1_797_926_400_000


def _batch(*events: dict[str, Any], **envelope: Any) -> dict[str, Any]:
    base = {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": "run", "version": "0.0.2"},
        "seq": 0,
        "sent_at": T0,
        "events": list(events),
    }
    return {**base, **envelope}


def _encode(data: dict[str, Any]) -> bytes:
    return json.dumps(data).encode()


def _example_payloads() -> list[dict[str, Any]]:
    text = (resources.files("azd_core") / "examples" / "sample_batches.jsonl").read_text()
    lines = [line for line in text.splitlines() if line and not line.startswith("#")]
    return [json.loads(line)["payload"] for line in lines]


def test_schema_is_valid_draft_2020_12() -> None:
    jsonschema.Draft202012Validator.check_schema(SCHEMA)


def test_examples_follow_the_schema_and_parse() -> None:
    for payload in _example_payloads():
        jsonschema.validate(payload, SCHEMA)
        assert parse_batch(_encode(payload)).invalid_events == 0


@pytest.mark.parametrize(
    "event",
    [
        {"type": "frame_rx", "t": T0, "nwk": -1},
        {"type": "frame_rx", "t": T0, "nwk": 1, "lqi": 300},
        {"type": "request_done", "t": T0, "ieee": "0x1", "outcome": "ok"},
        {"type": "request_done", "t": T0, "ieee": "00124b0000000001", "outcome": "ok"},
        {"type": "address_seen", "t": T0, "ieee": "0X00124b0000000001", "nwk": 1},
        {"type": "frame_rx", "t": T0, "nwk": 1, "broadcast": 1},
        {"type": "request_done", "t": T0, "ieee": "0x00124b0000000001", "outcome": "maybe"},
        {"type": "route_record", "t": T0, "nwk": 1, "relays": "x"},
        {"type": "capabilities", "t": T0, "caps": {"hops": "perhaps"}},
        {"type": "address_seen", "t": -5, "ieee": "0x00124b0000000001", "nwk": 1},
    ],
)
def test_invalid_event_rejected_by_schema_and_counted_by_parser(event: dict[str, Any]) -> None:
    payload = _batch(event)
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(payload, SCHEMA)
    batch = parse_batch(_encode(payload))
    assert batch.invalid_events == 1
    assert batch.events == ()


def test_unknown_event_type_is_kept_for_forward_compatibility() -> None:
    payload = _batch({"type": "future_thing", "x": 1}, {"type": "frame_rx", "t": T0, "nwk": 5})
    jsonschema.validate(payload, SCHEMA)
    batch = parse_batch(_encode(payload))
    assert isinstance(batch.events[0], UnknownEvent)
    assert isinstance(batch.events[1], FrameReceived)
    assert batch.events[1].lqi is None


@pytest.mark.parametrize(
    "envelope",
    [
        {"schema": "other"},
        {"version": 2},
        {"collector": {"id": ""}},
        {"seq": -1},
        {"sent_at": "now"},
        {"events": {}},
        {"dropped": True},
    ],
)
def test_invalid_envelope_rejects_the_batch(envelope: dict[str, Any]) -> None:
    with pytest.raises(ContractError):
        parse_batch(_encode(_batch(**envelope)))


def test_non_json_payload() -> None:
    with pytest.raises(ContractError):
        parse_batch(b"\xff\xfe")
    with pytest.raises(ContractError):
        parse_batch(b"[1, 2]")
