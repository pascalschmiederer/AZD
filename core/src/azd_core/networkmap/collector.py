"""Table queries over the collector's query channel (docs/SAMMLER_VERTRAG.md, "Abfragekanal").

While the running collector reports the capability ``table_requests``, the map scan asks
each router through it: one request per table page on ``<base>/bridge/azd/request``
(``mgmt_lqi`` or ``mgmt_rtg`` with the page's start index), answered on
``<base>/bridge/azd/response`` with the same id. The collector sends exactly the ZDO
request zigbee-herdsman's ``Device.lqi()``/``routingTable()`` send for Zigbee2MQTT's
network map; the order, the pauses and the single repetition are the scan's
(:class:`~.scan.StreamedScan`). Only an answer with an open id of this instance and the
same device ends a query; a late answer of a given-up query has no taker.

Entries are reduced like :func:`~.tables.parse_z2m_map` reduces Zigbee2MQTT's map:
relationship above 3 (``previous child``) and the router itself are dropped, an EUI64 of
zero (some Xiaomi devices) is replaced by the address of the inventory.
"""

from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from ..api import ApiUnavailableError
from ..model import normalize_ieee
from ..payload import json_object
from ..ports import SafetyError
from ..routing.precedence import NEIGHBOR_TYPES, RELATIONSHIPS
from .scan import (
    CODE_END_DEVICE,
    CODE_ERROR,
    CODE_NOT_SUPPORTED,
    CODE_TIMEOUT,
    CODE_UNAVAILABLE,
    ChannelError,
    Page,
    Target,
)
from .tables import lqi_value

if TYPE_CHECKING:
    from ..ports import InboundMessage

#: Topics of the query channel, relative to the base topic.
REQUEST_TOPIC = "bridge/azd/request"
RESPONSE_TOPIC = "bridge/azd/response"
RESPONSE_SCHEMA = "azd.collector.response"
RESPONSE_VERSION = 1
#: Capability of a collector that answers table queries.
TABLE_CAPABILITY = "table_requests"
#: Actions of the two tables.
ACTION_LQI = "mgmt_lqi"
ACTION_RTG = "mgmt_rtg"
#: Largest answer looked at (bytes); a page holds a few entries only.
MAX_RESPONSE_BYTES = 16 * 1024
#: Bounds of the collector's time limit (ms).
TIMEOUT_MIN_MS = 1_000
TIMEOUT_MAX_MS = 60_000
#: Codes of the collector kept as reason of a failed table; others become ``error``.
_KEPT_CODES = frozenset(
    {
        "no_route",
        "no_ack",
        "expired",
        "busy",
        "other",
        "unknown_device",
        "channel_busy",
        "rejected",
        "no_result",
    }
)
_IEEE_ZERO = "0x0000000000000000"
_IEEE_UNKNOWN = "0xffffffffffffffff"


@dataclass(slots=True)
class _Pending:
    instance_id: str
    ieee: str
    action: str
    future: asyncio.Future[Mapping[str, Any]]


class CollectorTables:
    """Open table queries of all instances; one :class:`CollectorTableChannel` each."""

    def __init__(
        self,
        publish: Callable[[str, str, bytes], Awaitable[None]],
        base_topic: Callable[[str], str | None],
        addresses: Callable[[str], Mapping[int, str]],
    ) -> None:
        self._publish = publish
        self._base_topic = base_topic
        self._addresses = addresses
        self._pending: dict[str, _Pending] = {}
        self._channels: dict[str, CollectorTableChannel] = {}

    def channel(self, instance_id: str) -> CollectorTableChannel:
        channel = self._channels.get(instance_id)
        if channel is None:
            channel = self._channels[instance_id] = CollectorTableChannel(self, instance_id)
        return channel

    def forget(self, instance_id: str) -> None:
        self._channels.pop(instance_id, None)

    @property
    def open(self) -> int:
        """Queries waiting for their answer (for tests)."""
        return len(self._pending)

    async def ask(
        self, instance_id: str, target: Target, action: str, start: int, timeout_s: float
    ) -> Page:
        base = self._base_topic(instance_id)
        if base is None:
            raise ChannelError(CODE_ERROR, "no base topic")
        request_id = uuid.uuid4().hex
        timeout_ms = min(TIMEOUT_MAX_MS, max(TIMEOUT_MIN_MS, int(timeout_s * 1000)))
        body = {
            "id": request_id,
            "action": action,
            "ieee": target.ieee,
            "start": start,
            "timeout_ms": timeout_ms,
        }
        future: asyncio.Future[Mapping[str, Any]] = asyncio.get_running_loop().create_future()
        self._pending[request_id] = _Pending(instance_id, target.ieee, action, future)
        try:
            payload = json.dumps(body, separators=(",", ":")).encode()
            try:
                await self._publish(instance_id, f"{base}/{REQUEST_TOPIC}", payload)
            except (ApiUnavailableError, SafetyError) as err:
                raise ChannelError(CODE_UNAVAILABLE, str(err)[:200]) from err
            # The scan bounds the wait (time limit plus its margin) and repeats once.
            answer = await future
        finally:
            self._pending.pop(request_id, None)
            if not future.done():
                future.cancel()
        return self._page(instance_id, target, action, start, answer)

    def on_response(self, instance_id: str, message: InboundMessage) -> None:
        """An answer on the query channel; only an open id of this instance for the same
        device and action counts, anything else is dropped. An older collector refuses a
        table query with ``rejected`` and without ``action``; that answer counts too."""
        if message.retained or not self._pending:
            return
        data = json_object(message.payload, MAX_RESPONSE_BYTES)
        if (
            data is None
            or data.get("schema") != RESPONSE_SCHEMA
            or data.get("version") != RESPONSE_VERSION
        ):
            return
        request_id = data.get("id")
        pending = self._pending.get(request_id) if isinstance(request_id, str) else None
        if (
            pending is None
            or pending.instance_id != instance_id
            or data.get("ieee") != pending.ieee
            or (data.get("action") != pending.action and not _old_refusal(data))
            or pending.future.done()
        ):
            return
        pending.future.set_result(data)

    def _page(
        self, instance_id: str, target: Target, action: str, start: int, answer: Mapping[str, Any]
    ) -> Page:
        if answer.get("ok") is not True:
            raise _failure(answer)
        if answer.get("start") != start:
            # Another page of the same table (e.g. of Zigbee2MQTT's own map running at the
            # same time) reached herdsman's answer matching: not this page, asked again.
            raise ChannelError(CODE_ERROR, "page_mismatch")
        total = _int(answer.get("total"), 255)
        count = _int(answer.get("count"), 255)
        entries = answer.get("entries")
        if total is None or count is None or not isinstance(entries, list):
            raise ChannelError(CODE_ERROR, "invalid answer")
        addresses = self._addresses(instance_id)
        if action == ACTION_LQI:
            kept = [n for e in entries if (n := _neighbor(e, target.ieee, addresses)) is not None]
        else:
            kept = [r for e in entries if (r := _route(e, addresses)) is not None]
        return Page(total, kept, count=count)


class CollectorTableChannel:
    """:class:`~.scan.TableChannel` of one instance over the collector."""

    def __init__(self, hub: CollectorTables, instance_id: str) -> None:
        self._hub = hub
        self.instance_id = instance_id

    async def neighbor_page(self, target: Target, start: int, timeout_s: float) -> Page:
        return await self._hub.ask(self.instance_id, target, ACTION_LQI, start, timeout_s)

    async def routing_page(self, target: Target, start: int, timeout_s: float) -> Page:
        return await self._hub.ask(self.instance_id, target, ACTION_RTG, start, timeout_s)


def _old_refusal(data: Mapping[str, Any]) -> bool:
    """The refusal of a collector without table queries: no ``action``, code ``rejected``."""
    return "action" not in data and data.get("ok") is False and data.get("code") == "rejected"


def _failure(answer: Mapping[str, Any]) -> ChannelError:
    code = answer.get("code")
    if code == "not_supported":
        return ChannelError(CODE_NOT_SUPPORTED)
    if code == "end_device":
        return ChannelError(CODE_END_DEVICE)
    if code == "timeout":
        return ChannelError(CODE_TIMEOUT)
    if code == "zdo_status":
        status = _int(answer.get("zdo_status"), 255)
        return ChannelError(f"zdo_status_0x{status:02x}" if status is not None else CODE_ERROR)
    return ChannelError(code if code in _KEPT_CODES else CODE_ERROR)


def _int(value: Any, top: int) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= top:
        return None
    return value


def _ieee(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        return normalize_ieee(value)
    except ValueError:
        return None


def _neighbor(entry: Any, owner: str, addresses: Mapping[int, str]) -> dict[str, Any] | None:
    """A neighbour entry as the map keeps it, or ``None`` when Zigbee2MQTT would drop it."""
    if not isinstance(entry, Mapping):
        return None
    nwk = _int(entry.get("nwk"), 0xFFFF)
    ieee = _ieee(entry.get("ieee"))
    if ieee in (None, _IEEE_ZERO, _IEEE_UNKNOWN) and nwk is not None:
        ieee = addresses.get(nwk)  # some devices report no EUI64
    relationship = _int(entry.get("relationship"), 7)
    if ieee is None or ieee == owner or relationship is None or relationship > 3:
        return None
    device_type = _int(entry.get("device_type"), 3)
    return {
        "ieee": ieee,
        "nwk": nwk,
        "type": NEIGHBOR_TYPES.get(device_type) if device_type is not None else None,
        "relationship": RELATIONSHIPS.get(relationship, "none"),
        "lqi": lqi_value(entry.get("lqi")),
        "depth": _int(entry.get("depth"), 255),
    }


def _route(entry: Any, addresses: Mapping[int, str]) -> dict[str, Any] | None:
    if not isinstance(entry, Mapping):
        return None
    destination = _int(entry.get("destination"), 0xFFFF)
    next_hop = _int(entry.get("next_hop"), 0xFFFF)
    status = entry.get("status")
    if destination is None or next_hop is None or not isinstance(status, str):
        return None
    if not 0 < len(status) <= 40:
        return None
    return {
        "destination": destination,
        "destination_ieee": addresses.get(destination),
        "status": status,
        "next_hop": next_hop,
        "next_hop_ieee": addresses.get(next_hop),
    }


__all__ = [
    "ACTION_LQI",
    "ACTION_RTG",
    "TABLE_CAPABILITY",
    "CollectorTableChannel",
    "CollectorTables",
]
