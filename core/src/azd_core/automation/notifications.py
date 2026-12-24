"""Which diagnostic events become a notification, grouped and rate-limited.

Runtime independent: the adapters feed every stored diagnostic event into a
:class:`Notifier` and deliver what it emits (Home Assistant: persistent notification
and the event ``azd_notification``). Rules:

* **Filter:** only enabled event types at or above the minimum severity.
* **Group:** events with the same ``correlation_id`` form one notification; events
  without one are grouped by type. A group collects events for ``window_s`` seconds
  (summary window) before it is sent.
* **Cool-down:** per event type at most one notification in ``cooldown_min`` minutes.
  A group that becomes due within the cool-down waits and keeps collecting, so nothing
  is dropped; it is sent as one notification when the cool-down ends.
* Due groups of the same type are merged into one notification, so a series of
  separate problems within the cool-down yields one follow-up, not one per group.
* Within a notified correlation group, events of an already notified type and the end
  of a problem (``phase=end``) only count in ``late_correlated``; a new problem type in
  the same group (for example the coordinator hangs during a host problem) yields a
  follow-up notification, subject to the cool-down of its type.
* At most ``MAX_GROUPS`` groups wait at a time; further groups count in ``dropped``.

Notifications carry the events' summaries, types, device IEEE addresses and ids: the
diagnostic events contain no measurements and no secrets.
"""

from __future__ import annotations

from collections import OrderedDict
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from ..model import DiagnosticEvent, EventType

SEVERITIES = ("info", "warning", "critical")
#: Event types that are a problem of the network (enabled by default). AZD's own
#: capture problems, restarts, recoveries and informational events are not.
DEFAULT_TYPES = frozenset(
    {
        EventType.RATING_CHANGED.value,
        EventType.MASS_OUTAGE.value,
        EventType.INFRASTRUCTURE_PROBLEM.value,
        EventType.COMMUNICATION_INTERRUPTED.value,
        EventType.COORDINATOR_RESET.value,
        EventType.TRANSPORT_FAILURE.value,
        EventType.STACK_STATUS.value,
        EventType.TEST_FAILED.value,
        EventType.PAIRING_FAILED.value,
    }
)
#: Allowed ranges; defaults from a user decision (cool-down 15 min) and an assumed window.
LIMITS: dict[str, tuple[int, int]] = {"cooldown_min": (0, 1440), "window_s": (0, 3600)}
#: Bounds of one notification (the counts stay exact).
MAX_DEVICES = 50
MAX_SUMMARIES = 10
MAX_EVENT_IDS = 50
#: Remembered notified correlation groups.
MAX_NOTIFIED_GROUPS = 1000
#: Groups waiting for their window or cool-down.
MAX_GROUPS = 200

_SEVERE = {
    EventType.MASS_OUTAGE.value: "critical",
    EventType.INFRASTRUCTURE_PROBLEM.value: "critical",
    EventType.TRANSPORT_FAILURE.value: "critical",
    EventType.COMMUNICATION_INTERRUPTED.value: "warning",
    EventType.COORDINATOR_RESET.value: "warning",
    EventType.STACK_STATUS.value: "warning",
    EventType.TEST_FAILED.value: "warning",
    EventType.PAIRING_FAILED.value: "warning",
}


def event_severity(event: DiagnosticEvent) -> str:
    """``critical``, ``warning`` or ``info`` of one diagnostic event."""
    if event.type is EventType.RATING_CHANGED:
        level = event.details.get("to_level")
        return str(level) if level in ("critical", "warning") else "info"
    if event.details.get("phase") == "end":
        return "info"
    if event.details.get("kind") == "host_transport":
        return "warning"
    return _SEVERE.get(event.type.value, "info")


@dataclass(frozen=True, slots=True)
class NotificationSettings:
    """What becomes a notification."""

    enabled: bool = True
    types: frozenset[str] = DEFAULT_TYPES
    min_severity: str = "warning"
    #: Per event type at most one notification in this time (15 min).
    cooldown_min: int = 15
    #: Events arriving within this time after the first one form one notification.
    window_s: int = 60

    def to_dict(self) -> dict[str, Any]:
        """Plain data, types sorted."""
        return {
            "enabled": self.enabled,
            "types": sorted(self.types),
            "min_severity": self.min_severity,
            "cooldown_min": self.cooldown_min,
            "window_s": self.window_s,
        }


def parse_notification_settings(raw: Mapping[str, Any] | None) -> NotificationSettings:
    """Validate stored or entered settings; missing fields keep their default.

    Raises ``ValueError`` naming every invalid field.
    """
    if raw is None:
        return NotificationSettings()
    if not isinstance(raw, Mapping):
        raise ValueError("notifications: must be an object")
    problems: list[str] = []
    default = NotificationSettings()
    known = {"enabled", "types", "min_severity", "cooldown_min", "window_s"}
    problems.extend(f"notifications.{key}: unknown field" for key in raw if key not in known)
    enabled = raw.get("enabled", default.enabled)
    if not isinstance(enabled, bool):
        problems.append("notifications.enabled: must be true or false")
    types_raw = raw.get("types", sorted(default.types))
    valid_types = {t.value for t in EventType}
    if not isinstance(types_raw, list | tuple) or not all(isinstance(t, str) for t in types_raw):
        problems.append("notifications.types: must be a list of event types")
        types: frozenset[str] = default.types
    else:
        unknown = sorted(set(types_raw) - valid_types)
        if unknown:
            problems.append(f"notifications.types: unknown event types {unknown}")
        types = frozenset(types_raw) & valid_types
    severity = raw.get("min_severity", default.min_severity)
    if severity not in SEVERITIES:
        problems.append(f"notifications.min_severity: one of {list(SEVERITIES)}")
    numbers: dict[str, int] = {}
    for key, (low, high) in LIMITS.items():
        value = raw.get(key, getattr(default, key))
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            problems.append(f"notifications.{key}: whole number {low}-{high}")
            value = getattr(default, key)
        numbers[key] = value
    if problems:
        raise ValueError("; ".join(problems))
    return NotificationSettings(
        enabled=bool(enabled),
        types=types,
        min_severity=str(severity),
        cooldown_min=numbers["cooldown_min"],
        window_s=numbers["window_s"],
    )


@dataclass(slots=True)
class Notification:
    """One message about one or more related diagnostic events."""

    instance_id: str
    #: Type of the most severe event (also the cool-down key).
    type: str
    severity: str
    #: ``instance_id:type``: the same notification slot is updated, not stacked.
    key: str
    correlation_id: str | None
    first_at: int
    last_at: int
    sent_at: int
    #: All events in the notification (exact, also beyond the stored lists).
    count: int
    devices: list[str]
    summaries: list[str]
    event_ids: list[str]
    types: list[str]
    #: All correlation groups in the notification (several when groups were merged).
    correlation_ids: list[str] = field(default_factory=list)
    #: The events behind ``summaries`` (same order and bound), so an adapter can word
    #: them in its own language; not part of :meth:`to_dict`.
    events: list[DiagnosticEvent] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Plain data for event buses and APIs."""
        return {
            "instance_id": self.instance_id,
            "type": self.type,
            "severity": self.severity,
            "key": self.key,
            "correlation_id": self.correlation_id,
            "first_at": self.first_at,
            "last_at": self.last_at,
            "sent_at": self.sent_at,
            "count": self.count,
            "devices": list(self.devices),
            "summaries": list(self.summaries),
            "event_ids": list(self.event_ids),
            "types": list(self.types),
            "correlation_ids": list(self.correlation_ids),
        }


@dataclass(slots=True)
class _Group:
    instance_id: str
    correlation_id: str | None
    first_at: int
    last_at: int
    due_at: int
    type: str = ""
    severity: str = "info"
    count: int = 0
    devices: dict[str, None] = field(default_factory=dict)
    summaries: list[str] = field(default_factory=list)
    event_ids: list[str] = field(default_factory=list)
    types: dict[str, None] = field(default_factory=dict)
    #: All correlation groups in this notification (several after a merge).
    correlation_ids: list[str] = field(default_factory=list)
    events: list[DiagnosticEvent] = field(default_factory=list)

    def add(self, event: DiagnosticEvent, severity: str, now: int) -> None:
        self.count += 1
        self.last_at = now
        if SEVERITIES.index(severity) > SEVERITIES.index(self.severity) or not self.type:
            self.severity, self.type = severity, event.type.value
        self.types.setdefault(event.type.value, None)
        for ieee in event.devices:
            if len(self.devices) >= MAX_DEVICES:
                break
            self.devices.setdefault(ieee, None)
        if len(self.summaries) < MAX_SUMMARIES:
            self.summaries.append(event.summary)
            self.events.append(event)
        if len(self.event_ids) < MAX_EVENT_IDS:
            self.event_ids.append(event.id)

    def merge(self, other: _Group) -> None:
        """Take a later group of the same type into this one (one notification)."""
        self.count += other.count
        self.first_at = min(self.first_at, other.first_at)
        self.last_at = max(self.last_at, other.last_at)
        if SEVERITIES.index(other.severity) > SEVERITIES.index(self.severity):
            self.severity = other.severity
        for name in other.types:
            self.types.setdefault(name, None)
        for ieee in other.devices:
            if len(self.devices) >= MAX_DEVICES:
                break
            self.devices.setdefault(ieee, None)
        self.events.extend(other.events[: MAX_SUMMARIES - len(self.summaries)])
        self.summaries.extend(other.summaries[: MAX_SUMMARIES - len(self.summaries)])
        self.event_ids.extend(other.event_ids[: MAX_EVENT_IDS - len(self.event_ids)])
        self.correlation_ids.extend(other.correlation_ids)


@dataclass(slots=True)
class NotifierStats:
    """Counters for the self-diagnosis and tests."""

    received: int = 0
    filtered: int = 0
    grouped: int = 0
    late_correlated: int = 0
    deferred: int = 0
    merged: int = 0
    dropped: int = 0
    sent: int = 0


class Notifier:
    """Filter, group and rate-limit diagnostic events (one per instance or core).

    The caller passes the current time; :meth:`add` returns when :meth:`flush` is due
    next, so the adapter can schedule it (no own timer, deterministic in replay).
    """

    def __init__(self, settings: NotificationSettings | None = None) -> None:
        self.settings = settings or NotificationSettings()
        self.stats = NotifierStats()
        self._groups: dict[str, _Group] = {}
        self._last_sent: dict[str, int] = {}
        #: Notified correlation groups and the event types already reported in them.
        self._notified: OrderedDict[str, set[str]] = OrderedDict()

    def update(self, settings: NotificationSettings) -> None:
        """New settings apply to future events; pending groups stay."""
        self.settings = settings
        if not settings.enabled:
            self._groups.clear()

    def sent_times(self) -> dict[str, int]:
        """When each event type was last notified, to keep the cool-down across restarts."""
        return dict(self._last_sent)

    def restore_sent_times(self, data: Any, now: int) -> None:
        """Take kept :meth:`sent_times` back after a restart.

        Unknown types, times in the future and times older than the longest possible
        cool-down are dropped: they could only delay or not matter.
        """
        if not isinstance(data, Mapping):
            return
        valid = {t.value for t in EventType}
        oldest = now - LIMITS["cooldown_min"][1] * 60_000
        for name, at in data.items():
            if (
                name in valid
                and isinstance(at, int)
                and not isinstance(at, bool)
                and oldest <= at <= now
            ):
                self._last_sent[name] = max(at, self._last_sent.get(name, at))

    def next_due(self) -> int | None:
        """Earliest time a pending group may be sent, ``None`` without one."""
        return min((g.due_at for g in self._groups.values()), default=None)

    def _cooldown_end(self, event_type: str) -> int:
        last = self._last_sent.get(event_type)
        return 0 if last is None else last + self.settings.cooldown_min * 60_000

    def add(self, event: DiagnosticEvent, now: int) -> int | None:
        """Take one stored event; returns :meth:`next_due`."""
        self.stats.received += 1
        settings = self.settings
        severity = event_severity(event)
        if (
            not settings.enabled
            or event.type.value not in settings.types
            or SEVERITIES.index(severity) < SEVERITIES.index(settings.min_severity)
        ):
            self.stats.filtered += 1
            return self.next_due()
        cid = event.correlation_id
        key = f"{event.instance_id}:corr:{cid}" if cid else f"{event.instance_id}:type:{event.type}"
        group = self._groups.get(key)
        notified = self._notified.get(cid) if cid is not None else None
        if (
            group is None
            and notified is not None
            and (event.type.value in notified or event.details.get("phase") == "end")
        ):
            self.stats.late_correlated += 1
            return self.next_due()
        if group is None:
            if len(self._groups) >= MAX_GROUPS:
                self.stats.dropped += 1
                return self.next_due()
            group = _Group(event.instance_id, cid, now, now, now + settings.window_s * 1000)
            if cid is not None:
                group.correlation_ids.append(cid)
            self._groups[key] = group
        else:
            self.stats.grouped += 1
        group.add(event, severity, now)
        group.due_at = max(group.due_at, self._cooldown_end(group.type))
        return self.next_due()

    def flush(self, now: int) -> list[Notification]:
        """Notifications whose window and cool-down have passed (oldest first).

        Due groups of the same type are merged into one notification.
        """
        ready: dict[tuple[str, str], _Group] = {}
        for key, group in sorted(self._groups.items(), key=lambda item: item[1].first_at):
            if group.due_at > now:
                continue
            cooldown_end = self._cooldown_end(group.type)
            if cooldown_end > now:
                group.due_at = cooldown_end
                self.stats.deferred += 1
                continue
            del self._groups[key]
            slot = (group.instance_id, group.type)
            first = ready.get(slot)
            if first is None:
                ready[slot] = group
            else:
                first.merge(group)
                self.stats.merged += 1
        out: list[Notification] = []
        for group in ready.values():
            self._last_sent[group.type] = now
            for cid in group.correlation_ids:
                self._notified.setdefault(cid, set()).update(group.types)
                self._notified.move_to_end(cid)
            while len(self._notified) > MAX_NOTIFIED_GROUPS:
                self._notified.popitem(last=False)
            self.stats.sent += 1
            out.append(
                Notification(
                    instance_id=group.instance_id,
                    type=group.type,
                    severity=group.severity,
                    key=f"{group.instance_id}:{group.type}",
                    correlation_id=group.correlation_id,
                    first_at=group.first_at,
                    last_at=group.last_at,
                    sent_at=now,
                    count=group.count,
                    devices=list(group.devices),
                    summaries=list(group.summaries),
                    event_ids=list(group.event_ids),
                    types=list(group.types),
                    correlation_ids=list(group.correlation_ids),
                    events=list(group.events),
                )
            )
        return out

    def pending(self) -> int:
        """Groups waiting for their window or cool-down."""
        return len(self._groups)


__all__ = [
    "DEFAULT_TYPES",
    "LIMITS",
    "SEVERITIES",
    "Notification",
    "NotificationSettings",
    "Notifier",
    "event_severity",
    "parse_notification_settings",
]
