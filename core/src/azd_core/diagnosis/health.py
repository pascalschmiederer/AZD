"""Network state from Zigbee2MQTT ``bridge/health`` and ``bridge/event``.

Read only, nothing is sent. Of ``bridge/health`` only the device counters
``leave_count``, ``network_address_changes`` and ``messages`` are used;
of ``bridge/event`` only ``device_joined`` and ``device_leave`` with the IEEE address.
No other value of these messages is kept.

Zigbee2MQTT counts its health counters since its own start or since the last health
check with ``reset_on_check``. AZD keeps the points at which a counter changed and
counts the increments inside a period (time reference ``period``). The first value
ever seen has no known start: it is only the base, counting starts at that moment
(time reference ``since_first_seen``). Everything lives in memory only.
"""

from __future__ import annotations

import json
from collections import deque
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from ..model.common import ModelError, normalize_ieee

#: Largest payload read from ``bridge/health`` and ``bridge/event``.
MAX_PAYLOAD = 4 * 1024 * 1024
#: Devices tracked per instance and change points kept per device and counter.
MAX_DEVICES = 5_000
MAX_POINTS = 200
#: Joins remembered while waiting for an early leave.
MAX_JOINS = 1_000
#: Window of the rejoin limit: one sliding hour, as for route changes.
HOUR_MS = 3_600_000


@dataclass(slots=True)
class _Counter:
    """Change points ``(at, value)`` of one cumulative health counter."""

    points: deque[tuple[int, int]] = field(default_factory=lambda: deque(maxlen=MAX_POINTS))

    def add(self, at: int, value: int) -> None:
        if not self.points or self.points[-1][1] != value:
            self.points.append((at, value))

    def in_period(self, start: int, end: int) -> dict[str, Any] | None:
        """Increments in ``[start, end]``; ``None`` without any point up to ``end``."""
        before = [p for p in self.points if p[0] < start]
        inside = [p for p in self.points if start <= p[0] <= end]
        if not before and not inside:
            return None
        previous: int | None = before[-1][1] if before else None
        reference = "period"
        since = start
        count = 0
        steps: list[tuple[int, int]] = []
        for at, value in inside:
            if previous is None:
                # First value ever seen: its start is unknown (Zigbee2MQTT start or health
                # reset, maybe days ago), so it is only the base; counting starts here.
                reference = "since_first_seen"
                since = at
            else:
                step = value - previous if value >= previous else value  # reset by Z2M
                count += step
                if step:
                    steps.append((at, step))
            previous = value
        most, hour_start = _max_in_window(steps, HOUR_MS)
        return {
            "count": count,
            "reference": reference,
            "since": since,
            # Most increments within one sliding hour: a peak counts, not the mean.
            "max_per_hour": most,
            "hour_start": hour_start,
        }


def _max_in_window(steps: list[tuple[int, int]], window_ms: int) -> tuple[int, int | None]:
    """Largest sum of ``steps`` (time, increment) inside any window of ``window_ms``.

    Returns the sum and the time of the first increment of that window. The time of an
    increment is when AZD saw the counter change, so the resolution is the health
    interval of Zigbee2MQTT (default 10 min).
    """
    best, best_start, total, left = 0, None, 0, 0
    for at, step in steps:
        total += step
        while at - steps[left][0] >= window_ms:
            total -= steps[left][1]
            left += 1
        if total > best:
            best, best_start = total, steps[left][0]
    return best, best_start


@dataclass(slots=True)
class _Device:
    leaves: _Counter = field(default_factory=_Counter)
    addresses: _Counter = field(default_factory=_Counter)
    messages: int | None = None
    messages_at: int | None = None


def _payload(raw: bytes) -> Any:
    if len(raw) > MAX_PAYLOAD:
        return None
    try:
        return json.loads(raw)
    except ValueError, RecursionError:
        return None


def _count(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


class NetworkHealth:
    """Health counters and pairing findings of one instance."""

    def __init__(self) -> None:
        self.devices: dict[str, _Device] = {}
        #: IEEE -> time of the last ``device_joined``.
        self.joins: dict[str, int] = {}
        self.health_at: int | None = None
        self.dropped = 0

    def on_health(self, raw: bytes, now: int) -> bool:
        """Take one ``bridge/health`` message; ``True`` if it was usable."""
        data = _payload(raw)
        devices = data.get("devices") if isinstance(data, Mapping) else None
        if not isinstance(devices, Mapping):
            return False
        self.health_at = now
        for key, counters in devices.items():
            if not isinstance(counters, Mapping):
                continue
            try:
                ieee = normalize_ieee(str(key))
            except ModelError:
                continue
            device = self.devices.get(ieee)
            if device is None:
                if len(self.devices) >= MAX_DEVICES:
                    self.dropped += 1
                    continue
                device = self.devices[ieee] = _Device()
            leaves = _count(counters.get("leave_count"))
            addresses = _count(counters.get("network_address_changes"))
            messages = _count(counters.get("messages"))
            if leaves is not None:
                device.leaves.add(now, leaves)
            if addresses is not None:
                device.addresses.add(now, addresses)
            if messages is not None:
                device.messages, device.messages_at = messages, now
        return True

    def on_event(self, raw: bytes, now: int, window_s: tuple[int, int]) -> dict[str, Any] | None:
        """Take one ``bridge/event``; returns a failed pairing or ``None``."""
        data = _payload(raw)
        if not isinstance(data, Mapping) or not isinstance(data.get("data"), Mapping):
            return None
        kind = data.get("type")
        try:
            ieee = normalize_ieee(str(data["data"].get("ieee_address")))
        except ModelError:
            return None
        return self.on_membership(kind, ieee, now, window_s)

    def on_membership(
        self, kind: object, ieee: str, now: int, window_s: tuple[int, int]
    ) -> dict[str, Any] | None:
        """``device_joined`` or ``device_leave`` of a device; other kinds say nothing."""
        low, high = window_s
        # Forget joins that can no longer end in a finding.
        for key in [k for k, at in self.joins.items() if now - at > high * 1000]:
            del self.joins[key]
        if kind == "device_joined":
            if ieee not in self.joins and len(self.joins) >= MAX_JOINS:
                self.dropped += 1
                return None
            self.joins[ieee] = now
            return None
        if kind == "device_leave":
            joined = self.joins.pop(ieee, None)
            if joined is None:
                return None
            after = now - joined
            if low * 1000 <= after <= high * 1000:
                return {
                    "ieee": ieee,
                    "joined_at": joined,
                    "left_at": now,
                    "left_after_s": round(after / 1000, 1),
                    "reference": {"pairing_leave_min_s": low, "pairing_leave_max_s": high},
                }
        return None

    def device(self, ieee: str, start: int, end: int) -> dict[str, Any] | None:
        """Counters of one device for ``[start, end]`` (``None`` without health data)."""
        device = self.devices.get(ieee)
        if device is None:
            return None
        silent = None
        if (
            device.messages == 0
            and device.messages_at is not None
            and start <= device.messages_at <= end
        ):
            silent = {"at": device.messages_at}
        return {
            "rejoins": device.leaves.in_period(start, end),
            "address_changes": device.addresses.in_period(start, end),
            "silent": silent,
        }
