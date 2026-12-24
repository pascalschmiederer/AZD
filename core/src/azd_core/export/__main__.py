"""Command line export: ``python -m azd_core.export --recording FILE --output FILE``.

Builds the same pseudonymized export as the API command ``export/create`` from

* a recorded MQTT stream (``--recording``: one JSON object per line with ``topic``,
  ``received_at``, ``retained`` and ``payload``, ``text`` or ``base64``, as written by
  ``scripts/realdaten-aufzeichnen.py`` or used for replay); the stream is replayed into
  an in-memory core that never sends, and ``messages`` holds the pseudonymized stream;
* or the history database of AZD (``--db``): a consistent copy is taken read-only into
  a temporary folder and read there, so the running AZD and its file stay untouched.
  Inventory and device states live in memory only, so such an export has no names of
  models, groups or states.

Exit codes: 0 written, 2 invalid arguments or selection, 3 unreadable input.
Format and fields: docs/EXPORTFORMAT.md.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import sqlite3
import sys
import tempfile
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Any

from ..adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer, SystemClock
from ..adapters.memory import MemoryConfigStore, MemoryStorage
from ..bridge import BridgeMirror
from ..config import CONFIG_SCHEMA_VERSION, parse_config
from ..ingest.contract import EVENTS_TOPIC
from ..model import IdentityRegistry, ModelError, Resolution, normalize_ieee
from ..ports import InboundMessage
from ..runtime import Core, CoreServices, RuntimeMode
from ..storage import SqliteStorage, StorageError
from .builder import (
    DATA_KINDS,
    ExportError,
    ExportOptions,
    ExportSource,
    build_export,
    encode_gzip,
    encode_json,
)

EXIT_OK, EXIT_ARGS, EXIT_INPUT = 0, 2, 3
#: Instance id of the in-memory core that replays a recording.
RECORDING_INSTANCE_ID = "00000000-0000-4000-8000-0000000000e1"
#: Observations kept by the in-memory core of a replayed recording.
REPLAY_OBSERVATION_LIMIT = 2_000_000


class InputError(Exception):
    """The recording or database cannot be read."""


class _FollowClock:
    """Clock of a replay: the time of the message being delivered."""

    def __init__(self) -> None:
        self.now = 0

    def now_ms(self) -> int:
        return self.now

    def monotonic_ms(self) -> float:
        return float(self.now)


def read_recording(path: Path) -> list[InboundMessage]:
    """Read a recorded MQTT stream (realdaten and replay line formats)."""
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeDecodeError) as err:
        raise InputError(f"{path}: cannot read ({err})") from err
    messages = []
    for number, line in enumerate(lines, start=1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        try:
            entry = json.loads(line)
            topic, at = entry["topic"], entry["received_at"]
            retained = entry.get("retained", False)
            if not isinstance(topic, str) or isinstance(at, bool) or not isinstance(at, int):
                raise TypeError("topic must be text and received_at an integer")
            if not isinstance(retained, bool):
                raise TypeError("retained must be a boolean")
            payload = _payload(entry)
        except (ValueError, KeyError, TypeError, RecursionError) as err:
            raise InputError(f"{path}:{number}: invalid line ({err})") from err
        messages.append(InboundMessage(topic, payload, retained, at))
    messages.sort(key=lambda m: m.received_at)
    return messages


def _payload(entry: dict[str, Any]) -> bytes:
    if "payload" in entry:
        value = entry["payload"]
        if isinstance(value, dict) and set(value) == {"base64"}:
            return base64.b64decode(value["base64"], validate=True)
        return json.dumps(value, separators=(",", ":")).encode()
    if "text" in entry:
        return str(entry["text"]).encode()
    return base64.b64decode(entry.get("base64", ""), validate=True)


def _base_topic(messages: list[InboundMessage]) -> str:
    for message in messages:
        if message.topic.endswith("/bridge/info"):
            return message.topic.removesuffix("/bridge/info")
    for message in messages:
        if message.topic.endswith("/" + EVENTS_TOPIC):
            return message.topic.removesuffix("/" + EVENTS_TOPIC)
    raise InputError("the recording holds no bridge/info and no collector batch")


async def _from_recording(messages: list[InboundMessage], args: argparse.Namespace) -> Any:
    base_topic = args.base_topic or _base_topic(messages)
    start, end = _range(args, messages)
    return await export_messages(
        messages, base_topic, lambda instance_id: _options(args, instance_id, start, end)
    )


async def export_messages(
    messages: list[InboundMessage],
    base_topic: str,
    options: Callable[[str], ExportOptions],
) -> Any:
    """Replay a recorded stream into an in-memory core that never sends and export it.

    ``options`` builds the export options for the instance id of that core. Also used
    by the generator of the test data sets (``azd_testing.datasets``).
    """
    config = parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [
                {"id": RECORDING_INSTANCE_ID, "name": "Recording", "base_topic": base_topic}
            ],
        }
    )
    clock = _FollowClock()
    clock.now = messages[0].received_at if messages else 0
    core = Core(
        RuntimeMode.REPLAY,
        config,
        CoreServices(
            clock=clock,
            storage=MemoryStorage(max_observations=REPLAY_OBSERVATION_LIMIT),
            config_store=MemoryConfigStore(config.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        ),
    )
    await core.start()
    events_topic = f"{base_topic}/{EVENTS_TOPIC}"
    try:
        for message in messages:
            clock.now = message.received_at
            if message.topic == events_topic:
                await core.ingest(RECORDING_INSTANCE_ID, message)
            elif message.topic.startswith(base_topic + "/"):
                core.ingest_bridge(RECORDING_INSTANCE_ID, message)
        source = ExportSource(
            instance_id=RECORDING_INSTANCE_ID,
            mirror=core.bridge_mirror(RECORDING_INSTANCE_ID),
            identities=core.identities,
            storage=core.services.storage,
            origin="recording",
            stream=messages,
            base_topic=base_topic,
        )
        return await build_export(source, options(RECORDING_INSTANCE_ID))
    finally:
        await core.stop()


async def _from_database(path: Path, args: argparse.Namespace) -> Any:
    # The working copy holds real addresses: keep it next to the output file (inside
    # the chosen folder, e.g. tmp/), not in the system temp directory.
    work_dir = args.output.resolve().parent
    with tempfile.TemporaryDirectory(prefix=".azd-export-", dir=work_dir) as folder:
        copy = Path(folder) / "azd.db"
        _snapshot(path, copy)
        storage = SqliteStorage(copy, SystemClock())
        try:
            snapshots = await storage.open()
        except StorageError as err:
            raise InputError(f"{path}: {err}") from err
        try:
            identities = IdentityRegistry()
            for snapshot in snapshots:
                identities.restore(snapshot)
            instances = sorted({s.key.instance_id for s in snapshots})
            instance_id = args.instance or (instances[0] if len(instances) == 1 else None)
            if instance_id is None:
                raise ExportError(
                    "the database holds several instances; choose one with --instance: "
                    + ", ".join(instances)
                )
            now = SystemClock().now_ms()
            start, end = _range(args, None, default_end=now)
            source = ExportSource(
                instance_id=instance_id,
                mirror=BridgeMirror(instance_id, "zigbee2mqtt"),
                identities=identities,
                storage=storage,
                origin="database",
            )
            return await build_export(source, _options(args, instance_id, start, end))
        finally:
            await storage.close()


def _snapshot(source: Path, target: Path) -> None:
    """Consistent copy of a live SQLite file, opened read-only."""
    if not source.is_file():
        raise InputError(f"{source}: no such file")
    try:
        reader = sqlite3.connect(f"{source.resolve().as_uri()}?mode=ro", uri=True)
        try:
            writer = sqlite3.connect(target)
            try:
                reader.backup(writer)
            finally:
                writer.close()
        finally:
            reader.close()
    except sqlite3.Error as err:
        raise InputError(f"{source}: cannot read the database ({err})") from err


def _time(text: str) -> int:
    if text.isdigit():
        return int(text)
    try:
        moment = datetime.fromisoformat(text)
    except ValueError:
        raise ExportError(f"invalid time {text!r}: ISO 8601 or UTC milliseconds") from None
    if moment.tzinfo is None:
        raise ExportError(f"time {text!r} needs a time zone, e.g. 2026-12-22T15:00:00Z")
    return int(moment.timestamp() * 1000)


def _range(
    args: argparse.Namespace,
    messages: list[InboundMessage] | None,
    default_end: int | None = None,
) -> tuple[int, int]:
    if messages:
        first, last = messages[0].received_at, messages[-1].received_at + 1
    else:
        last = default_end or 0
        first = last - 86_400_000
    start = _time(args.start) if args.start else first
    end = _time(args.end) if args.end else last
    return start, end


def _options(args: argparse.Namespace, instance_id: str, start: int, end: int) -> ExportOptions:
    devices = None
    if args.devices:
        try:
            devices = frozenset(normalize_ieee(d.strip()) for d in args.devices.split(","))
        except ModelError as err:
            raise ExportError(str(err)) from err
    data = (
        frozenset(k.strip() for k in args.data.split(",")) if args.data else frozenset(DATA_KINDS)
    )
    resolution = (
        None if args.statistics_resolution == "auto" else Resolution(args.statistics_resolution)
    )
    return ExportOptions(
        instance_id=instance_id,
        start=start,
        end=end,
        devices=devices,
        data=data,
        include_presence=args.include_presence,
        include_switching=args.include_switching,
        relative_time=args.time == "relative",
        statistics_resolution=resolution,
        seed=args.seed,
    )


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m azd_core.export",
        description="Write a pseudonymized diagnostic export (docs/EXPORTFORMAT.md).",
    )
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--recording", type=Path, help="recorded MQTT stream (JSON lines)")
    source.add_argument("--db", type=Path, help="AZD history database (read via a copy)")
    parser.add_argument("--output", type=Path, required=True, help="file to write (new)")
    parser.add_argument(
        "--format", choices=("gzip", "json"), default="gzip", help="gzip (default) or plain JSON"
    )
    parser.add_argument("--instance", help="instance id (only with --db)")
    parser.add_argument("--base-topic", help="base topic of the recording (default: detected)")
    parser.add_argument("--from", dest="start", help="start (ISO 8601 with zone or UTC ms)")
    parser.add_argument("--to", dest="end", help="end, exclusive (ISO 8601 or UTC ms)")
    parser.add_argument("--devices", help="comma-separated IEEE addresses (default: all)")
    parser.add_argument("--data", help=f"comma-separated subset of: {', '.join(DATA_KINDS)}")
    parser.add_argument(
        "--include-presence",
        action="store_true",
        help="keep message timing of motion, presence, contact and remote devices",
    )
    parser.add_argument(
        "--include-switching",
        action="store_true",
        help="keep message timing of lights, plugs, mains switches and covers",
    )
    parser.add_argument("--time", choices=("relative", "absolute"), default="relative")
    parser.add_argument("--statistics-resolution", choices=("auto", "5m", "1h"), default="auto")
    parser.add_argument("--seed", help=argparse.SUPPRESS)
    return parser


def main(argv: list[str] | None = None) -> int:
    """Command line entry point."""
    args = _parser().parse_args(argv)
    if args.output.exists():
        print(f"{args.output} exists; choose a new file name", file=sys.stderr)
        return EXIT_ARGS
    if args.instance and not args.db:
        print("--instance only applies to --db", file=sys.stderr)
        return EXIT_ARGS
    try:
        if args.recording is not None:
            messages = read_recording(args.recording)
            document = asyncio.run(_from_recording(messages, args))
        else:
            document = asyncio.run(_from_database(args.db, args))
        data = encode_gzip(document) if args.format == "gzip" else encode_json(document)
    except ExportError as err:
        print(f"Export not possible: {err}", file=sys.stderr)
        return EXIT_ARGS
    except InputError as err:
        print(f"Input error: {err}", file=sys.stderr)
        return EXIT_INPUT
    try:
        with args.output.open("xb") as handle:
            handle.write(data)
    except OSError as err:
        print(f"{args.output}: cannot write ({err.strerror})", file=sys.stderr)
        return EXIT_INPUT
    omitted = document.get("omitted", {})
    print(
        f"Wrote {args.output} ({len(data)} bytes, {len(document.get('devices', []))} devices); "
        f"left out: {sum(omitted.values())} item(s), see 'omitted'. Review before sharing.",
        file=sys.stderr,
    )
    return EXIT_OK


if __name__ == "__main__":
    raise SystemExit(main())
