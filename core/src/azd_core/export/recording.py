"""Full recording (docs/API.md, "Capture").

While a recording runs, the raw observations of all instances (or of chosen devices)
are spared from retention and the size limit, so that they can be exported later as a
test data set. Limits (user decision of 2026-12-23): duration 24 h by default, at most
7 days; size at most half of the database limit. At a limit the recording stops,
reports it (event ``recording_stopped`` and status) and keeps what it has. Afterwards
the data stay protected until they are exported (``recording/export``) or discarded
(``recording/discard``), at most 7 days; then the normal retention applies again.
Discarding deletes nothing at once; it only hands the data back to the retention.

The state lives in ``azd-recording.json`` next to the database, so a recording
survives a restart of Home Assistant. Without a database
(memory fallback) it is kept in memory only (``persistent: false``).
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Mapping
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError
from ..model import (
    Certainty,
    DiagnosticEvent,
    EventType,
    ModelError,
    Resolution,
    StatsQuery,
    normalize_ieee,
    validate_instance_id,
)
from ..statefile import load_json, state_path, write_atomic

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-recording.json"
STATE_VERSION = 1
HOUR_MS = 3_600_000
DEFAULT_DURATION_H = 24
MAX_DURATION_H = 7 * 24
#: How long stopped data stay protected at most.
KEEP_MS = 7 * 24 * HOUR_MS
#: Interval of the limit check.
CHECK_INTERVAL_S = 60.0
#: Assumed size of one raw observation without a database (memory fallback).
MEMORY_ROW_BYTES = 100
MAX_DEVICES = 5_000
#: The protected range of a running recording ends far in the future.
_OPEN_END = 2**62


@dataclass(slots=True)
class RecordingState:
    """Persisted state; ``state`` is ``idle``, ``recording`` or ``stopped``."""

    state: str = "idle"
    started_at: int | None = None
    ends_at: int | None = None
    stopped_at: int | None = None
    stop_reason: str | None = None
    #: ``None`` = all devices of all instances, else ``[instance_id, ieee]`` pairs.
    devices: list[list[str]] | None = None
    max_bytes: int = 0
    keep_until: int | None = None
    #: Instances whose complete recording was exported (release once all are).
    exported: list[str] = field(default_factory=list)
    #: Outcome of the previous recording after it was handed back to the retention.
    last: dict[str, Any] | None = field(default=None)


def _parse_state(data: object) -> RecordingState:
    if not isinstance(data, Mapping) or data.get("version") != STATE_VERSION:
        raise ValueError("unknown recording state version")
    state = RecordingState()
    for key in RecordingState.__slots__:
        if key in data:
            setattr(state, key, data[key])
    if state.state not in ("idle", "recording", "stopped"):
        raise ValueError("unknown recording state")
    if state.devices is not None:
        if not isinstance(state.devices, list):
            raise ValueError("devices must be a list")
        state.devices = [[validate_instance_id(i), normalize_ieee(e)] for i, e in state.devices]
    for key in ("started_at", "ends_at", "stopped_at", "keep_until", "max_bytes"):
        value = getattr(state, key)
        if value is not None and (isinstance(value, bool) or not isinstance(value, int)):
            raise ValueError(f"{key} must be an integer")
    if not isinstance(state.max_bytes, int) or state.max_bytes < 0:
        raise ValueError("max_bytes must be a non-negative integer")
    required = {
        "idle": (),
        "recording": ("started_at", "ends_at"),
        "stopped": ("started_at", "stopped_at", "keep_until"),
    }[state.state]
    for key in required:
        if getattr(state, key) is None:
            raise ValueError(f"{key} is missing for state {state.state}")
    if state.stop_reason is not None and not isinstance(state.stop_reason, str):
        raise ValueError("stop_reason must be text")
    if not isinstance(state.exported, list) or not all(isinstance(i, str) for i in state.exported):
        raise ValueError("exported must be a list of instance ids")
    if state.last is not None and not isinstance(state.last, dict):
        raise ValueError("last must be an object")
    return state


class FullRecording:
    """Start, stop, limits and protection of the full recording of one core."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self.state = RecordingState()
        self._lock = asyncio.Lock()
        self.load_error: str | None = None

    # -- persistence ----------------------------------------------------------------------

    @property
    def path(self) -> Path | None:
        """State file next to the database, ``None`` without one."""
        return state_path(self.core.services.storage, STATE_FILE)

    async def load(self) -> None:
        """Read the state at start and protect the recorded range before any cleanup."""

        def apply(data: Any) -> None:
            self.state = _parse_state(data)

        # A broken file must not stop the core; the reason is shown in the status. The
        # file is set aside so that a new recording cannot overwrite it.
        error = await load_json(self.path, None, apply, "recording state")
        self.load_error = error or self.load_error
        self._apply()

    async def _save(self) -> None:
        path = self.path
        if path is None:
            return
        data = {"version": STATE_VERSION, **asdict(self.state)}
        await asyncio.to_thread(write_atomic, path, json.dumps(data, indent=1))

    def _apply(self) -> None:
        protect = getattr(self.core.services.storage, "set_protected", None)
        if protect is None:
            return
        state = self.state
        if state.state == "idle" or state.started_at is None:
            protect(())
            return
        end = state.stopped_at + 1 if state.stopped_at is not None else _OPEN_END
        devices = None
        if state.devices is not None:
            devices = frozenset((i, e) for i, e in state.devices)
        protect(((state.started_at, end, devices),))

    # -- commands -------------------------------------------------------------------------

    def _max_bytes(self) -> int:
        return self.core.config.storage.max_size_mb * 1024 * 1024 // 2

    async def start(self, params: Mapping[str, Any]) -> dict[str, Any]:
        """``recording/start``."""
        duration = params.get("duration_h", DEFAULT_DURATION_H)
        if isinstance(duration, bool) or not isinstance(duration, int):
            raise ApiInputError(f"duration_h must be an integer 1..{MAX_DURATION_H}")
        if not 1 <= duration <= MAX_DURATION_H:
            raise ApiInputError(f"duration_h must be an integer 1..{MAX_DURATION_H}")
        devices = _devices(params.get("devices"), self.core)
        async with self._lock:
            if self.state.state != "idle":
                raise ApiInputError(
                    "a recording exists; stop it and export or discard it before a new one"
                )
            now = self.core.services.clock.now_ms()
            self.state = RecordingState(
                state="recording",
                started_at=now,
                ends_at=now + duration * HOUR_MS,
                devices=devices,
                max_bytes=self._max_bytes(),
                last=self.state.last,
            )
            self._apply()
            await self._save()
        return await self.status()

    async def stop(self, reason: str = "manual") -> dict[str, Any]:
        """``recording/stop`` and the limits; keeps the data protected for 7 days."""
        async with self._lock:
            if self.state.state != "recording":
                raise ApiInputError("no recording is running")
            await self._stop(reason)
        return await self.status()

    async def _stop(self, reason: str) -> None:
        now = self.core.services.clock.now_ms()
        self.state.state = "stopped"
        # After a downtime the range ends at the planned end, not at the late check.
        ends_at = self.state.ends_at
        self.state.stopped_at = min(now, ends_at) if ends_at is not None else now
        self.state.stop_reason = reason
        self.state.keep_until = now + KEEP_MS
        self._apply()
        await self._save()
        if reason in ("duration", "size"):
            for instance in self.core.config.instances:
                event = DiagnosticEvent(
                    instance_id=instance.id,
                    type=EventType.RECORDING_STOPPED,
                    at=now,
                    certainty=Certainty.OBSERVED,
                    summary=f"The full recording stopped at its {reason} limit; data are kept.",
                    details={"reason": reason},
                )
                await self.core.services.storage.append_events([event])
                self.core.services.events.publish(event)

    async def release(self, outcome: str) -> dict[str, Any]:
        """``recording/discard``: hand the data back to the retention."""
        async with self._lock:
            if self.state.state == "idle":
                raise ApiInputError("there is no recording")
            await self._release(outcome)
        return await self.status()

    async def mark_exported(self, started_at: int, instance_id: str) -> bool:
        """Note a complete export of one instance; release once every instance is done.

        ``started_at`` identifies the recording the export was made from: a recording
        discarded and restarted during a long export is left alone. Returns whether the
        data were handed back to the retention.
        """
        async with self._lock:
            state = self.state
            if state.state != "stopped" or state.started_at != started_at:
                return False
            if instance_id not in state.exported:
                state.exported.append(instance_id)
            if set(self.instances()) - set(state.exported):
                await self._save()
                return False
            await self._release("exported")
            return True

    def count_instance(self, instance_id: str) -> int:
        """Devices of the instance chosen for the recording, and its export mark."""
        state = self.state
        chosen = sum(i == instance_id for i, _e in state.devices or ())
        return chosen + (instance_id in state.exported)

    def instance_ids(self) -> set[str]:
        return {i for i, _e in self.state.devices or ()} | set(self.state.exported)

    async def remove_instance(self, instance_id: str) -> int:
        """A deleted instance leaves the recording (its raw rows go with its data).

        A recording of chosen devices that only had devices of this instance has
        nothing left to protect and is handed back to the retention (as discarded).
        """
        async with self._lock:
            removed = self.count_instance(instance_id)
            if not removed:
                return 0
            state = self.state
            if instance_id in state.exported:
                state.exported.remove(instance_id)
            if state.devices is not None:
                state.devices = [pair for pair in state.devices if pair[0] != instance_id]
                if not state.devices and state.state != "idle":
                    await self._release("discarded")
                    return removed
            self._apply()
            await self._save()
            return removed

    def instances(self) -> list[str]:
        """Instances the recording covers."""
        if self.state.devices is not None:
            return sorted({i for i, _e in self.state.devices})
        return [instance.id for instance in self.core.config.instances]

    async def _release(self, outcome: str) -> None:
        now = self.core.services.clock.now_ms()
        previous = self.state
        self.state = RecordingState(
            last={
                "outcome": outcome,
                "started_at": previous.started_at,
                "stopped_at": previous.stopped_at or now,
                "stop_reason": previous.stop_reason or outcome,
                "released_at": now,
            }
        )
        self._apply()
        await self._save()

    def range(self) -> tuple[int, int, dict[str, list[str]] | None]:
        """Start, end and the devices per instance of the recording (for its export)."""
        state = self.state
        if state.state == "idle" or state.started_at is None:
            raise ApiInputError("there is no recording to export")
        if state.stopped_at is not None:
            end = state.stopped_at + 1
        else:
            end = self.core.services.clock.now_ms() + 1
        if state.devices is None:
            return state.started_at, end, None
        per_instance: dict[str, list[str]] = {}
        for instance_id, ieee in state.devices:
            per_instance.setdefault(instance_id, []).append(ieee)
        return state.started_at, end, per_instance

    # -- limits ---------------------------------------------------------------------------

    async def usage(self) -> dict[str, int]:
        """Raw observations of the recorded range and their estimated size in bytes."""
        state = self.state
        if state.state == "idle" or state.started_at is None:
            return {"observations": 0, "bytes": 0}
        if not self.core.storage_is_ready:
            return {"observations": 0, "bytes": 0}
        storage = self.core.services.storage
        count_protected = getattr(storage, "count_protected", None)
        if count_protected is not None:
            count = int(await count_protected())
        else:
            count = await self._count_from_statistics()
        stats = storage.stats()
        rows = stats.get("rows")
        used = stats.get("used_bytes")
        per_row = MEMORY_ROW_BYTES
        if isinstance(rows, Mapping) and isinstance(used, int):
            total = sum(v for v in rows.values() if isinstance(v, int))
            per_row = max(1, used // max(1, total))
        return {"observations": count, "bytes": count * per_row}

    async def _count_from_statistics(self) -> int:
        """Without a database: count from the 5-minute values (memory fallback)."""
        state = self.state
        assert state.started_at is not None
        now = self.core.services.clock.now_ms()
        end = state.stopped_at + 1 if state.stopped_at is not None else now + 1
        wanted = None
        if state.devices is not None:
            wanted = {(i, e) for i, e in state.devices}
        count = 0
        storage = self.core.services.storage
        for instance in self.core.config.instances:
            cursor = None
            while True:
                result = await storage.query_stats(
                    StatsQuery(
                        instance_id=instance.id,
                        start=state.started_at,
                        end=max(end, state.started_at + 1),
                        resolution=Resolution.FIVE_MINUTES,
                        cursor=cursor,
                    )
                )
                for series in result["series"]:
                    if wanted is None or (instance.id, series["ieee"]) in wanted:
                        count += int(series["summary"]["count"])
                cursor = result.get("next_cursor")
                if cursor is None:
                    break
        return count

    async def check(self) -> None:
        """Stop at a limit and hand old data back to the retention (every minute)."""
        async with self._lock:
            state = self.state
            now = self.core.services.clock.now_ms()
            if state.state == "recording":
                if state.ends_at is not None and now >= state.ends_at:
                    await self._stop("duration")
                    return
                # A database limit lowered since the start counts at once.
                limit = min(state.max_bytes or self._max_bytes(), self._max_bytes())
                if (await self.usage())["bytes"] >= limit > 0:
                    await self._stop("size")
            elif (
                state.state == "stopped"
                and state.keep_until is not None
                and now >= state.keep_until
            ):
                await self._release("expired")

    async def run(self) -> None:
        """Background task: check the limits until cancelled."""
        await self.core.storage_ready()
        while True:
            try:
                await self.check()
            except Exception:
                _LOGGER.exception("full recording check failed")
            await asyncio.sleep(CHECK_INTERVAL_S)

    async def status(self) -> dict[str, Any]:
        """``recording/status``: state, limits and space used."""
        state = self.state
        usage: dict[str, int | None]
        try:
            usage = dict(await self.usage())
        except Exception:
            _LOGGER.exception("recording usage failed")
            usage = {"observations": None, "bytes": None}
        return {
            "state": state.state,
            "started_at": state.started_at,
            "ends_at": state.ends_at,
            "stopped_at": state.stopped_at,
            "stop_reason": state.stop_reason,
            "keep_until": state.keep_until,
            "devices": state.devices,
            "exported": list(state.exported),
            "max_bytes": min(state.max_bytes or self._max_bytes(), self._max_bytes()),
            "used_bytes": usage["bytes"],
            "observations": usage["observations"],
            "persistent": self.path is not None,
            "load_error": self.load_error,
            "last": state.last,
            "limits": {
                "default_duration_h": DEFAULT_DURATION_H,
                "max_duration_h": MAX_DURATION_H,
                "keep_days": KEEP_MS // (24 * HOUR_MS),
            },
        }


def _devices(raw: object, core: Core) -> list[list[str]] | None:
    """``[{instance_id, ieee}, ...]`` -> sorted pairs; ``None`` = everything."""
    if raw is None:
        return None
    if not isinstance(raw, list) or not 0 < len(raw) <= MAX_DEVICES:
        raise ApiInputError(f"devices must be a list of 1..{MAX_DEVICES} objects")
    pairs = set()
    for item in raw:
        if not isinstance(item, Mapping):
            raise ApiInputError("each device must be an object {instance_id, ieee}")
        instance_id = item.get("instance_id")
        if not isinstance(instance_id, str) or core.config.instance(instance_id) is None:
            raise ApiInputError(f"unknown instance {instance_id!r}")
        try:
            pairs.add((instance_id, normalize_ieee(item.get("ieee"))))
        except ModelError as err:
            raise ApiInputError(str(err)) from err
    return [list(p) for p in sorted(pairs)]
