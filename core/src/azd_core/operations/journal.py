"""Journal of the operations: active tasks and the history.

The journal is the file ``azd-operations.json`` next to the history database (like
``azd-recording.json``). It is written atomically shortly after a state change of a
task (changes within a second share one write) and at once when the core stops. At
start the core reads it: tasks that were still waiting or running were interrupted by
a crash or restart; they end as ``cancelled`` with reason ``restart`` and move to the
history. Nothing is restarted automatically. A runtime without a database path
(replay, tests) keeps the journal in memory only (``persistent: false``); if the
database fails to open, the journal file still works.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path
from typing import Any

from ..statefile import load_json, write_atomic
from .model import Task

_LOGGER = logging.getLogger(__name__)

JOURNAL_FILE = "azd-operations.json"
JOURNAL_VERSION = 1
#: Largest journal file read (bytes); a bigger one is set aside as broken.
MAX_JOURNAL_BYTES = 16 * 1024 * 1024


class Journal:
    """Reads and writes the journal file; one write at a time, the newest wins."""

    def __init__(self, path: Path | None) -> None:
        self.path = path
        self.load_error: str | None = None
        self._lock = asyncio.Lock()
        self._pending: dict[str, Any] | None = None

    @property
    def persistent(self) -> bool:
        return self.path is not None

    async def load(self) -> tuple[list[Task], list[Task]]:
        """``(active, history)`` from the file; a broken file is set aside, not deleted."""
        found: tuple[list[Task], list[Task]] = ([], [])

        def apply(data: Any) -> None:
            nonlocal found
            if not isinstance(data, dict) or data.get("version") != JOURNAL_VERSION:
                raise ValueError("unknown journal version")
            active = [Task.from_dict(t) for t in _list(data.get("active"))]
            found = (active, [Task.from_dict(t) for t in _list(data.get("history"))])

        error = await load_json(self.path, MAX_JOURNAL_BYTES, apply, "operations journal")
        self.load_error = error or self.load_error
        return found

    async def save(self, active: list[Task], history: list[Task]) -> None:
        """Write both lists; concurrent calls collapse into the newest state."""
        if self.path is None:
            return
        self._pending = {
            "version": JOURNAL_VERSION,
            "active": [t.to_dict() for t in active],
            "history": [t.to_dict() for t in history],
        }
        async with self._lock:
            data, self._pending = self._pending, None
            if data is None:
                return  # a later call already wrote this state
            try:
                # Encoding a long history takes a while: not on the event loop.
                await asyncio.to_thread(_write, self.path, data)
            except OSError as err:
                _LOGGER.warning("writing the operations journal failed: %s", err)


def _list(value: Any) -> list[Any]:
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValueError("list expected")
    return value


def _write(path: Path, data: dict[str, Any]) -> None:
    write_atomic(path, json.dumps(data, separators=(",", ":")))
