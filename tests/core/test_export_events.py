"""The event types of diagnosis, infrastructure and energy scan reach the export.

Each type has a positive list of details that fits the schema; free text, unknown
fields and values outside the allowed ranges never pass (EXPORTFORMAT.md).
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Any

import jsonschema

from azd_core.export.__main__ import main as export_main
from azd_core.export.builder import EXPORTED_EVENT_TYPES
from azd_core.model import Certainty, DiagnosticEvent, EventType
from azd_core.storage import SqliteStorage
from azd_testing import ManualClock

from .conftest import INSTANCE_ID

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = json.loads((ROOT / "core/src/azd_core/schemas/export_v1.json").read_text())
DEVICE = "0x00124b0000000042"
SECRET = "geheim.example.home"

#: Details as the core writes them, plus one foreign field each that must be dropped.
EVENTS: dict[EventType, dict[str, Any]] = {
    EventType.TRANSPORT_FAILURE: {"source": "ash", "status": 0x21},
    EventType.STACK_STATUS: {"status": 0x16, "status_name": "network_down"},
    EventType.RATING_CHANGED: {
        "from_level": "normal",
        "to_level": "warning",
        "category": "warning",
        "flags": "slow,link_retries",
        "facts": "slow",
        "suspicions": "",
        "period_start": 1,
        "period_end": 2,
        "hysteresis_evaluations": 2,
    },
    EventType.PAIRING_FAILED: {
        "joined_at": 3,
        "left_after_s": 14.2,
        "pairing_leave_min_s": 12,
        "pairing_leave_max_s": 20,
    },
    EventType.PLANNED_INTERRUPTION: {
        "operation": "energy_scan",
        "task_id": "task-secret",
        "from": 4,
        "to": 5,
        "duration_ms": 1,
        "restored": True,
        "recovered": False,
    },
    EventType.FIRMWARE_CHANGED: {
        "from_type": "zStack3x0",
        "from_revision": "20250101",
        "from_release": "1.0.4",
        "to_type": "zStack3x0",
        "to_revision": "20261218",
        "to_release": "Router 0x00124b0001abcdef",
    },
    EventType.RECOVERY_ACTION: {
        "action": "z2m_start",
        "operation": "energy_scan",
        "trigger": "after_scan",
        "from": 4,
        "to": 5,
        "restored": True,
    },
    EventType.INFRASTRUCTURE_PROBLEM: {
        "kind": "coordinator_unresponsive",
        "phase": "end",
        "from": 6,
        "to": 7,
        "duration_ms": 1,
        "sends": 20,
        "failed": 19,
        "failed_pct": 95.0,
        "frame_rate_pct": 4.21,
        "sends_failing": True,
        "baseline_frames_per_min": None,
    },
    EventType.MASS_OUTAGE: {
        "kind": "mass_outage",
        "phase": "start",
        "from": 8,
        "offline_together": 7,
        "share_pct": 35.0,
        "needed": 5,
        "first_offline": 8,
    },
    EventType.CAPTURE_DISTURBED: {
        "kind": "capture_disturbed",
        "phase": "start",
        "from": 9,
        "cause": "broker_disconnected",
        "last_batch_at": 9,
    },
    EventType.COMMUNICATION_INTERRUPTED: {
        "kind": "z2m_offline",
        "phase": "start",
        "from": 10,
        "cause": "bridge_state_offline",
    },
    EventType.Z2M_RESTARTED: {"cause": "bridge_state_online"},
    EventType.ZHA_RESTARTED: {"cause": "zha_running"},
    EventType.STABILIZED: {
        "disturbed_from": 11,
        "last_disturbance_at": 12,
        "stabilization_min": 15,
    },
    EventType.TEST_FAILED: {"test": "health_check", "reason": "no_answer"},
    EventType.DATA_GAP: {"source": "transport_queue", "from": 13, "to": 14, "dropped_messages": 4},
}


def test_every_event_type_is_exported_with_its_positive_list(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"
    clock = ManualClock()
    now = clock.now_ms()
    missing = set(EventType) - set(EXPORTED_EVENT_TYPES)
    assert missing == set(), missing

    async def fill() -> None:
        storage = SqliteStorage(db, clock)
        await storage.open()
        events = []
        for index, (kind, details) in enumerate(EVENTS.items()):
            shifted = {
                k: (now - 60_000 + v if k in _TIMES and isinstance(v, int) else v)
                for k, v in details.items()
            }
            events.append(
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=kind,
                    at=now - 50_000 + index,
                    certainty=Certainty.OBSERVED,
                    summary=f"free text {SECRET}",
                    devices=(DEVICE,)
                    if kind in (EventType.RATING_CHANGED, EventType.PAIRING_FAILED)
                    else (),
                    details={**shifted, "note": SECRET},
                    correlation_id="corr-1" if kind is EventType.RECOVERY_ACTION else None,
                )
            )
        await storage.append_events(events)
        await storage.close()

    asyncio.run(fill())
    out = tmp_path / "doc.json"
    args = ["--db", str(db), "--output", str(out), "--format", "json", "--include-presence"]
    span = ["--from", str(now - 120_000), "--to", str(now), "--instance", INSTANCE_ID]
    assert export_main([*args, *span]) == 0
    doc = json.loads(out.read_text())
    jsonschema.validate(doc, SCHEMA)
    by_type = {e["type"]: e for e in doc["events"]}
    assert set(by_type) == {k.value for k in EVENTS}
    text = json.dumps(doc)
    assert SECRET not in text
    assert "task-secret" not in text
    assert "free text" not in text
    assert doc["omitted"]["events.detail_fields_dropped"] >= len(EVENTS)
    infra = by_type["infrastructure_problem"]["details"]
    assert infra["kind"] == "coordinator_unresponsive"
    assert infra["failed_pct"] == 95.0
    assert infra["frame_rate_pct"] == 4.2
    assert "baseline_frames_per_min" not in infra
    assert by_type["rating_changed"]["details"]["flags"] == "slow,link_retries"
    assert by_type["rating_changed"]["devices"] != [DEVICE]  # pseudonymised
    assert by_type["recovery_action"]["details"]["trigger"] == "after_scan"
    assert by_type["recovery_action"]["correlation_id"].startswith("EV-")
    firmware = by_type["firmware_changed"]["details"]
    assert (firmware["from_release"], firmware["to_revision"]) == ("1.0.4", "20261218")
    assert firmware["to_release"] is None  # free text with an address never leaves
    assert by_type["data_gap"]["details"]["dropped_messages"] == 4
    assert by_type["data_gap"]["details"]["source"] == "transport_queue"


def test_values_outside_the_ranges_become_null(tmp_path: Path) -> None:
    db = tmp_path / "azd.db"
    clock = ManualClock()
    now = clock.now_ms()

    async def fill() -> None:
        storage = SqliteStorage(db, clock)
        await storage.open()
        await storage.append_events(
            [
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.RATING_CHANGED,
                    at=now - 1000,
                    certainty=Certainty.SUSPECTED,
                    summary="x",
                    details={"flags": f"slow,{SECRET}", "to_level": "panic", "category": "x"},
                ),
                DiagnosticEvent(
                    instance_id=INSTANCE_ID,
                    type=EventType.TEST_FAILED,
                    at=now - 900,
                    certainty=Certainty.OBSERVED,
                    summary="x",
                    details={"test": "rm -rf", "reason": "Kinderzimmer offline"},
                ),
            ]
        )
        await storage.close()

    asyncio.run(fill())
    out = tmp_path / "doc.json"
    args = ["--db", str(db), "--output", str(out), "--format", "json"]
    assert (
        export_main([*args, "--from", str(now - 5000), "--to", str(now), "--instance", INSTANCE_ID])
        == 0
    )
    doc = json.loads(out.read_text())
    jsonschema.validate(doc, SCHEMA)
    rating, test = doc["events"]
    assert "flags" not in rating["details"]
    assert rating["details"]["to_level"] is None
    assert rating["details"]["category"] is None
    assert test["details"] == {"test": None, "reason": None}
    assert SECRET not in json.dumps(doc)


_TIMES = {
    "period_start",
    "period_end",
    "joined_at",
    "from",
    "to",
    "last_batch_at",
    "first_offline",
    "disturbed_from",
    "last_disturbance_at",
}
