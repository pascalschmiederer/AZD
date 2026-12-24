"""Background checks of mains powered devices.

Off by default. Only after the global switch ``background_checks`` is on,
AZD asks devices now and then with one small read query, to notice a device that
stopped answering before a user does. Which devices: mains powered routers and end
devices, interviewed, not disabled, with a readable property (without one, such as a
plain repeater, only with an active collector: the basic read), unless their effective
profile turns ``background`` off (the global switch is the master; since the
real test of 2026-12-23 it covers all such devices, a profile can only exclude).

Rules (taken from the former project, adapted): one check at a time; the router asked is the one
without a successful check for the longest time and at least ``background_interval_s``
(60-3600 s) ago; checks are spread over the interval, at least 15 s apart (at
most 4 queries a minute per instance); not in the first 45 s after AZD saw the instance
live; never while another task of the instance waits or runs, never within 15 s after it
ended and never while a wake-up test waits. A check takes the radio with background
priority only when it is free and is not a task: it would flood the history
("Verlauf"). Its results are counted with the failure codes.

Results, last checks and counters are kept in ``azd-background.json`` next to the
database, so a restart neither forgets them nor checks every router again at once.
The file is written at most every :data:`SAVE_DELAY_S` seconds and only after a
change (a check runs every few minutes at most; SD cards and eMMC wear with every
write), and once more on stop. Without a database path the state lives in memory.
"""

from __future__ import annotations

import asyncio
import json
import logging
import secrets
from collections import deque
from collections.abc import Iterator
from pathlib import Path
from typing import TYPE_CHECKING, Any, TypeGuard

from ..operations import PRIORITY_BACKGROUND
from ..profiles.model import instance_layers
from ..statefile import load_json, state_path, write_atomic

if TYPE_CHECKING:
    from .service import ActiveTests

_LOGGER = logging.getLogger(__name__)

#: How often the scheduler looks (s).
TICK_S = 2.0
#: Smallest distance between two checks of one instance (s).
MIN_SPACING_S = 15.0
#: No checks in the first seconds after the instance came up (s).
SETTLE_S = 45.0
#: Quiet time after another task of the instance ended (s).
AFTER_TASK_S = 15.0
#: Results kept per instance.
MAX_RESULTS = 2000
#: Task type shown as radio holder while a check runs.
HOLDER_TYPE = "background_check"
STATE_FILE = "azd-background.json"
STATE_VERSION = 1
#: Larger files are set aside unread (2000 results of about 120 bytes per instance).
MAX_STATE_BYTES = 8 * 1024 * 1024
#: Devices with a kept last check per instance.
MAX_DEVICES = 10_000
#: Changes wait this long and then share one write (s).
SAVE_DELAY_S = 900.0
#: Fields of one kept result after time and device (``Answer.to_dict`` order).
_RESULT_FIELDS = ("ok", "ms", "radio_ms", "code", "status", "at", "azd_ms")


class BackgroundChecks:
    """Scheduler of the background checks of all instances."""

    def __init__(self, tests: ActiveTests) -> None:
        self.tests = tests
        self.core = tests.core
        self._results: dict[str, deque[tuple[int, str, dict[str, Any]]]] = {}
        self._last_ok: dict[tuple[str, str], int] = {}
        self._last_check: dict[tuple[str, str], int] = {}
        self._last_any: dict[str, int] = {}
        self._live_since: dict[str, int] = {}
        self._paused: dict[str, str | None] = {}
        self._checks: dict[str, int] = {}
        self._path: Path | None = None
        self._loaded = False
        self.load_error: str | None = None
        self._dirty = False
        self._save_task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()

    def _now(self) -> int:
        return int(self.core.services.clock.now_ms())

    def forget(self, instance_id: str) -> None:
        """The instance stopped (also on every reload of its HA entry).

        Only the scheduling state goes; results, last checks and counters stay, like
        the device history, so a reload neither loses them nor checks again at once.
        """
        self._last_any.pop(instance_id, None)
        self._live_since.pop(instance_id, None)
        self._paused.pop(instance_id, None)

    def remove(self, instance_id: str) -> None:
        """The instance was deleted: its kept results go, too."""
        self.forget(instance_id)
        known = instance_id in self._results or instance_id in self._checks
        self._results.pop(instance_id, None)
        self._checks.pop(instance_id, None)
        for store in (self._last_ok, self._last_check):
            for key in [k for k in store if k[0] == instance_id]:
                known = True
                del store[key]
        if known:
            self._save_soon()

    def count_instance(self, instance_id: str) -> int:
        """Kept results and last checks of an instance."""
        results = len(self._results.get(instance_id) or ())
        checks = sum(k[0] == instance_id for k in self._last_check)
        return results + checks

    def instance_ids(self) -> set[str]:
        keys = set(self._last_ok) | set(self._last_check)
        return set(self._results) | set(self._checks) | {k[0] for k in keys}

    async def remove_instance(self, instance_id: str) -> int:
        """:meth:`remove` and write the file now (deleting on request)."""
        removed = self.count_instance(instance_id)
        self.remove(instance_id)
        await self.save()
        return removed

    def keep_only(self, instance_ids: set[str]) -> None:
        """Drop kept results of instances deleted while AZD was not running."""
        known = set(self._results) | set(self._checks)
        known |= {k[0] for k in self._last_ok} | {k[0] for k in self._last_check}
        for instance_id in known - instance_ids:
            self.remove(instance_id)

    # -- state file ------------------------------------------------------------------------

    async def load(self) -> None:
        """Read ``azd-background.json`` next to the database (memory only without one)."""
        if self._loaded:
            return
        self._loaded = True
        self._path = state_path(self.core.services.storage, STATE_FILE)
        self.load_error = await load_json(
            self._path, MAX_STATE_BYTES, self._apply, "background check state"
        )

    def _apply(self, data: Any) -> None:
        if not isinstance(data, dict) or data.get("version") != STATE_VERSION:
            raise ValueError("unknown version")
        instances = data.get("instances")
        if not isinstance(instances, dict):
            raise ValueError("instances must be an object")
        for instance_id, entry in instances.items():
            if isinstance(entry, dict):
                self._apply_instance(str(instance_id), entry)

    def _apply_instance(self, instance_id: str, entry: dict[str, Any]) -> None:
        # A clock that ran ahead before the restart must not hold checks back.
        now = self._now()
        checks = entry.get("checks")
        if _whole(checks):
            self._checks[instance_id] = checks
        for name, store in (("last_ok", self._last_ok), ("last_check", self._last_check)):
            raw = entry.get(name)
            if not isinstance(raw, dict):
                continue
            for ieee, at in list(raw.items())[:MAX_DEVICES]:
                if _whole(at):
                    store[(instance_id, str(ieee))] = min(at, now)
        results: deque[tuple[int, str, dict[str, Any]]] = deque(maxlen=MAX_RESULTS)
        rows = entry.get("results")
        for row in rows if isinstance(rows, list) else ():
            parsed = _result_from_row(row)
            if parsed is not None and parsed[0] <= now:
                results.append(parsed)
        if results:
            self._results[instance_id] = results

    def _to_dict(self) -> dict[str, Any]:
        instances: dict[str, Any] = {}
        ids = set(self._results) | set(self._checks)
        ids |= {k[0] for k in self._last_ok} | {k[0] for k in self._last_check}
        for instance_id in sorted(ids):
            instances[instance_id] = {
                "checks": self._checks.get(instance_id, 0),
                "last_ok": _per_device(self._last_ok, instance_id),
                "last_check": _per_device(self._last_check, instance_id),
                "results": [
                    [at, ieee, *(answer.get(f) for f in _RESULT_FIELDS)]
                    for at, ieee, answer in self._results.get(instance_id) or ()
                ],
            }
        return {"version": STATE_VERSION, "instances": instances}

    def _save_soon(self) -> None:
        """Write after :data:`SAVE_DELAY_S`; changes in the meantime share the write."""
        self._dirty = True
        if self._path is None or self._save_task is not None:
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        async def later() -> None:
            try:
                await asyncio.sleep(SAVE_DELAY_S * self.tests.time_scale)
            finally:
                self._save_task = None
            await self.save()

        self._save_task = loop.create_task(later())

    async def save(self) -> None:
        """Write the state now if it changed; a failed write is retried later."""
        if self._path is None:
            return
        # Checked under the lock: a stop waits for a delayed write that is running.
        async with self._lock:
            if not self._dirty:
                return
            self._dirty = False
            text = json.dumps(self._to_dict(), separators=(",", ":"))
            try:
                await asyncio.to_thread(write_atomic, self._path, text)
            except OSError as err:
                self._dirty = True
                _LOGGER.warning("background check state %s not written: %s", self._path, err)

    async def close(self) -> None:
        """Stop the delayed write and write what changed."""
        if self._save_task is not None:
            self._save_task.cancel()
            await asyncio.gather(self._save_task, return_exceptions=True)
            self._save_task = None
        await self.save()

    @property
    def enabled(self) -> bool:
        return bool(self.core.config.operations.background_checks)

    def candidates(self, instance_id: str) -> list[str]:
        """Devices that may be checked: mains, interviewed, profile ``background`` not off."""
        mirror = self.core.bridge_mirror(instance_id)
        engine = getattr(self.core, "diagnosis", None)
        if engine is None:
            return []
        layers = instance_layers(self.core.config.diagnostics, instance_id)
        out = []
        for ieee in self.tests.mains_devices(instance_id):
            device = mirror.devices.get(ieee) or {}
            if device.get("interview_state") not in (None, "SUCCESSFUL"):
                continue
            if self.tests.probe_for(instance_id, mirror, ieee) is None:
                continue
            try:
                _info, values, _custom = engine._profile(instance_id, ieee, layers)
            except Exception:
                continue
            if values.get("background") is not False:
                out.append(ieee)
        return out

    def describe(self, instance_id: str) -> dict[str, Any]:
        s = self.core.config.operations
        results = self._results.get(instance_id) or ()
        last = results[-1] if results else None
        return {
            "enabled": self.enabled,
            "interval_s": s.background_interval_s,
            "candidates": len(self.candidates(instance_id)) if self.enabled else None,
            "paused": self._paused.get(instance_id) if self.enabled else "off",
            "checks": self._checks.get(instance_id, 0),
            "last": {"at": last[0], "ieee": last[1], **last[2]} if last else None,
            "persistent": self._path is not None,
            "load_error": self.load_error,
        }

    def results(self, instance_id: str, since: int | None) -> Iterator[tuple[str, dict[str, Any]]]:
        for at, ieee, answer in self._results.get(instance_id) or ():
            if since is None or at >= since:
                yield ieee, answer

    # -- scheduling ------------------------------------------------------------------------

    async def run(self) -> None:
        """Look every :data:`TICK_S` seconds; never raises."""
        while True:
            await asyncio.sleep(TICK_S * self.tests.time_scale)
            for instance in self.core.config.instances:
                try:
                    await self.tick(instance.id)
                except asyncio.CancelledError:
                    raise
                except Exception:
                    _LOGGER.exception("background check of %s failed", instance.id)

    def _pause(self, instance_id: str) -> str | None:
        """Why no check may run now, or ``None``."""
        core = self.core
        if not self.enabled:
            return "off"
        try:
            self.tests._live(instance_id)
        except Exception:
            self._live_since.pop(instance_id, None)
            return "unavailable"
        now = self._now()
        since = self._live_since.setdefault(instance_id, now)
        if now - since < SETTLE_S * 1000:
            return "settling"
        ops = core.operations
        active = ops.active(instance_id)
        if any(t.type == "wake_test" for t in active) or core.management.waiting_reads(instance_id):
            return "wake_test"
        if active:
            return "task_active"
        for task in ops.history()[:20]:
            if task.instance_id == instance_id and task.finished_at is not None:
                if now - task.finished_at < AFTER_TASK_S * 1000:
                    return "after_task"
                break
        if ops.radio.holder(instance_id) is not None:
            return "radio_busy"
        return None

    def due(self, instance_id: str, candidates: list[str]) -> str | None:
        """The router to check now, or ``None``."""
        now = self._now()
        interval_ms = self.core.config.operations.background_interval_s * 1000
        spacing = max(MIN_SPACING_S * 1000, interval_ms / max(1, len(candidates)))
        last_any = self._last_any.get(instance_id)
        if last_any is not None and now - last_any < spacing:
            return None
        ready = [
            i
            for i in candidates
            if (last := self._last_check.get((instance_id, i))) is None or now - last >= interval_ms
        ]
        if not ready:
            return None
        return min(ready, key=lambda i: (self._last_ok.get((instance_id, i), -1), i))

    async def tick(self, instance_id: str) -> dict[str, Any] | None:
        """One scheduling step: at most one check; returns its result or ``None``."""
        pause = self._pause(instance_id)
        candidates = self.candidates(instance_id) if pause is None else []
        if pause is None and not candidates:
            pause = "no_candidates"
        self._paused[instance_id] = pause
        if pause is not None:
            return None
        ieee = self.due(instance_id, candidates)
        if ieee is None:
            return None
        return await self.check(instance_id, ieee)

    async def check(self, instance_id: str, ieee: str) -> dict[str, Any] | None:
        mirror = self.core.bridge_mirror(instance_id)
        probe = self.tests.probe_for(instance_id, mirror, ieee)
        if probe is None:
            return None
        radio = self.core.operations.radio
        if radio.holder(instance_id) is not None:
            return None  # a task came first; it has priority anyway
        holder = f"b{secrets.token_hex(4)}"
        now = self._now()
        self._last_any[instance_id] = now
        self._last_check[(instance_id, ieee)] = now
        await radio.acquire(instance_id, holder, HOLDER_TYPE, priority=PRIORITY_BACKGROUND)
        try:
            self.core.operations.changed_radio(instance_id)
            answer = await self.tests._ask(mirror, instance_id, ieee, probe)
        finally:
            radio.release(instance_id, holder)
            self.core.operations.changed_radio(instance_id)
        data = answer.to_dict()
        if answer.ok:
            self._last_ok[(instance_id, ieee)] = now
        results = self._results.setdefault(instance_id, deque(maxlen=MAX_RESULTS))
        results.append((now, ieee, data))
        self._checks[instance_id] = self._checks.get(instance_id, 0) + 1
        self._save_soon()
        return {"ieee": ieee, **data}


def _whole(value: Any) -> TypeGuard[int]:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _per_device(store: dict[tuple[str, str], int], instance_id: str) -> dict[str, int]:
    return {ieee: at for (iid, ieee), at in sorted(store.items()) if iid == instance_id}


def _result_from_row(row: Any) -> tuple[int, str, dict[str, Any]] | None:
    """One kept result ``[at, ieee, ok, ms, ...]``; ``None`` for a broken row."""
    if not isinstance(row, list) or len(row) != 2 + len(_RESULT_FIELDS):
        return None
    at, ieee, *values = row
    if not _whole(at) or not isinstance(ieee, str):
        return None
    answer = dict(zip(_RESULT_FIELDS, values, strict=True))
    if not isinstance(answer["ok"], bool):
        return None
    for key in ("code", "status"):
        if answer[key] is not None and not isinstance(answer[key], str):
            answer[key] = None
    for key in ("ms", "radio_ms", "azd_ms", "at"):
        value = answer[key]
        if value is not None and (isinstance(value, bool) or not isinstance(value, int | float)):
            answer[key] = None
    return at, ieee, answer
