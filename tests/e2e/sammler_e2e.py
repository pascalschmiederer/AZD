"""End-to-end check: collector batches from a real broker arrive in the AZD core.

Was: Runs the core in production mode with the test MQTT client (tests/e2e/mqtt_client.py,
``AiomqttConnector``) with one instance on a throwaway broker and checks the
resulting observations against what the collector harness replayed
(z2m_extension/test/e2e/harness.ts).
Warum: Proves the chain collector -> MQTT -> MQTT client -> contract ->
normalizer without hardware. Started by scripts/sammler-e2e.sh,
never against a real system.

Exit codes: 0 ok, 1 check failed, 2 nothing arrived in time.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time
from pathlib import Path
from typing import Any

from mqtt_client import AiomqttConnector, BrokerConfig

from azd_core.adapters.local import (
    AsyncioTaskRunner,
    LocalEventBus,
    PermissionAuthorizer,
    SystemClock,
)
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest
from azd_core.config import CONFIG_SCHEMA_VERSION, parse_config
from azd_core.ports import Permission, Principal
from azd_core.runtime import Core, CoreServices, RuntimeMode

INSTANCE = "00000000-0000-4000-8000-0000000000e2"
IEEE_A = "0x00124b0000000001"
IEEE_R = "0x00124b00000000aa"
IEEE_B = "0x00124b00000000bb"
IEEE_C = "0x00124b00000000c0"
WRITER = Principal("e2e", "E2E", frozenset({Permission.WRITE}))


def build_core(host: str, port: int, base: str) -> tuple[Core, MemoryStorage]:
    """A production core with the test MQTT client and one instance on ``base``."""
    config = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [{"id": INSTANCE, "name": "E2E", "base_topic": base}],
        }
    )
    storage = MemoryStorage()
    clock = SystemClock()
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
        connector=AiomqttConnector(clock, BrokerConfig(host, port)),
    )
    return Core(RuntimeMode.PRODUCTION, config, services), storage


def _status(core: Core) -> dict[str, Any]:
    found: dict[str, Any] = next(i for i in core.status()["instances"] if i["id"] == INSTANCE)
    return found


async def collect(args: argparse.Namespace) -> int:
    core, storage = build_core(args.host, args.port, args.base)
    await core.start()
    try:
        async with asyncio.timeout(10):
            while not _status(core)["connection"]["connected"]:
                await asyncio.sleep(0.05)
        Path(args.ready).write_text("ready\n", encoding="utf-8")
        deadline = time.monotonic() + args.timeout
        # The harness sends one request at the end; its outcome closes the run.
        while time.monotonic() < deadline and not any(
            o.kind.value == "request_outcome" for o in storage.observations
        ):
            await asyncio.sleep(0.1)
        test = await device_test(core, deadline)
        scan = await map_scan(core, deadline)
        await asyncio.sleep(1.0)  # the final batch of the harness' stop
    finally:
        await core.stop(5)
    status = _status(core)
    if not status["ingest"]["batches_accepted"]:
        return 2
    return max(check(status, storage), check_test(test), check_scan(core, scan))


async def device_test(core: Core, deadline: float) -> dict[str, Any] | None:
    """Test the router over the collector's read channel once it is offered."""
    while time.monotonic() < deadline and not core.active_tests.channel_ready(INSTANCE):
        await asyncio.sleep(0.1)
    request = ApiRequest("t", "test/device/start", {"instance_id": INSTANCE, "ieee": IEEE_R})
    response = await core.api.handle(request, WRITER)
    if response.error is not None or not response.result.get("started"):
        print(f"E2E FEHLER: device test not started: {response}", file=sys.stderr)
        return None
    task_id = response.result["task"]["id"]
    while time.monotonic() < deadline:
        task = next((t for t in core.operations.history() if t.id == task_id), None)
        if task is not None:
            return task.to_dict()
        await asyncio.sleep(0.1)
    return None


async def map_scan(core: Core, deadline: float) -> dict[str, Any] | None:
    """Scan the map over the collector's table queries once they are offered."""
    while time.monotonic() < deadline and not core.active_tests.channel_ready(
        INSTANCE, "table_requests"
    ):
        await asyncio.sleep(0.1)
    request = ApiRequest("m", "network_map/scan", {"instance_id": INSTANCE})
    response = await core.api.handle(request, WRITER)
    if response.error is not None or not response.result.get("started"):
        print(f"E2E FEHLER: map scan not started: {response}", file=sys.stderr)
        return None
    task_id = response.result["task"]["id"]
    while time.monotonic() < deadline:
        task = next((t for t in core.operations.history() if t.id == task_id), None)
        if task is not None:
            return task.to_dict()
        await asyncio.sleep(0.1)
    return None


def check_scan(core: Core, task: dict[str, Any] | None) -> int:
    """The map scan was streamed over the collector: coordinator and router answered."""
    if task is None:
        print("E2E FEHLER: map scan did not finish", file=sys.stderr)
        return 1
    result = task.get("result") or {}
    tables = core.network_map.state.of(INSTANCE).tables
    problems = []
    if (task["state"], result.get("mode"), result.get("answered")) != ("succeeded", "streamed", 2):
        problems.append(f"map scan {task['state']}, {result}")
    if (task.get("progress") or {}).get("done") != 2:
        problems.append(f"map scan progress {task.get('progress')}")
    neighbors = {owner: [n["ieee"] for n in t.neighbors] for owner, t in tables.items()}
    if neighbors.get(IEEE_R) != [IEEE_C]:
        problems.append(f"map tables {neighbors}")
    print(f"E2E: map scan over the collector: {result.get('answered')} tables, {neighbors}")
    for problem in problems:
        print(f"E2E FEHLER: {problem}", file=sys.stderr)
    return 1 if problems else 0


def check_test(task: dict[str, Any] | None) -> int:
    """The device test went over the read channel and got three answers."""
    if task is None:
        print("E2E FEHLER: device test did not finish", file=sys.stderr)
        return 1
    row = task["result"]["rows"][0]
    answers = row["answers"]
    problems = []
    if (row["query"], row["fallback"], row["answered"]) != ("collector_read", False, 3):
        problems.append(f"device test row {row['query']}, {row['fallback']}, {row['answered']}")
    if not all(a["radio_ms"] is not None and a["ms"] >= a["radio_ms"] for a in answers):
        problems.append(f"device test times {answers}")
    print(f"E2E: device test over the read channel: {[a['ms'] for a in answers]} ms")
    for problem in problems:
        print(f"E2E FEHLER: {problem}", file=sys.stderr)
    return 1 if problems else 0


def check(status: dict[str, Any], storage: MemoryStorage) -> int:
    """Compare what the core derived with what the harness replayed."""
    ingest = status["ingest"]
    got = {(o.device.ieee, o.kind.value, str(o.value)) for o in storage.observations}
    expected = {
        (IEEE_A, "link_quality", "96"),
        (IEEE_A, "last_hop", IEEE_R),  # handed over by the router, resolved via address_seen
        (IEEE_A, "hop_count", "3"),  # 30 - 28 + 1, estimated
        (IEEE_A, "route_record", IEEE_R),
        (IEEE_R, "link_quality", "180"),
        (IEEE_R, "last_hop", "self"),
        (IEEE_R, "hop_count", "1"),
        (IEEE_A, "request_outcome", "ok"),
        (IEEE_A, "link_quality", "90"),
        # send status of the request, join parent, report numbering source
        (IEEE_A, "send_status", "zstack:0x00"),
        (IEEE_B, "join_parent", IEEE_R),
    }
    problems = [f"missing observation {item}" for item in sorted(expected - got)]
    for kind in ("round_trip_time", "confirm_time", "z2m_processing_time"):
        if not any(k == kind and d == IEEE_A for d, k, _ in got):
            problems.append(f"missing {kind}")
    resets = [e for e in storage.events if e.type.value == "coordinator_reset"]
    if len(resets) != 1 or resets[0].details.get("reason_name") != "watchdog":
        problems.append(f"coordinator_reset events: {[e.details for e in resets]}")
    for counter in (
        "batches_rejected",
        "batches_bad_time",
        "events_invalid",
        "events_bad_time",
        "internal_errors",
    ):
        if ingest[counter]:
            problems.append(
                f"{counter} = {ingest[counter]} (last rejection: {ingest['last_rejection']})"
            )
    caps = {c["name"]: c["state"] for c in status["capabilities"]}
    if caps.get("hops") not in {"available", "limited"}:
        problems.append(f"capability hops = {caps.get('hops')}")
    print(
        f"E2E: {ingest['batches_accepted']} batches, {ingest['events_accepted']} events, "
        f"{len(storage.observations)} observations, capabilities {caps}"
    )
    for problem in problems:
        print(f"E2E FEHLER: {problem}", file=sys.stderr)
    return 1 if problems else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--base", default="azd-e2e")
    parser.add_argument("--ready", required=True, help="file written once subscribed")
    parser.add_argument("--timeout", type=float, default=30.0)
    return asyncio.run(collect(parser.parse_args()))


if __name__ == "__main__":
    sys.exit(main())
