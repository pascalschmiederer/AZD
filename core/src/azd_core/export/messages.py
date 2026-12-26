"""Pseudonymized Zigbee2MQTT and collector messages for replay (docs/EXPORTFORMAT.md).

Messages are first reduced to the positive list of the bridge mirror
(:mod:`azd_core.bridge`) and the collector contract (:mod:`azd_core.ingest.contract`)
while they still carry real identifiers (:class:`Item`); after the pseudonymizer is
frozen, :func:`render` writes them back in the Zigbee2MQTT or collector wire format
with artificial names, IEEE and network addresses. Nothing of the original payload is
copied as a whole.

Two sources: a snapshot of the live mirror (:func:`snapshot_items`) or a recorded
message stream (:func:`stream_items`, command line and later the full recording).
"""

from __future__ import annotations

import bisect
import contextlib
import copy
import json
import re
from collections import Counter
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from typing import Any

from ..bridge import BridgeMirror, battery_low, parse_last_seen
from ..ingest.contract import (
    BATCH_SCHEMA,
    BATCH_VERSION,
    EVENTS_TOPIC,
    AddressSeen,
    CapabilitiesReport,
    CollectorBatch,
    Confirm,
    ConfirmFailure,
    ContractError,
    CoordinatorReset,
    DeviceJoin,
    FrameReceived,
    RequestDone,
    RouteRecord,
    StatePublished,
    TransportErrors,
    parse_batch,
)
from ..payload import json_object
from ..ports import InboundMessage
from .pseudonym import Pseudonymizer, TimeMap, UnmappedError

#: Base topic of every exported message; the real one may name the home.
EXPORT_BASE_TOPIC = "zigbee2mqtt"
#: Placeholder instance id of the shadow mirror of a recorded stream.
_SHADOW_INSTANCE = "00000000-0000-4000-8000-0000000000e0"
#: Text fields copied from device firmware or Zigbee2MQTT definitions: printable only.
_SAFE_TEXT = re.compile(r"^[\w .,:;()/&+'\"%#*\[\]-]{0,200}$", re.UNICODE)
_TOKEN = re.compile(r"^[A-Za-z0-9_.:+-]{1,64}$")
#: 16 hex digits in a row (colons removed first): the shape of an IEEE address.
_IEEE_IN_TEXT = re.compile(r"(?<![0-9a-f])[0-9a-f]{16}(?![0-9a-f])", re.IGNORECASE)
_CAP_STATES = frozenset({"available", "limited", "unsupported", "unknown"})
#: Capability names of the collector contract (docs/SAMMLER_VERTRAG.md); others are dropped.
CAPABILITY_NAMES = frozenset(
    {
        "frames",
        "hops",
        "route_records",
        "round_trips",
        "retries",
        "rssi",
        "send_status",
        "confirm_time",
        "coordinator_reset",
        "join_parent",
        "sequence",
        "table_requests",
        "z2m_processing",
        "transport_errors",
        "read_requests",
    }
)
#: Collector version: plain semantic version, optional simple pre-release.
_VERSION = re.compile(r"^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:dev|alpha|beta|rc)\.?\d{0,4})?$")


def _names_ieee(value: str) -> bool:
    """Whether a text holds an IEEE address (16 hex digits, also with colons)."""
    return _IEEE_IN_TEXT.search(value.replace(":", "")) is not None


def safe_text(value: object) -> str | None:
    """A device or definition text, or ``None`` if it has unexpected characters.

    Firmware may put the device's own IEEE address into a model or build text;
    such a text is dropped like one with unexpected characters.
    """
    if isinstance(value, str) and _SAFE_TEXT.match(value) and not _names_ieee(value):
        return value
    return None


def safe_capability(value: object) -> str | None:
    """A capability name of the collector contract, else ``None``."""
    return value if isinstance(value, str) and value in CAPABILITY_NAMES else None


def safe_version(value: object) -> str | None:
    """A collector version like ``0.0.51``, else ``None``."""
    return value if isinstance(value, str) and _VERSION.match(value) else None


def safe_token(value: object) -> str | None:
    """A short technical token (cluster, attribute, version), else ``None``."""
    if isinstance(value, str) and _TOKEN.match(value) and not _names_ieee(value):
        return value
    return None


@dataclass(frozen=True, slots=True)
class Item:
    """One message reduced to its positive list, still with real identifiers."""

    at: int
    kind: str
    data: Any
    retained: bool = False


@dataclass(slots=True)
class StreamResult:
    """Items of a recorded stream plus what was left out and why."""

    items: list[Item]
    omitted: Counter[str]


def snapshot_items(mirror: BridgeMirror) -> list[Item]:
    """The current mirror as retained messages at the times they arrived."""
    items: list[Item] = []
    if mirror.info is not None and mirror.info_at is not None:
        items.append(Item(mirror.info_at, "info", copy.deepcopy(mirror.info), True))
    if mirror.state is not None and mirror.state_at is not None:
        items.append(Item(mirror.state_at, "state", mirror.state, True))
    if mirror.devices_at is not None:
        devices = copy.deepcopy(list(mirror.devices.values()))
        items.append(Item(mirror.devices_at, "devices", devices, True))
    if mirror.groups_at is not None:
        items.append(Item(mirror.groups_at, "groups", copy.deepcopy(mirror.groups), True))
    for ieee in mirror.devices:
        availability = mirror.availability(ieee)
        if availability is not None:
            items.append(Item(availability[1], "availability", (ieee, availability[0]), True))
        state = mirror.state_of(ieee)
        values = _public_values(state["values"])
        if values and state["at"] is not None:
            items.append(Item(state["at"], "device_state", (ieee, values), True))
    items.sort(key=lambda i: i.at)
    return items


def _public_values(values: Mapping[str, Any]) -> dict[str, Any]:
    """Diagnostic fields of a device message with the battery reduced to its flag."""
    public: dict[str, Any] = {}
    for key in ("linkquality", "last_seen"):
        if key in values:
            public[key] = values[key]
    low = battery_low(values)
    if low is not None:
        public["battery_low"] = low
    return public


def _device_values(payload: bytes) -> dict[str, Any]:
    """Positive list of a device message (same rules as the bridge mirror)."""
    data = json_object(payload)
    if data is None:
        return {}
    values: dict[str, Any] = {}
    lqi = data.get("linkquality")
    if isinstance(lqi, int) and not isinstance(lqi, bool) and 0 <= lqi <= 255:
        values["linkquality"] = lqi
    battery = data.get("battery")
    if isinstance(battery, int | float) and not isinstance(battery, bool) and 0 <= battery <= 100:
        values["battery"] = battery
    if isinstance(data.get("battery_low"), bool):
        values["battery_low"] = data["battery_low"]
    seen = parse_last_seen(data.get("last_seen"))
    if seen is not None:
        values["last_seen"] = seen
    return _public_values(values)


def _availability(payload: bytes) -> str | None:
    try:
        data: object = json.loads(payload)
    except ValueError, RecursionError:
        try:
            data = payload.decode().strip()
        except UnicodeDecodeError:
            return None
    value = data.get("state") if isinstance(data, Mapping) else data
    return value if value in ("online", "offline") else None


def stream_items(
    messages: Iterable[InboundMessage], base_topic: str, start: int, end: int
) -> StreamResult:
    """Reduce a recorded stream; only messages in ``[start, end)`` become items.

    A shadow mirror follows the whole stream, so names map to the right IEEE at
    every point in time. Commands, requests, responses, logs and other topics are
    never taken over.
    """
    reader = _StreamReader(base_topic)
    items: list[Item] = []
    omitted: Counter[str] = Counter()
    for message in messages:
        item, reason = reader.read(message)
        if item is None:
            omitted[reason or "other_topic"] += 1
        elif not start <= item.at < end:
            omitted["outside_range"] += 1
        else:
            items.append(item)
    return StreamResult(items, omitted)


class _StreamReader:
    """Turns one recorded message into an :class:`Item` or a reason to leave it out."""

    def __init__(self, base_topic: str) -> None:
        self.shadow = BridgeMirror(_SHADOW_INSTANCE, base_topic)
        self.prefix = base_topic + "/"
        self._names: dict[str, str] = {}
        self._names_at: int | None = None

    def _ieee(self, name: str) -> str | None:
        if self._names_at != self.shadow.devices_at:
            self._names = {d["name"]: ieee for ieee, d in self.shadow.devices.items()}
            self._names_at = self.shadow.devices_at
        return self._names.get(name)

    def read(self, message: InboundMessage) -> tuple[Item | None, str | None]:
        at = message.received_at
        if not message.topic.startswith(self.prefix):
            return None, "foreign_topic"
        rest = message.topic[len(self.prefix) :]
        if rest == EVENTS_TOPIC:
            if message.retained:
                return None, "retained_batch"
            try:
                return Item(at, "collector_batch", parse_batch(message.payload)), None
            except ContractError:
                return None, "invalid_batch"
        if rest.startswith("bridge/"):
            part = rest[len("bridge/") :]
            if part not in ("info", "state", "devices", "groups"):
                return None, "other_bridge_topic"
            self.shadow.handle(message.topic, message.payload, message.retained, at)
            item = _bridge_item(self.shadow, part, at, message.retained)
            return item, None if item is not None else "invalid_bridge_message"
        if rest.endswith("/availability"):
            ieee = self._ieee(rest[: -len("/availability")])
            state = _availability(message.payload)
            if ieee is None or state is None:
                return None, "unknown_device_or_value"
            return Item(at, "availability", (ieee, state), message.retained), None
        ieee = self._ieee(rest)
        if ieee is None:
            return None, "other_topic"  # commands (/set, /get), unknown devices, the rest
        values = _device_values(message.payload)
        if not values:
            return None, "no_diagnostic_fields"
        return Item(at, "device_state", (ieee, values), message.retained), None


def _bridge_item(shadow: BridgeMirror, part: str, at: int, retained: bool) -> Item | None:
    if part == "info" and shadow.info_at == at and shadow.info is not None:
        return Item(at, "info", copy.deepcopy(shadow.info), retained)
    if part == "state" and shadow.state_at == at and shadow.state is not None:
        return Item(at, "state", shadow.state, retained)
    if part == "devices" and shadow.devices_at == at:
        return Item(at, "devices", copy.deepcopy(list(shadow.devices.values())), retained)
    if part == "groups" and shadow.groups_at == at:
        return Item(at, "groups", copy.deepcopy(shadow.groups), retained)
    return None


# -- registration and rendering ------------------------------------------------------


def register(items: Iterable[Item], pseudo: Pseudonymizer) -> None:
    """Register every identifier the items refer to."""
    for item in items:
        if item.kind == "info":
            coordinator = item.data.get("coordinator") or {}
            if coordinator.get("ieee"):
                pseudo.add_device(coordinator["ieee"], "Coordinator")
        elif item.kind == "devices":
            for device in item.data:
                pseudo.add_device(device["ieee"], device.get("type"))
                if device.get("nwk") is not None:
                    pseudo.add_nwk(device["nwk"])
                for endpoint in device["endpoints"]:
                    for binding in endpoint["bindings"]:
                        if "group" in binding:
                            pseudo.add_group(binding["group"])
                        else:
                            pseudo.add_device(binding["ieee"])
        elif item.kind == "groups":
            for group in item.data:
                pseudo.add_group(group["id"])
                for member in group["members"]:
                    pseudo.add_device(member["ieee"])
        elif item.kind in ("availability", "device_state"):
            pseudo.add_device(item.data[0])
        elif item.kind == "collector_batch":
            _register_batch(item.data, pseudo)


def _register_batch(batch: CollectorBatch, pseudo: Pseudonymizer) -> None:
    pseudo.add_collector(batch.collector_id)
    for event in batch.events:
        if isinstance(event, FrameReceived):
            pseudo.add_nwk(event.nwk)
            if event.ieee is not None:
                pseudo.add_device(event.ieee)
            if event.last_hop is not None:
                pseudo.add_nwk(event.last_hop)
        elif isinstance(event, RequestDone):
            pseudo.add_device(event.ieee)
            if event.last_hop is not None:
                pseudo.add_nwk(event.last_hop)
        elif isinstance(event, RouteRecord):
            pseudo.add_nwk(event.nwk)
            for relay in event.relays:
                pseudo.add_nwk(relay)
        elif isinstance(event, AddressSeen):
            pseudo.add_device(event.ieee)
            pseudo.add_nwk(event.nwk)
        elif isinstance(event, DeviceJoin):
            pseudo.add_device(event.ieee)
            pseudo.add_nwk(event.nwk)
            pseudo.add_nwk(event.parent)
        elif isinstance(event, StatePublished):
            pseudo.add_device(event.ieee)


@dataclass(slots=True)
class RenderContext:
    """What rendering needs besides the items."""

    pseudo: Pseudonymizer
    time: TimeMap
    #: Devices whose messages are exported (selection minus presence-sensitive ones).
    included: Callable[[str], bool]
    #: ``(nwk, at) -> ieee`` for collector events that name only a network address.
    resolve: Callable[[int, int], str | None]
    #: Devices whose message timing must not be exported (presence-sensitive).
    hidden: Callable[[str], bool]
    #: Whether the selection covers a device at all (inventory, groups, bindings).
    selected: Callable[[str], bool]
    #: Switched devices (lights, plugs, mains switches): availability without timing.
    switching: Callable[[str], bool] = lambda _ieee: False
    #: Export start (real ms); timeless messages are placed there.
    start: int | None = None


def render(items: Iterable[Item], ctx: RenderContext) -> tuple[list[dict[str, Any]], Counter[str]]:
    """Write items as pseudonymized messages; returns the messages and drop counts."""
    out: list[dict[str, Any]] = []
    omitted: Counter[str] = Counter()
    address_seen: dict[str, int] = {}
    availability_seen: set[str] = set()
    #: (collector id, seq) of batches left out because all their events are hidden,
    #: with the number of events the collector dropped before that batch.
    hidden: dict[tuple[str, int], int] = {}
    for item in items:
        try:
            message = _render_item(item, ctx, omitted, address_seen, availability_seen)
        except UnmappedError:
            omitted["unmapped_reference"] += 1
            continue
        if message is not None:
            out.append(message)
        elif item.kind == "collector_batch":
            batch = item.data
            # A run that was never registered has nothing exported at all.
            with contextlib.suppress(UnmappedError):
                key = (ctx.pseudo.collector(batch.collector_id), batch.seq)
                hidden[key] = max(hidden.get(key, 0), batch.dropped)
    if hidden:
        unplaced = _close_hidden_gaps(out, hidden)
        if unplaced:
            omitted["collector_dropped_unplaced"] += unplaced
    out.sort(key=lambda m: m["at"])  # stable: only timeless messages move
    return out, omitted


def _close_hidden_gaps(
    messages: list[dict[str, Any]], hidden: Mapping[tuple[str, int], int]
) -> int:
    """Renumber ``seq`` so that left-out batches leave no gap.

    A gap would make a replay report lost batches (``data_gap``) that were never lost,
    and it would show that a hidden device was active at that time. Each batch's
    ``seq`` drops by the number of hidden batches of its run with a smaller ``seq``;
    real gaps (lost batches) stay. Events the collector dropped before a hidden batch
    move to the next exported batch of the run; returns how many found none.
    """
    by_run: dict[str, list[int]] = {}
    for run, seq in hidden:
        by_run.setdefault(run, []).append(seq)
    for run_seqs in by_run.values():
        run_seqs.sort()
    batches = [m["payload"] for m in messages if m["topic"].endswith("/" + EVENTS_TOPIC)]
    shown: dict[str, list[dict[str, Any]]] = {}
    for payload in sorted(batches, key=lambda p: p["seq"]):
        shown.setdefault(payload["collector"]["id"], []).append(payload)
    unplaced = 0
    for (run, seq), dropped in hidden.items():
        if not dropped:
            continue
        run_batches = shown.get(run, [])
        index = bisect.bisect_right(run_batches, seq, key=lambda p: p["seq"])
        if index == len(run_batches):
            unplaced += dropped
        else:
            run_batches[index]["dropped"] += dropped
    for payload in batches:
        seqs = by_run.get(payload["collector"]["id"])
        if seqs:
            payload["seq"] -= bisect.bisect_left(seqs, payload["seq"])
    return unplaced


def _topic(suffix: str) -> str:
    return f"{EXPORT_BASE_TOPIC}/{suffix}"


def _render_item(
    item: Item,
    ctx: RenderContext,
    omitted: Counter[str],
    address_seen: dict[str, int],
    availability_seen: set[str],
) -> dict[str, Any] | None:
    pseudo, at = ctx.pseudo, ctx.time.must(item.at)

    def message(suffix: str, payload: Any) -> dict[str, Any]:
        return {"at": at, "topic": _topic(suffix), "retained": item.retained, "payload": payload}

    if item.kind == "info":
        return message("bridge/info", render_info(item.data, ctx))
    if item.kind == "state":
        return message("bridge/state", {"state": item.data})
    if item.kind == "devices":
        devices = [d for d in item.data if ctx.selected(d["ieee"])]
        return message("bridge/devices", [render_inventory_device(d, ctx) for d in devices])
    if item.kind == "groups":
        return message("bridge/groups", [render_group(g, ctx) for g in item.data])
    if item.kind == "availability":
        ieee, state = item.data
        if not ctx.selected(ieee):
            omitted["not_selected"] += 1
            return None
        topic = f"{pseudo.device_id(ieee)}/availability"
        if ctx.switching(ieee):
            # Only the first state, at the export start: later changes of a switched
            # light (offline after switching it off at the wall) would show the time.
            if ieee in availability_seen:
                omitted["availability_switching"] += 1
                return None
            availability_seen.add(ieee)
            start = ctx.start if ctx.start is not None else item.at
            return {
                "at": ctx.time.must(start),
                "topic": _topic(topic),
                "retained": True,
                "payload": {"state": state},
            }
        return message(topic, {"state": state})
    if item.kind == "device_state":
        ieee, values = item.data
        if not ctx.included(ieee):
            omitted["presence_or_not_selected"] += 1
            return None
        payload = dict(values)
        if "last_seen" in payload:
            payload["last_seen"] = ctx.time.must(payload["last_seen"])
        return message(pseudo.device_id(ieee), payload)
    if item.kind == "collector_batch":
        batch = _render_batch(item.data, item.at, ctx, omitted, address_seen)
        return None if batch is None else message(EVENTS_TOPIC, batch)
    return None


def render_info(info: Mapping[str, Any], ctx: RenderContext) -> dict[str, Any]:
    """``bridge/info`` in Zigbee2MQTT form: no network ids, configuration or secrets."""
    coordinator = info.get("coordinator") or {}
    network = info.get("network") or {}
    ieee = coordinator.get("ieee")
    last_seen = info.get("last_seen_enabled")
    payload: dict[str, Any] = {
        "version": safe_token(info.get("version")),
        "coordinator": {
            "type": safe_token(coordinator.get("type")),
            "ieee_address": ctx.pseudo.device(ieee).ieee if ieee else None,
            "meta": {"revision": safe_token(coordinator.get("revision"))},
        },
        # pan_id and extended_pan_id identify the network: never exported.
        "network": {"channel": network.get("channel")},
        "log_level": safe_token(info.get("log_level")),
        "permit_join": info.get("permit_join"),
        "permit_join_end": ctx.time(info.get("permit_join_end")),
        "restart_required": info.get("restart_required"),
        "config": {
            "availability": {"enabled": info.get("availability_enabled")},
            "advanced": {
                "last_seen": None if last_seen is None else ("epoch" if last_seen else "disable")
            },
        },
    }
    return payload


def render_inventory_device(device: Mapping[str, Any], ctx: RenderContext) -> dict[str, Any]:
    """One ``bridge/devices`` entry in Zigbee2MQTT form with artificial identity."""
    pseudo = ctx.pseudo
    own = pseudo.device(device["ieee"])
    nwk = device.get("nwk")
    endpoints: dict[str, Any] = {}
    for endpoint in device["endpoints"]:
        bindings = []
        for binding in endpoint["bindings"]:
            if "group" in binding:
                target: dict[str, Any] = {"type": "group", "id": pseudo.group(binding["group"])}
            else:
                target = {
                    "type": "endpoint",
                    "ieee_address": pseudo.device(binding["ieee"]).ieee,
                    "endpoint": binding["endpoint"],
                }
            bindings.append({"cluster": safe_token(binding["cluster"]), "target": target})
        endpoints[str(endpoint["endpoint"])] = {
            "clusters": {
                "input": [c for c in endpoint["input"] if safe_token(c)],
                "output": [c for c in endpoint["output"] if safe_token(c)],
            },
            "bindings": bindings,
            "configured_reportings": [
                {
                    "cluster": safe_token(r["cluster"]),
                    "attribute": safe_token(r["attribute"]),
                    "minimum_report_interval": r["min_interval_s"],
                    "maximum_report_interval": r["max_interval_s"],
                    "reportable_change": r["reportable_change"],
                }
                for r in endpoint["reportings"]
            ],
            # Scene names are chosen by the user: only the numbers stay.
            "scenes": [{"id": s["id"], "name": f"Scene {s['id']}"} for s in endpoint["scenes"]],
        }
    return {
        "ieee_address": own.ieee,
        "friendly_name": own.id,
        "network_address": pseudo.nwk(nwk) if nwk is not None else None,
        "type": safe_token(device.get("type")),
        "power_source": safe_text(device.get("power_source")),
        "manufacturer": safe_text(device.get("manufacturer")),
        "model_id": safe_text(device.get("model_id")),
        "supported": device.get("supported"),
        "disabled": device.get("disabled"),
        "interview_state": safe_token(device.get("interview_state")),
        "software_build_id": safe_text(device.get("software_build_id")),
        "date_code": safe_text(device.get("date_code")),
        "definition": {
            "model": safe_text(device.get("model")),
            "vendor": safe_text(device.get("vendor")),
            "description": safe_text(device.get("description")),
        },
        "endpoints": endpoints,
    }


def render_group(group: Mapping[str, Any], ctx: RenderContext) -> dict[str, Any]:
    """One ``bridge/groups`` entry: artificial number and name, members by synthetic IEEE."""
    number = ctx.pseudo.group(group["id"])
    return {
        "id": number,
        "friendly_name": Pseudonymizer.group_label(number),
        "members": [
            {"ieee_address": ctx.pseudo.device(m["ieee"]).ieee, "endpoint": m["endpoint"]}
            for m in group["members"]
            if ctx.selected(m["ieee"])
        ],
        "scenes": [{"id": s["id"], "name": f"Scene {s['id']}"} for s in group["scenes"]],
    }


def _render_frame(
    event: FrameReceived,
    ctx: RenderContext,
    events: list[dict[str, Any]],
    omitted: Counter[str],
) -> None:
    """``frame_rx`` of an exported device."""
    pseudo = ctx.pseudo
    owner = event.ieee if event.ieee is not None else ctx.resolve(event.nwk, event.t)
    if owner is None or not ctx.included(owner):
        omitted["collector_event_hidden"] += 1
        return
    item: dict[str, Any] = {"type": "frame_rx", "t": ctx.time.must(event.t)}
    item["nwk"] = pseudo.nwk(event.nwk)
    if event.ieee is not None:
        item["ieee"] = pseudo.device(event.ieee).ieee
    for key in ("lqi", "rssi", "radius", "src_ep", "zcl_tsn"):
        if getattr(event, key) is not None:
            item[key] = getattr(event, key)
    if event.last_hop is not None:
        item["last_hop"] = pseudo.nwk(event.last_hop)
    if event.broadcast:
        item["broadcast"] = True
    events.append(item)


def _render_request(
    event: RequestDone,
    ctx: RenderContext,
    events: list[dict[str, Any]],
    omitted: Counter[str],
) -> None:
    """``request_done`` of an exported device, with its AF_DATA_CONFIRM entries."""
    if not ctx.included(event.ieee):
        omitted["collector_event_hidden"] += 1
        return
    item: dict[str, Any] = {
        "type": "request_done",
        "t": ctx.time.must(event.t),
        "ieee": ctx.pseudo.device(event.ieee).ieee,
        "outcome": event.outcome.value,
    }
    for key in ("rtt_ms", "queue_ms", "retries", "radius"):
        if getattr(event, key) is not None:
            item[key] = getattr(event, key)
    if event.last_hop is not None:
        item["last_hop"] = ctx.pseudo.nwk(event.last_hop)
    if event.confirms:
        item["confirms"] = [_render_confirm(c) for c in event.confirms]
    events.append(item)


def _render_confirm(confirm: Confirm) -> dict[str, Any]:
    """One AF_DATA_CONFIRM entry: time and status code or failure kind."""
    out: dict[str, Any] = {"ms": confirm.ms}
    if confirm.status is not None:
        out["status"] = confirm.status
    else:
        out["failure"] = (confirm.failure or ConfirmFailure.ERROR).value
        if confirm.srsp_status is not None:
            out["srsp_status"] = confirm.srsp_status
    return out


def _render_join(
    event: DeviceJoin,
    ctx: RenderContext,
    events: list[dict[str, Any]],
    omitted: Counter[str],
    address_seen: dict[str, int],
) -> None:
    """``device_join``; for a hidden device only an address change, as ``address_seen``."""
    pseudo, time = ctx.pseudo, ctx.time
    if not ctx.selected(event.ieee):
        omitted["collector_event_hidden"] += 1
        return
    if ctx.hidden(event.ieee):
        if address_seen.get(event.ieee) == event.nwk:
            omitted["collector_event_hidden"] += 1
            return
        address_seen[event.ieee] = event.nwk
        events.append(
            {
                "type": "address_seen",
                "t": time.must(event.t),
                "ieee": pseudo.device(event.ieee).ieee,
                "nwk": pseudo.nwk(event.nwk),
            }
        )
        return
    address_seen[event.ieee] = event.nwk
    events.append(
        {
            "type": "device_join",
            "t": time.must(event.t),
            "ieee": pseudo.device(event.ieee).ieee,
            "nwk": pseudo.nwk(event.nwk),
            "parent": pseudo.nwk(event.parent),
        }
    )


def _render_simple(
    event: CoordinatorReset | StatePublished | TransportErrors,
    ctx: RenderContext,
    events: list[dict[str, Any]],
    omitted: Counter[str],
) -> None:
    """Coordinator restart, Zigbee2MQTT processing time and UNPI error counters."""
    t = ctx.time.must(event.t)
    if isinstance(event, CoordinatorReset):
        item: dict[str, Any] = {"type": "coordinator_reset", "t": t, "reason": event.reason}
        for key in ("transport_rev", "product_id", "major_rel", "minor_rel", "hw_rev", "expected"):
            if getattr(event, key) is not None:
                item[key] = getattr(event, key)
        events.append(item)
    elif isinstance(event, StatePublished):
        if not ctx.included(event.ieee):
            omitted["collector_event_hidden"] += 1
            return
        events.append(
            {
                "type": "state_published",
                "t": t,
                "ieee": ctx.pseudo.device(event.ieee).ieee,
                "proc_ms": event.proc_ms,
            }
        )
    else:
        events.append(
            {"type": "transport_errors", "t": t, "fcs": event.fcs, "length": event.length}
        )


def _render_capabilities(
    event: CapabilitiesReport,
    time: TimeMap,
    events: list[dict[str, Any]],
    omitted: Counter[str],
) -> None:
    """Capability states of the contract names only; reasons (free text) never pass."""
    caps = {
        name: state
        for name, state in event.states.items()
        if safe_capability(name) and state in _CAP_STATES
    }
    if caps:
        events.append({"type": "capabilities", "t": time.must(event.t), "caps": caps})
    else:
        omitted["collector_event_unknown"] += 1


def _render_batch(
    batch: CollectorBatch,
    received_at: int,
    ctx: RenderContext,
    omitted: Counter[str],
    address_seen: dict[str, int],
) -> dict[str, Any] | None:
    """A collector batch (contract v1) with artificial identifiers.

    Events of devices that are not exported are dropped; unknown event types,
    capability reasons (free text) and invalid events are never taken over. A batch
    whose events were all dropped is left out (``None``): sent outside the heartbeat,
    an empty batch would still show activity of a hidden device. Batches that were
    empty from the start (heartbeats) stay.
    """
    pseudo, time = ctx.pseudo, ctx.time
    events: list[dict[str, Any]] = []

    for event in batch.events:
        if isinstance(event, FrameReceived):
            _render_frame(event, ctx, events, omitted)
        elif isinstance(event, RequestDone):
            _render_request(event, ctx, events, omitted)
        elif isinstance(event, RouteRecord):
            owner = ctx.resolve(event.nwk, event.t)
            if owner is None or not ctx.included(owner):
                omitted["collector_event_hidden"] += 1
                continue
            route: dict[str, Any] = {
                "type": "route_record",
                "t": time.must(event.t),
                "nwk": pseudo.nwk(event.nwk),
                "relays": [pseudo.nwk(r) for r in event.relays],
            }
            # Link values of the hop that handed the record to the coordinator
            # (EmberZNet); the contract parser already bounded them.
            for key in ("last_hop_lqi", "last_hop_rssi"):
                if getattr(event, key) is not None:
                    route[key] = getattr(event, key)
            events.append(route)
        elif isinstance(event, AddressSeen):
            if not ctx.selected(event.ieee):
                omitted["collector_event_hidden"] += 1
                continue
            # For hidden devices only address changes stay: they are needed to place
            # other events, while their timing would reveal activity.
            if ctx.hidden(event.ieee) and address_seen.get(event.ieee) == event.nwk:
                omitted["collector_event_hidden"] += 1
                continue
            address_seen[event.ieee] = event.nwk
            events.append(
                {
                    "type": "address_seen",
                    "t": time.must(event.t),
                    "ieee": pseudo.device(event.ieee).ieee,
                    "nwk": pseudo.nwk(event.nwk),
                }
            )
        elif isinstance(event, CapabilitiesReport):
            _render_capabilities(event, time, events, omitted)
        elif isinstance(event, DeviceJoin):
            _render_join(event, ctx, events, omitted, address_seen)
        elif isinstance(event, (CoordinatorReset, StatePublished, TransportErrors)):
            _render_simple(event, ctx, events, omitted)
        else:
            omitted["collector_event_unknown"] += 1
    omitted["collector_event_invalid"] += batch.invalid_events
    if batch.events and not events:
        omitted["collector_batch_hidden"] += 1
        return None
    return {
        "schema": BATCH_SCHEMA,
        "version": BATCH_VERSION,
        "collector": {
            "id": pseudo.collector(batch.collector_id),
            "version": safe_version(batch.collector_version) or "unknown",
        },
        "seq": batch.seq,
        "sent_at": time.must(batch.sent_at),
        "dropped": batch.dropped,
        "events": events,
    }
