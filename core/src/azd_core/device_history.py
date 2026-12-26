"""API command ``device/history``: what happened to one device in a period.

Collects entries from data AZD keeps anyway, nothing new is recorded and nothing is
sent: events of the device (rating changes, address changes, failed pairings,
outages, failed tests), route and parent changes and joins from the routing analysis,
finished tests of the device from the task history, and the last availability report
of Zigbee2MQTT. docs/API.md, "Result device/history".
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from functools import partial
from typing import TYPE_CHECKING, Any

from .api import ApiInputError, ApiNotFoundError, ApiUnavailableError, command
from .metrics.commands import _known_devices, _range, _target
from .model import EventQuery, ModelError
from .storage import StorageError

if TYPE_CHECKING:
    from .operations.model import Task
    from .runtime import Core

#: Entries returned at most (newest first); ``limit`` may ask for fewer.
MAX_ENTRIES = 500
DEFAULT_ENTRIES = 200
#: Task types that test a device; a network test counts only with a row of the device.
TEST_TYPES = ("device_test", "wake_test", "network_test", "e2e_test")


def _limit(params: Mapping[str, Any]) -> int:
    value = params.get("limit", DEFAULT_ENTRIES)
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_ENTRIES:
        raise ApiInputError(f"limit must be a whole number from 1 to {MAX_ENTRIES}")
    return value


def _test_row(task: Task, ieee: str) -> Mapping[str, Any] | None:
    """Result row of ``ieee`` in a finished test, or ``None`` if it did not test it."""
    result = task.result or {}
    if task.type == "e2e_test":
        if result.get("ieee") != ieee:
            return None
        answer = result.get("answer")
        ok = bool(isinstance(answer, Mapping) and answer.get("ok"))
        return {"answered": 1 if ok else 0, "total": 1 if isinstance(answer, Mapping) else 0}
    rows: Sequence[Any] = result.get("rows") or ()
    if isinstance(result.get("device"), Mapping):
        rows = [result["device"]]
    for row in rows:
        if isinstance(row, Mapping) and row.get("ieee") == ieee:
            return row
    # A test that ended before its first row (cancelled, failed) still concerns the device.
    if task.type != "network_test" and task.target.get("ieee") == ieee:
        return {}
    return None


def _test_entry(task: Task, row: Mapping[str, Any]) -> dict[str, Any]:
    verdict = row.get("verdict")
    reason = row.get("reason")
    return {
        "at": task.finished_at if task.finished_at is not None else task.created_at,
        "kind": "test",
        "task_id": task.id,
        "test": task.type,
        "state": task.state.value,
        "answered": row.get("answered"),
        "total": row.get("total"),
        "median_ms": row.get("median_ms"),
        # Rating of the answers by the device's profile; None: not rated.
        "passed": verdict.get("passed") if isinstance(verdict, Mapping) else None,
        "reason": dict(reason) if isinstance(reason, Mapping) else None,
        "task_reason": dict(task.reason) if task.reason else None,
    }


def _tests(core: Core, instance_id: str, ieee: str, start: int, end: int) -> list[dict[str, Any]]:
    out = []
    for task in core.operations.history():
        if task.instance_id != instance_id or task.type not in TEST_TYPES:
            continue
        at = task.finished_at if task.finished_at is not None else task.created_at
        if not start <= at < end:
            continue
        row = _test_row(task, ieee)
        if row is not None:
            out.append(_test_entry(task, row))
    return out


def _availability(core: Core, instance_id: str, ieee: str, start: int, end: int) -> list[Any]:
    """The last availability report of Zigbee2MQTT, if it falls in the period.

    Its time is when the report arrived; AZD keeps no history of earlier reports.
    """
    found = core.inventory(instance_id).availability(ieee)
    if found is None or not start <= found[1] < end:
        return []
    return [{"at": found[1], "kind": "availability", "state": found[0]}]


async def _device_history(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    if ieee is None:
        raise ApiInputError("ieee is required")
    limit = _limit(params)
    now = core.services.clock.now_ms()
    start, end, period = _range(params, now)
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    if ieee not in _known_devices(core, instance_id):
        raise ApiNotFoundError(f"unknown device {ieee}")
    try:
        page = await core.services.storage.list_events(
            EventQuery(instance_id=instance_id, ieee=ieee, start=start, end=end, limit=limit)
        )
        routing = await core.routing.device_changes(instance_id, ieee, start, end)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    entries: list[dict[str, Any]] = [
        {"at": e.at, "kind": "event", "event": e.to_dict()} for e in page.events
    ]
    entries += [{**c, "kind": "route_changed"} for c in routing["routes"]]
    entries += [{**c, "kind": "parent_changed"} for c in routing["parents"]]
    entries += [{**c, "kind": "tables_changed"} for c in routing["tables"]]
    entries += [{**c, "kind": "joined"} for c in routing["joins"]]
    entries += _tests(core, instance_id, ieee, start, end)
    entries += _availability(core, instance_id, ieee, start, end)
    # Newest first; at the same time in a fixed order of the kinds.
    order = [
        "availability",
        "event",
        "test",
        "route_changed",
        "parent_changed",
        "tables_changed",
        "joined",
    ]
    entries.sort(key=lambda e: (-int(e["at"]), order.index(e["kind"])))
    return {
        "instance_id": instance_id,
        "ieee": ieee,
        "name": core.inventory(instance_id).name_of(ieee),
        "period": period,
        "start": start,
        "end": end,
        "generated_at": now,
        "entries": entries[:limit],
        "truncated": len(entries) > limit or page.next_cursor is not None,
        # Joins come from raw values (two days at most); events, routing changes and
        # tests from their own histories, which may have dropped the oldest entries.
        "joins_complete": routing["joins_complete"],
    }


def register_device_history_command(core: Core) -> None:
    """Register ``device/history`` (read, nothing is sent)."""
    core.api.register_all(
        command(
            "device/history",
            "read",
            "What happened to one device: events, rating, routing, joins and tests.",
            partial(_device_history, core),
        )
    )


__all__ = ["register_device_history_command"]
