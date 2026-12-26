"""Ports: the interfaces through which the core reaches its environment.

Each runtime (Home Assistant, replay, tests) supplies implementations.
The core itself never imports a platform; see docs/ARCHITEKTUR.md.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Coroutine, Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import TYPE_CHECKING, Any, Protocol

from .config import InstanceConfig, StorageSettings
from .model import (
    DeviceSnapshot,
    DiagnosticEvent,
    EpochMs,
    EventPage,
    EventQuery,
    Observation,
    StatsQuery,
    StatsResult,
)

if TYPE_CHECKING:
    from .storage.ways_db import WayRows
    from .zerostack.history import ZsBucket, ZsQuery, ZsRows


class SafetyError(RuntimeError):
    """An operation would reach a production network from a test or replay runtime."""


class TransportKind(StrEnum):
    """Marks every transport so test and replay can never reach production."""

    PRODUCTION = "production"
    REPLAY = "replay"
    TEST = "test"


@dataclass(frozen=True, slots=True)
class InboundMessage:
    """One MQTT message as received."""

    topic: str
    payload: bytes
    retained: bool
    received_at: EpochMs


type MessageHandler = Callable[[InboundMessage], Awaitable[None]]


class LinkProblem(StrEnum):
    """Why a broker connection failed; the UI maps each to an understandable hint."""

    AUTH_FAILED = "auth_failed"
    UNREACHABLE = "unreachable"
    TLS_FAILED = "tls_failed"
    TIMEOUT = "timeout"
    REFUSED = "refused"
    ERROR = "error"


@dataclass(frozen=True, slots=True)
class TransportState:
    """Connection state of a transport; ``message`` never contains secrets."""

    connected: bool
    since: EpochMs | None = None
    problem: LinkProblem | None = None
    message: str | None = None
    #: Received messages the transport dropped before the core saw them (queue full),
    #: counted since the transport was created; reported as ``data_gap``.
    dropped: int = 0
    #: Received messages waiting for the core right now and the bound of that queue;
    #: ``None`` where the transport has no own queue.
    queued: int | None = None
    queue_limit: int | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to plain data."""
        return {
            "connected": self.connected,
            "since": self.since,
            "problem": self.problem.value if self.problem else None,
            "message": self.message,
            "dropped": self.dropped,
            "queued": self.queued,
            "queue_limit": self.queue_limit,
        }


@dataclass(frozen=True, slots=True)
class DiscoveredInstance:
    """A Zigbee2MQTT instance found through its retained ``<base>/bridge/info``."""

    base_topic: str
    version: str | None = None
    coordinator: str | None = None


class MqttTransport(Protocol):
    """MQTT access of one instance (HA MQTT, own client, replay or test)."""

    @property
    def kind(self) -> TransportKind:
        """Whether this transport reaches a production network."""
        ...

    async def subscribe(self, topic: str, handler: MessageHandler) -> None:
        """Deliver messages matching ``topic`` to ``handler``."""
        ...

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Send a message."""
        ...

    def state(self) -> TransportState:
        """Current connection state."""
        ...


class Connector(Protocol):
    """Opens production transports for a runtime (HA MQTT; own client in tests)."""

    async def open(self, instance: InstanceConfig) -> MqttTransport:
        """Return a transport for ``instance``; connects in the background, never blocks."""
        ...

    async def close(self, instance_id: str) -> None:
        """Release the transport of an instance."""
        ...

    async def close_all(self) -> None:
        """Release every transport (shutdown)."""
        ...


class Clock(Protocol):
    """Time source; wall clock for timestamps, monotonic clock for durations."""

    def now_ms(self) -> EpochMs:
        """UTC milliseconds since the epoch."""
        ...

    def monotonic_ms(self) -> float:
        """Monotonic milliseconds for measuring durations."""
        ...


class ConfigStore(Protocol):
    """Persistent configuration (HA config entries; memory in tests and replay)."""

    async def load(self) -> Mapping[str, Any] | None:
        """Return stored configuration data, or ``None`` if nothing is stored."""
        ...

    async def save(self, data: Mapping[str, Any]) -> None:
        """Persist configuration data including secrets."""
        ...


class Storage(Protocol):
    """History of observations, events and device identities (docs/DATENMODELL.md).

    Lifecycle: :meth:`configure` → :meth:`open` → :meth:`run` as a background task →
    :meth:`close`. Implementations never block the event loop; ``append_*`` and
    :meth:`save_devices` only buffer, :meth:`run` writes in the background.
    """

    def configure(self, settings: StorageSettings) -> None:
        """Apply retention, size limit and buffer settings."""
        ...

    async def open(self) -> list[DeviceSnapshot]:
        """Open the storage; return the stored device identities with address timelines."""
        ...

    async def run(self, publish: EventHandler) -> None:
        """Write buffered data and clean up until cancelled; ``publish`` gets data gaps."""
        ...

    async def flush(self) -> None:
        """Write everything buffered now."""
        ...

    async def pause(self) -> None:
        """Write the buffer and stop writing (for example during a backup)."""
        ...

    async def resume(self) -> None:
        """Continue writing after :meth:`pause`."""
        ...

    async def close(self) -> None:
        """Write the buffer and release the storage."""
        ...

    async def append_observations(self, observations: Sequence[Observation]) -> None:
        """Store observations."""
        ...

    async def append_events(self, events: Sequence[DiagnosticEvent]) -> None:
        """Store events."""
        ...

    async def save_devices(self, devices: Sequence[DeviceSnapshot]) -> None:
        """Store the current identity, name and address timeline of devices."""
        ...

    def append_zerostack(self, rows: Sequence[ZsBucket]) -> None:
        """Store closed buckets of the ZeroStack history (added to stored ones)."""
        ...

    async def query_zerostack(self, query: ZsQuery) -> ZsRows:
        """Stored ZeroStack buckets of one instance (docs/DATENMODELL.md)."""
        ...

    async def recent_events(self, instance_id: str | None, limit: int) -> list[DiagnosticEvent]:
        """Return the newest events first, optionally of one instance."""
        ...

    async def list_events(self, query: EventQuery) -> EventPage:
        """Return one page of filtered events, newest first."""
        ...

    async def query_stats(self, query: StatsQuery) -> StatsResult:
        """Return statistics of one instance for a time range."""
        ...

    async def query_ways(self, instance_id: str, start: EpochMs, end: EpochMs) -> WayRows:
        """Response times of one instance per way back, summed per hour."""
        ...

    def stats(self) -> dict[str, Any]:
        """Storage state for the self-diagnosis, including data dropped by limits."""
        ...

    async def count_instance(self, instance_id: str) -> dict[str, int]:
        """Rows of an instance :meth:`delete_instance` would delete (may be estimated)."""
        ...

    async def delete_instance(self, instance_id: str) -> dict[str, int]:
        """Delete every stored row of a removed instance; deleted rows per table."""
        ...

    async def instance_ids(self) -> set[str]:
        """Instances with stored devices or events."""
        ...


class Permission(StrEnum):
    """Minimum distinction required: reading diagnostics vs. changing anything."""

    READ = "read"
    WRITE = "write"


@dataclass(frozen=True, slots=True)
class Principal:
    """An authenticated user, API key or automation."""

    id: str
    name: str
    permissions: frozenset[Permission]


class Authorizer(Protocol):
    """Server-side permission check."""

    def is_allowed(self, principal: Principal, permission: Permission) -> bool:
        """Whether ``principal`` holds ``permission``."""
        ...


type EventHandler = Callable[[DiagnosticEvent], None]


class EventBus(Protocol):
    """Hands diagnostic events to the runtime (HA bus, WebSocket clients, ...)."""

    def publish(self, event: DiagnosticEvent) -> None:
        """Deliver an event to all subscribers; must not raise."""
        ...

    def subscribe(self, handler: EventHandler) -> Callable[[], None]:
        """Register ``handler``; the returned callable unsubscribes."""
        ...


class TaskRunner(Protocol):
    """Lifecycle of background tasks; never blocks the host event loop."""

    def start(self, name: str, coro: Coroutine[Any, Any, None]) -> None:
        """Run ``coro`` in the background under ``name``."""
        ...

    def running(self) -> list[str]:
        """Names of tasks still running."""
        ...

    async def shutdown(self, timeout_s: float) -> None:
        """Cancel all tasks and wait at most ``timeout_s`` seconds."""
        ...
