"""Tasks of the operations framework (docs/API.md "Tasks and history").

A task is one active operation (device read, test, map scan, routing query, energy
scan) with its state, progress, waiting reason, time shares and result. It lives in
the core, independent of any open page, and is written to the journal on every state
change, so that a restart can tell which tasks it interrupted.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any


class TaskState(StrEnum):
    """States of a task; the last four are final."""

    WAITING = "waiting"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"
    TIMED_OUT = "timed_out"


ACTIVE_STATES = frozenset({TaskState.WAITING, TaskState.RUNNING})
FINAL_STATES = frozenset(set(TaskState) - ACTIVE_STATES)


class Origin(StrEnum):
    """Who started a task."""

    #: Started in AZD (user, API or automation).
    AZD = "azd"
    #: Seen only: a request of the Zigbee2MQTT frontend or another tool (not run by AZD).
    OBSERVED = "observed"


#: Why a task waits (``wait.code``).
WAIT_STARTING = "starting"
WAIT_RADIO = "radio_busy"
WAIT_DEVICE_ASLEEP = "device_asleep"
#: Why a task ended (``reason.code``) when it did not end by itself.
REASON_RESTART = "restart"
REASON_INSTANCE = "instance_stopped"
REASON_USER = "user"
REASON_INTERNAL = "internal"
REASON_TIMEOUT = "timeout"


@dataclass(slots=True)
class Task:
    """One operation; ``to_dict`` is what the API returns and the journal stores."""

    id: str
    type: str
    instance_id: str
    impact: str
    created_at: int
    origin: Origin = Origin.AZD
    #: What the task works on, e.g. ``{"ieee": "0x..."}``; never sensor values.
    target: dict[str, Any] = field(default_factory=dict)
    state: TaskState = TaskState.WAITING
    started_at: int | None = None
    finished_at: int | None = None
    #: Why it waits: ``{"code": "radio_busy", "task_id": ..., "type": ...}`` etc.
    wait: dict[str, Any] | None = None
    #: ``{"done": n, "total": m}``; ``None`` while unknown.
    progress: dict[str, Any] | None = None
    #: Time shares in ms; ``None`` = not measured, with a reason in ``*_reason``.
    times: dict[str, Any] = field(default_factory=dict)
    #: Short, type-specific summary of the result (counts, response time).
    result: dict[str, Any] | None = None
    #: Why it failed or was cancelled: ``{"code": ..., "status": ...}``.
    reason: dict[str, Any] | None = None

    @property
    def active(self) -> bool:
        return self.state in ACTIVE_STATES

    def to_dict(self) -> dict[str, Any]:
        """Plain data for the API and the journal."""
        total = None
        if self.finished_at is not None and self.origin is not Origin.OBSERVED:
            total = max(0, self.finished_at - self.created_at)  # observed: start unknown
        times = {"total_ms": total, **self.times}
        return {
            "id": self.id,
            "type": self.type,
            "instance_id": self.instance_id,
            "impact": self.impact,
            "origin": self.origin.value,
            "target": dict(self.target),
            "state": self.state.value,
            "created_at": self.created_at,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
            "wait": dict(self.wait) if self.wait else None,
            "progress": dict(self.progress) if self.progress else None,
            "times": times,
            "result": dict(self.result) if self.result is not None else None,
            "reason": dict(self.reason) if self.reason else None,
        }

    @classmethod
    def from_dict(cls, data: Any) -> Task:
        """Read a journal entry; raises ``ValueError`` on anything unexpected."""
        if not isinstance(data, dict):
            raise ValueError("task must be an object")
        try:
            task = cls(
                id=_text(data["id"]),
                type=_text(data["type"]),
                instance_id=_text(data["instance_id"]),
                impact=_text(data["impact"]),
                created_at=_int(data["created_at"]),
                origin=Origin(data.get("origin", "azd")),
                target=_obj(data.get("target")) or {},
                state=TaskState(data["state"]),
                started_at=_opt_int(data.get("started_at")),
                finished_at=_opt_int(data.get("finished_at")),
                wait=_obj(data.get("wait")),
                progress=_obj(data.get("progress")),
                times={k: v for k, v in (_obj(data.get("times")) or {}).items() if k != "total_ms"},
                result=_obj(data.get("result")),
                reason=_obj(data.get("reason")),
            )
        except KeyError as err:
            raise ValueError(f"task field {err} missing") from err
        return task


def _text(value: Any) -> str:
    if not isinstance(value, str) or not value or len(value) > 200:
        raise ValueError("text field expected")
    return value


def _int(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("integer expected")
    return value


def _opt_int(value: Any) -> int | None:
    return None if value is None else _int(value)


def _obj(value: Any) -> dict[str, Any] | None:
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("object expected")
    return dict(value)
