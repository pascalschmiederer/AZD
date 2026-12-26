"""Availability changes of the devices as the backend reports them, past outages, and the
devices known so far.

The inventory only knows the present state of a device. This log keeps each change
between ``online`` and ``offline``, so an outage stays known after the device is back.
AZD sets no minimum duration: the backend decides by its own timeouts what is offline.

Times in which nobody watched (AZD or the backend not running, broker connection down)
are kept as blind spots. They never count as an outage. A state found right after one
may be older or only a consequence of it, so an outage that starts there is not claimed
once it is over; the change itself stays in the log.

The known devices are kept by IEEE address, so one that is gone from the inventory without
having been removed there is noticed, also after a restart (``missing``). It stays listed
until it is back or the user confirms it.

Kept in ``azd-availability.json`` next to the database, as long as the 5-minute values.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .statefile import load_json, state_path, write_atomic

if TYPE_CHECKING:
    from .runtime import Core

_LOGGER = logging.getLogger(__name__)

STATE_FILE = "azd-availability.json"
STATE_VERSION = 1
MAX_STATE_BYTES = 32 * 1024 * 1024
#: Devices per instance and changes per device; the oldest changes go first.
MAX_DEVICES = 10_000
MAX_CHANGES = 500
#: Blind spots per instance.
MAX_BLIND = 500
#: After a blind spot the backend reports every device again; changes within this time
#: belong to it.
GRACE_MS = 60_000
#: Changes of this time share one write.
SAVE_DELAY_S = 60.0
DAY_MS = 86_400_000
#: A device gone from the inventory this long after its removal was reported is removed,
#: not missing.
REMOVAL_MS = 10 * 60_000
#: Interview states with which a device belongs to the network (``None``: not reported).
#: A pairing that failed is no known device.
_JOINED = (None, "SUCCESSFUL")


@dataclass(frozen=True, slots=True)
class Outage:
    """One time a device was reported offline."""

    start: int
    #: ``None`` while it lasts.
    end: int | None
    #: Without the blind spots in it.
    duration_ms: int


@dataclass(slots=True)
class KnownDevice:
    """A device that is or was in the inventory."""

    name: str
    #: When it was found gone; ``None`` while it is in the inventory.
    missing_since: int | None = None


@dataclass(slots=True)
class _Instance:
    #: IEEE -> device of the inventory, kept over restarts.
    known: dict[str, KnownDevice] = field(default_factory=dict)
    #: IEEE -> changes ``(at, state)``, oldest first.
    changes: dict[str, list[tuple[int, str]]] = field(default_factory=dict)
    #: Closed blind spots ``(start, end)``, oldest first.
    blind: list[tuple[int, int]] = field(default_factory=list)
    #: Start of the open blind spot.
    blind_since: int | None = None


def _is_time(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


class AvailabilityLog:
    """Availability changes of every instance."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self._instances: dict[str, _Instance] = {}
        self._path: Path | None = None
        self._dirty = False
        self._task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()
        #: Reported removals ``(instance, IEEE) -> at``; the inventory follows shortly.
        self._removed: dict[tuple[str, str], int] = {}
        self._listeners: list[Callable[[str], None]] = []

    def _now(self) -> int:
        return self.core.services.clock.now_ms()

    # -- lifecycle ------------------------------------------------------------------------

    async def load(self, alive_at: int | None) -> None:
        """Read the file; AZD was not running since ``alive_at`` (its last heartbeat)."""
        self._path = state_path(self.core.services.storage, STATE_FILE)
        await load_json(self._path, MAX_STATE_BYTES, self._apply, "availability log")
        now = self._now()
        for entry in self._instances.values():
            if entry.blind_since is None:
                entry.blind_since = min(alive_at, now) if alive_at is not None else now

    def _apply(self, data: Any) -> None:
        if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
            raise ValueError("unknown version")
        instances = data.get("instances")
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        loaded: dict[str, _Instance] = {}
        for instance_id, raw in instances.items():
            entry = loaded[str(instance_id)] = _Instance()
            for ieee, rows in list(raw["changes"].items())[:MAX_DEVICES]:
                entry.changes[str(ieee)] = [
                    (at, state)
                    for at, state in rows[-MAX_CHANGES:]
                    if _is_time(at) and state in ("online", "offline")
                ]
            entry.blind = [
                (a, b) for a, b in raw["blind"][-MAX_BLIND:] if _is_time(a) and _is_time(b)
            ]
            for ieee, (name, gone) in list(raw.get("known", {}).items())[:MAX_DEVICES]:
                entry.known[str(ieee)] = KnownDevice(str(name), gone if _is_time(gone) else None)
            since = raw.get("blind_since")
            entry.blind_since = since if _is_time(since) else None
        self._instances = loaded

    async def close(self) -> None:
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None
        await self._save()

    def subscribe(self, listener: Callable[[str], None]) -> Callable[[], None]:
        """Call ``listener(instance_id)`` after every change; returns the way out."""
        self._listeners.append(listener)

        def stop() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return stop

    def _changed(self, instance_id: str) -> None:
        self._dirty = True
        for listener in list(self._listeners):
            try:
                listener(instance_id)
            except Exception:
                _LOGGER.exception("availability listener failed")
        if self._path is None or self._task is not None:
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
            await self._save()

        self._task = loop.create_task(later())

    async def _save(self) -> None:
        async with self._lock:
            if self._path is None or not self._dirty:
                return
            self._dirty = False
            self._prune()
            data = {
                "version": STATE_VERSION,
                "instances": {
                    i: {
                        "changes": e.changes,
                        "blind": e.blind,
                        "blind_since": e.blind_since,
                        "known": {k: (d.name, d.missing_since) for k, d in e.known.items()},
                    }
                    for i, e in self._instances.items()
                },
            }
            text = json.dumps(data, separators=(",", ":"))
            try:
                await asyncio.to_thread(write_atomic, self._path, text)
            except OSError as err:
                self._dirty = True
                _LOGGER.warning("availability log %s not written: %s", self._path, err)

    def _prune(self) -> None:
        """Drop what is older than the retention; the last state of a device stays."""
        oldest = self._now() - self.core.config.storage.rollup_5m_retention_days * DAY_MS
        for instance_id, entry in self._instances.items():
            devices = self.core.inventory(instance_id).devices if self._known(instance_id) else {}
            entry.blind = [b for b in entry.blind if b[1] >= oldest]
            for ieee, rows in list(entry.changes.items()):
                # A change counts until the next one: keep the last one before the limit.
                first = max((n for n, row in enumerate(rows) if row[0] < oldest), default=0)
                del rows[:first]
                if devices and ieee not in devices and (not rows or rows[-1][0] < oldest):
                    del entry.changes[ieee]

    def _known(self, instance_id: str) -> bool:
        return self.core.config.instance(instance_id) is not None

    # -- data of a removed instance ---------------------------------------------------------

    def count_instance(self, instance_id: str) -> int:
        entry = self._instances.get(instance_id)
        if entry is None:
            return 0
        return sum(len(rows) for rows in entry.changes.values()) + len(entry.known)

    def instance_ids(self) -> set[str]:
        return {i for i, e in self._instances.items() if e.changes or e.known}

    async def remove_instance(self, instance_id: str) -> int:
        count = self.count_instance(instance_id)
        if self._instances.pop(instance_id, None) is not None:
            self._dirty = True
            await self._save()
        return count

    # -- input ------------------------------------------------------------------------------

    def pause(self, instance_id: str, at: int) -> None:
        """From ``at`` nobody reports changes; no effect in an open blind spot."""
        entry = self._instances.setdefault(instance_id, _Instance())
        if entry.blind_since is None:
            entry.blind_since = at
            self._changed(instance_id)

    def resume(self, instance_id: str, at: int) -> None:
        """The backend is there (again)."""
        entry = self._instances.setdefault(instance_id, _Instance())
        if entry.blind_since is not None:
            entry.blind.append((entry.blind_since, max(at, entry.blind_since)))
            del entry.blind[:-MAX_BLIND]
            entry.blind_since = None
            self._changed(instance_id)

    def on_backend_state(self, instance_id: str, state: str | None, now: int) -> None:
        """The backend said ``online`` or ``offline``."""
        if state == "online":
            self.resume(instance_id, now)
        elif state == "offline":
            self.pause(instance_id, now)

    def observe(self, instance_id: str, ieee: str, found: tuple[str, int] | None) -> None:
        """Take the present ``(state, at)`` of a device; only a change is kept."""
        if found is None:
            return
        state, at = found
        entry = self._instances.setdefault(instance_id, _Instance())
        rows = entry.changes.get(ieee)
        if rows is None:
            if len(entry.changes) >= MAX_DEVICES:
                return
            rows = entry.changes[ieee] = []
        if rows and rows[-1][1] == state:
            return
        # Never before the change known last (a clock that was set back).
        rows.append((max(at, rows[-1][0]) if rows else at, state))
        del rows[:-MAX_CHANGES]
        self._changed(instance_id)

    # -- known devices ------------------------------------------------------------------------

    def take_inventory(
        self,
        instance_id: str,
        devices: Mapping[str, Mapping[str, Any]],
        now: int,
        *,
        gone_is_removed: bool = False,
    ) -> None:
        """Compare the complete inventory with the known devices.

        ``gone_is_removed``: the source only loses a device when the user removes it.
        """
        if not devices:
            return  # Not even a coordinator: no inventory to compare with.
        entry = self._instances.setdefault(instance_id, _Instance())
        changed = False
        for ieee, record in devices.items():
            if record.get("type") == "Coordinator":
                continue
            known = entry.known.get(ieee)
            name = str(record.get("name") or ieee)
            if known is None:
                if record.get("interview_state") not in _JOINED or len(entry.known) >= MAX_DEVICES:
                    continue
                entry.known[ieee] = KnownDevice(name)
            elif known.name != name or known.missing_since is not None:
                known.name, known.missing_since = name, None
            else:
                continue
            changed = True
        for ieee, known in list(entry.known.items()):
            if ieee in devices or known.missing_since is not None:
                continue
            removed_at = self._removed.pop((instance_id, ieee), None)
            if gone_is_removed or (removed_at is not None and now - removed_at < REMOVAL_MS):
                del entry.known[ieee]
            else:
                known.missing_since = now
            changed = True
        if changed:
            self._changed(instance_id)

    def on_removed(self, instance_id: str, device: str, now: int) -> None:
        """The user removed a device in the backend (IEEE address or name)."""
        entry = self._instances.get(instance_id)
        if entry is None:
            return
        ieee = device.lower()
        if ieee not in entry.known:
            # Two with one name: the one just gone.
            found = [(k.missing_since or 0, i) for i, k in entry.known.items() if k.name == device]
            if not found:
                return
            ieee = max(found)[1]
        if entry.known[ieee].missing_since is not None:
            del entry.known[ieee]
            self._changed(instance_id)
        else:
            self._removed[(instance_id, ieee)] = now

    def missing(self, instance_id: str) -> dict[str, KnownDevice]:
        """Known devices that are gone from the inventory without having been removed."""
        entry = self._instances.get(instance_id)
        if entry is None:
            return {}
        return {i: k for i, k in entry.known.items() if k.missing_since is not None}

    def confirm_missing(self, instance_id: str, ieee: str | None = None) -> dict[str, str]:
        """Forget missing devices (all or one); returns IEEE -> name of those forgotten."""
        gone = {i: k.name for i, k in self.missing(instance_id).items() if ieee in (None, i)}
        for item in gone:
            del self._instances[instance_id].known[item]
        if gone:
            self._changed(instance_id)
        return gone

    # -- queries ------------------------------------------------------------------------------

    def watching(self, instance_id: str) -> bool:
        """Whether the backend reports changes at present."""
        entry = self._instances.get(instance_id)
        return entry is not None and entry.blind_since is None

    def since(self, instance_id: str, ieee: str) -> int | None:
        """Time of the last known change of a device."""
        rows = self._rows(instance_id, ieee)
        return rows[-1][0] if rows else None

    def settled(self, instance_id: str, ieee: str, now: int) -> bool:
        """Whether the present state is more than the first report after a blind spot.

        Shortly after a restart the backend may call a device offline only because it has
        not heard it yet; a device that was offline before is offline.
        """
        entry = self._instances.get(instance_id)
        if entry is None or not entry.blind:
            return True
        start, end = entry.blind[-1]
        rows = entry.changes.get(ieee)
        return now >= end + GRACE_MS or (rows is not None and rows[-1][0] < start)

    def _blind(self, instance_id: str, now: int) -> list[tuple[int, int]]:
        entry = self._instances.get(instance_id)
        if entry is None:
            return []
        spots = list(entry.blind)
        if entry.blind_since is not None:
            spots.append((entry.blind_since, max(now, entry.blind_since)))
        return spots

    def _rows(self, instance_id: str, ieee: str) -> list[tuple[int, str]]:
        entry = self._instances.get(instance_id)
        return entry.changes.get(ieee, []) if entry else []

    def changes(self, instance_id: str, ieee: str, start: int, end: int) -> list[dict[str, Any]]:
        """Changes in ``[start, end)``; ``exact`` is false for a state only found."""
        blind = self._blind(instance_id, self._now())
        return [
            {"at": at, "state": state, "exact": _spot(blind, at) is None}
            for at, state in self._rows(instance_id, ieee)
            if start <= at < end
        ]

    def outages(self, instance_id: str, ieee: str, start: int, end: int) -> list[Outage]:
        """Outages that began under observation and reach into ``[start, end)``."""
        now = self._now()
        blind = self._blind(instance_id, now)
        rows = self._rows(instance_id, ieee)
        out: list[Outage] = []
        for n, (began, state) in enumerate(rows):
            if state != "offline" or began >= end or _spot(blind, began) is not None:
                continue
            back = rows[n + 1][0] if n + 1 < len(rows) else None
            if back is not None and (spot := _spot(blind, back)) is not None:
                # Back at some time while nobody watched: known offline until then.
                back = max(began, spot[0])
            until = now if back is None else back
            if until <= start:
                continue
            hidden = sum(max(0, min(b, until) - max(a, began)) for a, b in blind)
            out.append(Outage(began, back, max(0, until - began - hidden)))
        return out


def _spot(blind: list[tuple[int, int]], at: int) -> tuple[int, int] | None:
    """The blind spot that ``at`` falls in or directly follows."""
    return next((s for s in blind if s[0] <= at < s[1] + GRACE_MS), None)


def summary(outages: list[Outage]) -> Mapping[str, Any] | None:
    """Values of the reason ``was_offline``; ``None`` without an outage."""
    if not outages:
        return None
    last = outages[-1]
    return {
        "count": len(outages),
        "total_ms": sum(o.duration_ms for o in outages),
        "longest_ms": max(o.duration_ms for o in outages),
        "last_start": last.start,
        "last_end": last.end,
        "last_ms": last.duration_ms,
    }


__all__ = ["STATE_FILE", "AvailabilityLog", "KnownDevice", "Outage", "summary"]
