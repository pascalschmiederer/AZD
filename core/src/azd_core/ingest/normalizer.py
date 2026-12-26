"""Normalizer: turns collector batches into observations and events of the internal model.

Data quality rules (REQUIREMENTS, "Definition und Qualität der Messwerte"):

* retained messages are stale by definition and ignored (the collector never retains);
* a batch seen twice (same collector run and sequence number) is counted once;
* missing sequence numbers become a ``data_gap`` event instead of silent loss;
* events with implausible timestamps are dropped and counted, never shifted;
* missing values produce no observation rather than a zero;
* a failure the coordinator caused (no SRSP to a data request) is not counted as a
  failure of the device.
"""

from __future__ import annotations

from collections import OrderedDict
from dataclasses import asdict, dataclass, field
from typing import Any

from ..config import NormalizerSettings
from ..model import (
    Capability,
    CapabilitySet,
    CapabilityState,
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    IdentityRegistry,
    ModelError,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Unit,
)
from ..model.send_status import ZSTACK_NWK_NO_ROUTE, slstatus_label, zstack_label
from ..ports import Clock, InboundMessage
from ..zerostack.wire import ZeroStackEvent
from .capability_gate import CapabilityChange, CapabilityGate
from .contract import (
    AddressSeen,
    AshErrors,
    CapabilitiesReport,
    CollectorBatch,
    CollectorEvent,
    Confirm,
    ConfirmFailure,
    ContractError,
    CoordinatorReset,
    DeviceJoin,
    FrameReceived,
    MessageSent,
    NcpError,
    NetworkStatus,
    RequestDone,
    RequestOutcome,
    RouteRecord,
    StackStatus,
    StatePublished,
    TransportErrors,
    UnknownEvent,
    parse_batch,
)

#: Report numbering: a jump of 2..16 is lost reports, anything larger another counter.
SEQ_MAX_GAP = 16
#: A counter not seen for this long is seeded again instead of compared.
SEQ_SILENCE_MS = 30 * 60_000
#: Upper bound of tracked (device, endpoint) counters; the oldest is forgotten first.
SEQ_MAX_COUNTERS = 16_384
#: Upper bound of cached device keys (more than the devices of one network); when it is
#: reached the cache starts again.
_KEY_CACHE_LIMIT = 4_096
#: Upper bound of distinct labels in ``send_status_counts``.
MAX_STATUS_LABELS = 256
#: Request outcome stored when the coordinator did not answer the data request.
COORDINATOR_TIMEOUT = "coordinator_timeout"

#: Counters only an EmberZNet coordinator fills; left out of the status until used.
_EMBER_COUNTERS = ("ash_error_counts", "ncp_errors", "network_status_counts")
#: Upper bound of distinct ASH counter names in ``ash_error_counts``.
MAX_ASH_NAMES = 64
#: An answer without its own last hop belongs to a frame at most this long before it (the
#: collector stamps it 1 to 2 ms after the frame).
ANSWER_FRAME_MS = 20

_RESET_REASONS = {0x00: "power_up", 0x01: "external", 0x02: "watchdog"}

#: EmberZNet SLStatus values of the stack status callback that zigbee-herdsman handles.
_STACK_STATUS_NAMES = {
    0x0015: "network_up",
    0x0016: "network_down",
    0x0017: "not_joined",
    0x0C17: "channel_changed",
    0x0C18: "network_opened",
    0x0C19: "network_closed",
}


def stack_status_name(status: int) -> str:
    """Name of an EmberZNet stack status (SLStatus); ``unknown`` for others."""
    return _STACK_STATUS_NAMES.get(status, "unknown")


def reset_reason_name(reason: int) -> str:
    """Name of a SYS_RESET_IND reason byte (TI MT API; ZeroStack watchdogs 0x70..0x7F)."""
    if reason in _RESET_REASONS:
        return _RESET_REASONS[reason]
    if reason & 0xF0 == 0x70:
        return "watchdog"
    return "unknown"


@dataclass(slots=True)
class IngestStats:
    """Counters that make every discarded or doubtful input visible."""

    batches_accepted: int = 0
    batches_duplicate: int = 0
    batches_retained_ignored: int = 0
    batches_rejected: int = 0
    batches_lost: int = 0
    batches_late: int = 0
    batches_bad_time: int = 0
    collector_dropped_events: int = 0
    events_accepted: int = 0
    events_invalid: int = 0
    events_unknown_type: int = 0
    events_bad_time: int = 0
    events_unresolved_device: int = 0
    events_late_address: int = 0
    observations_created: int = 0
    internal_errors: int = 0
    last_batch_at: int | None = None
    last_rejection: str | None = None
    #: Restarts the coordinator reported (SYS_RESET_IND).
    coordinator_resets: int = 0
    #: Failed requests whose data request got no SRSP from the coordinator.
    requests_coordinator_timeout: int = 0
    #: UNPI frames the collector dropped for a wrong checksum or length.
    transport_fcs_errors: int = 0
    transport_length_errors: int = 0
    #: Report frames older than the last one of their counter; not compared.
    report_frames_out_of_order: int = 0
    #: Network-wide send statuses per label (``zstack:0x..``, ``slstatus:0x....``).
    send_status_counts: dict[str, int] = field(default_factory=dict)
    #: EmberZNet: growth of the host's ASH error counters per counter name.
    ash_error_counts: dict[str, int] = field(default_factory=dict)
    #: EmberZNet: failures of the serial link to the NCP (ASH fatal error, EZSP reset request).
    ncp_errors: int = 0
    #: EmberZNet: network status commands per code (``zigbee_nwk:0x..``, Zigbee specification).
    network_status_counts: dict[str, int] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Serialize all counters; the EmberZNet ones only once an EmberZNet event came."""
        data = asdict(self)
        if not (self.ash_error_counts or self.ncp_errors or self.network_status_counts):
            for name in _EMBER_COUNTERS:
                del data[name]
        return data


@dataclass(slots=True)
class IngestResult:
    """What one message produced."""

    observations: list[Observation] = field(default_factory=list)
    events: list[DiagnosticEvent] = field(default_factory=list)
    #: ZeroStack state and telemetry; kept in memory by ``azd_core.zerostack``.
    zerostack: list[ZeroStackEvent] = field(default_factory=list)


class Normalizer:
    """Normalizes the collector stream of one instance."""

    def __init__(
        self,
        instance_id: str,
        identities: IdentityRegistry,
        capabilities: CapabilitySet,
        clock: Clock,
        settings: NormalizerSettings,
    ) -> None:
        self.instance_id = instance_id
        self.identities = identities
        self.capabilities = capabilities
        self.stats = IngestStats()
        self._clock = clock
        self._settings = settings
        self._seen: OrderedDict[tuple[str, int], None] = OrderedDict()
        self._last_seq: dict[str, int] = {}
        self._missing: OrderedDict[tuple[str, int], None] = OrderedDict()
        self._current_collector: str | None = None
        #: Run id and version of the last accepted batch, and the number of capability
        #: reports so far (collector installation).
        self.collector_run: str | None = None
        self.collector_version: str | None = None
        self.capability_reports = 0
        #: Collector run that sent the last capability report.
        self.capability_run: str | None = None
        #: Which capability reports become events (no burst at starts, see the module).
        self.capability_gate = CapabilityGate()
        #: ``sent_at`` of the last accepted batch (MQTT transit estimate).
        self.last_batch_sent_at: int | None = None
        # (device, source endpoint) -> (last TSN, its time)
        self._seq: OrderedDict[tuple[DeviceKey, int], tuple[int, int]] = OrderedDict()
        # IEEE address on the wire -> its key: one key per device instead of one per
        # event (fewer objects for the garbage collector, no UUID check per event).
        self._keys: dict[str, DeviceKey] = {}
        # Device -> last frame with a last hop: time, way (``None``: two frames at nearly
        # the same time name different last hops).
        self._frames: dict[DeviceKey, tuple[int, tuple[str, int | None] | None]] = {}

    def ingest(self, message: InboundMessage) -> IngestResult:
        """Process one MQTT message carrying a collector batch."""
        result = IngestResult()
        if message.retained:
            self.stats.batches_retained_ignored += 1
            return result
        try:
            batch = parse_batch(message.payload)
        except ContractError as err:
            self.stats.batches_rejected += 1
            self.stats.last_rejection = str(err)
            return result
        if not self._batch_time_ok(batch.sent_at, message.received_at):
            self.stats.batches_bad_time += 1
            self.stats.last_rejection = "sent_at is implausible compared with the receive time"
            return result
        key = (batch.collector_id, batch.seq)
        if key in self._seen:
            self.stats.batches_duplicate += 1
            return result
        self._remember(key)
        if batch.collector_id != self.collector_run and (batch.collector_id not in self._last_seq):
            self.capability_gate.run_started(batch.sent_at)
        self._track_sequence(batch, result)
        self.stats.batches_accepted += 1
        self.stats.last_batch_at = message.received_at
        self.last_batch_sent_at = batch.sent_at
        self.collector_run, self.collector_version = batch.collector_id, batch.collector_version
        self.stats.collector_dropped_events += batch.dropped
        if batch.dropped > 0:
            # The collector dropped events (full buffer): a data gap.
            result.events.append(
                DiagnosticEvent(
                    instance_id=self.instance_id,
                    type=EventType.DATA_GAP,
                    at=batch.sent_at,
                    certainty=Certainty.OBSERVED,
                    summary=f"The collector dropped {batch.dropped} event(s); data is incomplete.",
                    details={"source": "collector_dropped", "dropped_events": batch.dropped},
                )
            )
        self.stats.events_invalid += batch.invalid_events
        for event in batch.events:
            try:
                self._apply(event, batch, result)
            except ModelError, ValueError:
                # Passed the contract but violates a model invariant: count, never crash.
                self.stats.events_invalid += 1
        for change in self.capability_gate.settle(batch.sent_at):
            result.events.append(self._capability_event(change))
        self.stats.observations_created += len(result.observations)
        return result

    def _key(self, ieee: str) -> DeviceKey:
        key = self._keys.get(ieee)
        if key is None:
            key = DeviceKey(self.instance_id, ieee)
            if len(self._keys) >= _KEY_CACHE_LIMIT:
                self._keys.clear()
            self._keys[ieee] = key
        return key

    def _remember(self, key: tuple[str, int]) -> None:
        self._seen[key] = None
        while len(self._seen) > self._settings.dedup_window:
            self._seen.popitem(last=False)

    def _track_sequence(self, batch: CollectorBatch, result: IngestResult) -> None:
        last = self._last_seq.get(batch.collector_id)
        if last is not None and batch.seq < last:
            # A straggler from an earlier gap, possibly of an older collector run.
            self.stats.batches_late += 1
            if (batch.collector_id, batch.seq) in self._missing:
                del self._missing[(batch.collector_id, batch.seq)]
                self.stats.batches_lost -= 1
            return
        if last is None and self._current_collector not in (None, batch.collector_id):
            result.events.append(
                DiagnosticEvent(
                    instance_id=self.instance_id,
                    type=EventType.COLLECTOR_RESTARTED,
                    at=batch.sent_at,
                    certainty=Certainty.OBSERVED,
                    summary="The collector in Zigbee2MQTT started a new run.",
                    details={"previous": self._current_collector, "current": batch.collector_id},
                )
            )
            # Between the last batch of the old run and the first of the new one nothing
            # was recorded: a data gap, never a device failure.
            previous = self.stats.last_batch_at
            if previous is not None and batch.sent_at > previous:
                result.events.append(
                    DiagnosticEvent(
                        instance_id=self.instance_id,
                        type=EventType.DATA_GAP,
                        at=batch.sent_at,
                        certainty=Certainty.OBSERVED,
                        summary="The collector restarted; nothing was recorded in between.",
                        details={
                            "source": "collector_restart",
                            "from": previous,
                            "to": batch.sent_at,
                        },
                    )
                )
        self._current_collector = batch.collector_id
        if last is not None and batch.seq > last + 1:
            missing = batch.seq - last - 1
            self.stats.batches_lost += missing
            for seq in range(max(last + 1, batch.seq - self._settings.dedup_window), batch.seq):
                self._missing[(batch.collector_id, seq)] = None
            while len(self._missing) > self._settings.dedup_window:
                self._missing.popitem(last=False)
            result.events.append(
                DiagnosticEvent(
                    instance_id=self.instance_id,
                    type=EventType.DATA_GAP,
                    at=batch.sent_at,
                    certainty=Certainty.OBSERVED,
                    summary=f"{missing} collector batch(es) did not arrive; data is incomplete.",
                    details={"missing_batches": missing, "after_seq": last},
                )
            )
        self._last_seq[batch.collector_id] = batch.seq

    def _batch_time_ok(self, sent_at: int, received_at: int) -> bool:
        s = self._settings
        return received_at - s.max_event_age_ms <= sent_at <= received_at + s.max_future_skew_ms

    def _time_ok(self, t: int, batch: CollectorBatch) -> bool:
        s = self._settings
        if t > batch.sent_at + s.max_future_skew_ms or t < batch.sent_at - s.max_event_age_ms:
            self.stats.events_bad_time += 1
            return False
        return True

    def _apply(self, event: CollectorEvent, batch: CollectorBatch, result: IngestResult) -> None:
        if isinstance(event, UnknownEvent):
            self.stats.events_unknown_type += 1
            return
        if not self._time_ok(event.t, batch):
            return
        if isinstance(event, ZeroStackEvent):
            result.zerostack.append(event)
        elif isinstance(event, FrameReceived):
            self._frame(event, result)
        elif isinstance(event, RequestDone):
            self._request(event, result)
        elif isinstance(event, RouteRecord):
            self._route(event, result)
        elif isinstance(event, AddressSeen):
            self._address(self._key(event.ieee), event.nwk, event.t, result)
        elif isinstance(event, CapabilitiesReport):
            self._capabilities(event, result)
        elif isinstance(event, CoordinatorReset):
            self._reset(event, result)
        elif isinstance(event, DeviceJoin):
            self._join(event, result)
        elif isinstance(event, StatePublished):
            self._published(event, result)
        elif isinstance(event, MessageSent):
            self._message_sent(event, result)
        elif isinstance(event, AshErrors):
            self._ash(event)
        elif isinstance(event, NcpError):
            self._ncp(event, result)
        elif isinstance(event, StackStatus):
            self._stack(event, result)
        elif isinstance(event, NetworkStatus):
            self._network_status(event)
        else:
            self._transport(event)
        self.stats.events_accepted += 1

    def _address(self, key: DeviceKey, nwk: int, at: int, result: IngestResult) -> None:
        previous = self.identities.address_at(key, at)
        change = self.identities.observe_address(key, nwk, at)
        if change == "late":
            self.stats.events_late_address += 1
        elif change == "changed":
            result.events.append(
                DiagnosticEvent(
                    instance_id=self.instance_id,
                    type=EventType.ADDRESS_CHANGED,
                    at=at,
                    certainty=Certainty.OBSERVED,
                    summary="Device changed its network address.",
                    devices=(key.ieee,),
                    details={"from_nwk": previous, "to_nwk": nwk},
                )
            )

    def _device_for(self, ieee: str | None, nwk: int, at: int) -> DeviceKey | None:
        if ieee is not None:
            return self._key(ieee)
        key = self.identities.resolve(self.instance_id, nwk, at)
        if key is None:
            self.stats.events_unresolved_device += 1
        return key

    def _frame(self, frame: FrameReceived, result: IngestResult) -> None:
        key = self._device_for(frame.ieee, frame.nwk, frame.t)
        if key is None:
            return
        if frame.ieee is not None:
            self._address(key, frame.nwk, frame.t, result)
        add = result.observations.append
        if frame.lqi is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.LINK_QUALITY,
                    frame.t,
                    frame.lqi,
                    Unit.LQI,
                    Provenance.COORDINATOR,
                    "coordinator_frame_lqi",
                )
            )
        if frame.rssi is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.SIGNAL_STRENGTH,
                    frame.t,
                    frame.rssi,
                    Unit.DBM,
                    Provenance.COORDINATOR,
                    "coordinator_frame_rssi",
                )
            )
        if frame.src_ep is not None and frame.zcl_tsn is not None and not frame.broadcast:
            self._sequence(key, frame.src_ep, frame.zcl_tsn, frame.t, result)
        if frame.last_hop is None or frame.broadcast:
            return
        self._remember_frame(key, frame.last_hop, frame.radius, frame.t)
        if frame.last_hop == frame.nwk:
            add(
                self._obs(
                    key,
                    ObservationKind.LAST_HOP,
                    frame.t,
                    "self",
                    Unit.RAW,
                    Provenance.COORDINATOR,
                    "mac_source",
                )
            )
            add(
                self._obs(
                    key,
                    ObservationKind.HOP_COUNT,
                    frame.t,
                    1,
                    Unit.HOPS,
                    Provenance.DERIVED,
                    "mac_source_is_sender",
                )
            )
            return
        relay = self.identities.resolve(self.instance_id, frame.last_hop, frame.t)
        label = relay.ieee if relay else f"nwk:0x{frame.last_hop:04x}"
        hops = self.hops_of(frame.radius)
        add(
            self._obs(
                key,
                ObservationKind.LAST_HOP,
                frame.t,
                label,
                Unit.RAW,
                Provenance.COORDINATOR,
                "mac_source",
                Quality.GOOD if relay else Quality.LIMITED,
            )
        )
        if hops is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.HOP_COUNT,
                    frame.t,
                    hops,
                    Unit.HOPS,
                    Provenance.ESTIMATED,
                    "radius_assumed_initial",
                    Quality.LIMITED,
                )
            )

    def hops_of(self, radius: int | None) -> int | None:
        """Hops of a frame that came over a router, estimated from its radius."""
        if radius is None:
            return None
        hops = self._settings.assumed_initial_radius - radius + 1
        return hops if hops >= 2 else None

    def _way(
        self, key: DeviceKey, last_hop: int, radius: int | None, at: int
    ) -> tuple[str, int | None]:
        """Last hop label and hop count of a frame of ``key``."""
        relay = self.identities.resolve(self.instance_id, last_hop, at)
        if relay == key:
            return "self", 1
        return relay.ieee if relay else f"nwk:0x{last_hop:04x}", self.hops_of(radius)

    def _remember_frame(self, key: DeviceKey, last_hop: int, radius: int | None, at: int) -> None:
        way: tuple[str, int | None] | None = self._way(key, last_hop, radius, at)
        before = self._frames.get(key)
        if before is not None and way is not None and abs(at - before[0]) <= ANSWER_FRAME_MS:
            other = before[1]
            if other is None or other[0] != way[0]:
                way = None
        if key not in self._frames and len(self._frames) >= _KEY_CACHE_LIMIT:
            self._frames.clear()
        self._frames[key] = (at, way)

    def _way_of_answer(self, key: DeviceKey, req: RequestDone) -> tuple[str, int | None] | None:
        """The way an answer came back: named by the collector, else by the frame right
        before the answer (older collectors)."""
        if req.last_hop is not None:
            return self._way(key, req.last_hop, req.radius, req.t)
        at, way = self._frames.get(key, (0, None))
        return way if 0 <= req.t - at <= ANSWER_FRAME_MS else None

    def _request(self, req: RequestDone, result: IngestResult) -> None:
        key = self._key(req.ieee)
        self.identities.ensure(key)
        add = result.observations.append
        outcome = req.outcome.value
        last = req.confirms[-1] if req.confirms else None
        if (
            req.outcome is not RequestOutcome.OK
            and last is not None
            and last.failure is ConfirmFailure.SRSP_TIMEOUT
        ):
            # The coordinator never took the data request: not the device's failure.
            outcome = COORDINATOR_TIMEOUT
            self.stats.requests_coordinator_timeout += 1
        add(
            self._obs(
                key,
                ObservationKind.REQUEST_OUTCOME,
                req.t,
                outcome,
                Unit.RAW,
                Provenance.MEASURED,
                "collector_request",
            )
        )
        if req.outcome is RequestOutcome.OK and req.rtt_ms is not None:
            add(
                Observation(
                    key,
                    ObservationKind.ROUND_TRIP_TIME,
                    req.t,
                    req.rtt_ms,
                    Unit.MILLISECONDS,
                    Provenance.MEASURED,
                    "collector_request_timer",
                    way=self._way_of_answer(key, req),
                )
            )
        elif req.outcome is not RequestOutcome.OK:
            add(
                Observation(
                    key,
                    ObservationKind.ROUND_TRIP_TIME,
                    req.t,
                    None,
                    Unit.MILLISECONDS,
                    Provenance.MEASURED,
                    "collector_request_timer",
                    unavailable_reason=f"request ended with {outcome}",
                )
            )
        if req.queue_ms is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.QUEUE_TIME,
                    req.t,
                    req.queue_ms,
                    Unit.MILLISECONDS,
                    Provenance.MEASURED,
                    "collector_queue_timer",
                )
            )
        if req.retries is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.RETRIES,
                    req.t,
                    req.retries,
                    Unit.COUNT,
                    Provenance.MEASURED,
                    "adapter_retries",
                )
            )
        for confirm in req.confirms:
            self._confirm(key, req.t, confirm, result)

    def _confirm(
        self,
        key: DeviceKey,
        at: int,
        confirm: Confirm,
        result: IngestResult,
    ) -> None:
        add = result.observations.append
        method = "zstack_af_data_confirm"
        status, ms, failure = confirm.status, confirm.ms, confirm.failure
        if status is None:
            reason = f"no AF_DATA_CONFIRM ({failure.value if failure else 'unknown'})"
            pairs = [(ObservationKind.CONFIRM_TIME, Unit.MILLISECONDS)]
            if confirm.srsp_status is None:
                pairs.insert(0, (ObservationKind.SEND_STATUS, Unit.RAW))
            else:
                # The coordinator rejected the data request with a status (e.g. BUFFER_FULL).
                label = zstack_label(confirm.srsp_status)
                self._count_status(label)
                add(
                    self._obs(
                        key,
                        ObservationKind.SEND_STATUS,
                        at,
                        label,
                        Unit.RAW,
                        Provenance.COORDINATOR,
                        "zstack_af_data_request_srsp",
                    )
                )
            for kind, unit in pairs:
                add(
                    Observation(
                        key,
                        kind,
                        at,
                        None,
                        unit,
                        Provenance.COORDINATOR,
                        method,
                        unavailable_reason=reason,
                    )
                )
            return
        label = zstack_label(status)
        self._count_status(label)
        add(
            self._obs(
                key,
                ObservationKind.SEND_STATUS,
                at,
                label,
                Unit.RAW,
                Provenance.COORDINATOR,
                method,
            )
        )
        add(
            self._obs(
                key,
                ObservationKind.CONFIRM_TIME,
                at,
                ms,
                Unit.MILLISECONDS,
                Provenance.MEASURED,
                "collector_confirm_timer",
            )
        )
        if status == ZSTACK_NWK_NO_ROUTE:
            add(
                self._obs(
                    key,
                    ObservationKind.NO_ROUTE_CONFIRM_TIME,
                    at,
                    ms,
                    Unit.MILLISECONDS,
                    Provenance.MEASURED,
                    "collector_confirm_timer",
                )
            )

    def _count_status(self, label: str) -> None:
        counts = self.stats.send_status_counts
        if label in counts or len(counts) < MAX_STATUS_LABELS:
            counts[label] = counts.get(label, 0) + 1

    def _sequence(self, key: DeviceKey, ep: int, tsn: int, at: int, result: IngestResult) -> None:
        """Compare a frame's ZCL TSN with the previous one of its device and endpoint."""
        slot = (key, ep)
        previous = self._seq.get(slot)
        if previous is not None and at < previous[1]:
            self.stats.report_frames_out_of_order += 1
            return
        self._seq[slot] = (tsn, at)
        self._seq.move_to_end(slot)
        while len(self._seq) > SEQ_MAX_COUNTERS:
            self._seq.popitem(last=False)
        if previous is None or at - previous[1] > SEQ_SILENCE_MS:
            return  # the first frame, or the first after a long silence, only seeds
        delta = (tsn - previous[0]) & 0xFF
        if delta == 1:
            verdict = "ok"
        elif delta == 0:
            verdict = "repeat"
        elif delta <= SEQ_MAX_GAP:
            verdict = "gap"
        else:
            verdict = "other"
        method = "zcl_tsn"
        result.observations.append(
            self._obs(
                key,
                ObservationKind.REPORT_SEQUENCE,
                at,
                verdict,
                Unit.RAW,
                Provenance.DERIVED,
                method,
            )
        )
        if verdict == "gap":
            result.observations.append(
                self._obs(
                    key,
                    ObservationKind.REPORTS_MISSED,
                    at,
                    delta - 1,
                    Unit.COUNT,
                    Provenance.DERIVED,
                    method,
                )
            )

    def _reset(self, reset: CoordinatorReset, result: IngestResult) -> None:
        self.stats.coordinator_resets += 1
        name = reset_reason_name(reset.reason)
        result.events.append(
            DiagnosticEvent(
                instance_id=self.instance_id,
                type=EventType.COORDINATOR_RESET,
                at=reset.t,
                certainty=Certainty.OBSERVED,
                summary=f"The coordinator restarted (reason: {name}).",
                details={
                    "reason": reset.reason,
                    "reason_name": name,
                    "expected": reset.expected,
                    "transport_rev": reset.transport_rev,
                    "product_id": reset.product_id,
                    "major_rel": reset.major_rel,
                    "minor_rel": reset.minor_rel,
                    "hw_rev": reset.hw_rev,
                },
            )
        )

    def _join(self, join: DeviceJoin, result: IngestResult) -> None:
        key = self._key(join.ieee)
        self._address(key, join.nwk, join.t, result)
        if join.parent == 0:
            label, quality = "coordinator", Quality.GOOD
        else:
            parent = self.identities.resolve(self.instance_id, join.parent, join.t)
            label = parent.ieee if parent else f"nwk:0x{join.parent:04x}"
            quality = Quality.GOOD if parent else Quality.LIMITED
        method = "ember_trust_center_join" if join.source == "ember" else "zdo_tc_dev_ind"
        result.observations.append(
            self._obs(
                key,
                ObservationKind.JOIN_PARENT,
                join.t,
                label,
                Unit.RAW,
                Provenance.COORDINATOR,
                method,
                quality,
            )
        )

    def _published(self, event: StatePublished, result: IngestResult) -> None:
        key = self._key(event.ieee)
        self.identities.ensure(key)
        result.observations.append(
            self._obs(
                key,
                ObservationKind.Z2M_PROCESSING_TIME,
                event.t,
                event.proc_ms,
                Unit.MILLISECONDS,
                Provenance.MEASURED,
                "collector_publish_timer",
            )
        )

    def _message_sent(self, event: MessageSent, result: IngestResult) -> None:
        """EmberZNet messageSent: its own value range, never mixed with Z-Stack codes."""
        label = slstatus_label(event.status)
        self._count_status(label)
        key = self._device_for(event.ieee, event.nwk, event.t)
        if key is None:
            return
        add = result.observations.append
        add(
            self._obs(
                key,
                ObservationKind.SEND_STATUS,
                event.t,
                label,
                Unit.RAW,
                Provenance.COORDINATOR,
                "ember_message_sent",
            )
        )
        if event.ms is not None:
            add(
                self._obs(
                    key,
                    ObservationKind.CONFIRM_TIME,
                    event.t,
                    event.ms,
                    Unit.MILLISECONDS,
                    Provenance.MEASURED,
                    "collector_message_sent_timer",
                )
            )

    def _ash(self, event: AshErrors) -> None:
        """ASH errors are faults of the serial link, never of a device."""
        counts = self.stats.ash_error_counts
        for name, n in event.counts.items():
            if name in counts or len(counts) < MAX_ASH_NAMES:
                counts[name] = counts.get(name, 0) + n

    def _ncp(self, event: NcpError, result: IngestResult) -> None:
        self.stats.ncp_errors += 1
        layer = "ASH layer" if event.source.value == "ash" else "EZSP layer"
        result.events.append(
            DiagnosticEvent(
                instance_id=self.instance_id,
                type=EventType.TRANSPORT_FAILURE,
                at=event.t,
                certainty=Certainty.OBSERVED,
                summary=(
                    f"The serial link to the coordinator failed ({layer}, "
                    f"EZSP status 0x{event.status:02x})."
                ),
                details={"source": event.source.value, "status": event.status},
            )
        )

    def _stack(self, event: StackStatus, result: IngestResult) -> None:
        name = stack_status_name(event.status)
        result.events.append(
            DiagnosticEvent(
                instance_id=self.instance_id,
                type=EventType.STACK_STATUS,
                at=event.t,
                certainty=Certainty.OBSERVED,
                summary=f"The coordinator's stack reported {name} (SLStatus 0x{event.status:04x}).",
                details={"status": event.status, "status_name": name},
            )
        )

    def _network_status(self, event: NetworkStatus) -> None:
        counts = self.stats.network_status_counts
        label = f"zigbee_nwk:0x{event.code:02x}"
        counts[label] = counts.get(label, 0) + 1

    def _transport(self, event: TransportErrors) -> None:
        self.stats.transport_fcs_errors += event.fcs
        self.stats.transport_length_errors += event.length

    def _route(self, route: RouteRecord, result: IngestResult) -> None:
        key = self._device_for(None, route.nwk, route.t)
        if key is None:
            return
        labels = []
        complete = True
        for relay in route.relays:
            found = self.identities.resolve(self.instance_id, relay, route.t)
            complete = complete and found is not None
            labels.append(found.ieee if found else f"nwk:0x{relay:04x}")
        result.observations.append(
            self._obs(
                key,
                ObservationKind.ROUTE_RECORD,
                route.t,
                ",".join(labels) or "direct",
                Unit.RAW,
                Provenance.COORDINATOR,
                "route_record",
                Quality.GOOD if complete else Quality.LIMITED,
            )
        )

    def _capabilities(self, report: CapabilitiesReport, result: IngestResult) -> None:
        self.capability_reports += 1
        self.capability_run = self.collector_run
        for name, state in sorted(report.states.items()):
            capability = Capability(
                name, CapabilityState(state), report.t, report.reasons.get(name)
            )
            # The current state is shown at once; the gate decides what is an event.
            self.capabilities.update(capability)
            change = self.capability_gate.report(name, state, report.t, capability.reason)
            if change is not None:
                result.events.append(self._capability_event(change))

    def _capability_event(self, change: CapabilityChange) -> DiagnosticEvent:
        return DiagnosticEvent(
            instance_id=self.instance_id,
            type=EventType.CAPABILITY_CHANGED,
            at=change.at,
            certainty=Certainty.OBSERVED,
            summary=f"Capability {change.name} is now {change.state}.",
            details={"capability": change.name, "state": change.state, "reason": change.reason},
        )

    def _obs(
        self,
        key: DeviceKey,
        kind: ObservationKind,
        at: int,
        value: int | float | str,
        unit: Unit,
        provenance: Provenance,
        method: str,
        quality: Quality = Quality.GOOD,
    ) -> Observation:
        return Observation(key, kind, at, value, unit, provenance, method, quality)
