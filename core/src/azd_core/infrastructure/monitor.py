"""Infrastructure monitor: state per instance, incidents, correlation.

Fed by the runtime with what it already handles (collector results, Zigbee2MQTT bridge
messages, the transport state) and evaluated every :data:`EVAL_EVERY_MS` (background
loop; in replay on the ingest path with the replay clock, so a data set gives the same
events everywhere). Nothing here sends anything.

**Incidents** have a period: an event with ``details.phase`` ``start`` when the problem
appears and one with ``end`` (``from``, ``to``, ``duration_ms``) when it is gone:

=========================  =============================  ===========================
kind                       event type                     condition
=========================  =============================  ===========================
``capture_disturbed``      ``capture_disturbed``          broker connection down, or no
                                                          collector batch while Z2M online
``z2m_offline``            ``communication_interrupted``  ``bridge/state`` offline (not
                                                          planned by an energy scan)
``zha_offline``            ``communication_interrupted``  ZHA is not running
``coordinator_unresponsive`` ``infrastructure_problem``   :func:`.rules.coordinator_hang`
``mass_outage``            ``mass_outage``                :func:`.rules.mass_outage`
``host_transport``         ``infrastructure_problem``     :func:`.rules.host_transport`
=========================  =============================  ===========================

**Correlation:** incidents and restarts (coordinator reset, collector restart,
transport failure, stack status, Zigbee2MQTT back online) open or extend a disturbance
group; its id is the ``correlation_id`` of every event of the group, also of data gaps
inside it. When no incident is open and no new signal came for ``stabilization_min``,
a ``stabilized`` event closes the group.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import time
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..api import ApiEvent
from ..config import storage_profile
from ..metrics.compute import Disturbance
from ..model import Certainty, DiagnosticEvent, EventQuery, EventType, ObservationKind
from ..model.observation import Observation
from ..ports import InboundMessage
from ..statefile import write_atomic
from . import medium as medium_mod
from . import override as override_mod
from . import rules
from .coordinator import parse_health, parse_info
from .rules import MinuteBucket, minute_of
from .samples import SampleWindow
from .settings import SAMPLE_MAX_AGE_MIN, InfraSettings, effective

if TYPE_CHECKING:
    from ..inventory import NetworkInventory
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: State file next to the database (heartbeat, open incidents, groups).
STATE_FILE = "azd-infrastructure.json"
MAX_STATE_BYTES = 256 * 1024
#: How often an instance is evaluated (ms) and the heartbeat is written (ms).
EVAL_EVERY_MS = 10_000
HEARTBEAT_EVERY_MS = 60_000
#: Age of the path samples; their number is bounded in :mod:`.samples`.
SAMPLE_MAX_AGE_MS = SAMPLE_MAX_AGE_MIN * 60_000
#: Devices named in one incident event.
MAX_EVENT_DEVICES = 500
#: Offline devices tracked per instance.
MAX_OFFLINE = 20_000
#: After ``bridge/state`` "online" Zigbee2MQTT publishes the availability of every
#: device again; offline states within this time are no new outage.
RESTART_GRACE_MS = 60_000
#: An incident whose condition holds no longer ends after this long (flapping guard).
CLEAR_AFTER_MS = 60_000
#: Push event after an evaluation that changed something.
EVENT_UPDATED = "infrastructure_updated"
#: Warning of the self-diagnosis: a further copy of the collector under another name.
COLLECTOR_COPY = "collector_copy"
#: Infrastructure event types with a period (``phase`` start/end).
INCIDENT_TYPES = (
    EventType.CAPTURE_DISTURBED,
    EventType.COMMUNICATION_INTERRUPTED,
    EventType.INFRASTRUCTURE_PROBLEM,
    EventType.MASS_OUTAGE,
)
#: Collector events that open (or extend) a disturbance group.
OPENING_EVENTS = frozenset(
    {
        EventType.COORDINATOR_RESET,
        EventType.TRANSPORT_FAILURE,
        EventType.STACK_STATUS,
        EventType.COLLECTOR_RESTARTED,
    }
)
#: Kinds that make every device of the instance unrateable while open.
FULL_KINDS = ("capture_disturbed", "z2m_offline", "zha_offline", "coordinator_unresponsive")
#: Reasons a host/transport problem and a busy Zigbee2MQTT take away.
HOST_SUPPRESS = ("failing", "unreliable")
BUSY_SUPPRESS = ("held_back",)
#: Segment sample names.
SEGMENT_KINDS = {
    ObservationKind.ROUND_TRIP_TIME: "radio",
    ObservationKind.QUEUE_TIME: "coordinator_queue",
    ObservationKind.Z2M_PROCESSING_TIME: "z2m",
}
_FRAME_KINDS = frozenset(
    {
        ObservationKind.LINK_QUALITY,
        ObservationKind.SIGNAL_STRENGTH,
        ObservationKind.LAST_HOP,
        ObservationKind.HOP_COUNT,
    }
)
_KIND_TYPE = {
    "capture_disturbed": EventType.CAPTURE_DISTURBED,
    "z2m_offline": EventType.COMMUNICATION_INTERRUPTED,
    "zha_offline": EventType.COMMUNICATION_INTERRUPTED,
    "coordinator_unresponsive": EventType.INFRASTRUCTURE_PROBLEM,
    "mass_outage": EventType.MASS_OUTAGE,
    "host_transport": EventType.INFRASTRUCTURE_PROBLEM,
}
#: Facts are observed; a cause inferred from several signals is suspected.
_KIND_CERTAINTY = {
    "capture_disturbed": Certainty.OBSERVED,
    "z2m_offline": Certainty.OBSERVED,
    "zha_offline": Certainty.OBSERVED,
    "coordinator_unresponsive": Certainty.SUSPECTED,
    "mass_outage": Certainty.OBSERVED,
    "host_transport": Certainty.SUSPECTED,
}
_SUMMARY = {
    "capture_disturbed": "AZD's capture is disturbed ({cause}); this is no device outage.",
    "z2m_offline": "Zigbee2MQTT is not reachable (bridge/state offline).",
    "zha_offline": "ZHA is not running.",
    "coordinator_unresponsive": (
        "The coordinator seems to hang although it is reachable: sends fail and hardly "
        "any frames arrive."
    ),
    "mass_outage": ("{count} devices went offline together; an infrastructure problem is likely."),
    "host_transport": (
        "Piled-up parameter rejections or APS duplicates point to the host or the "
        "integration, not to devices."
    ),
}


_OFFLINE_CAUSE = {"z2m_offline": "bridge_state_offline", "zha_offline": "zha_not_running"}


@dataclass(slots=True)
class Incident:
    """An open infrastructure problem of one instance."""

    kind: str
    started_at: int
    correlation_id: str
    devices: tuple[str, ...] = ()
    details: dict[str, Any] = field(default_factory=dict)
    clear_since: int | None = None

    @property
    def type(self) -> EventType:
        return _KIND_TYPE[self.kind]

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "type": self.type.value,
            "certainty": _KIND_CERTAINTY[self.kind].value,
            "since": self.started_at,
            "correlation_id": self.correlation_id,
            "devices": list(self.devices),
            "details": dict(self.details),
        }


@dataclass(slots=True)
class InstanceState:
    """What the monitor knows about one instance (memory; open incidents also on disk)."""

    buckets: dict[int, MinuteBucket] = field(default_factory=dict)
    #: When the monitor began counting for this instance (rates need full minutes).
    observed_since: int | None = None
    samples: dict[str, SampleWindow] = field(default_factory=dict)
    messages: dict[int, int] = field(default_factory=dict)
    collector_events: dict[int, int] = field(default_factory=dict)
    #: Devices with active availability that went offline (seen live as a change).
    offline_since: dict[str, int] = field(default_factory=dict)
    #: Last known availability per device, retained states included.
    availability: dict[str, str] = field(default_factory=dict)
    #: Last live ``bridge/state`` "online" (Zigbee2MQTT (re)started).
    bridge_online_at: int | None = None
    #: Time of the last radio frame of the collector (coordinator sensor).
    last_frame_at: int | None = None
    #: Devices with ``debounce`` (all of them with ``debounce_all``), from bridge/info.
    debounced: frozenset[str] = frozenset()
    debounce_all: bool = False
    debounce_except: frozenset[str] = frozenset()
    incidents: dict[str, Incident] = field(default_factory=dict)
    group_id: str | None = None
    group_opened: int | None = None
    group_last: int | None = None
    transport_down_since: int | None = None
    #: Transport counters start at 0 with the process: drops before the first
    #: evaluation count too.
    transport_dropped: int = 0
    batches_seen: int = 0
    collector_installed_at: int | None = None
    info: dict[str, Any] | None = None
    info_at: int | None = None
    health: dict[str, Any] | None = None
    health_at: int | None = None
    health_check: dict[str, Any] | None = None
    coordinator_check: dict[str, Any] | None = None
    flags: dict[str, Any] = field(default_factory=dict)
    last_gap_at: int | None = None
    last_eval: int | None = None
    #: Bridge state seen by the last evaluation (for "back online").
    bridge_state: str | None = None
    #: Collector silence is counted from here at the earliest (reconnect, Z2M online).
    quiet_reference: int | None = None

    def sample(self, name: str) -> SampleWindow:
        found = self.samples.get(name)
        if found is None:
            found = self.samples[name] = SampleWindow()
        return found


def _debounced(st: InstanceState, ieee: str) -> bool:
    """Whether Zigbee2MQTT debounces the state of ``ieee`` (``bridge/info``)."""
    if st.debounce_all:
        return ieee not in st.debounce_except
    return ieee in st.debounced


def _flat(prefix: str, values: Mapping[str, Any], out: dict[str, Any]) -> None:
    """Flatten nested values into scalar event details (``prefix_key``)."""
    for key, value in values.items():
        name = f"{prefix}_{key}" if prefix else key
        if isinstance(value, Mapping):
            _flat(name, value, out)
        elif value is None or isinstance(value, str | int | float | bool):
            out[name] = value


class InfrastructureMonitor:
    """Infrastructure rules, self-diagnosis state and event correlation of one core."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self._states: dict[str, InstanceState] = {}
        #: Saved state of instances not attached in this run (HA adds its instances only
        #: after the start): written back unchanged, taken over by :meth:`attach`.
        self._kept: dict[str, dict[str, Any]] = {}
        #: ``(stopped at, started at)`` when AZD was not running long enough for an
        #: ``azd_stopped`` gap; given once to every instance known before the stop.
        self._stopped: tuple[int, int] | None = None
        self._gap_due: set[str] = set()
        self._path: Path | None = None
        self._last_heartbeat: int | None = None
        #: Heartbeat of the run before this one.
        self.alive_at: int | None = None
        self._tasks: set[asyncio.Task[Any]] = set()
        self._lock = asyncio.Lock()
        self.medium: medium_mod.Medium | None = None
        self._writes_first: tuple[int, int] | None = None
        self._writes_last: tuple[int, int] | None = None
        #: Optional ``async () -> {"disk_life_time": %, ...}`` of the host (HA Supervisor).
        self.disk_life_provider: Any = None
        self.disk_life: dict[str, Any] | None = None
        self.evaluations = 0
        self.failures = 0

    # -- basics -------------------------------------------------------------------------

    @property
    def settings(self) -> InfraSettings:
        """Effective settings (``diagnostics.infrastructure``)."""
        return effective(self.core.config.diagnostics)

    def state(self, instance_id: str) -> InstanceState:
        """State of an instance (created on first use)."""
        found = self._states.get(instance_id)
        if found is None:
            found = self._states[instance_id] = InstanceState(observed_since=self._now())
        return found

    def debounced(self, instance_id: str, ieee: str) -> bool:
        """Whether Zigbee2MQTT debounces the state of ``ieee`` (``bridge/info``)."""
        st = self._states.get(instance_id)
        return st is not None and _debounced(st, ieee)

    def forget(self, instance_id: str) -> None:
        """Instance stopped (also on every reload of its HA entry): its open incidents and
        disturbance group are kept like after a restart and taken over by :meth:`attach`."""
        st = self._states.pop(instance_id, None)
        if st is not None:
            self._kept[instance_id] = _saved(st)

    async def attach(self, instance_id: str) -> None:
        """An instance (re)starts: take over its saved state; after a stop of AZD give it
        the ``azd_stopped`` gap once (also when HA adds it after the start)."""
        item = self._kept.pop(instance_id, None)
        if item is not None and instance_id not in self._states:
            self._restore(instance_id, item)
        if self._stopped is not None and instance_id in self._gap_due:
            self._gap_due.discard(instance_id)
            event = self._gap(instance_id, "azd_stopped", *self._stopped)
            with contextlib.suppress(Exception):
                await self.core._publish_event(event)

    def count_instance(self, instance_id: str) -> int:
        return int(instance_id in self._states or instance_id in self._kept)

    async def remove_instance(self, instance_id: str) -> int:
        """Delete the state of a deleted instance and write the file now."""
        removed = self.count_instance(instance_id)
        self._states.pop(instance_id, None)
        self._kept.pop(instance_id, None)
        self._gap_due.discard(instance_id)
        await self._save()
        return removed

    def instance_ids(self) -> set[str]:
        return set(self._states) | set(self._kept)

    def _now(self) -> int:
        return self.core.services.clock.now_ms()

    def _planned(self, instance_id: str) -> bool:
        """Zigbee2MQTT is stopped on purpose by an energy scan of this AZD."""
        scan = getattr(self.core, "energy_scan", None)
        store = getattr(scan, "store", None)
        interventions = getattr(store, "interventions", None) or {}
        return instance_id in interventions

    # -- input --------------------------------------------------------------------------

    def on_ingest(
        self,
        instance_id: str,
        message: InboundMessage,
        observations: Sequence[Observation],
        elapsed_ms: float,
    ) -> None:
        """Counts and path samples of one processed collector message."""
        st = self.state(instance_id)
        st.messages[minute_of(message.received_at)] = (
            st.messages.get(minute_of(message.received_at), 0) + 1
        )
        normalizer = self.core.normalizer(instance_id)
        if normalizer is not None and normalizer.stats.batches_accepted > st.batches_seen:
            st.batches_seen = normalizer.stats.batches_accepted
            sent = normalizer.last_batch_sent_at
            if sent is not None:
                st.sample("mqtt_raw").append((message.received_at, message.received_at - sent))
            st.sample("azd").append((message.received_at, elapsed_ms))
            minute = minute_of(message.received_at)
            bucket = st.buckets.setdefault(minute, MinuteBucket())
            bucket.batches += 1
            st.collector_events[minute] = st.collector_events.get(minute, 0) + len(observations)
        frames: dict[int, set[tuple[str, int]]] = {}
        for obs in observations:
            kind = obs.kind
            minute = minute_of(obs.at)
            if kind in _FRAME_KINDS:
                frames.setdefault(minute, set()).add((obs.device.ieee, obs.at))
                st.last_frame_at = max(obs.at, st.last_frame_at or obs.at)
                continue
            if kind is ObservationKind.REQUEST_OUTCOME:
                bucket = st.buckets.setdefault(minute, MinuteBucket())
                bucket.sends += 1
                if obs.value not in rules.NOT_FAILED:
                    bucket.failed += 1
                if obs.value == "coordinator_timeout":
                    bucket.srsp_timeouts += 1
            elif kind is ObservationKind.SEND_STATUS:
                if obs.value == rules.REJECTION_LABEL:
                    st.buckets.setdefault(minute, MinuteBucket()).rejections += 1
                elif obs.value == rules.DUPLICATE_LABEL:
                    st.buckets.setdefault(minute, MinuteBucket()).duplicates += 1
            elif kind in SEGMENT_KINDS and isinstance(obs.value, int | float):
                if kind is ObservationKind.Z2M_PROCESSING_TIME and _debounced(st, obs.device.ieee):
                    # The time contains the debounce of the device, no delay.
                    continue
                st.sample(SEGMENT_KINDS[kind]).append((obs.at, float(obs.value)))
        for minute, seen in frames.items():
            st.buckets.setdefault(minute, MinuteBucket()).frames += len(seen)

    def on_bridge_message(self, instance_id: str, base_topic: str, message: InboundMessage) -> None:
        """``bridge/info``, ``bridge/health``, availability; counts every message."""
        st = self.state(instance_id)
        # Transports stamp the receive time; a test transport may leave it at 0.
        received = message.received_at or self._now()
        minute = minute_of(received)
        st.messages[minute] = st.messages.get(minute, 0) + 1
        topic = message.topic
        if topic == f"{base_topic}/bridge/info":
            info = parse_info(message.payload)
            if info is not None:
                st.info, st.info_at = info, received
                st.debounce_all = bool(info["debounce"]["all"])
                st.debounced = frozenset(info["debounce"]["devices"])
                st.debounce_except = frozenset(info["debounce"]["except"])
        elif topic == f"{base_topic}/bridge/health":
            health = parse_health(message.payload)
            if health is not None:
                st.health, st.health_at = health, received
                # Z2M sends it every few minutes: the views show it fresh.
                self.core.push_update_infra(instance_id)
        elif topic == f"{base_topic}/bridge/state":
            if not message.retained and self.core.inventory(instance_id).state == "online":
                st.bridge_online_at = received
        elif topic.endswith("/availability") and topic.startswith(base_topic + "/"):
            name = topic[len(base_topic) + 1 : -len("/availability")]
            mirror = self.core.bridge_mirror(instance_id)
            ieee = mirror.ieee_for_name(name)
            if ieee is not None:
                found = mirror.availability(ieee)
                self._on_availability(
                    st, ieee, found[0] if found else None, message.retained, received
                )

    def _on_availability(
        self,
        st: InstanceState,
        ieee: str,
        state: str | None,
        retained: bool,
        received: int,
    ) -> None:
        """Track availability; only a live change online -> offline counts.

        Retained states at a start all arrive at once and say nothing about "together";
        an unchanged state and the states Zigbee2MQTT publishes again right after it
        came online are no new outage either (measurement 1).
        """
        before = st.availability.get(ieee)
        if state is None:
            st.availability.pop(ieee, None)
        elif ieee in st.availability or len(st.availability) < MAX_OFFLINE:
            st.availability[ieee] = state
        if state != "offline":
            st.offline_since.pop(ieee, None)
            return
        restarted = (
            st.bridge_online_at is not None and received - st.bridge_online_at < RESTART_GRACE_MS
        )
        if (
            retained
            or before != "online"
            or restarted
            or ieee in st.offline_since
            or len(st.offline_since) >= MAX_OFFLINE
        ):
            return
        st.offline_since[ieee] = received

    # -- input of a backend without MQTT ------------------------------------------------

    def on_backend_info(
        self, instance_id: str, info: Mapping[str, Any], adapter: str | None, now: int
    ) -> None:
        """Network and coordinator facts, in the form of :func:`.coordinator.parse_info`."""
        st = self.state(instance_id)
        coordinator, network = info["coordinator"], info["network"]
        st.info, st.info_at = (
            {
                "z2m_version": None,
                "herdsman_version": None,
                "coordinator": {
                    "type": coordinator["type"],
                    "ieee": coordinator["ieee"],
                    "firmware_revision": coordinator["revision"],
                    "firmware_release": None,
                    "product": None,
                    "transport_rev": None,
                    "ezsp_version": None,
                },
                "network": dict(network),
                "mode": {"adapter": adapter, "connection": None},
                "zerostack": None,
                "active_timeout_s": None,
                "debounce": {"all": False, "devices": [], "except": []},
            },
            now,
        )

    def on_backend_state(self, instance_id: str, before: str | None, state: str, now: int) -> None:
        """The backend went online or offline."""
        st = self.state(instance_id)
        if state == "offline":
            # A reload takes seconds, less than one evaluation: remember it for the event.
            st.bridge_state = state
        elif before is not None and before != state:
            st.bridge_online_at = now

    def on_backend_availability(
        self, instance_id: str, ieee: str, state: str | None, now: int, *, first: bool
    ) -> None:
        """Availability of a device; the first one after a start is no change."""
        self._on_availability(self.state(instance_id), ieee, state, first, now)

    def on_backend_frames(self, instance_id: str, observations: Sequence[Observation]) -> None:
        """Received frames, for the state of the coordinator."""
        st = self.state(instance_id)
        for _ieee, at in {(o.device.ieee, o.at) for o in observations if o.kind in _FRAME_KINDS}:
            st.buckets.setdefault(minute_of(at), MinuteBucket()).frames += 1
            st.last_frame_at = max(at, st.last_frame_at or at)

    def on_events(self, instance_id: str, events: list[DiagnosticEvent]) -> list[DiagnosticEvent]:
        """Give collector events the correlation id of their disturbance group."""
        out = []
        for event in events:
            if event.type in OPENING_EVENTS:
                corr = self._signal(instance_id, event.at, opening=True)
            elif event.type is EventType.DATA_GAP:
                self.state(instance_id).last_gap_at = event.at
                corr = self._signal(instance_id, event.at, opening=False)
            else:
                corr = None
            if corr is not None and event.correlation_id is None:
                out.append(replace(event, correlation_id=corr))
            else:
                out.append(event)
        return out

    # -- groups -------------------------------------------------------------------------

    def _group_active(self, st: InstanceState, at: int) -> bool:
        if st.group_id is None:
            return False
        if st.incidents:
            return True
        last = st.group_last if st.group_last is not None else at
        return at - last < self.settings.stabilization_min * 60_000

    def _signal(self, instance_id: str, at: int, *, opening: bool) -> str | None:
        """Join (or open) the disturbance group of an instance; returns its id."""
        st = self.state(instance_id)
        if not self._group_active(st, at):
            if not opening:
                return None
            st.group_id, st.group_opened = str(uuid.uuid4()), at
        st.group_last = max(at, st.group_last or at)
        return st.group_id

    # -- evaluation ---------------------------------------------------------------------

    async def evaluate_if_due(self, instance_id: str) -> None:
        """Evaluate when :data:`EVAL_EVERY_MS` passed (replay clock or real)."""
        if self.core.config.instance(instance_id) is None:
            return
        now = self._now()
        st = self.state(instance_id)
        if st.last_eval is not None and now - st.last_eval < EVAL_EVERY_MS:
            return
        if self._lock.locked():
            return
        async with self._lock:
            try:
                await self.evaluate(instance_id, now)
            except Exception:
                self.failures += 1
                _LOGGER.exception("infrastructure evaluation of %s failed", instance_id)

    async def run(self, poll_s: float = EVAL_EVERY_MS / 1000) -> None:
        """Background loop outside replay."""
        while True:
            await asyncio.sleep(poll_s)
            for instance in self.core.config.instances:
                await self.evaluate_if_due(instance.id)
            await self._heartbeat()
            await self._sample_writes()

    async def evaluate(self, instance_id: str, now: int | None = None) -> dict[str, Any]:
        """One evaluation of an instance: incidents, flags, stabilisation.

        One pass over all rules in a fixed order.
        """
        now = self._now() if now is None else now
        s = self.settings
        st = self.state(instance_id)
        mirror = self.core.inventory(instance_id)
        planned = self._planned(instance_id)
        events: list[DiagnosticEvent] = []
        connected = self._check_transport(instance_id, st, now, events)
        self._check_lifecycle(instance_id, st, mirror, planned, now, events)
        changed = self._check_reachability(
            instance_id, s, st, mirror, planned, connected, now, events
        )
        changed |= self._check_network(instance_id, s, st, mirror, now, events)
        changed |= self._check_stabilized(instance_id, s, st, now, events)
        self._prune(st, now)
        st.last_eval = now
        self.evaluations += 1
        for event in events:
            await self.core._publish_event(event)
        if events or changed:
            self.core.push_update(ApiEvent(EVENT_UPDATED, {"instance_id": instance_id, "at": now}))
            if self._path is not None:
                await self._save()
        return {"events": len(events), "incidents": [i.to_dict() for i in st.incidents.values()]}

    def _check_transport(
        self, instance_id: str, st: InstanceState, now: int, events: list[DiagnosticEvent]
    ) -> bool | None:
        """Connection down and dropped messages become data gaps.

        Returns whether the transport is connected, ``None`` without a transport.
        """
        transport = self.core.transport_for(instance_id)
        if transport is None:
            return None
        tstate = transport.state()
        connected: bool = tstate.connected
        if not connected and st.transport_down_since is None:
            st.transport_down_since = tstate.since or now
            self.core.outages.pause(instance_id, st.transport_down_since)
        elif connected and st.transport_down_since is not None:
            events.append(self._gap(instance_id, "mqtt_disconnected", st.transport_down_since, now))
            st.transport_down_since = None
            self.core.outages.on_backend_state(
                instance_id, self.core.inventory(instance_id).state, now
            )
            # Batches need up to a heartbeat to come again: silence counts from now.
            st.quiet_reference = now
        dropped = int(getattr(tstate, "dropped", 0) or 0)
        if dropped > st.transport_dropped:
            events.append(
                self._gap(
                    instance_id,
                    "transport_queue",
                    st.last_eval if st.last_eval is not None else now,
                    now,
                    dropped_messages=dropped - st.transport_dropped,
                )
            )
        st.transport_dropped = dropped
        return connected

    def _check_lifecycle(
        self,
        instance_id: str,
        st: InstanceState,
        mirror: NetworkInventory,
        planned: bool,
        now: int,
        events: list[DiagnosticEvent],
    ) -> None:
        """Collector installed and Zigbee2MQTT back online after offline."""
        install = getattr(self.core, "collector_install", None)
        if install is not None and st.collector_installed_at is None:
            with contextlib.suppress(Exception):
                if install._state(instance_id).installed:
                    st.collector_installed_at = now
        if st.bridge_state == "offline" and mirror.state == "online":
            # After a restart the collector needs time for its first batch.
            st.quiet_reference = mirror.state_at or now
            if not planned:
                events.append(
                    self._restarted(instance_id, mirror.state_at or now, mirror.offline_kind)
                )
        st.bridge_state = mirror.state

    def _capture_cause(
        self,
        instance_id: str,
        s: InfraSettings,
        st: InstanceState,
        mirror: NetworkInventory,
        planned: bool,
        connected: bool | None,
        now: int,
    ) -> tuple[str | None, int | None]:
        """Why capture is disturbed, or ``None``; plus the last batch time."""
        normalizer = self.core.normalizer(instance_id)
        last_batch = normalizer.stats.last_batch_at if normalizer is not None else None
        if connected is False:
            return "broker_disconnected", last_batch
        silence_ms = s.capture_silence_s * 1000
        if (
            last_batch is not None
            and mirror.state != "offline"
            and not planned
            and now - max(last_batch, st.quiet_reference or 0) >= silence_ms
        ):
            return "no_collector_batch", last_batch
        return None, last_batch

    def _check_reachability(
        self,
        instance_id: str,
        s: InfraSettings,
        st: InstanceState,
        mirror: NetworkInventory,
        planned: bool,
        connected: bool | None,
        now: int,
        events: list[DiagnosticEvent],
    ) -> bool:
        """Capture, Zigbee2MQTT offline and coordinator hang."""
        cause, last_batch = self._capture_cause(instance_id, s, st, mirror, planned, connected, now)
        start = st.transport_down_since if cause == "broker_disconnected" else last_batch
        changed = self._set(
            instance_id,
            "capture_disturbed",
            cause is not None,
            now,
            events,
            start=start,
            details={"cause": cause, "last_batch_at": last_batch},
            immediate=True,
        )
        # A planned stop of an energy scan is no outage.
        z2m_down = mirror.state == "offline" and not planned and connected is not False
        changed |= self._set(
            instance_id,
            mirror.offline_kind,
            z2m_down,
            now,
            events,
            start=mirror.state_at,
            details={"cause": _OFFLINE_CAUSE[mirror.offline_kind]},
            immediate=True,
        )
        # Coordinator hangs although reachable.
        tests = getattr(self.core, "active_tests", None)
        e2e = tests.last_e2e_result(instance_id) if tests is not None else None
        hang = rules.coordinator_hang(st.buckets, now, s, e2e)
        changed |= self._set(
            instance_id,
            "coordinator_unresponsive",
            hang["met"] and not z2m_down and cause is None,
            now,
            events,
            start=hang["window"]["from"],
            details={**hang["values"], **hang["signals"]},
        )
        return changed

    def _check_network(
        self,
        instance_id: str,
        s: InfraSettings,
        st: InstanceState,
        mirror: NetworkInventory,
        now: int,
        events: list[DiagnosticEvent],
    ) -> bool:
        """Mass outage, host and transport, network flags."""
        # Reference: devices Zigbee2MQTT checks actively (measurement 1), without those that
        # are cut from power regularly: several lamps on one switch are no outage.
        unpowered = self.core.diagnosis.unpowered_devices(instance_id)
        inventory = {
            i
            for i, d in mirror.devices.items()
            if d.get("type") != "Coordinator"
            and rules.active_availability(d)
            and i not in unpowered
        }
        offline = {i: t for i, t in st.offline_since.items() if i in inventory}
        window = rules.mass_outage_window_s(s, (st.info or {}).get("active_timeout_s"))
        outage = rules.mass_outage(offline, len(inventory), now, s, window)
        changed = self._set(
            instance_id,
            "mass_outage",
            outage["met"],
            now,
            events,
            start=outage["values"]["first_offline"],
            details=outage["values"],
            devices=tuple(outage["devices"]),
        )
        host = rules.host_transport(st.buckets, now, s)
        changed |= self._set(
            instance_id,
            "host_transport",
            host["met"],
            now,
            events,
            start=host["window"]["from"],
            # The counts win over the signal flags of the same name (they say more).
            details={**host["signals"], **host["values"]},
        )
        # Network-wide flags: status only, never a device fault.
        flags = rules.network_flags(list(st.sample("z2m")), self._transit(st, now), now, s)
        if flags["flags"] != st.flags.get("flags"):
            changed = True
        st.flags = flags
        return changed

    def _check_stabilized(
        self,
        instance_id: str,
        s: InfraSettings,
        st: InstanceState,
        now: int,
        events: list[DiagnosticEvent],
    ) -> bool:
        """Close the disturbance group after quiet time."""
        if not (
            st.group_id is not None
            and not st.incidents
            and st.group_last is not None
            and now - st.group_last >= s.stabilization_min * 60_000
        ):
            return False
        events.append(
            DiagnosticEvent(
                instance_id=instance_id,
                type=EventType.STABILIZED,
                at=now,
                certainty=Certainty.OBSERVED,
                summary=(
                    f"The network is stable again: no new disturbance for "
                    f"{s.stabilization_min} min."
                ),
                details={
                    "disturbed_from": st.group_opened,
                    "last_disturbance_at": st.group_last,
                    "stabilization_min": s.stabilization_min,
                },
                correlation_id=st.group_id,
            )
        )
        st.group_id = st.group_opened = st.group_last = None
        return True

    def _set(
        self,
        instance_id: str,
        kind: str,
        met: bool,
        now: int,
        events: list[DiagnosticEvent],
        *,
        start: int | None,
        details: Mapping[str, Any],
        devices: tuple[str, ...] = (),
        immediate: bool = False,
    ) -> bool:
        """Open, update or close one incident; returns whether it opened or closed."""
        st = self.state(instance_id)
        found = st.incidents.get(kind)
        if met:
            if found is None:
                begin = start if start is not None and start <= now else now
                corr = self._signal(instance_id, begin, opening=True)
                assert corr is not None
                found = Incident(kind, begin, corr, devices[:MAX_EVENT_DEVICES], dict(details))
                st.incidents[kind] = found
                # A fact (state message, last batch) is dated when it began; a rule over a
                # window when it was detected, with the window start as ``from``.
                at = begin if immediate else now
                events.append(self._incident_event(instance_id, found, "start", at))
                return True
            found.clear_since = None
            found.details.update(details)
            if devices:
                merged = dict.fromkeys((*found.devices, *devices))
                found.devices = tuple(merged)[:MAX_EVENT_DEVICES]
            self._signal(instance_id, now, opening=True)
            return False
        if found is None:
            return False
        if not immediate:
            if found.clear_since is None:
                found.clear_since = now
                return False
            if now - found.clear_since < CLEAR_AFTER_MS:
                return False
        end = now if immediate else found.clear_since or now
        del st.incidents[kind]
        self._signal(instance_id, end, opening=True)
        events.append(self._incident_event(instance_id, found, "end", end))
        return True

    def _incident_event(
        self, instance_id: str, incident: Incident, phase: str, at: int
    ) -> DiagnosticEvent:
        details: dict[str, Any] = {
            "kind": incident.kind,
            "phase": phase,
            "from": incident.started_at,
        }
        if phase == "end":
            details.update(to=at, duration_ms=max(0, at - incident.started_at))
        _flat("", incident.details, details)
        text = _SUMMARY[incident.kind].format(
            cause=incident.details.get("cause") or "unknown", count=len(incident.devices)
        )
        if phase == "end":
            text = f"Over after {max(0, at - incident.started_at) // 1000} s: {text}"
        return DiagnosticEvent(
            instance_id=instance_id,
            type=incident.type,
            at=at,
            certainty=_KIND_CERTAINTY[incident.kind],
            summary=text,
            devices=incident.devices,
            details=details,
            correlation_id=incident.correlation_id,
        )

    def _gap(
        self, instance_id: str, source: str, start: int, end: int, **extra: Any
    ) -> DiagnosticEvent:
        st = self.state(instance_id)
        st.last_gap_at = end
        corr = self._signal(instance_id, end, opening=False)
        texts = {
            "mqtt_disconnected": "The connection to the MQTT broker was down; data is missing.",
            "transport_queue": "Messages were dropped before processing (queue full).",
            "azd_stopped": "AZD was not running; nothing was recorded in this time.",
        }
        return DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.DATA_GAP,
            at=end,
            certainty=Certainty.OBSERVED,
            summary=texts[source],
            details={"source": source, "from": start, "to": end, **extra},
            correlation_id=corr,
        )

    def _restarted(self, instance_id: str, at: int, offline_kind: str) -> DiagnosticEvent:
        corr = self._signal(instance_id, at, opening=True)
        if offline_kind == "zha_offline":
            return DiagnosticEvent(
                instance_id=instance_id,
                type=EventType.ZHA_RESTARTED,
                at=at,
                certainty=Certainty.OBSERVED,
                summary="ZHA is running again.",
                details={"cause": "zha_running"},
                correlation_id=corr,
            )
        return DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.Z2M_RESTARTED,
            at=at,
            certainty=Certainty.OBSERVED,
            summary="Zigbee2MQTT is online again after being offline.",
            details={"cause": "bridge_state_online"},
            correlation_id=corr,
        )

    def _transit(self, st: InstanceState, now: int) -> list[tuple[int, float]]:
        """MQTT transit estimate: receive minus send time, minus its minimum in the hour.

        The collector's and AZD's clocks may differ by a constant offset; subtracting the
        smallest value of the last hour removes it (``estimated``).
        """
        raw = [(at, v) for at, v in st.sample("mqtt_raw") if now - at <= SAMPLE_MAX_AGE_MS]
        if not raw:
            return []
        low = min(v for _, v in raw)
        return [(at, v - low) for at, v in raw]

    def _prune(self, st: InstanceState, now: int) -> None:
        s = self.settings
        keep = s.hang_window_min + s.hang_baseline_min + max(s.host_window_min, 60) + 5
        oldest = minute_of(now) - keep
        for minute in [m for m in st.buckets if m < oldest]:
            del st.buckets[minute]
        for table in (st.messages, st.collector_events):
            for minute in [m for m in table if m < minute_of(now) - 60]:
                del table[minute]
        for samples in st.samples.values():
            samples.prune(now - SAMPLE_MAX_AGE_MS)

    # -- outputs for the diagnosis --------------------------------------------------------

    def overrides(self, instance_id: str) -> list[dict[str, Any]]:
        """What the open incidents and flags change in the device ratings now."""
        st = self._states.get(instance_id)
        if st is None:
            return []
        out: list[dict[str, Any]] = []
        for incident in st.incidents.values():
            base: dict[str, Any] = {
                "kind": incident.kind,
                "event_type": incident.type.value,
                "since": incident.started_at,
                "correlation_id": incident.correlation_id,
                "certainty": _KIND_CERTAINTY[incident.kind].value,
            }
            if incident.kind in FULL_KINDS:
                out.append({**base, "scope": "all", "suppress": None})
            elif incident.kind == "mass_outage":
                out.append(
                    {**base, "scope": "devices", "devices": incident.devices, "suppress": None}
                )
            elif incident.kind == "host_transport":
                out.append({**base, "scope": "all", "suppress": HOST_SUPPRESS})
        if "bridge_busy" in (st.flags.get("flags") or ()):
            out.append(
                {
                    "kind": "bridge_busy",
                    "event_type": None,
                    "since": None,
                    "correlation_id": None,
                    "certainty": "observed",
                    "scope": "all",
                    "suppress": BUSY_SUPPRESS,
                }
            )
        order = {k: i for i, k in enumerate(FULL_KINDS)}
        out.sort(key=lambda o: order.get(o["kind"], 99))
        return out

    def apply_to_ratings(
        self, instance_id: str, ratings: Sequence[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        """Apply the overrides to live ratings; returns the overrides applied."""
        found = self.overrides(instance_id)
        override_mod.apply(ratings, found)
        return found

    def frozen(self, instance_id: str) -> set[str] | None:
        """Devices whose rating change events wait (``{"*"}``: all); ``None``: none."""
        devices: set[str] = set()
        for item in self.overrides(instance_id):
            if item["suppress"]:
                continue
            if item["scope"] == "all":
                return {"*"}
            devices.update(item.get("devices") or ())
        return devices or None

    async def disturbance_periods(self, instance_id: str, start: int) -> list[Disturbance]:
        """Periods of infrastructure incidents since ``start`` (``stable_since``)."""
        storage = self.core.services.storage
        page = await storage.list_events(
            EventQuery(instance_id=instance_id, types=INCIDENT_TYPES, start=start, limit=1000)
        )
        out: list[Disturbance] = []
        for event in page.events:
            if event.details.get("phase") == "end":
                low = event.details.get("from")
                out.append(Disturbance(int(low) if isinstance(low, int) else event.at, event.at))
        st = self._states.get(instance_id)
        if st is not None:
            out.extend(Disturbance(i.started_at, None, kind=i.kind) for i in st.incidents.values())
        return out

    # -- outputs for the views ------------------------------------------------------------

    def path_view(self, instance_id: str) -> dict[str, Any]:
        """Segments end to end and the network-wide flags."""
        now = self._now()
        s = self.settings
        st = self.state(instance_id)
        window = s.flags_window_min * 60_000
        transport = self.core.transport_for(instance_id)
        mqtt_down = transport is not None and not transport.state().connected
        segments = []
        for name, provenance, method in rules.SEGMENTS:
            if name == "mqtt":
                samples: Sequence[tuple[int, float]] = self._transit(st, now)
            elif name == "ha":
                samples = ()
            else:
                samples = list(st.sample(name))
            disturbed = None
            if name == "mqtt" and mqtt_down:
                disturbed = "mqtt_disconnected"
            elif name == "z2m" and self.core.inventory(instance_id).state == "offline":
                disturbed = self.core.inventory(instance_id).offline_kind
            segments.append(
                rules.segment(
                    name,
                    samples,
                    now,
                    window,
                    provenance=provenance,
                    method=method,
                    disturbed=disturbed,
                )
            )
        flags = st.flags or rules.network_flags([], [], now, s)
        return {
            "instance_id": instance_id,
            "generated_at": now,
            "window_ms": window,
            "segments": segments,
            "flags": flags["flags"],
            "flag_values": flags["values"],
            "flag_reference": flags["reference"],
            "incidents": [i.to_dict() for i in st.incidents.values()],
        }

    def collector_data(self, instance_id: str) -> dict[str, Any]:
        """Whether collector data arrives."""
        now = self._now()
        s = self.settings
        st = self.state(instance_id)
        normalizer = self.core.normalizer(instance_id)
        last = normalizer.stats.last_batch_at if normalizer is not None else None
        installed_at = st.collector_installed_at
        transport = self.core.transport_for(instance_id)
        mirror = self.core.inventory(instance_id)
        cause = None
        if transport is not None and not transport.state().connected:
            cause = "broker_disconnected"
        elif mirror.state == "offline":
            cause = mirror.offline_kind
        if last is not None and now - last < s.capture_silence_s * 1000:
            state = "receiving"
        elif last is not None:
            state, cause = "quiet", cause or "no_collector_batch"
        elif installed_at is None:
            state = "unknown"
        elif now - installed_at < s.collector_setup_s * 1000:
            state = "setting_up"
        else:
            state, cause = "installed_no_data", cause or "no_batch_since_install"
        return {
            "state": state,
            "cause": cause,
            "last_batch_at": last,
            "installed_seen_at": installed_at,
            "setup_s": s.collector_setup_s,
        }

    def coordinator_state(self, instance_id: str) -> dict[str, Any]:
        """Availability of the coordinator as far as known."""
        st = self.state(instance_id)
        mirror = self.core.inventory(instance_id)
        if "coordinator_unresponsive" in st.incidents:
            state = "unresponsive"
        elif mirror.state == "offline":
            state = "unknown"
            reason: str | None = mirror.offline_kind
        elif "capture_disturbed" in st.incidents:
            state, reason = "unknown", "capture_disturbed"
        else:
            last = max((m for m, b in st.buckets.items() if b.frames), default=None)
            state = "ok" if last is not None else "unknown"
        if state in ("ok", "unresponsive"):
            reason = None if state == "ok" else "coordinator_unresponsive"
        elif (
            state == "unknown"
            and mirror.state != "offline"
            and "capture_disturbed" not in st.incidents
        ):
            reason = "no_frames"
        info = (st.info or {}).get("coordinator") or {}
        return {
            "state": state,
            "reason": reason,
            "type": info.get("type"),
            "firmware_revision": info.get("firmware_revision"),
            "last_frame_at": st.last_frame_at,
        }

    def instance_status(self, instance_id: str) -> dict[str, Any]:
        """Self-diagnosis of one instance for ``system/status``."""
        now = self._now()
        st = self.state(instance_id)
        core = self.core
        normalizer = core.normalizer(instance_id)
        stats = normalizer.stats if normalizer is not None else None
        transport = core.transport_for(instance_id)
        tstate = transport.state() if transport is not None else None
        mirror = core.inventory(instance_id)
        info = st.info or {}
        minute = minute_of(now)
        recent = [st.messages.get(m, 0) for m in range(minute - 5, minute)]
        events = [st.collector_events.get(m, 0) for m in range(minute - 5, minute)]
        azd = [v for at, v in st.sample("azd") if now - at <= 15 * 60_000]
        warnings = sorted(st.incidents)
        warnings += [f for f in (st.flags.get("flags") or ())]
        # Zigbee2MQTT loads only one of several collector copies, perhaps the old one.
        if core.collector_install.other_copies(instance_id):
            warnings.append(COLLECTOR_COPY)
        return {
            "broker": _broker_status(tstate),
            "z2m": {
                "state": mirror.state,
                "since": mirror.state_at,
                "health_check": st.health_check,
            },
            "coordinator": self.coordinator_state(instance_id),
            "interfaces": {
                "diagnostics": self.collector_data(instance_id),
                "management": self._management(instance_id),
            },
            "messages_per_min": self._rates(st, minute, recent, events),
            "last_telemetry_at": stats.last_batch_at if stats else None,
            "processing_ms": {
                "n": len(azd),
                "p50": rules.percentile(azd, 0.5),
                "p95": rules.percentile(azd, 0.95),
                "window_min": 15,
            },
            "gaps": _gaps(stats, tstate, st.last_gap_at),
            "incidents": [i.to_dict() for i in st.incidents.values()],
            "flags": list(st.flags.get("flags") or ()),
            "errors": {
                "ingest_internal": stats.internal_errors if stats else None,
                "infrastructure_failures": self.failures,
                "diagnosis_failures": getattr(getattr(core, "diagnosis", None), "failures", None),
            },
            "warnings": warnings,
            "versions": {
                "collector": normalizer.collector_version if normalizer is not None else None,
                "z2m": info.get("z2m_version"),
                "herdsman": info.get("herdsman_version"),
                "coordinator_firmware": ((info.get("coordinator") or {}).get("firmware_revision")),
                # Everything known about the coordinator for the settings tab "Info"; end
                # devices and routers are not listed there (real test 2026-12-23).
                "coordinator": {
                    **(info.get("coordinator") or {}),
                    "adapter": (info.get("mode") or {}).get("adapter"),
                    "connection": (info.get("mode") or {}).get("connection"),
                    "zerostack": info.get("zerostack"),
                },
            },
        }

    def _management(self, instance_id: str) -> dict[str, Any] | None:
        """Availability of the management interface (energy scan), or ``None``."""
        scan = getattr(self.core, "energy_scan", None)
        management = None
        if scan is not None:
            with contextlib.suppress(Exception):
                state, reason = scan.availability(instance_id)
                management = {"state": state, "reason": reason}
        return management

    @staticmethod
    def _rates(
        st: InstanceState, minute: int, recent: list[int], events: list[int]
    ) -> dict[str, Any]:
        """Messages per minute over the last 5 full minutes.

        Right after the start fewer than 5 full minutes were counted: the rate would be
        too low, so it is ``None`` with ``state: "too_little_data"``, not 0.
        """
        window = 5
        since = st.observed_since
        covered = 0 if since is None else max(0, min(window, minute - minute_of(since) - 1))
        enough = covered >= window
        return {
            "mqtt": round(sum(recent) / window, 1) if enough else None,
            "collector_observations": round(sum(events) / window, 1) if enough else None,
            "window_min": window,
            "covered_min": covered,
            "state": "ok" if enough else "too_little_data",
        }

    def core_status(self) -> dict[str, Any]:
        """Core-wide self-diagnosis: storage medium and write rate."""
        storage = self.core.config.storage
        medium = self.medium
        out: dict[str, Any] = {
            "medium": medium.to_dict() if medium is not None else None,
            "writes": medium_mod.write_rate(self._writes_first, self._writes_last)
            if medium is not None
            else None,
            "hint": medium_mod.hint(medium, storage.raw_retention_hours, storage_profile(storage))
            if medium is not None
            else None,
            "disk_life": self.disk_life,
            "evaluations": self.evaluations,
            "failures": self.failures,
        }
        return out

    # -- persistence --------------------------------------------------------------------

    async def load(self) -> None:
        """Read the state file: AZD stop gap, open incidents, groups; detect the medium."""
        storage_path = getattr(self.core.services.storage, "path", None)
        if storage_path is not None:
            self._path = Path(storage_path).with_name(STATE_FILE)
            await self._detect_medium(storage_path)
        if self._path is None:
            return
        data = await asyncio.to_thread(_read_state, self._path)
        now = self._now()
        if not isinstance(data, dict):
            self._last_heartbeat = None
            return
        alive = data.get("alive_at")
        self.alive_at = alive if isinstance(alive, int) else None
        instances = data.get("instances")
        if isinstance(instances, dict):
            self._kept = {str(i): item for i, item in instances.items() if isinstance(item, dict)}
        if isinstance(alive, int) and now - alive >= self.settings.azd_gap_min_s * 1000:
            self._stopped = (alive, now)
            self._gap_due = set(self._kept) | {i.id for i in self.core.config.instances}
        # Configured instances are attached when the core connects them.

    def _restore(self, instance_id: str, item: Mapping[str, Any]) -> None:
        st = self.state(instance_id)
        group = item.get("group")
        if isinstance(group, dict) and isinstance(group.get("id"), str):
            st.group_id = group["id"]
            st.group_opened = group.get("opened") if isinstance(group.get("opened"), int) else None
            st.group_last = group.get("last") if isinstance(group.get("last"), int) else None
        incidents = item.get("incidents")
        if isinstance(incidents, dict):
            for kind, raw in incidents.items():
                if kind not in _KIND_TYPE or not isinstance(raw, dict):
                    continue
                started, corr = raw.get("since"), raw.get("correlation_id")
                if not isinstance(started, int) or not isinstance(corr, str):
                    continue
                listed = raw.get("devices")
                devices = listed if isinstance(listed, list) else []
                st.incidents[kind] = Incident(
                    kind,
                    started,
                    corr,
                    tuple(d for d in devices if isinstance(d, str))[:MAX_EVENT_DEVICES],
                    {},
                )
                if st.group_id is None:
                    st.group_id, st.group_opened, st.group_last = corr, started, started

    async def _save(self) -> None:
        if self._path is None:
            return
        now = self._now()
        instances: dict[str, Any] = dict(self._kept)
        instances.update({i: _saved(st) for i, st in self._states.items()})
        data = {"version": 1, "alive_at": now, "instances": instances}
        try:
            await asyncio.to_thread(write_atomic, self._path, json.dumps(data), sync=False)
            self._last_heartbeat = now
        except OSError as err:
            _LOGGER.warning("infrastructure state could not be written: %s", err)

    async def _heartbeat(self) -> None:
        if self._path is None:
            return
        now = self._now()
        if self._last_heartbeat is None or now - self._last_heartbeat >= HEARTBEAT_EVERY_MS:
            await self._save()

    async def _detect_medium(self, storage_path: Any) -> None:
        try:
            self.medium = await asyncio.to_thread(medium_mod.detect, storage_path)
        except Exception:
            _LOGGER.exception("storage medium detection failed")
            self.medium = medium_mod.Medium("unknown", False, None, "detection_failed", None)
        await self._sample_writes(force=True)
        provider = self.disk_life_provider
        if provider is not None:
            with contextlib.suppress(Exception):
                self.disk_life = await provider()

    async def _sample_writes(self, *, force: bool = False) -> None:
        medium = self.medium
        if medium is None or medium.stat_path is None:
            return
        now = self._now()
        if not force and self._writes_last is not None and now - self._writes_last[0] < 600_000:
            return
        sectors = await asyncio.to_thread(medium_mod.sectors_written, medium.stat_path)
        if sectors is None:
            return
        reading = (now, sectors)
        if self._writes_first is None:
            self._writes_first = reading
        self._writes_last = reading

    async def close(self) -> None:
        """Write the state (heartbeat) once more on a normal stop."""
        if self._path is not None:
            await self._save()


def _saved(st: InstanceState) -> dict[str, Any]:
    """State file entry of an instance: disturbance group and open incidents."""
    return {
        "group": {"id": st.group_id, "opened": st.group_opened, "last": st.group_last}
        if st.group_id
        else None,
        "incidents": {
            k: {
                "since": i.started_at,
                "correlation_id": i.correlation_id,
                "devices": list(i.devices),
            }
            for k, i in st.incidents.items()
        },
    }


def _broker_status(tstate: Any) -> dict[str, Any]:
    """Broker part of ``system/status``; all ``None`` without a transport."""
    if not tstate:
        return dict.fromkeys(("connected", "since", "problem", "dropped", "queued", "queue_limit"))
    return {
        "connected": tstate.connected,
        "since": tstate.since,
        "problem": tstate.problem.value if tstate.problem else None,
        "dropped": int(getattr(tstate, "dropped", 0) or 0),
        # Waiting messages and their bound; None without an own queue.
        "queued": getattr(tstate, "queued", None),
        "queue_limit": getattr(tstate, "queue_limit", None),
    }


def _gaps(stats: Any, tstate: Any, last_gap_at: int | None) -> dict[str, Any]:
    """Data gaps part of ``system/status``."""
    return {
        "batches_lost": stats.batches_lost if stats else None,
        "collector_dropped_events": stats.collector_dropped_events if stats else None,
        "transport_dropped": int(getattr(tstate, "dropped", 0) or 0) if tstate else None,
        "last_gap_at": last_gap_at,
    }


def _read_state(path: Path) -> Any:
    try:
        if path.stat().st_size > MAX_STATE_BYTES:
            return None
        return json.loads(path.read_text(encoding="utf-8"))
    except OSError, ValueError:
        return None


def monotonic_ms() -> float:
    """Monotonic clock for processing times."""
    return time.perf_counter() * 1000


__all__ = ["Incident", "InfrastructureMonitor", "InstanceState", "monotonic_ms"]
