"""Hysteresis state of the diagnosis engine across restarts.

Per device the engine keeps the last reported level and a level that is waiting for
its next evaluations (``Track``). The reported levels can be rebuilt from the stored
``rating_changed`` events, but not the waiting ones, and not reported levels whose
events the size limit or the retention removed. So the tracks that differ from "normal,
nothing waiting" are kept in ``azd-diagnosis.json`` next to the database.

Writing is kept rare: only after a change, at most once per :data:`SAVE_DELAY_S`, and
on shutdown. After a crash the file may be up to that old; events stored after its
``saved_at`` then win over it (they are newer). Without a database path (replay,
tests) the state lives in memory only. A broken file is set aside, not deleted.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..statefile import load_json, write_atomic
from .rules import Level

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-diagnosis.json"
STATE_VERSION = 1
#: Largest file read; a bigger or broken one is set aside.
MAX_STATE_BYTES = 4 * 1024 * 1024
#: Tracks kept from the file over all instances; more are ignored.
MAX_TRACKS = 20_000
#: Delay of a write after a change: changes in the meantime share it. Ratings run every
#: few minutes, so a waiting level changes often; on shutdown the state is written
#: anyway, and after a crash the stored events still restore the reported levels.
SAVE_DELAY_S = 900.0

_LEVELS = {level.value for level in Level}


@dataclass(slots=True)
class Track:
    """Hysteresis state of one device."""

    confirmed: Level
    candidate: Level | None = None
    count: int = 0

    @property
    def plain(self) -> bool:
        """Normal and nothing waiting: the state of a device without a file entry."""
        return self.confirmed is Level.NORMAL and self.candidate is None

    def to_row(self) -> list[Any]:
        return [self.confirmed.value, self.candidate.value if self.candidate else None, self.count]

    @classmethod
    def from_row(cls, row: Any) -> Track | None:
        if not isinstance(row, list) or len(row) != 3:
            return None
        confirmed, candidate, count = row
        if confirmed not in _LEVELS or (candidate is not None and candidate not in _LEVELS):
            return None
        if not isinstance(count, int) or isinstance(count, bool) or count < 0:
            return None
        return cls(Level(confirmed), Level(candidate) if candidate else None, count)


class TrackFile:
    """``azd-diagnosis.json``: tracks per instance with the time they were written."""

    def __init__(self, snapshot: Callable[[], Mapping[str, Mapping[str, Track]]]) -> None:
        #: Current tracks per instance of the engine (instances rated in this run).
        self._snapshot = snapshot
        self.path: Path | None = None
        #: Loaded but not yet taken over by the engine: instance -> (saved_at, tracks).
        self.kept: dict[str, tuple[int, dict[str, Track]]] = {}
        self.load_error: str | None = None
        self.writes = 0
        self._dirty = False
        self._task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()
        self._now: Callable[[], int] = lambda: 0

    async def load(self, path: Path | None, now: Callable[[], int]) -> None:
        """Read the file (nothing without ``path``)."""
        self.path, self._now = path, now
        self.load_error = await load_json(path, MAX_STATE_BYTES, self._apply, "diagnosis state")

    def _apply(self, data: Any) -> None:
        if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
            raise ValueError("unknown version")
        instances = data.get("instances")
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        now = self._now()
        room = MAX_TRACKS
        for instance_id, entry in instances.items():
            if not isinstance(entry, dict):
                continue
            saved_at, rows = entry.get("saved_at"), entry.get("tracks")
            if not isinstance(saved_at, int) or isinstance(saved_at, bool):
                continue
            tracks: dict[str, Track] = {}
            for ieee, row in (rows if isinstance(rows, dict) else {}).items():
                track = Track.from_row(row)
                if track is not None and room > 0:
                    tracks[str(ieee)] = track
                    room -= 1
            # A clock that ran ahead before the restart must not hide newer events.
            self.kept[str(instance_id)] = (min(saved_at, now), tracks)

    def take(self, instance_id: str) -> tuple[int, dict[str, Track]] | None:
        """The loaded tracks of an instance, once (the engine owns them afterwards)."""
        return self.kept.pop(instance_id, None)

    def forget(self, instance_id: str) -> None:
        """Drop the loaded tracks of a removed instance (the caller marks the change)."""
        self.kept.pop(instance_id, None)

    def _to_dict(self) -> dict[str, Any]:
        now = self._now()
        instances: dict[str, Any] = {}
        for instance_id, (saved_at, tracks) in sorted(self.kept.items()):
            rows = {ieee: t.to_row() for ieee, t in sorted(tracks.items())}
            instances[instance_id] = {"saved_at": saved_at, "tracks": rows}
        for instance_id, current in sorted(self._snapshot().items()):
            rows = {ieee: t.to_row() for ieee, t in sorted(current.items()) if not t.plain}
            instances[instance_id] = {"saved_at": now, "tracks": rows}
        return {"version": STATE_VERSION, "instances": instances}

    def changed(self) -> None:
        """Write after :data:`SAVE_DELAY_S`; changes in the meantime share the write."""
        self._dirty = True
        if self.path is None or self._task is not None:
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        async def later() -> None:
            try:
                await asyncio.sleep(SAVE_DELAY_S)
            finally:
                self._task = None
            await self.save()

        self._task = loop.create_task(later())

    async def save(self) -> None:
        """Write now if anything changed; a failed write is retried with the next one."""
        if self.path is None:
            return
        async with self._lock:
            if not self._dirty:
                return
            self._dirty = False
            text = json.dumps(self._to_dict(), separators=(",", ":"))
            try:
                await asyncio.to_thread(write_atomic, self.path, text)
                self.writes += 1
            except OSError as err:
                self._dirty = True
                _LOGGER.warning("diagnosis state %s not written: %s", self.path, err)

    async def close(self) -> None:
        """Stop the delayed write and write what changed."""
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None
        await self.save()


__all__ = ["STATE_FILE", "Track", "TrackFile"]
