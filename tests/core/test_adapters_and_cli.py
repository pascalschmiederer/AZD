"""Local adapters and the start of the core without Home Assistant (command line)."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import pytest

from azd_core.__main__ import EXIT_CONFIG, EXIT_OK, EXIT_REPLAY, main
from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus
from azd_core.adapters.memory import MemoryStorage
from azd_core.adapters.replay import ReplayFileError, load_jsonl
from azd_core.model import Certainty, DiagnosticEvent, EventType

from .conftest import INSTANCE_ID


def _event() -> DiagnosticEvent:
    return DiagnosticEvent(INSTANCE_ID, EventType.DATA_GAP, 1, Certainty.OBSERVED, "x")


def test_failing_subscriber_does_not_stop_others() -> None:
    bus = LocalEventBus()
    seen: list[DiagnosticEvent] = []

    def broken(event: DiagnosticEvent) -> None:
        raise RuntimeError("boom")

    bus.subscribe(broken)
    unsubscribe = bus.subscribe(seen.append)
    bus.publish(_event())
    unsubscribe()
    bus.publish(_event())
    assert len(seen) == 1


def test_task_runner_cancels_on_shutdown() -> None:
    async def scenario() -> list[str]:
        runner = AsyncioTaskRunner()
        runner.start("forever", asyncio.sleep(3600))
        with pytest.raises(RuntimeError):
            runner.start("forever", asyncio.sleep(1))
        await asyncio.sleep(0)
        assert runner.running() == ["forever"]
        await runner.shutdown(1.0)
        await asyncio.sleep(0)
        return runner.running()

    assert asyncio.run(scenario()) == []


def test_memory_storage_is_bounded_and_counts_drops() -> None:
    storage = MemoryStorage(max_events=2)
    asyncio.run(storage.append_events([_event(), _event(), _event()]))
    assert len(storage.events) == 2
    assert storage.dropped_events == 1


def test_cli_runs_example_without_home_assistant(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == EXIT_OK
    status = json.loads(capsys.readouterr().out)
    assert status["mode"] == "replay"
    assert status["instances"][0]["devices"] == 2


def test_cli_invalid_config(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config = tmp_path / "config.json"
    config.write_text(json.dumps({"schema_version": 1, "instances": [{"id": "x"}]}))
    assert main(["--config", str(config)]) == EXIT_CONFIG
    assert "instances[0].id" in capsys.readouterr().err
    config.write_text("{not json")
    assert main(["--config", str(config)]) == EXIT_CONFIG


def test_cli_bad_replay_file(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["--replay", str(tmp_path / "missing.jsonl")]) == EXIT_REPLAY
    broken = tmp_path / "broken.jsonl"
    broken.write_text('{"topic": "a", "received_at": 1, "payload": {}}\n{oops\n')
    assert main(["--replay", str(broken)]) == EXIT_REPLAY
    assert "broken.jsonl:2" in capsys.readouterr().err


def test_replay_accepts_base64_payloads(tmp_path: Path) -> None:
    path = tmp_path / "raw.jsonl"
    path.write_text('{"topic": "a", "received_at": 1, "payload": {"base64": "aGk="}}\n')
    assert load_jsonl(path)[0].payload == b"hi"
    path.write_text('{"topic": "a", "received_at": true, "payload": 1}\n')
    with pytest.raises(ReplayFileError):
        load_jsonl(path)
