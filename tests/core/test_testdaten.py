"""Test data sets and replay (docs/TESTDATENFORMAT.md).

* The data sets in tests/testdaten/ are what the generator writes (deterministic).
* Replaying one in the core gives the expected summary.
* No invented name, raw address or sensor value reaches a data set.
* Replay never sends; real time, factor and single step work.
"""

from __future__ import annotations

import asyncio
import base64
import gzip
import io
import json
import time
from contextlib import redirect_stdout
from pathlib import Path
from typing import Any

import jsonschema
import pytest

from azd_core.__main__ import EXIT_CONFIG, EXIT_OK, EXIT_REPLAY, main
from azd_core.adapters.replay import (
    REPLAY_BASE_MS,
    RecordedMessage,
    ReplayClock,
    ReplayFileError,
    ReplayTransport,
    load_jsonl,
    load_replay,
    shift_payload,
)
from azd_core.api import ApiRequest, ErrorCode
from azd_core.export.messages import _close_hidden_gaps
from azd_core.ports import InboundMessage, Permission, Principal, SafetyError
from azd_core.replay_runner import (
    REPLAY_BLOCKED_COMMANDS,
    REPLAY_INSTANCE_ID,
    build_replay,
    parse_speed,
    parse_start,
)
from azd_core.replay_summary import core_caller, replay_summary, summarize_file
from azd_testing.datasets import (
    SCENARIOS,
    comparable,
    dump_dataset,
    file_name,
    generate,
)

REPO = Path(__file__).resolve().parents[2]
DATASETS = REPO / "tests" / "testdaten"
SCHEMA = json.loads((REPO / "core/src/azd_core/schemas/export_v1.json").read_text())
CASES = {
    "stable",
    "unstable",
    "small",
    "large",
    "weak_routers",
    "retries",
    "sleepy_battery_devices",
    "routing_changes",
    "coordinator_failure",
    "faulty_telemetry",
    "router_usage",
    "paths",
}
#: Keys a device state message of a data set may carry (docs/EXPORTFORMAT.md).
STATE_KEYS = {"linkquality", "last_seen", "battery_low"}


def _read(path: Path) -> dict[str, Any]:
    data = path.read_bytes()
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    document: dict[str, Any] = json.loads(data)
    return document


def _expected(scenario_id: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((DATASETS / "erwartet" / f"{scenario_id}.json").read_text())
    return data


def test_every_required_case_has_a_data_set() -> None:
    assert {c for s in SCENARIOS for c in s.cases} == CASES
    assert sorted(p.name for p in DATASETS.glob("*.json*")) == sorted(
        file_name(s) for s in SCENARIOS
    )
    for item in SCENARIOS:
        size = (DATASETS / file_name(item)).stat().st_size
        assert size < 512 * 1024, f"{item.id} is too large for the repository"


@pytest.mark.parametrize("item", SCENARIOS, ids=lambda s: s.id)
def test_data_set_is_generated_and_replays_as_expected(item: Any, tmp_path: Path) -> None:
    """Generator -> file -> core replay: same file, same summary (determinism)."""
    document = asyncio.run(generate(item))
    committed = _read(DATASETS / file_name(item))
    assert comparable(document) == comparable(committed), "run scripts/testdaten-erzeugen.py"
    jsonschema.validate(committed, SCHEMA)
    again = dump_dataset(asyncio.run(generate(item)), compressed=item.compressed)
    assert dump_dataset(document, compressed=item.compressed) == again, "not deterministic"
    summary = asyncio.run(summarize_file(DATASETS / file_name(item)))
    assert summary == _expected(item.id)
    assert summary["mode"] == "replay"
    assert summary["instance"]["ingest"]["internal_errors"] == 0


@pytest.mark.parametrize("item", SCENARIOS, ids=lambda s: s.id)
def test_data_set_holds_no_invented_names_addresses_or_sensor_values(item: Any) -> None:
    document = _read(DATASETS / file_name(item))
    text = json.dumps(document)
    # Simulated names, raw IEEE prefix and network keys never leave the generator.
    for secret in ("sim-", "0x5a1d", "sim scene", "pan_id", "AZD-Sim-"):
        assert secret not in text, secret
    devices = {d["id"]: d for d in document["devices"]}
    hidden = {i for i, d in devices.items() if d["time_series"] != "included"}
    availability_seen: dict[str, int] = {}
    for message in document["messages"]["items"]:
        topic, payload = message["topic"].split("/", 1)[1], message["payload"]
        if isinstance(payload, dict) and set(payload) <= {"base64", "json"}:
            continue  # deliberately broken telemetry (fehlerhafte_telemetrie)
        if topic in devices:
            assert set(payload) <= STATE_KEYS, payload
            assert topic not in hidden, "no device states of switching or presence devices"
        elif topic.endswith("/availability"):
            name = topic.removesuffix("/availability")
            availability_seen[name] = availability_seen.get(name, 0) + 1
        elif topic == "bridge/azd/events":
            for event in payload["events"]:
                ieee = event.get("ieee")
                owner = next((i for i, d in devices.items() if d["ieee"] == ieee), None)
                assert owner not in hidden or event["type"] == "address_seen", event
    for name, count in availability_seen.items():
        if devices[name]["switching"]:
            assert count == 1, "switching devices keep only their first availability"
    if item.id != "fehlerhafte_telemetrie":
        seqs: dict[str, list[int]] = {}
        for message in document["messages"]["items"]:
            if message["topic"].endswith("/bridge/azd/events"):
                batch = message["payload"]
                seqs.setdefault(batch["collector"]["id"], []).append(batch["seq"])
        for run in seqs.values():
            lost = {"instabil_klein": 3}.get(item.id, 0)
            # Hidden batches leave no gap; only batches really lost on the way do.
            assert max(run) + 1 - len(run) == lost


def test_hidden_batches_leave_no_false_data_gap() -> None:
    """Export fix: left-out batches are renumbered, not reported as lost."""
    document = _read(DATASETS / "stabil_klein.json")
    assert document["omitted"]["messages.collector_batch_hidden"] > 0
    expected = _expected("stabil_klein")
    assert expected["instance"]["ingest"]["batches_lost"] == 0
    assert "data_gap" not in expected["events"]["by_type"]


def test_hidden_batches_pass_on_dropped_events() -> None:
    """Events the collector dropped before a hidden batch move to the next exported one."""

    def batch(seq: int, dropped: int = 0, run: str = "S-001") -> dict[str, Any]:
        payload = {"collector": {"id": run}, "seq": seq, "dropped": dropped}
        return {"topic": "zigbee2mqtt/bridge/azd/events", "payload": payload}

    messages = [batch(1), batch(3, 1), batch(5), batch(1, run="S-002")]
    unplaced = _close_hidden_gaps(messages, {("S-001", 2): 4, ("S-001", 4): 0, ("S-002", 2): 7})
    assert [(m["payload"]["seq"], m["payload"]["dropped"]) for m in messages] == [
        (1, 0),
        (2, 5),
        (3, 0),
        (1, 0),
    ]
    assert unplaced == 7


def test_scenarios_show_their_case() -> None:
    by_id = {s.id: _expected(s.id) for s in SCENARIOS}
    ingest = {k: v["instance"]["ingest"] for k, v in by_id.items()}
    events = {k: v["events"]["by_type"] for k, v in by_id.items()}
    assert ingest["stabil_klein"]["batches_lost"] == 0
    assert ingest["instabil_klein"]["batches_lost"] == 3
    assert ingest["instabil_klein"]["collector_dropped_events"] > 0
    assert events["instabil_klein"]["address_changed"] == 1
    assert by_id["gross"]["instance"]["devices"] >= 450
    assert len(by_id["gross"]["devices"]) == 500
    weak = [
        d
        for d in by_id["schwache_router"]["devices"]
        if d["collector"]["link_quality"] is not None and d["collector"]["link_quality"] < 80
    ]
    assert len(weak) >= 5
    assert ingest["wiederholungen"]["send_status_counts"]["zstack:0xe9"] > 10
    sleepy = by_id["schlafende_geraete"]
    assert sleepy["bridge"]["offline"] == 1
    assert sum(1 for d in sleepy["devices"] if d["battery_low"]) == 2
    assert ingest["schlafende_geraete"]["send_status_counts"]["zstack:0xf0"] > 0
    outage = ingest["coordinator_ausfall"]
    assert outage["coordinator_resets"] == 2
    assert outage["requests_coordinator_timeout"] == 3
    assert events["coordinator_ausfall"]["collector_restarted"] == 1
    broken = ingest["fehlerhafte_telemetrie"]
    for counter in (
        "batches_rejected",
        "batches_duplicate",
        "batches_late",
        "batches_retained_ignored",
        "batches_bad_time",
        "collector_dropped_events",
        "events_invalid",
        "events_unknown_type",
        "events_bad_time",
        "events_unresolved_device",
    ):
        assert broken[counter] > 0, counter


def test_routing_change_changes_last_hops() -> None:
    messages, _ = load_replay(DATASETS / "routing_wechsel.json")
    hops: dict[str, set[int]] = {}
    for message in messages:
        if message.topic.endswith("/bridge/azd/events"):
            for event in json.loads(message.payload)["events"]:
                if event["type"] == "frame_rx" and event.get("last_hop") != event["nwk"]:
                    hops.setdefault(event["ieee"], set()).add(event["last_hop"])
    assert sum(1 for h in hops.values() if len(h) > 1) >= 4


# -- replay file loading ----------------------------------------------------------------


def test_relative_data_start_at_the_fixed_base_or_a_chosen_start() -> None:
    path = DATASETS / "stabil_klein.json"
    messages, info = load_replay(path)
    assert info.time_mode == "relative"
    assert info.offset_ms == REPLAY_BASE_MS
    assert info.dataset is not None
    assert info.dataset["id"] == "stabil_klein"
    assert messages[0].received_at == REPLAY_BASE_MS
    batch = next(m for m in messages if m.topic.endswith("/bridge/azd/events"))
    payload = json.loads(batch.payload)
    assert payload["sent_at"] >= REPLAY_BASE_MS
    assert all(e["t"] >= REPLAY_BASE_MS - 60_000 for e in payload["events"])
    moved, info = load_replay(path, start=1_800_000_000_000)
    assert moved[0].received_at == 1_800_000_000_000
    assert [m.received_at - 1_800_000_000_000 for m in moved] == [
        m.received_at - REPLAY_BASE_MS for m in messages
    ]


def test_moved_start_keeps_every_counter() -> None:
    path = DATASETS / "fehlerhafte_telemetrie.json"
    base = asyncio.run(summarize_file(path))
    moved = asyncio.run(summarize_file(path, start=1_800_000_000_000))
    skip = {"last_batch_at", "last_rejection"}
    assert {k: v for k, v in moved["instance"]["ingest"].items() if k not in skip} == {
        k: v for k, v in base["instance"]["ingest"].items() if k not in skip
    }
    assert moved["events"]["by_type"] == base["events"]["by_type"]
    assert len(moved["devices"]) == len(base["devices"])


def test_shift_payload_moves_only_times() -> None:
    batch = {"sent_at": 10, "events": [{"t": 5, "lqi": 7}, {"type": "x"}, "junk"], "seq": 3}
    moved = shift_payload("z/bridge/azd/events", batch, 100)
    assert moved == {
        "sent_at": 110,
        "events": [{"t": 105, "lqi": 7}, {"type": "x"}, "junk"],
        "seq": 3,
    }
    assert shift_payload("z/bridge/info", {"permit_join_end": 1}, 5) == {"permit_join_end": 6}
    assert shift_payload("z/E-001", {"last_seen": 1, "linkquality": 9}, 5) == {
        "last_seen": 6,
        "linkquality": 9,
    }
    assert shift_payload("z/bridge/azd/events", {"sent_at": "bad"}, 5) == {"sent_at": "bad"}


def _export(items: list[dict[str, Any]], **extra: Any) -> dict[str, Any]:
    return {
        "format": "azd.export",
        "format_version": 1,
        "time": {"mode": "relative", "unit": "ms", "start": 0, "end": 10},
        "messages": {"base_topic": "zigbee2mqtt", "items": items},
        **extra,
    }


def test_raw_and_json_payloads(tmp_path: Path) -> None:
    raw = base64.b64encode(b"{not json").decode()
    items = [
        {
            "at": 2,
            "topic": "zigbee2mqtt/bridge/azd/events",
            "retained": False,
            "payload": {"base64": raw},
        },
        {
            "at": 1,
            "topic": "zigbee2mqtt/bridge/azd/events",
            "retained": False,
            "payload": {"json": {"sent_at": 1}},
        },
    ]
    path = tmp_path / "x.json"
    path.write_text(json.dumps(_export(items)))
    messages, _ = load_replay(path, start=1000)
    assert [m.received_at for m in messages] == [1001, 1002]  # sorted by time
    assert json.loads(messages[0].payload) == {"sent_at": 1001}
    assert messages[1].payload == b"{not json"
    gz = tmp_path / "x.json.gz"
    gz.write_bytes(gzip.compress(path.read_bytes()))
    assert load_replay(gz, start=1000)[0] == messages


@pytest.mark.parametrize(
    ("content", "message"),
    [
        (b'{"format": "other", "format_version": 1}', "unknown format"),
        (json.dumps({**_export([]), "messages": None}).encode(), "no section 'messages'"),
        (
            json.dumps(_export([{"at": "x", "topic": "zigbee2mqtt/a", "payload": 1}])).encode(),
            r"items\[0\]",
        ),
        (
            json.dumps(_export([{"at": 1, "topic": "other/a", "payload": 1}])).encode(),
            r"items\[0\]",
        ),
        (gzip.compress(b"{}")[:-6], "cut off"),
        (b"\x1f\x8bnot gzip", "damaged gzip"),
        (b"\xff\xfe", "UTF-8"),
        (b'{"topic": 1}\n', ":1: invalid replay line"),
        (gzip.compress(b"{}") + b"junk", "after the end of the gzip stream"),
        (json.dumps({**_export([]), "time": {"mode": "relative", "start": True}}).encode(), "time"),
        (b"", "no messages"),
        (b'{\n  "format": "azd.export",\n  "messages": [\n', "damaged test data set"),
        (
            json.dumps(_export([{"at": 10**40, "topic": "zigbee2mqtt/a", "payload": 1}])).encode(),
            "outside 1970..2200",
        ),
    ],
)
def test_broken_replay_files_are_refused(tmp_path: Path, content: bytes, message: str) -> None:
    path = tmp_path / "bad.json"
    path.write_bytes(content)
    with pytest.raises(ReplayFileError, match=message):
        load_replay(path)


def test_gzip_bomb_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("azd_core.adapters.replay.MAX_DATASET_BYTES", 1000)
    path = tmp_path / "bomb.json.gz"
    path.write_bytes(gzip.compress(b" " * 5000))
    with pytest.raises(ReplayFileError, match="unpacked"):
        load_replay(path)


def test_large_plain_file_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("azd_core.adapters.replay.MAX_DATASET_BYTES", 1000)
    path = tmp_path / "large.jsonl"
    path.write_bytes(b"\n" * 2000)
    with pytest.raises(ReplayFileError, match="larger than"):
        load_replay(path)
    with pytest.raises(ReplayFileError, match="larger than"):
        load_jsonl(path)


def test_raw_payloads_are_valid_only_in_test_data_sets() -> None:
    document = _read(DATASETS / "fehlerhafte_telemetrie.json")
    jsonschema.validate(document, SCHEMA)
    del document["dataset"]
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(document, SCHEMA)


def test_jsonl_files_keep_their_times_unless_moved(tmp_path: Path) -> None:
    line = {"topic": "z/bridge/azd/events", "received_at": 500, "payload": {"sent_at": 400}}
    path = tmp_path / "x.jsonl"
    path.write_text(json.dumps(line) + "\n")
    messages, info = load_replay(path)
    assert info.format == "jsonl"
    assert messages[0].received_at == 500
    moved, _ = load_replay(path, start=10_000)
    assert moved[0].received_at == 10_000
    assert json.loads(moved[0].payload) == {"sent_at": 9_900}


# -- pace, single step, sending ---------------------------------------------------------


def _messages(times: list[int]) -> list[RecordedMessage]:
    return [RecordedMessage("t/a", b"{}", False, t) for t in times]


def test_paced_replay_keeps_the_spacing_and_moves_the_clock() -> None:
    clock = ReplayClock(0)
    seen: list[tuple[int, int]] = []
    transport = ReplayTransport(_messages([0, 2_000, 4_000]), clock=clock, speed=20.0)

    async def handler(message: InboundMessage) -> None:
        seen.append((message.received_at, clock.now_ms()))

    async def run() -> float:
        await transport.subscribe("t/#", handler)
        begin = time.monotonic()
        await transport.run()
        return time.monotonic() - begin

    elapsed = asyncio.run(run())
    assert 0.18 <= elapsed < 1.0  # 4 s recorded / 20
    assert seen == [(0, 0), (2_000, 2_000), (4_000, 4_000)]
    with pytest.raises(ValueError, match="positive"):
        ReplayTransport([], speed=0)


def test_clock_never_goes_back() -> None:
    clock = ReplayClock(100)
    clock.advance_to(50)
    assert clock.now_ms() == 100
    clock.advance_to(150)
    assert clock.monotonic_ms() == 150.0


def test_single_step_and_stop() -> None:
    answers = iter(["", "s", "?", "q"])
    out = io.StringIO()
    with redirect_stdout(out):
        code = main(
            ["--replay", str(DATASETS / "stabil_klein.json"), "--step"],
            read_line=lambda _prompt: next(answers),
        )
    assert code == EXIT_OK
    status = json.loads(out.getvalue())
    accepted = status["instances"][0]["ingest"]["batches_accepted"]
    assert accepted == 0  # stopped after two of many messages (inventory first)


def test_single_step_continue_runs_to_the_end() -> None:
    answers = iter(["", "c"])
    out = io.StringIO()
    with redirect_stdout(out):
        code = main(
            ["--replay", str(DATASETS / "stabil_klein.json"), "--step", "--summary"],
            read_line=lambda _prompt: next(answers),
        )
    assert code == EXIT_OK
    assert json.loads(out.getvalue()) == _expected("stabil_klein")


def test_command_line_summary_and_options() -> None:
    out = io.StringIO()
    with redirect_stdout(out):
        assert main(["--replay", str(DATASETS / "routing_wechsel.json"), "--summary"]) == EXIT_OK
    assert json.loads(out.getvalue()) == _expected("routing_wechsel")
    assert main(["--speed", "0"]) == EXIT_CONFIG
    assert main(["--start", "yesterday"]) == EXIT_CONFIG
    assert main(["--replay", str(DATASETS / "missing.json")]) == EXIT_REPLAY


def test_parse_speed_and_start() -> None:
    assert parse_speed("max") is None
    assert parse_speed("Realtime") == 1.0
    assert parse_speed("2.5") == 2.5
    for bad in ("0", "-1", "nan", "inf", "fast"):
        with pytest.raises(ValueError, match="speed"):
            parse_speed(bad)
    assert parse_start("base") is None
    assert parse_start("now", now=lambda: 12.5) == 12_500
    assert parse_start("1000") == 1000
    assert parse_start("2026-01-01T00:00:00Z") == REPLAY_BASE_MS
    with pytest.raises(ValueError, match="time zone"):
        parse_start("2026-01-01T00:00:00")


WRITER = Principal("test", "test", frozenset({Permission.READ, Permission.WRITE}))


def test_replay_sends_nothing() -> None:
    """The replay runtime has no connector and its transport refuses every send."""

    async def run() -> None:
        session = build_replay(DATASETS / "coordinator_ausfall.json")
        assert session.core.services.connector is None
        await session.core.start()
        await session.transport.run()
        with pytest.raises(SafetyError):
            await session.transport.publish("zigbee2mqtt/bridge/request/restart", b"")
        assert session.transport.refused_publishes == 1
        summary = await replay_summary(core_caller(session.core))
        assert summary == _expected("coordinator_ausfall")
        for name in REPLAY_BLOCKED_COMMANDS:
            response = await session.core.api.handle(ApiRequest("1", name, {}), WRITER)
            assert response.error is not None
            assert response.error.code is ErrorCode.UNAVAILABLE, name
        assert session.core.transport_for(REPLAY_INSTANCE_ID) is session.transport
        await session.core.stop()

    asyncio.run(run())


def test_real_network_export_replays_to_expected_summary() -> None:
    """Pseudonymised export of the user's network (approved for check-in 2026-12-23)."""
    path = DATASETS / "echt" / "nutzernetz.json"
    document = _read(path)
    jsonschema.validate(document, SCHEMA)
    expected = json.loads((DATASETS / "echt" / "nutzernetz.erwartet.json").read_text())
    summary = asyncio.run(summarize_file(path))
    assert summary == expected
    assert summary["instance"]["ingest"]["internal_errors"] == 0
