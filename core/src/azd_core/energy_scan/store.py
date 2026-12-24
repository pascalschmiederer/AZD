"""Persistent state of the energy scan: ``azd-energy-scan.json`` next to the database.

It holds the stored scans of every instance, the installation id for the
operation marker and the journal of interventions: before AZD stops
Zigbee2MQTT it writes the original service state and the planned change, synced to
disk; it updates the stage on every step and removes the entry only when Zigbee2MQTT
is back (or was stopped before and stays stopped). A start that finds an entry knows
that a scan was interrupted and restarts what AZD stopped. Without a database
path (replay, tests) the state lives in memory only. The file is plain JSON and is
moved together with ``azd.db`` when the operating mode changes.
"""

from __future__ import annotations

import asyncio
import json
import logging
import secrets
from pathlib import Path
from typing import Any

from ..statefile import load_json, write_atomic

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-energy-scan.json"
STATE_VERSION = 1
#: Largest file read; a bigger or broken one is set aside, not deleted.
MAX_STATE_BYTES = 8 * 1024 * 1024


class ScanStore:
    """Scans, interventions and installation id; every change is written at once."""

    def __init__(self, path: Path | None) -> None:
        self.path = path
        self.load_error: str | None = None
        self.installation_id = secrets.token_hex(8)
        #: Scans of all instances, oldest first.
        self.scans: list[dict[str, Any]] = []
        #: instance id -> intervention entry (at most one scan per instance runs).
        self.interventions: dict[str, dict[str, Any]] = {}
        #: instance id -> last measured interruption of Zigbee2MQTT in ms.
        self.last_interruption: dict[str, int] = {}
        self._lock = asyncio.Lock()

    @property
    def persistent(self) -> bool:
        return self.path is not None

    async def load(self) -> None:
        found = False

        def apply(data: Any) -> None:
            nonlocal found
            found = True
            if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
                raise ValueError("unknown version")
            installation = data.get("installation_id")
            if isinstance(installation, str) and 8 <= len(installation) <= 64:
                self.installation_id = installation
            self.scans = [s for s in _list(data.get("scans")) if _valid_scan(s)]
            self.interventions = {
                str(k): v
                for k, v in _dict(data.get("interventions")).items()
                if isinstance(v, dict) and isinstance(v.get("task_id"), str)
            }
            self.last_interruption = {
                str(k): v
                for k, v in _dict(data.get("last_interruption")).items()
                if isinstance(v, int) and not isinstance(v, bool) and v >= 0
            }

        error = await load_json(self.path, MAX_STATE_BYTES, apply, "energy scan state")
        self.load_error = error or self.load_error
        if self.path is not None and not found and error is None:
            try:
                await self.save()  # keep the installation id from now on
            except OSError as err:  # a start never fails on the state file
                self.load_error = f"{type(err).__name__}: {err}"
                _LOGGER.warning("energy scan state %s not written: %s", self.path, err)

    async def save(self) -> None:
        """Write the whole state and sync it; raises ``OSError`` if that fails."""
        if self.path is None:
            return
        data = {
            "version": STATE_VERSION,
            "installation_id": self.installation_id,
            "scans": self.scans,
            "interventions": self.interventions,
            "last_interruption": self.last_interruption,
        }
        async with self._lock:
            await asyncio.to_thread(
                write_atomic, self.path, json.dumps(data, separators=(",", ":"))
            )

    def of(self, instance_id: str) -> list[dict[str, Any]]:
        """Scans of one instance, newest first."""
        return [s for s in reversed(self.scans) if s["instance_id"] == instance_id]

    def find(self, scan_id: str) -> dict[str, Any] | None:
        return next((s for s in self.scans if s["id"] == scan_id), None)


def _valid_scan(scan: Any) -> bool:
    return (
        isinstance(scan, dict)
        and isinstance(scan.get("id"), str)
        and isinstance(scan.get("instance_id"), str)
        and isinstance(scan.get("at"), int)
        and isinstance(scan.get("values"), dict)
    )


def _list(value: Any) -> list[Any]:
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValueError("list expected")
    return value


def _dict(value: Any) -> dict[str, Any]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("object expected")
    return value
