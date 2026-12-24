"""A complete replay runtime: one core in replay mode fed from a file.

Used by the command line (``python -m azd_core``) and the tests, so both build the
same runtime and a data set gives the same results everywhere: replay clock
instead of wall clock, in-memory history (nothing is written to a database), no
connector and a transport that refuses to send. Home Assistant has no replay mode.
"""

from __future__ import annotations

import math
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

from .adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from .adapters.memory import MemoryConfigStore, MemoryStorage
from .adapters.replay import (
    REPLAY_BASE_MS,
    DatasetInfo,
    RecordedMessage,
    ReplayClock,
    ReplayTransport,
    StepHandler,
    StoredBatch,
    load_replay,
    stored_batches,
)
from .adapters.replay_stored import StoredPoint
from .api import ApiUnavailableError
from .config import CONFIG_SCHEMA_VERSION, CoreConfig, parse_config
from .ingest.contract import EVENTS_TOPIC
from .model import DeviceKey, Observation, ObservationKind, Provenance, Quality
from .runtime import Core, CoreServices, RuntimeMode

#: Fixed id of the replay instance, so that links and summaries match across runs.
REPLAY_INSTANCE_ID = "00000000-0000-4000-8000-000000000001"
REPLAY_INSTANCE_NAME = "Replay"
#: In-memory history of a replay (the large data set stays well below).
REPLAY_MAX_OBSERVATIONS = 1_000_000
REPLAY_MAX_EVENTS = 100_000
#: Commands that change the storage configuration are refused in replay. The
#: full recording protects stored raw data of a live network; a replay has none to
#: protect, so it is refused on the server too, not only in the interface.
REPLAY_BLOCKED_COMMANDS = (
    "storage/settings/update",
    "recording/start",
    "recording/stop",
    "recording/discard",
    "recording/export",
)


@dataclass(slots=True)
class ReplaySession:
    """A built, not yet started replay: ``await core.start()``, then ``transport.run()``."""

    core: Core
    transport: ReplayTransport
    clock: ReplayClock
    info: DatasetInfo
    path: Path


def parse_speed(text: str) -> float | None:
    """``max`` (as fast as possible), ``realtime`` (= 1) or a positive factor like ``10``."""
    value = text.strip().lower()
    if value == "max":
        return None
    if value == "realtime":
        return 1.0
    try:
        factor = float(value)
    except ValueError:
        raise ValueError(f"speed {text!r}: max, realtime or a positive number") from None
    if not math.isfinite(factor) or factor <= 0:
        raise ValueError(f"speed {text!r}: max, realtime or a positive number")
    return factor


def parse_start(text: str, now: Callable[[], float] = time.time) -> int | None:
    """``base`` (default: fixed base for relative data), ``now``, ISO 8601 or UTC ms."""
    value = text.strip()
    if value in ("", "base"):
        return None
    if value == "now":
        return int(now() * 1000)
    if value.isdigit():
        return int(value)
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        raise ValueError(f"start {text!r}: base, now, ISO 8601 with zone or UTC ms") from None
    if moment.tzinfo is None:
        raise ValueError(f"start {text!r} needs a time zone, e.g. 2026-12-22T15:00:00Z")
    return int(moment.timestamp() * 1000)


def default_config(base_topic: str) -> dict[str, Any]:
    """Configuration with the single replay instance."""
    return {
        "schema_version": CONFIG_SCHEMA_VERSION,
        "instances": [
            {"id": REPLAY_INSTANCE_ID, "name": REPLAY_INSTANCE_NAME, "base_topic": base_topic}
        ],
    }


def detect_base_topic(messages: list[RecordedMessage]) -> str:
    """Base topic of a recording: from ``bridge/info`` or the collector topic."""
    for suffix in ("/bridge/info", "/" + EVENTS_TOPIC, "/bridge/state", "/bridge/devices"):
        for message in messages:
            if message.topic.endswith(suffix):
                return message.topic.removesuffix(suffix)
    return "zigbee2mqtt"


def build_replay(
    path: Path,
    *,
    speed: float | None = None,
    step: StepHandler | None = None,
    start: int | None = None,
    config_data: Mapping[str, Any] | None = None,
) -> ReplaySession:
    """Load ``path`` and assemble the replay core (raises ``ReplayFileError``/``ConfigError``).

    ``speed`` ``None`` = as fast as possible, else a factor of real time; ``step`` is
    awaited before each message; ``start`` moves the data (see ``load_replay``).
    ``config_data`` replaces the single default instance (every instance gets the file).
    """
    messages, info = load_replay(path, start=start)
    config: CoreConfig = parse_config(
        dict(config_data)
        if config_data is not None
        else default_config(detect_base_topic(messages))
    )
    batches = stored_batches(info.stored)
    first = [t for t in (messages[0].received_at if messages else None,) if t is not None]
    first += [batches[0].at] if batches else []
    clock = ReplayClock(min(first) if first else REPLAY_BASE_MS)
    storage = MemoryStorage(max_observations=REPLAY_MAX_OBSERVATIONS, max_events=REPLAY_MAX_EVENTS)
    services = CoreServices(
        clock=clock,
        storage=storage,
        config_store=MemoryConfigStore(config.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
    )
    core = Core(RuntimeMode.REPLAY, config, services)
    for name in REPLAY_BLOCKED_COMMANDS:
        core.api.replace_handler(name, _refused_in_replay)
    instance_ids = [instance.id for instance in config.instances]

    async def store(batch: StoredBatch) -> None:
        # Stored data of an export: every instance gets them, like the messages.
        for instance_id in instance_ids:
            storage.import_aggregates(batch.aggregates, instance_id)
            await core.import_observations(
                instance_id, [_observation(instance_id, point) for point in batch.points]
            )

    transport = ReplayTransport(
        messages,
        clock=clock,
        speed=speed,
        step=step,
        stored=batches,
        on_stored=store if batches else None,
    )
    for instance in config.instances:
        core.attach_transport(instance.id, transport)
    return ReplaySession(core, transport, clock, info, path)


#: Method of observations taken from an export (provenance and method are not exported).
IMPORTED_METHOD = "export_import"
#: Provenance by kind, as the normalizer sets it; hop counts below.
_COORDINATOR_KINDS = frozenset(
    {
        ObservationKind.LINK_QUALITY,
        ObservationKind.SIGNAL_STRENGTH,
        ObservationKind.LAST_HOP,
        ObservationKind.ROUTE_RECORD,
        ObservationKind.JOIN_PARENT,
        ObservationKind.SEND_STATUS,
    }
)


def _observation(instance_id: str, point: StoredPoint) -> Observation:
    """An observation of the export: provenance from its kind (not exported).

    Estimated hop counts (assumed initial radius) are the only ones of limited quality;
    the routing must not take them for measured ones.
    """
    if point.kind is ObservationKind.HOP_COUNT:
        provenance = Provenance.DERIVED if point.quality is Quality.GOOD else Provenance.ESTIMATED
    elif point.kind in _COORDINATOR_KINDS:
        provenance = Provenance.COORDINATOR
    else:
        provenance = Provenance.MEASURED
    return Observation(
        DeviceKey(instance_id, point.ieee),
        point.kind,
        point.at,
        point.value,
        point.unit,
        provenance,
        IMPORTED_METHOD,
        point.quality,
        point.unavailable_reason,
    )


async def _refused_in_replay(params: Mapping[str, Any]) -> None:
    raise ApiUnavailableError(
        "replay: configuration changes and the full recording are not available"
    )
