"""Error cases from the phase 1 review: hostile or broken input never crashes the core."""

from __future__ import annotations

import asyncio
import json
import subprocess
import sys
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from azd_core.__main__ import EXIT_CONFIG, EXIT_OK, EXIT_REPLAY, main
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.adapters.replay import ReplayFileError, load_jsonl
from azd_core.api import API_VERSION, Api, ApiEvent, ApiRequest, ErrorCode
from azd_core.config import InstanceConfig
from azd_core.ingest.contract import MAX_BATCH_BYTES, ContractError, parse_batch
from azd_core.ports import InboundMessage, Permission, Principal
from azd_core.runtime import Core

from .conftest import INSTANCE_ID, READER, CoreFactory, make_config

T0 = 1_797_926_400_000


def _payload(seq: int = 0, sent_at: int = T0, **extra: Any) -> dict[str, Any]:
    return {
        "schema": "azd.collector.batch",
        "version": 1,
        "collector": {"id": "run", "version": "0.0.0"},
        "seq": seq,
        "sent_at": sent_at,
        "events": [],
        **extra,
    }


def _message(payload: dict[str, Any] | bytes, received_at: int = T0) -> InboundMessage:
    raw = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
    return InboundMessage("zigbee2mqtt/bridge/azd/events", raw, False, received_at)


def _ingest(core: Any) -> dict[str, Any]:
    stats: dict[str, Any] = core.status()["instances"][0]["ingest"]
    return stats


# -- API -------------------------------------------------------------------------------


class _BrokenAuthorizer:
    def is_allowed(self, principal: Principal, permission: Permission) -> bool:
        raise RuntimeError("identity provider unreachable")


def test_failing_authorizer_gives_internal_error_not_exception(make_core: CoreFactory) -> None:
    core = make_core()
    api = Api(_BrokenAuthorizer())
    for spec in core.api._commands.values():
        api.register(spec)
    response = asyncio.run(api.handle(ApiRequest("1", "system/info", {}), READER))
    assert response.error is not None
    assert response.error.code is ErrorCode.INTERNAL
    assert "identity provider" not in response.error.message


def test_params_must_be_an_object(make_core: CoreFactory) -> None:
    core = make_core()
    request = ApiRequest("1", "system/info", None)  # type: ignore[arg-type]
    response = asyncio.run(core.api.handle(request, READER))
    assert response.error is not None
    assert response.error.code is ErrorCode.INVALID_REQUEST


def test_concurrent_instance_add_keeps_both(make_core: CoreFactory) -> None:
    core = make_core()
    store = core.services.config_store
    assert isinstance(store, MemoryConfigStore)
    original_save = store.save

    async def slow_save(data: Any) -> None:
        await asyncio.sleep(0.01)
        await original_save(data)

    store.save = slow_save  # type: ignore[method-assign]

    async def scenario() -> None:
        ids = ("00000000-0000-4000-8000-00000000000a", "00000000-0000-4000-8000-00000000000b")
        adds = [core.add_instance(InstanceConfig(i, i[-1], i[-1])) for i in ids]
        await asyncio.gather(*adds)

    asyncio.run(scenario())
    assert len(core.config.instances) == 3
    saved = asyncio.run(store.load())
    assert saved is not None
    assert len(saved["instances"]) == 3


def test_api_event_serializes_with_version() -> None:
    event = ApiEvent("status", {"started": True})
    assert event.to_dict() == {"api_version": API_VERSION, "type": "status", "data": event.data}


# -- Collector contract ------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    [
        b"\xff\xfe",
        b"[" * 100_000,
        json.dumps(_payload()).replace('"seq": 0', '"seq": NaN').encode(),
        b" " * (MAX_BATCH_BYTES + 1),
    ],
    ids=["not-utf8", "deep-nesting", "nan", "too-large"],
)
def test_hostile_payload_is_a_contract_error(raw: bytes) -> None:
    with pytest.raises(ContractError):
        parse_batch(raw)


def test_nan_inside_an_event_rejects_the_batch(make_core: CoreFactory) -> None:
    event = {"type": "request_done", "t": T0, "ieee": "0x00124b0000000001", "outcome": "ok"}
    raw = json.dumps(_payload(events=[{**event, "rtt_ms": 1.5}])).replace("1.5", "Infinity")
    core = make_core()
    asyncio.run(core.ingest(INSTANCE_ID, _message(raw.encode())))
    assert _ingest(core)["batches_rejected"] == 1


def test_empty_capability_name_is_an_invalid_event(make_core: CoreFactory) -> None:
    caps = {"type": "capabilities", "t": T0, "caps": {"": "available"}}
    core = make_core()
    asyncio.run(core.ingest(INSTANCE_ID, _message(_payload(events=[caps]))))
    stats = _ingest(core)
    assert (stats["batches_accepted"], stats["events_invalid"]) == (1, 1)
    assert stats["internal_errors"] == 0


@pytest.mark.parametrize("sent_at", [T0 + 10**12, T0 - 10**12])
def test_implausible_sent_at_rejects_the_batch(make_core: CoreFactory, sent_at: int) -> None:
    core = make_core()
    asyncio.run(core.ingest(INSTANCE_ID, _message(_payload(sent_at=sent_at))))
    stats = _ingest(core)
    assert (stats["batches_bad_time"], stats["batches_accepted"]) == (1, 0)


def test_duplicate_outside_the_window_counts_as_late(make_core: CoreFactory) -> None:
    core = make_core(config=make_config(dedup_window=16))
    for seq in [*range(18), 0]:
        asyncio.run(core.ingest(INSTANCE_ID, _message(_payload(seq=seq))))
    stats = _ingest(core)
    assert stats["batches_duplicate"] == 0
    assert stats["batches_late"] == 1
    assert stats["batches_lost"] == 0


def test_unexpected_failure_is_counted_and_ingestion_continues(make_core: CoreFactory) -> None:
    class _Exploding(MemoryStorage):
        async def append_events(self, events: Any) -> None:
            raise RuntimeError("disk full")

    core = make_core()
    core = Core(core.mode, core.config, replace(core.services, storage=_Exploding()))
    caps = {"type": "capabilities", "t": T0, "caps": {"hops": "available"}}
    asyncio.run(core.ingest(INSTANCE_ID, _message(_payload(events=[caps]))))
    asyncio.run(core.ingest(INSTANCE_ID, _message(_payload(seq=1))))
    stats = _ingest(core)
    assert (stats["internal_errors"], stats["batches_accepted"]) == (1, 2)


def test_status_shows_storage_counters(make_core: CoreFactory) -> None:
    assert make_core().status()["storage"]["dropped_observations"] == 0


# -- CLI and replay files ----------------------------------------------------------------


def test_cli_config_not_utf8(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    config = tmp_path / "config.json"
    config.write_bytes(b"\xff\xfe{}")
    assert main(["--config", str(config)]) == EXIT_CONFIG
    assert "cannot be read" in capsys.readouterr().err


@pytest.mark.parametrize(
    "content",
    [b"\xff\xfe", b"[" * 100_000 + b"\n"],
    ids=["not-utf8", "deep-nesting"],
)
def test_replay_file_errors_are_reported(tmp_path: Path, content: bytes) -> None:
    replay = tmp_path / "replay.jsonl"
    replay.write_bytes(content)
    with pytest.raises(ReplayFileError):
        load_jsonl(replay)
    assert main(["--replay", str(replay)]) == EXIT_REPLAY


def test_cli_notes_anomalies_on_stderr(capsys: pytest.CaptureFixture[str]) -> None:
    assert main([]) == EXIT_OK
    err = capsys.readouterr().err
    assert "batches_lost=1" in err
    assert "events_unknown_type=1" in err


# -- Independence at run time ------------------------------------------------------------


def test_importing_every_core_module_loads_no_platform_library() -> None:
    script = (
        "import importlib, pkgutil, sys, azd_core\n"
        "for m in pkgutil.walk_packages(azd_core.__path__, 'azd_core.'):\n"
        "    importlib.import_module(m.name)\n"
        "bad = [n for n in sys.modules if n.split('.')[0] in "
        "('homeassistant', 'aiohttp', 'aiomqtt')]\n"
        "print(','.join(bad))\n"
    )
    result = subprocess.run(
        [sys.executable, "-I", "-B", "-c", script], capture_output=True, text=True, check=True
    )
    assert result.stdout.strip() == ""
