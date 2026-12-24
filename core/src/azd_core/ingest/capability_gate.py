"""Which capability reports become a ``capability_changed`` event.

The collector reports its capabilities at every start and whenever one changes. Taken
one by one, that gave a burst of events at every restart of Home Assistant (the core
starts without states and took every report as a change) and short-lived states at
every start of Zigbee2MQTT (RSSI "unsupported" until the ZeroStack telemetry is
negotiated again a few seconds later, last hop "unknown" until the first frame). Both
read as final and hid the real changes.

Rules:

- The state last published as an event is the reference, also across a restart of the
  core (``set_baseline`` with the newest stored event per capability).
- A report equal to the reference is no event.
- During the first ``START_GRACE_MS`` of a collector run a differing state is only held;
  when the grace has passed, the state it ended with is published (with the time it
  began), unless it is the reference again.
- Without any reference (a capability never seen before) the first known state is
  published at once; ``unknown`` alone says nothing and is not published.
- After the grace every change is published at once, as before.
"""

from __future__ import annotations

from dataclasses import dataclass

#: How long after the start of a collector run differing states are only held.
START_GRACE_MS = 120_000
#: The state that says nothing yet.
_UNKNOWN = "unknown"


@dataclass(frozen=True, slots=True)
class CapabilityChange:
    """A change to publish: ``state`` since ``at``."""

    name: str
    state: str
    at: int
    reason: str | None


class CapabilityGate:
    """Decides per report which capability changes are published."""

    def __init__(self) -> None:
        self._published: dict[str, str] = {}
        self._pending: dict[str, CapabilityChange] = {}
        self._run_since: int | None = None
        self.baseline_loaded = False

    def set_baseline(self, states: dict[str, str]) -> None:
        """States of the newest stored events; names already seen in this run win."""
        for name, state in states.items():
            self._published.setdefault(name, state)
        self.baseline_loaded = True

    def run_started(self, at: int) -> None:
        """A new collector run (or the first batch after a start of the core)."""
        self._run_since = at

    def _in_grace(self, at: int) -> bool:
        return self._run_since is not None and at - self._run_since < START_GRACE_MS

    def report(self, name: str, state: str, at: int, reason: str | None) -> CapabilityChange | None:
        """One reported state; returns the change to publish now, if any."""
        published = self._published.get(name)
        if published == state:
            self._pending.pop(name, None)
            return None
        if published is None:
            if state == _UNKNOWN:
                return None
            self._pending.pop(name, None)
            self._published[name] = state
            return CapabilityChange(name, state, at, reason)
        if self._in_grace(at):
            held = self._pending.get(name)
            since = held.at if held is not None and held.state == state else at
            self._pending[name] = CapabilityChange(name, state, since, reason)
            return None
        self._pending.pop(name, None)
        self._published[name] = state
        return CapabilityChange(name, state, at, reason)

    def settle(self, at: int) -> list[CapabilityChange]:
        """Held states whose grace has passed at ``at`` (batch time), oldest first."""
        if not self._pending or self._in_grace(at):
            return []
        due = sorted(self._pending.values(), key=lambda c: (c.at, c.name))
        self._pending.clear()
        out = []
        for change in due:
            if self._published.get(change.name) != change.state:
                self._published[change.name] = change.state
                out.append(change)
        return out


__all__ = ["START_GRACE_MS", "CapabilityChange", "CapabilityGate"]
