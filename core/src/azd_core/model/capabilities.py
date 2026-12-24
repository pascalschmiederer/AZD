"""Capabilities: which telemetry and management functions an installation offers."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Any

from .common import EpochMs, ModelError, validate_epoch_ms


class CapabilityState(StrEnum):
    """Detected support of a capability; unknown until detected."""

    AVAILABLE = "available"
    LIMITED = "limited"
    UNSUPPORTED = "unsupported"
    UNKNOWN = "unknown"


@dataclass(frozen=True, slots=True)
class Capability:
    """State of one named capability at detection time."""

    name: str
    state: CapabilityState
    detected_at: EpochMs
    reason: str | None = None

    def __post_init__(self) -> None:
        if not self.name:
            raise ModelError("capability name must not be empty")
        validate_epoch_ms(self.detected_at)

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data."""
        return {
            "name": self.name,
            "state": self.state.value,
            "detected_at": self.detected_at,
            "reason": self.reason,
        }


class CapabilitySet:
    """Capabilities of one instance; unknown names report ``UNKNOWN``."""

    def __init__(self) -> None:
        self._items: dict[str, Capability] = {}

    def update(self, capability: Capability) -> bool:
        """Store a detection result; return whether the state changed."""
        previous = self._items.get(capability.name)
        self._items[capability.name] = capability
        return previous is None or previous.state != capability.state

    def state(self, name: str) -> CapabilityState:
        """Return the state of ``name``."""
        item = self._items.get(name)
        return item.state if item else CapabilityState.UNKNOWN

    def all(self) -> list[Capability]:
        """Return all detected capabilities sorted by name."""
        return [self._items[name] for name in sorted(self._items)]
