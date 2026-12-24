"""MQTT for the core through Home Assistant's own MQTT integration.

No credentials of our own: the connection, its login and TLS belong to the HA MQTT
integration, exactly as in the previous project. Messages are queued per instance
and handed to the core in arrival order by one consumer task.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import time
from collections.abc import Callable
from dataclasses import replace

from homeassistant.components import mqtt
from homeassistant.components.mqtt.models import ReceiveMessage
from homeassistant.core import HomeAssistant, callback

from .azd_core.config import InstanceConfig
from .azd_core.discovery import DISCOVERY_TOPICS, QUIET_S, parse_bridge_info
from .azd_core.ports import (
    DiscoveredInstance,
    InboundMessage,
    LinkProblem,
    MessageHandler,
    TransportKind,
    TransportState,
)

_LOGGER = logging.getLogger(__name__)

#: Messages waiting for the core per instance; excess is dropped and counted.
QUEUE_LIMIT = 10_000
_NOT_CONNECTED = TransportState(
    False, None, LinkProblem.UNREACHABLE, "the Home Assistant MQTT integration is not connected"
)


def _connected(hass: HomeAssistant) -> bool:
    try:
        return mqtt.is_connected(hass)
    except KeyError:  # MQTT integration not loaded
        return False


def _payload(message: ReceiveMessage) -> bytes:
    payload = message.payload
    if isinstance(payload, bytes):
        return payload
    return str(payload).encode()


class HaMqttTransport:
    """Transport of one instance on the shared HA MQTT connection."""

    def __init__(self, hass: HomeAssistant, instance_id: str) -> None:
        self._hass = hass
        self._instance_id = instance_id
        self._unsubscribers: list[Callable[[], None]] = []
        self._queue: asyncio.Queue[tuple[MessageHandler, InboundMessage]] = asyncio.Queue(
            QUEUE_LIMIT
        )
        self._worker: asyncio.Task[None] | None = None
        self.dropped = 0

    @property
    def kind(self) -> TransportKind:
        """HA MQTT always reaches the real network."""
        return TransportKind.PRODUCTION

    async def subscribe(self, topic: str, handler: MessageHandler) -> None:
        """Subscribe through HA MQTT; raw bytes, no decoding."""

        @callback
        def on_message(message: ReceiveMessage) -> None:
            inbound = InboundMessage(
                message.topic, _payload(message), message.retain, int(time.time() * 1000)
            )
            try:
                self._queue.put_nowait((handler, inbound))
            except asyncio.QueueFull:
                self.dropped += 1

        if self._worker is None:
            self._worker = self._hass.async_create_background_task(
                self._consume(), f"azd ingest {self._instance_id}"
            )
        self._unsubscribers.append(
            await mqtt.async_subscribe(self._hass, topic, on_message, qos=0, encoding=None)
        )

    async def _consume(self) -> None:
        while True:
            handler, message = await self._queue.get()
            try:
                await handler(message)
            except Exception:
                _LOGGER.exception("processing of %s failed", message.topic)

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Send through HA MQTT."""
        await mqtt.async_publish(self._hass, topic, payload, qos=0, retain=retain, encoding=None)

    def state(self) -> TransportState:
        """State of the HA MQTT connection; dropped messages count as a data gap."""
        state = TransportState(True) if _connected(self._hass) else _NOT_CONNECTED
        # Queue length for the self-diagnosis.
        return replace(
            state,
            dropped=self.dropped,
            queued=self._queue.qsize(),
            queue_limit=self._queue.maxsize,
        )

    async def close(self) -> None:
        """Unsubscribe and stop the consumer."""
        for unsubscribe in self._unsubscribers:
            unsubscribe()
        self._unsubscribers.clear()
        if self._worker is not None:
            self._worker.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._worker
            self._worker = None


class HaMqttConnector:
    """:class:`azd_core.ports.Connector` on top of the HA MQTT integration."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._transports: dict[str, HaMqttTransport] = {}

    async def open(self, instance: InstanceConfig) -> HaMqttTransport:
        """Create the transport of an instance."""
        await self.close(instance.id)
        transport = HaMqttTransport(self._hass, instance.id)
        self._transports[instance.id] = transport
        return transport

    async def close(self, instance_id: str) -> None:
        """Release one transport."""
        transport = self._transports.pop(instance_id, None)
        if transport is not None:
            await transport.close()

    async def close_all(self) -> None:
        """Release every transport."""
        for instance_id in list(self._transports):
            await self.close(instance_id)


async def discover_instances(hass: HomeAssistant, timeout_s: float) -> list[DiscoveredInstance]:
    """Subscribe briefly to the discovery topics; retained messages arrive at once."""
    found: dict[str, DiscoveredInstance] = {}
    arrived = asyncio.Event()

    @callback
    def on_message(message: ReceiveMessage) -> None:
        info = parse_bridge_info(message.topic, _payload(message))
        if info is not None:
            found[info.base_topic] = info
            arrived.set()

    unsubscribers = [
        await mqtt.async_subscribe(hass, topic, on_message, qos=0, encoding=None)
        for topic in DISCOVERY_TOPICS
    ]
    try:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout_s
        while (remaining := deadline - loop.time()) > 0:
            arrived.clear()
            wait = min(remaining, QUIET_S) if found else remaining
            try:
                async with asyncio.timeout(wait):
                    await arrived.wait()
            except TimeoutError:
                if found:
                    break
    finally:
        for unsubscribe in unsubscribers:
            unsubscribe()
    return [found[key] for key in sorted(found)]
