"""Start the core without Home Assistant: ``python -m azd_core --replay FILE``.

Proves the platform independence of the core (REQUIREMENTS, phase plan): it builds a
replay runtime, feeds a test data set (``azd.export`` with ``messages``) or a recorded
JSON lines stream, prints the status as JSON and exits. The replay runs as fast as
possible, in real time or by a factor (``--speed``) and optionally one message at a
time (``--step``); it never sends anything. ``--summary`` prints the comparable
summary of the replay instead of the status. Exit codes: 0 success, 2 invalid
configuration or arguments, 3 unreadable replay file. Exit code 0 does not mean the
stream was clean: discarded or doubtful input is counted in the status and summarized
on stderr.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from collections.abc import Callable
from importlib import resources
from pathlib import Path
from typing import Any

from .adapters.replay import RecordedMessage, ReplayFileError
from .config import ConfigError
from .replay_runner import (
    REPLAY_INSTANCE_ID,
    ReplaySession,
    build_replay,
    parse_speed,
    parse_start,
)
from .replay_summary import core_caller, replay_summary

#: Fixed id of the instance used when no configuration file is given.
DEMO_INSTANCE_ID = REPLAY_INSTANCE_ID

EXIT_OK, EXIT_CONFIG, EXIT_REPLAY = 0, 2, 3

STEP_HELP = "Enter = next message, c = run to the end, s = status, q = stop"


def _example_path() -> Path:
    return Path(
        str(resources.files(__package__ or "azd_core") / "examples" / "sample_batches.jsonl")
    )


def describe(message: RecordedMessage) -> str:
    """One line about a message for single-step mode (never the payload itself)."""
    text = f"{message.topic} ({len(message.payload)} bytes"
    if message.topic.endswith("/bridge/azd/events"):
        try:
            batch = json.loads(message.payload)
            text += f", batch seq {batch.get('seq')}, {len(batch.get('events') or [])} events"
        except ValueError, AttributeError, TypeError:
            text += ", not readable"
    return text + (", retained)" if message.retained else ")")


class Stepper:
    """Single-step mode: waits for a line from ``read_line`` before each message."""

    def __init__(self, read_line: Callable[[str], str], out: Any = None) -> None:
        self._read = read_line
        self._out = out or sys.stderr
        self._running = False
        self.session: ReplaySession | None = None

    async def __call__(self, index: int, message: RecordedMessage) -> bool:
        if self._running:
            return True
        total = self.session.transport.total if self.session else 0
        print(
            f"[{index + 1}/{total}] at {message.received_at}: {describe(message)}", file=self._out
        )
        while True:
            try:
                answer = (await asyncio.to_thread(self._read, "> ")).strip().lower()
            except EOFError:
                answer = "c"
            if answer == "":
                return True
            if answer == "c":
                self._running = True
                return True
            if answer == "q":
                return False
            if answer == "s" and self.session is not None:
                print(json.dumps(_short_status(self.session)), file=self._out)
                continue
            print(STEP_HELP, file=self._out)


def _short_status(session: ReplaySession) -> dict[str, Any]:
    status = session.core.status()
    instance = status["instances"][0]
    return {
        "position": session.transport.position,
        "clock": session.clock.now_ms(),
        "devices": instance["devices"],
        "ingest": {k: v for k, v in instance["ingest"].items() if isinstance(v, int) and v},
    }


async def _run(
    replay: Path,
    config_data: object | None,
    speed: float | None,
    start: int | None,
    stepper: Stepper | None,
    summary: bool,
) -> dict[str, Any]:
    if config_data is not None and not isinstance(config_data, dict):
        raise ConfigError(["the configuration must be a JSON object"])
    session = build_replay(replay, speed=speed, step=stepper, start=start, config_data=config_data)
    if stepper is not None:
        stepper.session = session
        print(STEP_HELP, file=sys.stderr)
    await session.core.start()
    try:
        await session.transport.run()
        if summary:
            return await replay_summary(core_caller(session.core))
        return session.core.status()
    finally:
        await session.core.stop()


def main(argv: list[str] | None = None, *, read_line: Callable[[str], str] = input) -> int:
    """Command line entry point."""
    parser = argparse.ArgumentParser(prog="python -m azd_core", description=__doc__)
    parser.add_argument(
        "--replay",
        type=Path,
        help="test data set (azd.export, .json or .json.gz) or JSON lines; default: example",
    )
    parser.add_argument("--config", type=Path, help="configuration file (JSON)")
    parser.add_argument(
        "--speed",
        default="max",
        help="max (default, as fast as possible), realtime or a factor such as 10",
    )
    parser.add_argument(
        "--start",
        default="base",
        help="where relative times begin: base (2026-01-01, default), now, ISO 8601 or UTC ms",
    )
    parser.add_argument("--step", action="store_true", help="one message per Enter")
    parser.add_argument("--summary", action="store_true", help="print the comparable summary")
    args = parser.parse_args(argv)
    try:
        speed = parse_speed(args.speed)
        start = parse_start(args.start)
    except ValueError as err:
        print(str(err), file=sys.stderr)
        return EXIT_CONFIG
    config_data: object | None = None
    if args.config is not None:
        try:
            config_data = json.loads(args.config.read_text(encoding="utf-8"))
        except (OSError, ValueError, RecursionError) as err:
            print(f"Configuration {args.config} cannot be read: {err}", file=sys.stderr)
            return EXIT_CONFIG
    stepper = Stepper(read_line) if args.step else None
    replay = args.replay or _example_path()
    try:
        result = asyncio.run(_run(replay, config_data, speed, start, stepper, args.summary))
    except ConfigError as err:
        print("Invalid configuration:", file=sys.stderr)
        for problem in err.problems:
            print(f"  - {problem}", file=sys.stderr)
        return EXIT_CONFIG
    except ReplayFileError as err:
        print(f"Replay file error: {err}", file=sys.stderr)
        return EXIT_REPLAY
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if not args.summary:
        _warn_about_anomalies(result)
    return EXIT_OK


#: Ingest counters that mark discarded or doubtful input.
ANOMALY_COUNTERS = (
    "batches_rejected",
    "batches_bad_time",
    "batches_lost",
    "collector_dropped_events",
    "events_invalid",
    "events_unknown_type",
    "events_bad_time",
    "events_unresolved_device",
    "internal_errors",
)


def _warn_about_anomalies(status: dict[str, object]) -> None:
    instances = status.get("instances")
    for instance in instances if isinstance(instances, list) else []:
        ingest = instance.get("ingest", {})
        found = [f"{k}={ingest[k]}" for k in ANOMALY_COUNTERS if ingest.get(k)]
        if found:
            print(f"Note: instance {instance.get('id')}: {', '.join(found)}", file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())
