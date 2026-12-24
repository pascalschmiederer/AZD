"""API commands of the operations framework (docs/API.md "Tasks and history").

``task/list``, ``task/get`` and ``task/history`` read; ``task/cancel`` and
``operations/settings/update`` are actions with ``write``. Tasks are started by the
command of their type (``device/read`` now; tests, map scan, energy scan later), which
registers its own impact.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from ..api import ApiInputError, ApiNotFoundError, Impact, command
from ..config import OPERATIONS_LIMITS
from .manager import RECENT, OperationsManager
from .model import Origin, Task, TaskState

if TYPE_CHECKING:
    from ..runtime import Core

#: Page size of ``task/history``.
DEFAULT_PAGE = 50
MAX_PAGE = 100
#: Task types of Zigbee2MQTT requests AZD only observes.
TYPE_NETWORK_MAP = "network_map"
#: Largest network map answer looked at (bytes).
MAX_NETWORKMAP_BYTES = 8 * 1024 * 1024
_ERROR_STATES = frozenset({TaskState.FAILED, TaskState.CANCELLED, TaskState.TIMED_OUT})


def _instance(params: Mapping[str, Any]) -> str | None:
    value = params.get("instance_id")
    if value is None:
        return None
    if not isinstance(value, str) or not value:
        raise ApiInputError("instance_id must be text")
    return value


def _task_id(params: Mapping[str, Any]) -> str:
    value = params.get("id")
    if not isinstance(value, str) or not value or len(value) > 64:
        raise ApiInputError("id is required and must be a task id")
    return value


def _describe(manager: OperationsManager, task: Task) -> dict[str, Any]:
    data: dict[str, Any] = task.to_dict()
    if task.active:
        data["queue_position"] = manager.queue_position(task)
    return data


class _Commands:
    """Handlers of the task commands."""

    def __init__(self, core: Core, manager: OperationsManager) -> None:
        self.core = core
        self.manager = manager

    async def task_list(self, params: Mapping[str, Any]) -> dict[str, Any]:
        manager = self.manager
        instance_id = _instance(params)
        finished = [
            t
            for t in manager.history()
            if t.origin is Origin.AZD and instance_id in (None, t.instance_id)
        ][:RECENT]
        recovered = [t for i in manager.recovered if (t := manager.get(i)) is not None]
        return {
            "tasks": [_describe(manager, t) for t in manager.active(instance_id)],
            "radio": {i: h for i, h in manager.radio.holders().items() if instance_id in (None, i)},
            "recent": [t.to_dict() for t in finished],
            "recovered": [t.to_dict() for t in recovered],
            "types": manager.types(),
            "persistent": manager.journal.persistent,
            "journal_error": manager.journal.load_error,
        }

    async def task_get(self, params: Mapping[str, Any]) -> dict[str, Any]:
        task = self.manager.get(_task_id(params))
        if task is None:
            raise ApiNotFoundError("unknown task (finished tasks leave the history at its limit)")
        return _describe(self.manager, task)

    async def task_history(self, params: Mapping[str, Any]) -> dict[str, Any]:
        query = _HistoryQuery.parse(params)
        selected = [t for t in self.manager.history() if query.matches(t)]
        start = 0
        if query.cursor is not None:
            index = next((n for n, t in enumerate(selected) if t.id == query.cursor), None)
            if index is None:
                raise ApiInputError("cursor is no longer valid; load the first page again")
            start = index + 1
        page = selected[start : start + query.limit]
        more = start + query.limit < len(selected)
        return {
            "tasks": [t.to_dict() for t in page],
            "next_cursor": page[-1].id if more and page else None,
            "total": len(selected),
            "persistent": self.manager.journal.persistent,
        }

    async def task_cancel(self, params: Mapping[str, Any]) -> dict[str, Any]:
        task_id = _task_id(params)
        task = self.manager.get(task_id)
        if task is None:
            raise ApiNotFoundError("unknown task")
        cancelled = self.manager.cancel(task_id)
        return {"cancelled": cancelled, "task": _describe(self.manager, task)}

    async def settings(self, params: Mapping[str, Any]) -> dict[str, Any]:
        current = self.core.config.operations
        return {
            "settings": {key: getattr(current, key) for key in OPERATIONS_LIMITS},
            "limits": {key: {"min": lo, "max": hi} for key, (lo, hi) in OPERATIONS_LIMITS.items()},
        }

    async def settings_update(self, params: Mapping[str, Any]) -> dict[str, Any]:
        unknown = sorted(set(params) - set(OPERATIONS_LIMITS))
        if unknown:
            raise ApiInputError(f"unknown settings: {', '.join(unknown)}")
        if not params:
            raise ApiInputError("give at least one setting")
        changes = dict(params)
        await self.core.update_config_section("operations", lambda cur: {**(cur or {}), **changes})
        if changes.get("collector_auto_update"):
            self.core.collector_install.check_auto_all()
        return await self.settings({})


@dataclass(frozen=True, slots=True)
class _HistoryQuery:
    instance_id: str | None
    limit: int
    types: tuple[str, ...] | None
    only_errors: bool
    observed: bool
    since: int | None
    cursor: str | None

    @classmethod
    def parse(cls, params: Mapping[str, Any]) -> _HistoryQuery:
        limit = params.get("limit", DEFAULT_PAGE)
        if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= MAX_PAGE:
            raise ApiInputError(f"limit must be 1..{MAX_PAGE}")
        types = params.get("types")
        if types is not None and (
            not isinstance(types, list) or not all(isinstance(t, str) for t in types)
        ):
            raise ApiInputError("types must be a list of task types")
        only_errors = params.get("only_errors", False)
        observed = params.get("include_observed", False)
        if not isinstance(only_errors, bool) or not isinstance(observed, bool):
            raise ApiInputError("only_errors and include_observed must be true or false")
        since = params.get("since")
        if since is not None and (isinstance(since, bool) or not isinstance(since, int)):
            raise ApiInputError("since must be a time in ms")
        cursor = params.get("cursor")
        if cursor is not None and not isinstance(cursor, str):
            raise ApiInputError("cursor must be text")
        return cls(
            _instance(params),
            limit,
            tuple(types) if types is not None else None,
            only_errors,
            observed,
            since,
            cursor,
        )

    def matches(self, task: Task) -> bool:
        if self.instance_id is not None and task.instance_id != self.instance_id:
            return False
        if self.types is not None and task.type not in self.types:
            return False
        if self.only_errors and task.state not in _ERROR_STATES and not _has_errors(task):
            return False
        if task.origin is Origin.OBSERVED and not self.observed:
            return False
        return self.since is None or (task.finished_at or task.created_at) >= self.since


def register_operations_commands(core: Core) -> OperationsManager:
    """Register the task commands on ``core`` and return the manager."""
    manager = OperationsManager(core)
    c = _Commands(core, manager)
    core.api.register_all(
        command("task/list", "read", "Waiting and running tasks, radio, recent ends.", c.task_list),
        command("task/get", "read", "One task (active or from the history).", c.task_get),
        command("task/history", "read", "Finished tasks, filtered, page by page.", c.task_history),
        command("task/cancel", "write", "Cancel a waiting or running task.", c.task_cancel),
        command("operations/settings", "read", "Limits of the operations.", c.settings),
        command(
            "operations/settings/update",
            "write",
            "Change limits of the operations.",
            c.settings_update,
        ),
    )
    manager.register_type(TYPE_NETWORK_MAP, Impact.ACTIVE.value, "Network map (Zigbee2MQTT).")
    return manager


def _has_errors(task: Task) -> bool:
    result = task.result or {}
    return bool(result.get("failed") or result.get("unanswered"))


def network_map_summary(data: Mapping[str, Any] | None, size: int) -> dict[str, Any] | None:
    """Counts of a decoded ``bridge/response/networkmap`` answer of ``size`` bytes.

    ``None`` if it is no success or larger than ``MAX_NETWORKMAP_BYTES``. The caller
    decodes the payload once and shares it. Only
    counts are kept (devices, links, routes asked); names and addresses are not.
    """
    if data is None or size > MAX_NETWORKMAP_BYTES or data.get("status") != "ok":
        return None
    body = data.get("data")
    if not isinstance(body, Mapping):
        return None
    result: dict[str, Any] = {
        "format": body.get("type") if isinstance(body.get("type"), str) else None,
        "routes": body.get("routes") if isinstance(body.get("routes"), bool) else None,
        "nodes": None,
        "links": None,
    }
    value = body.get("value")
    if isinstance(value, Mapping):
        nodes, links = value.get("nodes"), value.get("links")
        result["nodes"] = len(nodes) if isinstance(nodes, list) else None
        result["links"] = len(links) if isinstance(links, list) else None
    return result
