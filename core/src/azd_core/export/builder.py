"""Build a pseudonymized diagnostic export (format ``azd.export`` v1, docs/EXPORTFORMAT.md).

The builder reads through existing interfaces only: the bridge mirror, the identity
registry and the ``Storage`` port (``list_events``, ``query_stats``). It works in three
steps: gather (still with real identifiers, in memory only), register every
identifier with the :class:`Pseudonymizer` and freeze it, then render each section
field by field from a positive list. A value that does not fit the positive list or
cannot be mapped is dropped and counted under ``omitted``; nothing is copied as a whole.
"""

from __future__ import annotations

import contextlib
import gzip
import json
import math
import re
from collections import Counter
from collections.abc import Callable, Container, Iterable, Mapping
from dataclasses import dataclass, field, replace
from typing import Any

from .._version import __version__
from ..bridge import BridgeMirror, battery_low
from ..ingest.contract import ConfirmFailure, RequestOutcome
from ..ingest.normalizer import COORDINATOR_TIMEOUT
from ..inventory import NetworkInventory
from ..model import (
    SCHEMA_VERSION,
    DeviceKey,
    DiagnosticEvent,
    EventQuery,
    EventType,
    IdentityRegistry,
    ModelError,
    ObservationKind,
    Resolution,
    StatsQuery,
    normalize_ieee,
)
from ..ports import InboundMessage, Storage
from . import messages as msg
from .presence import (
    is_presence_sensitive,
    is_presence_sensitive_by_clusters,
    is_switching,
)
from .pseudonym import Pseudonymizer, TimeMap, UnmappedError

EXPORT_FORMAT = "azd.export"
EXPORT_FORMAT_VERSION = 1
#: Sections a caller can choose (``data``); all by default.
DATA_KINDS = (
    "network",
    "devices",
    "groups",
    "availability",
    "state",
    "observations",
    "statistics",
    "events",
    "messages",
)
#: Sections only Zigbee2MQTT has: ZHA names no groups to AZD and sends no messages.
_BRIDGE_KINDS = frozenset({"groups", "messages"})
#: Longest exported time range (the 5-minute statistics reach 35 days).
MAX_RANGE_MS = 35 * 86_400_000
#: Raw observations are read per device in windows of at most this length.
RAW_WINDOW_MS = 2 * 86_400_000
#: Smallest window when a raw query was cut by the storage's point limit.
MIN_RAW_WINDOW_MS = 1_000
#: Bounds of one export; beyond them the selection must be narrowed.
MAX_OBSERVATION_POINTS = 500_000
MAX_MESSAGES = 500_000
MAX_EVENTS = 100_000
MAX_DOCUMENT_BYTES = 128 * 1024 * 1024
#: Shown in every export (REQUIREMENTS: no guarantee of anonymity).
NOTICE = (
    "Pseudonymized diagnostic export of Advanced Zigbee Diagnostics. Names, IEEE and "
    "network addresses, areas, host names, keys, credentials and tokens are not included; "
    "devices, groups and events carry artificial IDs valid only within this file. "
    "Pseudonymization does not guarantee complete anonymity: the device inventory (which "
    "models, how many devices), network structure and timing can still allow conclusions, "
    "for example about the size and equipment of a home. Review the file before sharing it. "
    "/ Pseudonymisierung garantiert keine vollständige Anonymität: Gerätebestand (Modelle "
    "und Anzahl), Netzaufbau und zeitliche Muster können Rückschlüsse erlauben, etwa auf "
    "Größe und Ausstattung der Wohnung; Datei vor der Weitergabe prüfen."
)
_OUTCOMES = frozenset({*(o.value for o in RequestOutcome), COORDINATOR_TIMEOUT})
#: ``unavailable_reason`` texts of the normalizer (docs/SAMMLER_VERTRAG.md), else "other".
_REASONS = frozenset(
    {
        *(f"request ended with {o}" for o in _OUTCOMES),
        *(f"no AF_DATA_CONFIRM ({f.value})" for f in ConfirmFailure),
        "no AF_DATA_CONFIRM (unknown)",
    }
)
#: Text values that name devices or addresses; pseudonymized, the relation stays.
_LABEL_KINDS = frozenset(
    {
        ObservationKind.LAST_HOP.value,
        ObservationKind.ROUTE_RECORD.value,
        ObservationKind.JOIN_PARENT.value,
    }
)
#: Kinds whose values are texts (labels); a number there is dropped.
_TEXT_KINDS = _LABEL_KINDS | {
    ObservationKind.REQUEST_OUTCOME.value,
    ObservationKind.SEND_STATUS.value,
    ObservationKind.REPORT_SEQUENCE.value,
}
#: Send status label: value range prefix and status code, e.g. ``zstack:0xcd``.
_SEND_STATUS = re.compile(r"^[a-z]{1,16}:0x[0-9a-f]{2,8}$")
_REPORT_SEQUENCE = frozenset({"ok", "repeat", "gap", "other"})
_RESET_REASON_NAMES = frozenset({"power_up", "external", "watchdog", "unknown"})
#: Plain labels of label kinds that name no device.
_PLAIN_LABELS = frozenset({"self", "direct", "coordinator"})
_NWK_LABEL = re.compile(r"^nwk:0x([0-9a-f]{4})$")
_GAP_REASONS = frozenset({"retention", "collector", "storage_buffer"})
_QUALITIES = frozenset({"good", "limited", "unreliable"})
_UNITS = frozenset({"dBm", "lqi", "ms", "s", "count", "%", "hops", "raw"})


#: Event types with a positive list of details (``_event_details``) and a schema entry.
EXPORTED_EVENT_TYPES = frozenset(
    {
        EventType.DATA_GAP,
        EventType.COLLECTOR_RESTARTED,
        EventType.ADDRESS_CHANGED,
        EventType.CAPABILITY_CHANGED,
        EventType.RECORDING_STOPPED,
        EventType.COORDINATOR_RESET,
        # EmberZNet, diagnosis, energy scan and infrastructure events.
        EventType.TRANSPORT_FAILURE,
        EventType.STACK_STATUS,
        EventType.RATING_CHANGED,
        EventType.PAIRING_FAILED,
        EventType.PLANNED_INTERRUPTION,
        EventType.RECOVERY_ACTION,
        EventType.INFRASTRUCTURE_PROBLEM,
        EventType.MASS_OUTAGE,
        EventType.CAPTURE_DISTURBED,
        EventType.COMMUNICATION_INTERRUPTED,
        EventType.Z2M_RESTARTED,
        EventType.ZHA_RESTARTED,
        EventType.STABILIZED,
        EventType.TEST_FAILED,
        EventType.FIRMWARE_CHANGED,
    }
)
#: Sources of ``data_gap`` (normalizer, storage, infrastructure monitor).
_GAP_SOURCES = frozenset(
    {
        "storage_buffer",
        "collector",
        "collector_dropped",
        "collector_restart",
        "mqtt_disconnected",
        "transport_queue",
        "azd_stopped",
    }
)
_STACK_STATUS_NAMES = frozenset(
    {
        "network_up",
        "network_down",
        "not_joined",
        "channel_changed",
        "network_opened",
        "network_closed",
        "unknown",
    }
)
_LEVELS = frozenset({"normal", "warning", "critical"})
_CATEGORIES = frozenset({"ok", "watch", "warning", "critical", "insufficient", "removed"})
#: Comma-separated reason codes of a rating change (``flags``, ``facts``, ``suspicions``).
_CODE_LIST = re.compile(r"^[a-z0-9_]{1,64}(?:,[a-z0-9_]{1,64}){0,63}$")
_INCIDENT_KINDS = frozenset(
    {
        "capture_disturbed",
        "z2m_offline",
        "zha_offline",
        "coordinator_unresponsive",
        "mass_outage",
        "host_transport",
    }
)
_INCIDENT_CAUSES = frozenset(
    {
        "broker_disconnected",
        "no_collector_batch",
        "bridge_state_offline",
        "bridge_state_online",
        "zha_not_running",
        "zha_running",
    }
)
#: Whole-number and decimal values of infrastructure incidents (``rules.py``).
_INCIDENT_COUNTS = (
    "sends",
    "failed",
    "srsp_timeouts",
    "offline_together",
    "needed",
    "invalid_parameter",
    "aps_duplicates",
    "duration_ms",
)
_INCIDENT_NUMBERS = (
    "failed_pct",
    "frame_rate_pct",
    "frames_per_min",
    "baseline_frames_per_min",
    "share_pct",
)
_INCIDENT_FLAGS = (
    "sends_failing",
    "srsp_timeouts_piling",
    "frame_rate_low",
    "e2e_failed",
    "e2e_answered",
)
_INCIDENT_TIMES = ("from", "to", "last_batch_at", "first_offline")
_TESTS = frozenset({"health_check", "coordinator_check", "e2e_test"})
#: Reason codes of failed checks and tests: short lowercase tokens, never free text.
_TEST_REASON = re.compile(r"^[a-z_]{1,32}$")
_RECOVERY_TRIGGERS = frozenset({"after_scan", "after_interrupted_scan"})


class ExportError(ValueError):
    """The export cannot be built as requested (selection too large, unknown device)."""


@dataclass(frozen=True, slots=True)
class ExportOptions:
    """What to export; validated by the caller (API or command line)."""

    instance_id: str
    start: int
    end: int
    #: IEEE addresses to export; ``None`` = every device. The coordinator is always in.
    devices: frozenset[str] | None = None
    data: frozenset[str] = frozenset(DATA_KINDS)
    #: Include message timing of motion, presence, contact and remote devices.
    include_presence: bool = False
    #: Include message timing of lights, plugs, mains switches and covers.
    include_switching: bool = False
    relative_time: bool = True
    statistics_resolution: Resolution | None = None
    #: Makes the numbering reproducible (tests); never written to the export.
    seed: str | None = None

    def __post_init__(self) -> None:
        if self.end <= self.start:
            raise ExportError("end must be after start")
        if self.end - self.start > MAX_RANGE_MS:
            raise ExportError("the time range may span at most 35 days")
        unknown = self.data - set(DATA_KINDS)
        if unknown:
            raise ExportError(f"unknown data kinds: {', '.join(sorted(unknown))}")
        if not self.data:
            raise ExportError("choose at least one data kind")
        if self.statistics_resolution is Resolution.RAW:
            raise ExportError("statistics resolution must be 5m or 1h")


@dataclass(slots=True)
class ExportSource:
    """Where the data comes from."""

    instance_id: str
    mirror: NetworkInventory
    identities: IdentityRegistry
    storage: Storage
    #: ``live``, ``recording`` or ``database``; written to the export.
    origin: str = "live"
    #: Recorded messages; without them ``messages`` is a snapshot of the mirror.
    stream: list[InboundMessage] | None = None
    #: The real base topic of the instance (for a recorded stream).
    base_topic: str = "zigbee2mqtt"


@dataclass(slots=True)
class _Gathered:
    events: list[DiagnosticEvent] = field(default_factory=list)
    #: (ieee, kind) -> {"unit", "points"}
    observations: dict[tuple[str, str], dict[str, Any]] = field(default_factory=dict)
    statistics: dict[str, Any] | None = None
    items: list[msg.Item] = field(default_factory=list)
    omitted: Counter[str] = field(default_factory=Counter)
    truncated: list[str] = field(default_factory=list)


def offered_kinds(mirror: NetworkInventory) -> frozenset[str]:
    """Sections an export of this network can have."""
    kinds = frozenset(DATA_KINDS)
    return kinds if isinstance(mirror, BridgeMirror) else kinds - _BRIDGE_KINDS


async def build_export(source: ExportSource, options: ExportOptions) -> dict[str, Any]:
    """Gather, pseudonymize and render one export document."""
    builder = _Builder(source, options)
    gathered = await builder.gather()
    return builder.render(gathered)


def encode_json(document: Mapping[str, Any]) -> bytes:
    """UTF-8 JSON of an export; raises :class:`ExportError` beyond the size bound."""
    raw = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode()
    if len(raw) > MAX_DOCUMENT_BYTES:
        raise ExportError("the export is too large; choose fewer devices, data or a shorter range")
    return raw


def encode_gzip(document: Mapping[str, Any]) -> bytes:
    """The export file: gzip without file name and with modification time 0."""
    return gzip.compress(encode_json(document), compresslevel=6, mtime=0)


class _Builder:
    def __init__(self, source: ExportSource, options: ExportOptions) -> None:
        kinds = options.data & offered_kinds(source.mirror)
        if not kinds:
            raise ExportError("this network offers none of the chosen data kinds")
        self.source = source
        self.options = options = replace(options, data=kinds)
        self.inventory = {ieee: dict(d) for ieee, d in source.mirror.devices.items()}
        self.known = set(self.inventory)
        self.known.update(k.ieee for k in source.identities.devices(source.instance_id))
        coordinator = (source.mirror.info or {}).get("coordinator") or {}
        self.coordinators = {
            ieee for ieee, d in self.inventory.items() if d.get("type") == "Coordinator"
        }
        if coordinator.get("ieee"):
            self.coordinators.add(coordinator["ieee"])
        if options.devices is not None:
            unknown = options.devices - self.known
            if unknown:
                raise ExportError(f"unknown devices: {len(unknown)}")
        self.pseudo = Pseudonymizer(options.seed)
        self._by_synthetic: dict[str, str] = {}
        self.time = TimeMap(options.relative_time, options.start)

    # -- selection ------------------------------------------------------------------------

    def selected(self, ieee: str) -> bool:
        devices = self.options.devices
        return devices is None or ieee in devices or ieee in self.coordinators

    def hidden(self, ieee: str) -> bool:
        if self.options.include_presence or ieee in self.coordinators:
            return False
        return self._sensitive(ieee)

    def _sensitive(self, ieee: str) -> bool:
        device, mirror = self.inventory.get(ieee), self.source.mirror
        if isinstance(mirror, BridgeMirror):
            return is_presence_sensitive(device)
        return is_presence_sensitive_by_clusters(device, mirror.profile_tokens_of(ieee))

    def switching(self, ieee: str) -> bool:
        """Switched device whose timing is reduced to timeless summaries."""
        if self.options.include_switching or ieee in self.coordinators or self.hidden(ieee):
            return False
        return is_switching(self.inventory.get(ieee))

    def timing_hidden(self, ieee: str) -> bool:
        return self.hidden(ieee) or self.switching(ieee)

    def included(self, ieee: str) -> bool:
        """Exported with the timing of its messages (raw values, messages, batches)."""
        return self.selected(ieee) and not self.timing_hidden(ieee)

    def summarized(self, ieee: str) -> bool:
        """Exported at least as a summary without timing (statistics, events)."""
        return self.selected(ieee) and not self.hidden(ieee)

    def resolve(self, nwk: int, at: int) -> str | None:
        key = self.source.identities.resolve(self.source.instance_id, nwk, at)
        if key is not None:
            return key.ieee
        return next((i for i, d in self.inventory.items() if d.get("nwk") == nwk), None)

    def want(self, kind: str) -> bool:
        return kind in self.options.data

    # -- gather ---------------------------------------------------------------------------

    async def gather(self) -> _Gathered:
        out = _Gathered()
        if self.want("events"):
            await self._gather_events(out)
        if self.want("statistics") or self.want("observations"):
            # Statistics also name every device with stored data in the range.
            await self._gather_statistics(out)
        if self.want("observations"):
            await self._gather_observations(out)
        if not self.want("statistics"):
            out.statistics = None
        if self.want("messages"):
            if self.source.stream is not None:
                result = msg.stream_items(
                    self.source.stream, self.source.base_topic, self.options.start, self.options.end
                )
                out.items = result.items
                out.omitted.update({f"messages.{k}": v for k, v in result.omitted.items()})
            elif isinstance(self.source.mirror, BridgeMirror):
                out.items = msg.snapshot_items(self.source.mirror)
            if len(out.items) > MAX_MESSAGES:
                raise ExportError("too many messages; choose a shorter range")
        return out

    async def _gather_events(self, out: _Gathered) -> None:
        cursor = None
        while True:
            page = await self.source.storage.list_events(
                EventQuery(
                    instance_id=self.source.instance_id,
                    start=self.options.start,
                    end=self.options.end,
                    limit=1000,
                    cursor=cursor,
                )
            )
            for event in page.events:
                if event.devices and not any(self.selected(d) for d in event.devices):
                    out.omitted["events.not_selected"] += 1
                    continue
                out.events.append(event)
            if len(out.events) > MAX_EVENTS:
                raise ExportError("too many events; choose a shorter range")
            cursor = page.next_cursor
            if cursor is None:
                break
        out.events.sort(key=lambda e: (e.at, e.id))

    def _series_devices(self, out: _Gathered) -> list[str]:
        devices = {k.ieee for k in self.source.identities.devices(self.source.instance_id)}
        if out.statistics is not None:
            devices.update(series["ieee"] for series in out.statistics["series"])
        return sorted(d for d in devices if self.included(d))

    async def _gather_observations(self, out: _Gathered) -> None:
        total = 0
        for ieee in self._series_devices(out):
            start = self.options.start
            while start < self.options.end:
                end = min(start + RAW_WINDOW_MS, self.options.end)
                total += await self._raw_window(out, ieee, start, end)
                if total > MAX_OBSERVATION_POINTS:
                    raise ExportError(
                        "too many observations; choose fewer devices or a shorter range"
                    )
                start = end

    async def _raw_window(self, out: _Gathered, ieee: str, start: int, end: int) -> int:
        result = await self.source.storage.query_stats(
            StatsQuery(
                instance_id=self.source.instance_id,
                start=start,
                end=end,
                ieee=ieee,
                resolution=Resolution.RAW,
            )
        )
        if result["truncated"]:
            if end - start > MIN_RAW_WINDOW_MS:
                middle = start + (end - start) // 2
                first = await self._raw_window(out, ieee, start, middle)
                return first + await self._raw_window(out, ieee, middle, end)
            if "observations" not in out.truncated:
                out.truncated.append("observations")
        count = 0
        for series in result["series"]:
            key = (ieee, series["kind"])
            entry = out.observations.setdefault(key, {"unit": series["unit"], "points": []})
            entry["points"].extend(series.get("points") or [])
            count += len(series.get("points") or [])
        return count

    async def _gather_statistics(self, out: _Gathered) -> None:
        cursor = None
        merged: dict[str, Any] | None = None
        while True:
            result = await self.source.storage.query_stats(
                StatsQuery(
                    instance_id=self.source.instance_id,
                    start=self.options.start,
                    end=self.options.end,
                    resolution=self.options.statistics_resolution,
                    cursor=cursor,
                )
            )
            if result["resolution"] == Resolution.RAW.value:
                break  # only with one device; not used here
            if merged is None:
                merged = dict(result)
                merged["series"] = list(result["series"])
            else:
                merged["series"].extend(result["series"])
            cursor = result.get("next_cursor")
            if cursor is None:
                break
        out.statistics = merged

    # -- register -------------------------------------------------------------------------

    def _register(self, data: _Gathered) -> None:
        pseudo = self.pseudo
        for ieee in sorted(self.coordinators):
            pseudo.add_device(ieee, "Coordinator")
        for ieee, device in self.inventory.items():
            pseudo.add_device(ieee, device.get("type"))
        msg.register(
            [
                msg.Item(0, "devices", list(self.inventory.values())),
                msg.Item(0, "groups", self.source.mirror.groups),
            ],
            pseudo,
        )
        for ieee in self.known:
            pseudo.add_device(ieee)
            try:
                history = self.source.identities.history(_key(self.source.instance_id, ieee))
            except ModelError:
                history = ()
            for assignment in history:
                pseudo.add_nwk(assignment.nwk)
        for event in data.events:
            self._register_event(event)
        for (ieee, kind), entry in data.observations.items():
            pseudo.add_device(ieee)
            if kind in _LABEL_KINDS:
                for point in entry["points"]:
                    self._register_label(point.get("value"))
        if data.statistics is not None:
            self._register_statistics(data.statistics)
        msg.register(data.items, pseudo)

    def _register_event(self, event: DiagnosticEvent) -> None:
        pseudo = self.pseudo
        pseudo.add_event(event.id)
        if event.correlation_id:
            pseudo.add_event(event.correlation_id)
        for ieee in event.devices:
            pseudo.add_device(ieee)
        for key in ("from_nwk", "to_nwk"):
            value = event.details.get(key)
            if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 0xFFFF:
                pseudo.add_nwk(value)
        for key in ("previous", "current"):
            value = event.details.get(key)
            if event.type is EventType.COLLECTOR_RESTARTED and isinstance(value, str):
                pseudo.add_collector(value)

    def _register_statistics(self, statistics: Mapping[str, Any]) -> None:
        for series in statistics["series"]:
            # A device may be stored without being in the identity registry.
            self.pseudo.add_device(series["ieee"])
            if series["kind"] in _LABEL_KINDS:
                for value in series["summary"]["values"]:
                    self._register_label(value)
        for gap in statistics["gaps"]:
            if isinstance(gap.get("event_id"), str):
                self.pseudo.add_event(gap["event_id"])

    def _register_label(self, value: object) -> None:
        if not isinstance(value, str):
            return
        for part in value.split(","):
            match = _NWK_LABEL.match(part)
            if match:
                self.pseudo.add_nwk(int(match.group(1), 16))
                continue
            with contextlib.suppress(ModelError):
                self.pseudo.add_device(normalize_ieee(part))

    def _label(self, kind: str, value: object) -> str | None:
        """A text observation value with artificial references, or ``None``."""
        if not isinstance(value, str):
            return None
        if kind == ObservationKind.REQUEST_OUTCOME.value:
            return value if value in _OUTCOMES else None
        if kind == ObservationKind.SEND_STATUS.value:
            return value if _SEND_STATUS.match(value) else None
        if kind == ObservationKind.REPORT_SEQUENCE.value:
            return value if value in _REPORT_SEQUENCE else None
        if kind not in _LABEL_KINDS:
            return None
        if value in _PLAIN_LABELS:
            return value
        parts = []
        for part in value.split(","):
            match = _NWK_LABEL.match(part)
            if match:
                parts.append(f"nwk:0x{self.pseudo.nwk(int(match.group(1), 16)):04x}")
                continue
            try:
                parts.append(self.pseudo.device_id(normalize_ieee(part)))
            except ModelError:
                return None
        return ",".join(parts)

    # -- render ---------------------------------------------------------------------------

    def render(self, data: _Gathered) -> dict[str, Any]:
        self._register(data)
        self.pseudo.freeze()
        self._by_synthetic = {p.ieee: p.id for p in self.pseudo.devices.values()}
        options, omitted = self.options, data.omitted
        time = self.time
        doc: dict[str, Any] = {
            "format": EXPORT_FORMAT,
            "format_version": EXPORT_FORMAT_VERSION,
            "model_schema_version": SCHEMA_VERSION,
            "generator": {"name": "AZD", "version": __version__},
            "notice": NOTICE,
            "time": {
                "mode": "relative" if options.relative_time else "absolute",
                "unit": "ms",
                "start": time.must(options.start),
                "end": time.must(options.end),
            },
            "selection": {
                "origin": self.source.origin
                if self.source.origin in ("live", "recording", "database")
                else "live",
                "data": [k for k in DATA_KINDS if k in options.data],
                "devices": "all" if options.devices is None else "selected",
                "presence_sensitive": "included" if options.include_presence else "removed",
                "switching": "included" if options.include_switching else "summary_only",
                "statistics_resolution": None,
            },
        }
        ctx = msg.RenderContext(
            pseudo=self.pseudo,
            time=time,
            included=self.included,
            resolve=self.resolve,
            hidden=self.timing_hidden,
            selected=self.selected,
            switching=self.switching,
            start=options.start,
        )
        exported = sorted(
            (i for i in self.known | self.coordinators if self.selected(i)),
            key=self.pseudo.device_id,
        )
        omitted["devices.not_selected"] = len(self.known - set(exported))
        omitted["devices.time_series_removed"] = sum(self.hidden(i) for i in exported)
        omitted["devices.time_series_summarized"] = sum(self.switching(i) for i in exported)
        self._render_inventory(doc, ctx, exported, omitted)
        self._render_data(doc, data, ctx, omitted)
        doc["omitted"] = {k: v for k, v in sorted(omitted.items()) if v}
        doc["truncated"] = sorted(set(data.truncated))
        return doc

    def _render_inventory(
        self,
        doc: dict[str, Any],
        ctx: msg.RenderContext,
        exported: list[str],
        omitted: Counter[str],
    ) -> None:
        """Network, devices, groups, availability and state sections."""
        if self.want("network"):
            doc["network"] = self._network()
        if self.want("devices"):
            doc["devices"] = [self._device(i, ctx, omitted) for i in exported]
        if self.want("groups"):
            doc["groups"] = [
                self._group(g, ctx)
                for g in sorted(self.source.mirror.groups, key=lambda g: self.pseudo.group(g["id"]))
            ]
        if self.want("availability"):
            doc["availability"] = self._availability(exported)
        if self.want("state"):
            doc["state"] = self._state(exported)

    def _render_data(
        self,
        doc: dict[str, Any],
        data: _Gathered,
        ctx: msg.RenderContext,
        omitted: Counter[str],
    ) -> None:
        """Observations, statistics, events and messages sections."""
        if self.want("observations"):
            doc["observations"] = self._observations(data, omitted)
        if self.want("statistics"):
            doc["statistics"] = self._statistics(data, omitted)
            if data.statistics is not None:
                doc["selection"]["statistics_resolution"] = data.statistics["resolution"]
        if self.want("events"):
            doc["events"] = self._events(data.events, omitted)
        if self.want("messages"):
            items, dropped = msg.render(data.items, ctx)
            omitted.update({f"messages.{k}": v for k, v in dropped.items()})
            doc["messages"] = {"base_topic": msg.EXPORT_BASE_TOPIC, "items": items}

    def _network(self) -> dict[str, Any]:
        mirror = self.source.mirror
        summary = mirror.summary()
        info = mirror.info or {}
        coordinator = info.get("coordinator") or {}
        ieee = coordinator.get("ieee")
        network = info.get("network") or {}
        channel = network.get("channel")
        version = msg.safe_token(info.get("version"))
        backend: dict[str, Any] = (
            {"zigbee2mqtt_version": version}
            if isinstance(mirror, BridgeMirror)
            else {"backend": mirror.source, "backend_version": version}
        )
        return {
            "id": "N-001",
            **backend,
            "coordinator": {
                "device": self.pseudo.device_id(ieee) if ieee else None,
                "type": msg.safe_token(coordinator.get("type")),
                "revision": msg.safe_token(coordinator.get("revision")),
            },
            "channel": channel if isinstance(channel, int) else None,
            "log_level": msg.safe_token(info.get("log_level")),
            "permit_join": info.get("permit_join"),
            "permit_join_end": self.time(info.get("permit_join_end")),
            "restart_required": info.get("restart_required"),
            "availability_enabled": info.get("availability_enabled"),
            "last_seen_enabled": info.get("last_seen_enabled"),
            "state": mirror.state,
            "state_at": self.time(mirror.state_at),
            "counts": {
                key: summary[key]
                for key in ("devices", "routers", "end_devices", "offline", "groups")
            },
        }

    def _device(self, ieee: str, ctx: msg.RenderContext, omitted: Counter[str]) -> dict[str, Any]:
        own = self.pseudo.device(ieee)
        inventory = self.inventory.get(ieee)
        try:
            history = self.source.identities.history(_key(self.source.instance_id, ieee))
        except ModelError:
            history = ()
        entry: dict[str, Any] = {
            "id": own.id,
            "ieee": own.ieee,
            "in_inventory": inventory is not None,
            "presence_sensitive": self.hidden(ieee)
            or (
                self.options.include_presence
                and ieee not in self.coordinators
                and self._sensitive(ieee)
            ),
            "switching": self.switching(ieee)
            or (
                self.options.include_switching
                and ieee not in self.coordinators
                and not self.hidden(ieee)
                and is_switching(inventory)
            ),
            "time_series": "removed"
            if self.hidden(ieee)
            else ("summary_only" if self.switching(ieee) else "included"),
            "nwk": None,
            "addresses": [
                {
                    "nwk": self.pseudo.nwk(a.nwk),
                    "from": self.time.must(a.valid_from),
                    "to": self.time(a.valid_to),
                }
                for a in history
            ],
        }
        if inventory is None:
            entry["type"] = None
            entry["endpoints"] = []
            return entry
        z2m = msg.render_inventory_device(inventory, ctx)
        entry["nwk"] = z2m["network_address"]
        entry.update(
            {
                "type": z2m["type"],
                "power_source": z2m["power_source"],
                "battery_powered": (
                    z2m["power_source"].lower() == "battery" if z2m["power_source"] else None
                ),
                "manufacturer": z2m["manufacturer"],
                "model_id": z2m["model_id"],
                "model": z2m["definition"]["model"],
                "vendor": z2m["definition"]["vendor"],
                "description": z2m["definition"]["description"],
                "supported": z2m["supported"],
                "disabled": z2m["disabled"],
                "interview_state": z2m["interview_state"],
                "software_build_id": z2m["software_build_id"],
                "date_code": z2m["date_code"],
                "endpoints": [
                    self._endpoint(number, ep) for number, ep in z2m["endpoints"].items()
                ],
            }
        )
        return entry

    def _endpoint(self, number: str, ep: Mapping[str, Any]) -> dict[str, Any]:
        by_ieee = self._by_synthetic
        bindings = []
        for binding in ep["bindings"]:
            target = binding["target"]
            if target["type"] == "group":
                bound: dict[str, Any] = {
                    "type": "group",
                    "group": Pseudonymizer.group_label(target["id"]),
                }
            else:
                bound = {
                    "type": "device",
                    "device": by_ieee[target["ieee_address"]],
                    "endpoint": target["endpoint"],
                }
            bindings.append({"cluster": binding["cluster"], "target": bound})
        return {
            "endpoint": int(number),
            "input": ep["clusters"]["input"],
            "output": ep["clusters"]["output"],
            "bindings": bindings,
            "reportings": [
                {
                    "cluster": r["cluster"],
                    "attribute": r["attribute"],
                    "min_interval_s": r["minimum_report_interval"],
                    "max_interval_s": r["maximum_report_interval"],
                    "reportable_change": r["reportable_change"],
                }
                for r in ep["configured_reportings"]
            ],
            "scenes": [{"id": s["id"]} for s in ep["scenes"]],
        }

    def _group(self, group: Mapping[str, Any], ctx: msg.RenderContext) -> dict[str, Any]:
        number = self.pseudo.group(group["id"])
        return {
            "id": Pseudonymizer.group_label(number),
            "number": number,
            "members": [
                {"device": self.pseudo.device_id(m["ieee"]), "endpoint": m["endpoint"]}
                for m in group["members"]
                if self.selected(m["ieee"])
            ],
            "scenes": [{"id": s["id"]} for s in group["scenes"]],
        }

    def _availability(self, exported: Iterable[str]) -> list[dict[str, Any]]:
        items = []
        for ieee in exported:
            availability = self.source.mirror.availability(ieee)
            if availability is not None:
                # A switched light that goes offline was often switched off at the wall.
                items.append(
                    {
                        "device": self.pseudo.device_id(ieee),
                        "state": availability[0],
                        "at": None if self.switching(ieee) else self.time.must(availability[1]),
                    }
                )
        return items

    def _state(self, exported: Iterable[str]) -> list[dict[str, Any]]:
        items = []
        for ieee in exported:
            if not self.summarized(ieee):
                continue
            state = self.source.mirror.state_of(ieee)
            values = state["values"]
            if not values or state["at"] is None:
                continue
            # A switched device's last message is usually its last switching: no times.
            timeless = self.switching(ieee)
            items.append(
                {
                    "device": self.pseudo.device_id(ieee),
                    "at": None if timeless else self.time.must(state["at"]),
                    "linkquality": values.get("linkquality"),
                    "last_seen": None if timeless else self.time(values.get("last_seen")),
                    "battery_low": battery_low(values),
                }
            )
        return items

    def _point_value(self, kind: str, value: object) -> tuple[bool, Any]:
        if value is None:
            return True, None
        if isinstance(value, bool):
            return False, None
        if isinstance(value, int | float):
            return kind not in _TEXT_KINDS, value
        try:
            label = self._label(kind, value)
        except UnmappedError:
            return False, None
        return label is not None, label

    def _observations(self, data: _Gathered, omitted: Counter[str]) -> list[dict[str, Any]]:
        series = []
        for (ieee, kind), entry in sorted(
            data.observations.items(), key=lambda kv: (self.pseudo.device_id(kv[0][0]), kv[0][1])
        ):
            if kind not in {k.value for k in ObservationKind}:
                omitted["observations.unknown_kind"] += len(entry["points"])
                continue
            points = []
            for point in sorted(entry["points"], key=lambda p: p["at"]):
                ok, value = self._point_value(kind, point.get("value"))
                if not ok:
                    omitted["observations.value_dropped"] += 1
                    continue
                reason = point.get("unavailable_reason")
                points.append(
                    {
                        "at": self.time.must(point["at"]),
                        "value": value,
                        "quality": point["quality"] if point["quality"] in _QUALITIES else None,
                        "unavailable_reason": None
                        if reason is None
                        else (reason if reason in _REASONS else "other"),
                    }
                )
            series.append(
                {
                    "device": self.pseudo.device_id(ieee),
                    "kind": kind,
                    "unit": entry["unit"] if entry["unit"] in _UNITS else None,
                    "points": points,
                }
            )
        return series

    def _aggregate(
        self, kind: str, agg: Mapping[str, Any], omitted: Counter[str]
    ) -> dict[str, Any]:
        values: dict[str, int] = {}
        for text, number in agg["values"].items():
            ok, label = self._point_value(kind, text)
            if not ok or label is None:
                omitted["statistics.value_dropped"] += number
                continue
            values[label] = values.get(label, 0) + number
        out: dict[str, Any] = {
            "count": agg["count"],
            "missing": agg["missing"],
            "degraded": agg["degraded"],
            "numeric_count": agg["numeric_count"],
            "sum": agg["sum"],
            "min": agg["min"],
            "max": agg["max"],
            "mean": agg["mean"],
            "values": dict(sorted(values.items())),
        }
        histogram = agg.get("histogram")
        if isinstance(histogram, Mapping) and histogram:
            # Duration classes (unit ms): counts without time, like min, mean and max.
            out["histogram"] = {
                str(index): number
                for index, number in histogram.items()
                if str(index).isdigit() and isinstance(number, int) and number >= 0
            }
        return out

    def _statistics(self, data: _Gathered, omitted: Counter[str]) -> dict[str, Any] | None:
        stats = data.statistics
        if stats is None:
            return None
        series = []
        for item in stats["series"]:
            ieee, kind = item["ieee"], item["kind"]
            if not self.summarized(ieee) or kind not in {k.value for k in ObservationKind}:
                omitted["statistics.series_removed"] += 1
                continue
            # Switched devices: only the summary over the whole range, no buckets.
            timeless = self.switching(ieee)
            if timeless:
                omitted["statistics.buckets_summarized"] += len(item.get("buckets") or [])
            series.append(
                {
                    "device": self.pseudo.device_id(ieee),
                    "kind": kind,
                    "unit": item["unit"] if item["unit"] in _UNITS else None,
                    "summary": self._aggregate(kind, item["summary"], omitted),
                    "buckets": [
                        {"start": self.time.must(b["start"]), **self._aggregate(kind, b, omitted)}
                        for b in ([] if timeless else item.get("buckets") or [])
                    ],
                }
            )
        series.sort(key=lambda s: (s["device"], s["kind"]))
        gaps = []
        for gap in stats["gaps"]:
            event_id = gap.get("event_id")
            gaps.append(
                {
                    "reason": gap["reason"] if gap["reason"] in _GAP_REASONS else "other",
                    "from": self.time(
                        gap.get("from") if isinstance(gap.get("from"), int) else None
                    ),
                    "to": self.time(gap.get("to") if isinstance(gap.get("to"), int) else None),
                    "event": self.pseudo.event(event_id) if isinstance(event_id, str) else None,
                }
            )
        return {
            "resolution": stats["resolution"],
            "bucket_ms": stats["bucket_ms"],
            "start": self.time.must(stats["start"]),
            "end": self.time.must(stats["end"]),
            "series": series,
            "gaps": gaps,
            "complete": not gaps,
        }

    def _events(self, events: list[DiagnosticEvent], omitted: Counter[str]) -> list[dict[str, Any]]:
        out = []
        for event in events:
            if event.type not in EXPORTED_EVENT_TYPES:
                # A type added later needs its own detail list and schema entry first.
                omitted["events.type_not_exported"] += 1
                continue
            # Only exported devices are named; an event of hidden (presence) devices
            # alone would reveal their activity like their time series.
            kept = [d for d in event.devices if self.summarized(d)]
            if event.devices and not kept:
                omitted["events.presence"] += 1
                continue
            details = self._event_details(event, omitted)
            devices = [self.pseudo.device_id(d) for d in kept]
            out.append(
                {
                    "id": self.pseudo.event(event.id),
                    "type": event.type.value,
                    "at": self.time.must(event.at),
                    "certainty": event.certainty.value,
                    "summary": _summary(event.type, details),
                    "devices": devices,
                    "details": details,
                    "correlation_id": self.pseudo.event(event.correlation_id)
                    if event.correlation_id
                    else None,
                }
            )
        return out

    def _event_details(self, event: DiagnosticEvent, omitted: Counter[str]) -> dict[str, Any]:
        """Positive list of ``details`` per event type; free text never passes."""
        raw = event.details
        out: dict[str, Any] = {}
        rule = _DETAIL_RULES.get(event.type)
        if rule is not None:
            rule(_Details(raw, out, self.time, self.pseudo), event.type)
        dropped = set(raw) - set(out)
        if dropped:
            omitted["events.detail_fields_dropped"] += len(dropped)
        return out


class _Details:
    """Positive-list helpers: copy checked values of raw event details into ``out``."""

    def __init__(
        self, raw: Mapping[str, Any], out: dict[str, Any], time: TimeMap, pseudo: Pseudonymizer
    ) -> None:
        self.raw, self.out, self.time_map, self.pseudo = raw, out, time, pseudo

    def count(self, key: str, limit: int | None = None) -> int | None:
        """A non-negative whole number (at most ``limit``), else ``None``."""
        value = self.raw.get(key)
        if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
            return value if limit is None or value <= limit else None
        return None

    def number(self, key: str) -> float | None:
        value = self.raw.get(key)
        if isinstance(value, int | float) and not isinstance(value, bool):
            return round(float(value), 1) if math.isfinite(value) else None
        return None

    def counts(self, keys: Iterable[str]) -> None:
        """Copy only the valid counts; invalid ones are left out."""
        for key in keys:
            if (value := self.count(key)) is not None:
                self.out[key] = value

    def flag(self, key: str) -> None:
        if isinstance(self.raw.get(key), bool):
            self.out[key] = self.raw[key]

    def time(self, key: str) -> None:
        if (value := self.count(key)) is not None:
            self.out[key] = self.time_map.must(value)

    def choice(self, key: str, allowed: Container[Any]) -> None:
        value = self.raw.get(key)
        self.out[key] = value if value in allowed else None


def _gap_details(d: _Details, _kind: EventType) -> None:
    d.counts(
        ("missing_batches", "after_seq", "dropped_observations", "dropped_events", "not_storable")
    )
    for key in ("from", "to"):
        d.time(key)
    d.counts(("dropped_messages",))
    source = d.raw.get("source")
    if source in _GAP_SOURCES:
        d.out["source"] = source


def _collector_restart_details(d: _Details, _kind: EventType) -> None:
    for key in ("previous", "current"):
        ref = d.raw.get(key)
        d.out[key] = d.pseudo.collector(ref) if isinstance(ref, str) else None


def _address_details(d: _Details, _kind: EventType) -> None:
    for key in ("from_nwk", "to_nwk"):
        value = d.count(key, 0xFFFF)
        d.out[key] = d.pseudo.nwk(value) if value is not None else None


def _capability_details(d: _Details, _kind: EventType) -> None:
    d.out["capability"] = msg.safe_capability(d.raw.get("capability"))
    d.choice("state", ("available", "limited", "unsupported", "unknown"))


def _recording_details(d: _Details, _kind: EventType) -> None:
    d.choice("reason", ("duration", "size"))


def _reset_details(d: _Details, _kind: EventType) -> None:
    # Reason byte and the coordinator's firmware identification (also in
    # bridge/info); all small integers, no free text.
    for key in ("reason", "transport_rev", "product_id", "major_rel", "minor_rel", "hw_rev"):
        d.out[key] = d.count(key, 0xFF)
    d.choice("reason_name", _RESET_REASON_NAMES)
    expected = d.raw.get("expected")
    d.out["expected"] = expected if isinstance(expected, bool) else None


def _transport_details(d: _Details, _kind: EventType) -> None:
    d.choice("source", frozenset({"ash", "ezsp"}))
    d.out["status"] = d.count("status", 0xFF)


def _stack_details(d: _Details, _kind: EventType) -> None:
    d.out["status"] = d.count("status", 0xFFFF)
    d.choice("status_name", _STACK_STATUS_NAMES)


def _rating_details(d: _Details, _kind: EventType) -> None:
    d.choice("from_level", _LEVELS)
    d.choice("to_level", _LEVELS)
    d.choice("category", _CATEGORIES)
    for key in ("flags", "facts", "suspicions"):
        value = d.raw.get(key)
        if value == "" or (isinstance(value, str) and _CODE_LIST.match(value)):
            d.out[key] = value
    for key in ("period_start", "period_end"):
        d.time(key)
    d.out["hysteresis_evaluations"] = d.count("hysteresis_evaluations", 1000)


def _pairing_details(d: _Details, _kind: EventType) -> None:
    d.time("joined_at")
    d.out["left_after_s"] = d.number("left_after_s")
    for key in ("pairing_leave_min_s", "pairing_leave_max_s"):
        d.out[key] = d.count(key, 3600)


def _operation_details(d: _Details, kind: EventType) -> None:
    d.choice("operation", frozenset({"energy_scan"}))
    for key in ("from", "to"):
        d.time(key)
    for key in ("restored", "recovered"):
        d.flag(key)
    if kind is EventType.PLANNED_INTERRUPTION:
        d.out["duration_ms"] = d.count("duration_ms")
    else:
        d.choice("action", frozenset({"z2m_start"}))
        d.choice("trigger", _RECOVERY_TRIGGERS)


def _incident_details(d: _Details, _kind: EventType) -> None:
    d.choice("kind", _INCIDENT_KINDS)
    d.choice("phase", frozenset({"start", "end"}))
    if d.raw.get("cause") is not None:
        d.choice("cause", _INCIDENT_CAUSES)
    for key in _INCIDENT_TIMES:
        d.time(key)
    d.counts(_INCIDENT_COUNTS)
    for key in _INCIDENT_NUMBERS:
        if (value := d.number(key)) is not None:
            d.out[key] = value
    for key in _INCIDENT_FLAGS:
        d.flag(key)


def _restart_details(d: _Details, _kind: EventType) -> None:
    d.choice("cause", _INCIDENT_CAUSES)


def _stabilized_details(d: _Details, _kind: EventType) -> None:
    for key in ("disturbed_from", "last_disturbance_at"):
        d.time(key)
    d.out["stabilization_min"] = d.count("stabilization_min", 1440)


def _test_details(d: _Details, _kind: EventType) -> None:
    d.choice("test", _TESTS)
    reason = d.raw.get("reason")
    d.out["reason"] = reason if isinstance(reason, str) and _TEST_REASON.match(reason) else None


def _firmware_details(d: _Details, _kind: EventType) -> None:
    # Type, revision and release of both versions: short technical tokens only.
    for side in ("from", "to"):
        for key in ("type", "revision", "release"):
            d.out[f"{side}_{key}"] = msg.safe_token(d.raw.get(f"{side}_{key}"))


#: Positive list of ``details`` per exported event type.
_DETAIL_RULES: Mapping[EventType, Callable[[_Details, EventType], None]] = {
    EventType.DATA_GAP: _gap_details,
    EventType.COLLECTOR_RESTARTED: _collector_restart_details,
    EventType.ADDRESS_CHANGED: _address_details,
    EventType.CAPABILITY_CHANGED: _capability_details,
    EventType.RECORDING_STOPPED: _recording_details,
    EventType.COORDINATOR_RESET: _reset_details,
    EventType.TRANSPORT_FAILURE: _transport_details,
    EventType.STACK_STATUS: _stack_details,
    EventType.RATING_CHANGED: _rating_details,
    EventType.PAIRING_FAILED: _pairing_details,
    EventType.PLANNED_INTERRUPTION: _operation_details,
    EventType.RECOVERY_ACTION: _operation_details,
    EventType.INFRASTRUCTURE_PROBLEM: _incident_details,
    EventType.MASS_OUTAGE: _incident_details,
    EventType.CAPTURE_DISTURBED: _incident_details,
    EventType.COMMUNICATION_INTERRUPTED: _incident_details,
    EventType.Z2M_RESTARTED: _restart_details,
    EventType.ZHA_RESTARTED: _restart_details,
    EventType.STABILIZED: _stabilized_details,
    EventType.TEST_FAILED: _test_details,
    EventType.FIRMWARE_CHANGED: _firmware_details,
}


_SUMMARIES: Mapping[EventType, str] = {
    EventType.TRANSPORT_FAILURE: "The serial link to the coordinator failed.",
    EventType.STACK_STATUS: "The coordinator's stack changed its status.",
    EventType.RATING_CHANGED: "A device's rating changed.",
    EventType.PAIRING_FAILED: "Joining failed: the device left soon after joining.",
    EventType.PLANNED_INTERRUPTION: "Zigbee2MQTT was stopped on purpose for an energy scan.",
    EventType.RECOVERY_ACTION: "AZD started Zigbee2MQTT again after an energy scan.",
    EventType.INFRASTRUCTURE_PROBLEM: "Infrastructure problem (coordinator, host or transport).",
    EventType.MASS_OUTAGE: "Many devices went offline together.",
    EventType.CAPTURE_DISTURBED: "AZD's capture was disturbed; this is no device outage.",
    EventType.COMMUNICATION_INTERRUPTED: "Zigbee2MQTT was not reachable.",
    EventType.Z2M_RESTARTED: "Zigbee2MQTT is online again after being offline.",
    EventType.ZHA_RESTARTED: "ZHA is running again after being offline.",
    EventType.STABILIZED: "The network is stable again.",
    EventType.TEST_FAILED: "A check requested in AZD failed.",
    EventType.FIRMWARE_CHANGED: "The coordinator firmware changed.",
}


def _summary(event_type: EventType, details: Mapping[str, Any]) -> str:
    """A summary written from the exported details only; the stored text is never used."""
    if event_type is EventType.DATA_GAP:
        return "Data is incomplete (gap in the collected or stored data)."
    if event_type is EventType.COLLECTOR_RESTARTED:
        return "The collector in Zigbee2MQTT started a new run."
    if event_type is EventType.ADDRESS_CHANGED:
        return "Device changed its network address."
    if event_type is EventType.RECORDING_STOPPED:
        return "The full recording stopped at its limit."
    if event_type is EventType.COORDINATOR_RESET:
        return f"The coordinator restarted (reason: {details.get('reason_name') or 'unknown'})."
    if event_type is EventType.COMMUNICATION_INTERRUPTED and details.get("kind") == "zha_offline":
        return "ZHA was not running."
    if event_type in _SUMMARIES:
        return _SUMMARIES[event_type]
    capability = details.get("capability") or "unknown"
    state = details.get("state") or "unknown"
    return f"Capability {capability} is now {state}."


def _key(instance_id: str, ieee: str) -> DeviceKey:
    return DeviceKey(instance_id, ieee)
