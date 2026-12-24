"""Test helpers of the core (clock, transports, connector, simulators); never shipped."""

from __future__ import annotations

from azd_core.adapters.replay import _matches
from azd_core.config import InstanceConfig
from azd_core.model import EpochMs
from azd_core.ports import (
    InboundMessage,
    MessageHandler,
    TransportKind,
    TransportState,
)


class ManualClock:
    """A clock that only moves when told to."""

    def __init__(self, now_ms: EpochMs = 1_766_400_000_000) -> None:
        self._now = now_ms
        self._mono = 0.0

    def now_ms(self) -> EpochMs:
        """Current fake wall time."""
        return self._now

    def monotonic_ms(self) -> float:
        """Current fake monotonic time."""
        return self._mono

    def advance(self, ms: int) -> None:
        """Move both clocks forward."""
        self._now += ms
        self._mono += ms


class RecordingTransport:
    """In-memory test transport: records publishes, delivers injected messages."""

    def __init__(self, kind: TransportKind = TransportKind.TEST) -> None:
        self.kind = kind
        self.published: list[tuple[str, bytes, bool]] = []
        self._subscriptions: list[tuple[str, MessageHandler]] = []

    async def subscribe(self, topic: str, handler: MessageHandler) -> None:
        """Register a subscription (MQTT filter with ``+`` and ``#``)."""
        self._subscriptions.append((topic, handler))

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Record instead of sending."""
        self.published.append((topic, payload, retain))

    def state(self) -> TransportState:
        """Always connected."""
        return TransportState(connected=True)

    async def inject(self, message: InboundMessage) -> None:
        """Deliver ``message`` to every subscription whose filter matches its topic."""
        for topic, handler in list(self._subscriptions):
            if _matches(topic, message.topic):
                await handler(message)


class FakeConnector:
    """Connector for tests: hands out :class:`RecordingTransport` objects, never a network."""

    def __init__(self, kind: TransportKind = TransportKind.TEST) -> None:
        self.kind = kind
        self.transports: dict[str, RecordingTransport] = {}
        self.opened: list[InstanceConfig] = []
        self.closed: list[str] = []

    async def open(self, instance: InstanceConfig) -> RecordingTransport:
        """Create and remember a transport."""
        self.opened.append(instance)
        transport = RecordingTransport(self.kind)
        self.transports[instance.id] = transport
        return transport

    async def close(self, instance_id: str) -> None:
        """Forget the transport."""
        self.closed.append(instance_id)
        self.transports.pop(instance_id, None)

    async def close_all(self) -> None:
        """Forget every transport."""
        for instance_id in list(self.transports):
            await self.close(instance_id)
