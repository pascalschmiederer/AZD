"""Own MQTT client (aiomqtt) for the end-to-end tests against a throwaway broker.

Formerly the client of the standalone runtime (removed); kept as a test
helper so the core runs in production mode against a real broker without Home Assistant.

All instances share one client (``_Link``); each instance gets a lightweight
transport view. Connections are kept alive in the background
with bounded exponential backoff, and subscriptions are restored after every
reconnect before the link reports itself connected. Failures are classified into
a ``LinkProblem``; messages never carry credentials.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import random
import secrets
import socket
import ssl
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from typing import Any, cast

import aiomqtt
from paho.mqtt.reasoncodes import ReasonCode

from azd_core.config import InstanceConfig
from azd_core.ports import (
    Clock,
    InboundMessage,
    LinkProblem,
    MessageHandler,
    TransportKind,
    TransportState,
)

_LOGGER = logging.getLogger(__name__)

#: Reconnect delays in seconds: first retry after BACKOFF_MIN, doubling up to BACKOFF_MAX.
BACKOFF_MIN, BACKOFF_MAX = 1.0, 60.0
#: Bound for received messages waiting for dispatch; aiomqtt drops the excess.
MAX_QUEUED_MESSAGES = 10_000
#: Connect timeout of the background links, in seconds.
CONNECT_TIMEOUT_S = 10.0
#: MQTT v3 return codes and v5 reason codes that mean "credentials rejected".
_AUTH_CODES = frozenset({4, 5, 134, 135})


@dataclass(frozen=True, slots=True)
class BrokerConfig:
    """Connection to the throwaway test broker (HA brings its own MQTT link)."""

    host: str
    port: int = 1883
    username: str | None = None
    password: str | None = field(default=None, repr=False)
    tls: bool = False
    #: PEM file with the CA that signed the broker certificate; system CAs when ``None``.
    tls_ca_file: str | None = None
    #: Certificate and host name check; only an explicit ``False`` disables it.
    tls_verify: bool = True


class BrokerSettingsError(Exception):
    """The broker settings cannot be used at all (e.g. unreadable CA file)."""

    def __init__(self, problem: LinkProblem, message: str) -> None:
        super().__init__(message)
        self.problem = problem
        self.message = message


def tls_context(broker: BrokerConfig) -> ssl.SSLContext | None:
    """TLS settings of ``broker``; verification is only off when explicitly configured."""
    if not broker.tls:
        return None
    try:
        context = ssl.create_default_context(cafile=broker.tls_ca_file)
    except FileNotFoundError as err:
        raise BrokerSettingsError(LinkProblem.TLS_FAILED, "CA file not found") from err
    except (ssl.SSLError, OSError, ValueError) as err:
        raise BrokerSettingsError(LinkProblem.TLS_FAILED, "CA file cannot be read") from err
    if not broker.tls_verify:
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
    return context


class _DropCounter(logging.LoggerAdapter):  # type: ignore[type-arg]
    """aiomqtt reports a full incoming queue only as a log warning; count it."""

    def __init__(self, link: _Link) -> None:
        super().__init__(_LOGGER, {})
        self._link = link

    def warning(self, msg: object, *args: Any, **kwargs: Any) -> None:
        if isinstance(msg, str) and "queue is full" in msg.lower():
            self._link.dropped += 1
        super().warning(msg, *args, **kwargs)


def _client(
    broker: BrokerConfig,
    timeout_s: float,
    logger: logging.LoggerAdapter | None = None,  # type: ignore[type-arg]
) -> aiomqtt.Client:
    context = tls_context(broker)
    return aiomqtt.Client(
        broker.host,
        broker.port,
        username=broker.username,
        password=broker.password,
        identifier=f"azd-{secrets.token_hex(6)}",
        tls_context=context,
        tls_insecure=(not broker.tls_verify) if context is not None else None,
        timeout=timeout_s,
        max_queued_incoming_messages=MAX_QUEUED_MESSAGES,
        logger=cast(logging.Logger, logger) if logger is not None else None,
    )


def _chain(err: BaseException) -> Iterator[BaseException]:
    seen: set[int] = set()
    current: BaseException | None = err
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        yield current
        current = current.__cause__ or current.__context__


#: Shown when the broker answers a SUBSCRIBE with a failure code (usually missing ACL rights).
SUBSCRIPTION_REFUSED = "the broker refused the subscription (missing read permission?)"


async def _subscribe(client: aiomqtt.Client, topic: str) -> bool:
    """Subscribe and report whether the broker granted it.

    aiomqtt does not raise on a refused subscription; it returns the SUBACK codes
    (granted QoS ints for MQTT 3.1.1, reason codes for MQTT 5). 0x80 and above is a failure.
    """
    result = await client.subscribe(topic)
    return all((code.value if isinstance(code, ReasonCode) else code) < 0x80 for code in result)


def classify(err: BaseException) -> tuple[LinkProblem, str]:
    """Map a connection failure to a problem class and a message without secrets."""
    for exc in _chain(err):
        if isinstance(exc, BrokerSettingsError):
            return exc.problem, exc.message
        if isinstance(exc, ssl.SSLCertVerificationError):
            return LinkProblem.TLS_FAILED, f"certificate rejected: {exc.verify_message}"
        if isinstance(exc, ssl.SSLError):
            return (
                LinkProblem.TLS_FAILED,
                f"TLS handshake failed: {getattr(exc, 'reason', None) or exc}",
            )
        if isinstance(exc, aiomqtt.MqttCodeError):
            code = exc.rc if isinstance(exc.rc, int) else getattr(exc.rc, "value", None)
            if code in _AUTH_CODES:
                return LinkProblem.AUTH_FAILED, "the broker rejected the user name or password"
            return LinkProblem.REFUSED, "the broker refused the connection"
        if isinstance(exc, TimeoutError):
            return LinkProblem.TIMEOUT, "no answer from the broker in time"
        if isinstance(exc, socket.gaierror):
            return LinkProblem.UNREACHABLE, "host name cannot be resolved"
        if isinstance(exc, ConnectionRefusedError):
            return LinkProblem.UNREACHABLE, "broker not reachable (connection refused)"
        if isinstance(exc, OSError):
            reason = exc.strerror or type(exc).__name__
            return LinkProblem.UNREACHABLE, f"broker not reachable ({reason})"
    if "timed out" in str(err).lower():
        return LinkProblem.TIMEOUT, "no answer from the broker in time"
    return LinkProblem.ERROR, f"connection failed ({type(err).__name__})"


@dataclass
class _View:
    """Transport of one instance on a shared link."""

    link: _Link
    instance_id: str
    subscriptions: list[tuple[str, MessageHandler]] = field(default_factory=list)

    @property
    def kind(self) -> TransportKind:
        """Always production: this client reaches real brokers."""
        return TransportKind.PRODUCTION

    async def subscribe(self, topic: str, handler: MessageHandler) -> None:
        """Deliver matching messages to ``handler``; survives reconnects."""
        self.subscriptions.append((topic, handler))
        await self.link.ensure_subscribed(topic)

    async def publish(self, topic: str, payload: bytes, *, retain: bool = False) -> None:
        """Send a message; fails while the link is down."""
        await self.link.publish(topic, payload, retain=retain)

    def state(self) -> TransportState:
        """State of the shared link, or refused when the broker denied one of our topics."""
        state = self.link.state
        if state.connected and any(t in self.link.refused for t, _ in self.subscriptions):
            state = TransportState(False, state.since, LinkProblem.REFUSED, SUBSCRIPTION_REFUSED)
        # Messages aiomqtt dropped (queue full) go back to the core as a data gap;
        # the queue length is part of the self-diagnosis.
        return replace(
            state,
            dropped=self.link.dropped,
            queued=self.link.queued(),
            queue_limit=MAX_QUEUED_MESSAGES,
        )


class _Link:
    """One aiomqtt client kept connected in the background."""

    def __init__(self, broker: BrokerConfig, clock: Clock) -> None:
        self.broker = broker
        self.views: dict[str, _View] = {}
        self.state = TransportState(connected=False)
        #: Topics the broker refused on the current connection; only their views suffer.
        self.refused: set[str] = set()
        #: Received messages aiomqtt dropped because its queue was full.
        self.dropped = 0
        self._clock = clock
        self._client: aiomqtt.Client | None = None
        self._task: asyncio.Task[None] | None = None

    def queued(self) -> int | None:
        """Received messages waiting in aiomqtt's queue; ``None`` while not connected."""
        client = self._client
        return len(client.messages) if client is not None else None

    def start(self) -> None:
        """Begin connecting; returns immediately."""
        if self._task is None:
            self._task = asyncio.create_task(self._run(), name=f"azd-mqtt-{self.broker.host}")

    async def stop(self) -> None:
        """Disconnect and end the background task."""
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None
        self.state = TransportState(connected=False)

    def _topics(self) -> set[str]:
        return {topic for view in self.views.values() for topic, _ in view.subscriptions}

    async def ensure_subscribed(self, topic: str) -> None:
        """Subscribe now if connected; otherwise the connect in progress or the next one
        does it (see ``_run``)."""
        client = self._client
        if client is not None:
            try:
                granted = await _subscribe(client, topic)
            except aiomqtt.MqttError as err:
                # The link is going down; the reconnect restores every subscription.
                _LOGGER.debug("subscribe %s failed: %s", topic, err)
                return
            self._note(topic, granted=granted)

    def _note(self, topic: str, *, granted: bool) -> None:
        if granted:
            self.refused.discard(topic)
        elif topic not in self.refused:
            self.refused.add(topic)
            _LOGGER.warning(
                "MQTT broker %s:%s refused the subscription to %s",
                self.broker.host,
                self.broker.port,
                topic,
            )

    async def release(self, instance_id: str) -> None:
        """Drop a view and unsubscribe topics nobody needs any more."""
        view = self.views.pop(instance_id, None)
        client = self._client
        if view is None or client is None:
            return
        unused = {t for t, _ in view.subscriptions} - self._topics()
        self.refused -= unused
        for topic in unused:
            with contextlib.suppress(aiomqtt.MqttError):
                await client.unsubscribe(topic)

    async def publish(self, topic: str, payload: bytes, *, retain: bool) -> None:
        """Send through the current client."""
        if self._client is None:
            raise ConnectionError("not connected to the broker")
        await self._client.publish(topic, payload, retain=retain)

    async def _run(self) -> None:
        delay = BACKOFF_MIN
        while True:
            try:
                async with _client(self.broker, CONNECT_TIMEOUT_S, _DropCounter(self)) as client:
                    done: set[str] = set()
                    self.refused.clear()
                    # Topics added while subscribing are caught by the next round; after
                    # _client is set, ensure_subscribed handles new ones itself.
                    while missing := self._topics() - done:
                        for topic in sorted(missing):
                            self._note(topic, granted=await _subscribe(client, topic))
                        done |= missing
                    # Connected counts once the subscriptions are back, not earlier.
                    self._client = client
                    self.state = TransportState(True, self._clock.now_ms())
                    delay = BACKOFF_MIN
                    _LOGGER.info(
                        "connected to MQTT broker %s:%s", self.broker.host, self.broker.port
                    )
                    async for message in client.messages:
                        await self._dispatch(message)
            except asyncio.CancelledError:
                raise
            except Exception as err:  # every failure means: wait and connect again
                if self._client is not None:
                    # An established connection broke; it was not refused.
                    problem, text = LinkProblem.UNREACHABLE, "connection to the broker lost"
                else:
                    problem, text = classify(err)
                if self.state.connected or self.state.problem != problem:
                    _LOGGER.warning(
                        "MQTT broker %s:%s: %s", self.broker.host, self.broker.port, text
                    )
                self.state = TransportState(False, self._clock.now_ms(), problem, text)
            finally:
                self._client = None
            # Jitter avoids reconnect storms of several instances after a broker restart.
            await asyncio.sleep(delay * random.uniform(0.8, 1.2))
            delay = min(delay * 2, BACKOFF_MAX)

    async def _dispatch(self, message: aiomqtt.Message) -> None:
        payload = message.payload
        if isinstance(payload, str):
            data = payload.encode()
        elif isinstance(payload, bytes | bytearray):
            data = bytes(payload)
        else:
            data = b"" if payload is None else str(payload).encode()
        inbound = InboundMessage(str(message.topic), data, message.retain, self._clock.now_ms())
        for view in list(self.views.values()):
            for pattern, handler in list(view.subscriptions):
                if not message.topic.matches(pattern):
                    continue
                try:
                    await handler(inbound)
                except Exception:
                    _LOGGER.exception("handler for %s failed", pattern)


class AiomqttConnector:
    """:class:`azd_core.ports.Connector` with one own MQTT connection for every instance."""

    def __init__(self, clock: Clock, broker: BrokerConfig) -> None:
        self._clock = clock
        self._broker = broker
        self._link: _Link | None = None

    async def open(self, instance: InstanceConfig) -> _View:
        """Attach ``instance`` to the link, creating the link if needed."""
        await self.close(instance.id)
        if self._link is None:
            self._link = _Link(self._broker, self._clock)
            self._link.start()
        view = _View(self._link, instance.id)
        self._link.views[instance.id] = view
        return view

    async def close(self, instance_id: str) -> None:
        """Detach an instance; stop the link when no instance uses it any more."""
        link = self._link
        if link is None or instance_id not in link.views:
            return
        await link.release(instance_id)
        if not link.views:
            self._link = None
            await link.stop()

    async def close_all(self) -> None:
        """Stop the link."""
        if self._link is not None:
            for instance_id in list(self._link.views):
                await self.close(instance_id)
