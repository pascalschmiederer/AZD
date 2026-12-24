"""Management access to Zigbee2MQTT: the port.

The core stops and starts Zigbee2MQTT only through a :class:`ServiceControl` that the
user set up explicitly. The runtime registers the ways it offers as a :class:`Backend`;
Home Assistant offers the Supervisor (add-on).
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, Protocol


class ServiceState(StrEnum):
    """State of the Zigbee2MQTT service as the management access reports it."""

    RUNNING = "running"
    STOPPED = "stopped"
    UNKNOWN = "unknown"


class ServiceError(RuntimeError):
    """The management access refused or failed; the text names the cause, no secrets."""


class ServiceControl(Protocol):
    """Stops and starts one Zigbee2MQTT installation."""

    async def state(self) -> ServiceState:
        """Current state; raises :class:`ServiceError` when it cannot be read."""
        ...

    async def stop(self) -> None:
        """Stop the service and return when the management access confirms it."""
        ...

    async def start(self) -> None:
        """Start the service; readiness is checked separately (``bridge/state``)."""
        ...


@dataclass(frozen=True, slots=True)
class Backend:
    """A way to stop and start Zigbee2MQTT that a runtime offers."""

    kind: str
    #: ``build(service settings) -> ServiceControl``.
    build: Callable[[Mapping[str, Any]], ServiceControl]
    #: Detected targets for the setup (e.g. Zigbee2MQTT add-ons); may be empty.
    candidates: Callable[[], Awaitable[list[dict[str, Any]]]] | None = None
