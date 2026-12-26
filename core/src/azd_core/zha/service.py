"""Takes over what the host reads from ZHA and keeps the state of the ZHA access.

Per snapshot: inventory, availability, signal values, neighbour and routing tables and
new route records. Everything goes the ways the Zigbee2MQTT data takes (storage,
diagnosis, routing state, network map); there is no second engine.

**Signal values** are stored only when the device was heard since the last snapshot
(``last_seen`` moved on): LQI and RSSI then belong to that last frame. Reading the same
value again is no received frame and no sign of life.

**Route records** come without a time. The first one seen after a start may be old and is
not stored; a later one is dated with the snapshot that found it.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from ..backend import Backend
from ..inventory import BridgeChange
from ..model import (
    Capability,
    CapabilityState,
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventType,
    Observation,
    ObservationKind,
    Provenance,
    Quality,
    Unit,
)
from .inventory import (
    PARTS,
    ZhaDevice,
    ZhaInventory,
    ZhaSnapshot,
    address,
    ieee_of,
    number,
    parse_devices,
    tables_of,
    text_of,
)

if TYPE_CHECKING:
    from ..runtime import Core

_LOGGER = logging.getLogger(__name__)

#: Radio libraries that report an RSSI, and those that do not (read from their sources).
RSSI_RADIOS = frozenset({"ezsp", "deconz", "ziggurat"})
NO_RSSI_RADIOS = frozenset({"znp", "xbee", "zigate"})
#: Radio libraries that hand over route records, and the one with the last hop per frame.
ROUTE_RECORD_RADIOS = frozenset({"znp", "ezsp", "ziggurat"})
LAST_HOP_RADIO = "znp"
#: What ZHA offers no way to observe without changing how it sends.
NEVER = (
    "round_trips",
    "retries",
    "send_status",
    "confirm_time",
    "sequence",
    "z2m_processing",
    "read_requests",
    "table_requests",
)
#: Most frames taken over per snapshot (a busy network has a few per second).
MAX_FRAMES = 5_000

NOT_OFFERED = "ZHA offers no way to observe this"
NEEDS_EXTENDED = "needs the extended ZHA diagnosis"
NOT_THIS_RADIO = "the radio library of this coordinator does not report it"


@dataclass(frozen=True, slots=True)
class ZhaFrame:
    """Network facts of one received frame (Z-Stack only); no payload."""

    at: int
    nwk: int
    last_hop: int
    radius: int | None = None


@dataclass(slots=True)
class ZhaState:
    """State of the ZHA access of one instance."""

    online: bool | None = None
    extended: bool = False
    version: str | None = None
    version_tested: bool | None = None
    radio: str | None = None
    missing: tuple[str, ...] = ()
    snapshot_at: int | None = None
    #: ``last_seen`` of the last stored signal value per device.
    seen: dict[str, int] = field(default_factory=dict)
    #: Relays known per device since the start.
    relays: dict[str, tuple[int, ...] | None] = field(default_factory=dict)
    dropped: int = 0


class ZhaService:
    """Intake and status of the ZHA instance of one core."""

    def __init__(self, core: Core) -> None:
        self.core = core
        self._states: dict[str, ZhaState] = {}

    def state(self, instance_id: str) -> ZhaState:
        """State of an instance (created on first use)."""
        return self._states.setdefault(instance_id, ZhaState())

    def forget(self, instance_id: str) -> None:
        """Instance stopped: nothing here is kept."""
        self._states.pop(instance_id, None)

    def status(self, instance_id: str) -> dict[str, Any] | None:
        """``zha`` of an instance in ``system/status``; ``None`` for other backends."""
        instance = self.core.config.instance(instance_id)
        if instance is None or instance.backend is not Backend.ZHA:
            return None
        st = self.state(instance_id)
        return {
            "online": st.online,
            "extended": st.extended,
            "version": st.version,
            "version_tested": st.version_tested,
            "radio": st.radio,
            "missing": list(st.missing),
            "snapshot_at": st.snapshot_at,
        }

    # -- intake -------------------------------------------------------------------------

    async def ingest(self, instance_id: str, snapshot: ZhaSnapshot) -> None:
        """Take one snapshot over. Never raises: a fault must not stop the host's timer."""
        try:
            await self._ingest(instance_id, snapshot)
        except Exception:
            _LOGGER.exception("ZHA data of instance %s could not be taken over", instance_id)

    async def _ingest(self, instance_id: str, snapshot: ZhaSnapshot) -> None:
        core = self.core
        if core.storage_ready_event is not None:
            await core.storage_ready_event.wait()  # stored identities first
        if core.config.instance(instance_id) is None:
            return
        inventory = core.inventory(instance_id)
        if not isinstance(inventory, ZhaInventory):
            return
        now = core.services.clock.now_ms()
        st = self.state(instance_id)
        st.online, st.extended = snapshot.online, snapshot.extended
        st.radio = snapshot.radio
        st.version, st.version_tested = snapshot.version, snapshot.version_tested
        st.missing = tuple(p for p in snapshot.missing if p in PARTS)
        st.snapshot_at = now
        self._capabilities(instance_id, st, now)

        changes = self._info(inventory, snapshot, now)
        if snapshot.online is not None:
            before = inventory.state
            state = "online" if snapshot.online else "offline"
            changes += inventory.set_backend_state(state, now) if state != before else []
            core.infrastructure.monitor.on_backend_state(instance_id, before, state, now)
            core.outages.on_backend_state(instance_id, state, now)
        devices: dict[str, ZhaDevice] = {}
        if snapshot.devices is not None and snapshot.online is not False:
            devices, st.dropped = parse_devices(snapshot.devices)
            changes += inventory.set_devices(
                {ieee: d.record for ieee, d in devices.items()},
                {ieee: d.tokens for ieee, d in devices.items()},
                now,
            )
            inventory.keep_only(devices)
            if not st.dropped and not {"gateway", "devices"} & set(st.missing):
                # The basic access reads the device registry of Home Assistant: a device
                # leaves it only when the user removes it.
                core.outages.take_inventory(
                    instance_id, inventory.devices, now, gone_is_removed=not snapshot.extended
                )
        observations: list[Observation] = []
        events: list[DiagnosticEvent] = []
        for ieee, device in devices.items():
            key = DeviceKey(instance_id, ieee)
            changes += self._availability(instance_id, inventory, ieee, device, now)
            nwk = device.record["nwk"]
            # The coordinator is no device to rate; its address is always 0.
            if nwk is not None and device.record["type"] != "Coordinator":
                events += self._address(key, nwk, now)
            changes += self._values(inventory, st, key, device, now, observations)
        self._last_message(inventory, devices, now)
        for ieee, device in devices.items():
            self._route_record(instance_id, st, ieee, device, now, observations)
        core._push_changes(instance_id, _unique(changes))
        if any(change.part == "info" for change in changes):
            core.firmware.on_info(instance_id, inventory.info, inventory.coordinator_release)
        await self._store(instance_id, observations, events)
        core.network_map.take_tables(
            instance_id,
            tables_of(devices, core.network_map.tables(instance_id), now),
            set(devices) if snapshot.extended and devices else None,
        )

    async def ingest_frames(self, instance_id: str, frames: Iterable[ZhaFrame]) -> None:
        """Last hops of received frames (Z-Stack). Never raises."""
        try:
            observations: list[Observation] = []
            for frame in list(frames)[-MAX_FRAMES:]:
                observations += self._frame(instance_id, frame)
            await self._store(instance_id, observations, [])
        except Exception:
            _LOGGER.exception("ZHA frames of instance %s could not be taken over", instance_id)

    async def on_membership(self, instance_id: str, ieee: str, *, joined: bool) -> None:
        """A device joined or left; two of them in a row are a failed pairing."""
        if self.core.config.instance(instance_id) is not None:
            self.core.diagnosis.on_membership(instance_id, ieee, joined=joined)

    def on_removed(self, instance_id: str, ieee: str) -> None:
        """The user removed a device from ZHA."""
        self.core.outages.on_removed(instance_id, ieee, self.core.services.clock.now_ms())

    # -- parts --------------------------------------------------------------------------

    def _info(self, inventory: ZhaInventory, snapshot: ZhaSnapshot, now: int) -> list[BridgeChange]:
        coordinator, network = snapshot.coordinator, snapshot.network
        previous = inventory.info or {}
        if not coordinator and not network and snapshot.version is None:
            return []
        old = previous.get("coordinator") or {}
        kind = text_of(coordinator.get("model"), 64)
        channel = number(network.get("channel"))
        info = {
            "version": snapshot.version,
            "coordinator": {
                # An offline ZHA tells nothing: what was known before stays.
                "type": kind or old.get("type"),
                "ieee": ieee_of(coordinator.get("ieee")) or old.get("ieee"),
                "revision": text_of(coordinator.get("version"), 64) or old.get("revision"),
            },
            "network": {
                "channel": channel if channel is not None and 11 <= channel <= 26 else None,
                "pan_id": address(network.get("pan_id")),
                "extended_pan_id": text_of(network.get("extended_pan_id"), 64),
            }
            if network
            else previous.get("network")
            or {"channel": None, "pan_id": None, "extended_pan_id": None},
            "log_level": None,
            "permit_join": None,
            "permit_join_end": None,
            "restart_required": None,
            "availability_enabled": True,
            "last_seen_enabled": True if snapshot.extended else None,
        }
        self.core.infrastructure.monitor.on_backend_info(
            inventory.instance_id, info, snapshot.radio, now
        )
        return inventory.set_info(info, None, now)

    def _availability(
        self,
        instance_id: str,
        inventory: ZhaInventory,
        ieee: str,
        device: ZhaDevice,
        now: int,
    ) -> list[BridgeChange]:
        if device.record["type"] == "Coordinator":
            return []
        state = None if device.available is None else "online" if device.available else "offline"
        before = inventory.availability(ieee)
        since = device.available_since
        changes = inventory.set_availability(ieee, state, since, now)
        self.core.infrastructure.monitor.on_backend_availability(
            instance_id, ieee, state, now, first=before is None
        )
        self.core.outages.observe(instance_id, ieee, inventory.availability(ieee))
        return changes

    @staticmethod
    def _last_message(inventory: ZhaInventory, devices: Mapping[str, ZhaDevice], now: int) -> None:
        """Latest sign of life of any device, like the last message of Zigbee2MQTT."""
        last = max(
            (
                (d.last_seen, ieee)
                for ieee, d in devices.items()
                if d.last_seen is not None
                and d.last_seen <= now
                and d.record["type"] != "Coordinator"
            ),
            default=None,
        )
        if last is not None:
            at, ieee = last
            name = devices[ieee].record["name"]
            inventory.last_device_message = {"at": at, "ieee": ieee, "name": name}

    def _address(self, key: DeviceKey, nwk: int, now: int) -> list[DiagnosticEvent]:
        previous = self.core.identities.address_at(key, now)
        if self.core.identities.observe_address(key, nwk, now) != "changed":
            return []
        return [
            DiagnosticEvent(
                instance_id=key.instance_id,
                type=EventType.ADDRESS_CHANGED,
                at=now,
                certainty=Certainty.OBSERVED,
                summary="Device changed its network address.",
                devices=(key.ieee,),
                details={"from_nwk": previous, "to_nwk": nwk},
            )
        ]

    def _values(
        self,
        inventory: ZhaInventory,
        st: ZhaState,
        key: DeviceKey,
        device: ZhaDevice,
        now: int,
        out: list[Observation],
    ) -> list[BridgeChange]:
        """Signal values and last sign of life of one device."""
        if device.record["type"] == "Coordinator":
            return []
        values: dict[str, Any] = {}
        seen = device.last_seen
        if seen is not None and seen <= now:
            values["last_seen"] = seen
        else:
            seen = None
        if device.lqi is not None:
            values["linkquality"] = device.lqi
        if device.rssi is not None:
            values["rssi"] = device.rssi
        if seen is not None and seen > st.seen.get(key.ieee, 0):
            # The first value after a start may be older than the start: it is stored with
            # its own time, and the storage already has it if AZD ran at that time.
            first = key.ieee not in st.seen
            st.seen[key.ieee] = seen
            if not first or now - seen <= FIRST_VALUE_MAX_AGE_MS:
                out += _signal(key, seen, device)
        return inventory.update_values(key.ieee, values, now)

    def _route_record(
        self,
        instance_id: str,
        st: ZhaState,
        ieee: str,
        device: ZhaDevice,
        now: int,
        out: list[Observation],
    ) -> None:
        relays = device.relays
        known = ieee in st.relays
        before = st.relays.get(ieee)
        st.relays[ieee] = relays
        if relays is None or not known:
            return  # nothing, or an age nobody knows
        if relays == before and device.relays_fresh is not True:
            return
        labels, complete = [], True
        for relay in relays:
            found = self.core.identities.resolve(instance_id, relay, now)
            complete = complete and found is not None
            labels.append(found.ieee if found else f"nwk:0x{relay:04x}")
        out.append(
            Observation(
                DeviceKey(instance_id, ieee),
                ObservationKind.ROUTE_RECORD,
                now,
                ",".join(labels) or "direct",
                Unit.RAW,
                Provenance.COORDINATOR,
                "zha_route_record",
                Quality.GOOD if complete else Quality.LIMITED,
            )
        )

    def _frame(self, instance_id: str, frame: ZhaFrame) -> list[Observation]:
        """Last hop of one frame, with the meaning of the collector's ``frame_rx``."""
        identities = self.core.identities
        key = identities.resolve(instance_id, frame.nwk, frame.at)
        if key is None:
            return []
        direct = frame.last_hop == frame.nwk
        relay = None if direct else identities.resolve(instance_id, frame.last_hop, frame.at)
        label = "self" if direct else relay.ieee if relay else f"nwk:0x{frame.last_hop:04x}"
        out = [
            Observation(
                key,
                ObservationKind.LAST_HOP,
                frame.at,
                label,
                Unit.RAW,
                Provenance.COORDINATOR,
                "mac_source",
                Quality.GOOD if direct or relay else Quality.LIMITED,
            )
        ]
        if direct:
            out.append(
                Observation(
                    key,
                    ObservationKind.HOP_COUNT,
                    frame.at,
                    1,
                    Unit.HOPS,
                    Provenance.DERIVED,
                    "mac_source_is_sender",
                )
            )
        elif (hops := self.core.estimated_hops(instance_id, frame.radius)) is not None:
            out.append(
                Observation(
                    key,
                    ObservationKind.HOP_COUNT,
                    frame.at,
                    hops,
                    Unit.HOPS,
                    Provenance.ESTIMATED,
                    "radius_assumed_initial",
                    Quality.LIMITED,
                )
            )
        return out

    async def _store(
        self,
        instance_id: str,
        observations: list[Observation],
        events: list[DiagnosticEvent],
    ) -> None:
        core = self.core
        changed = core.identities.take_changed()
        if changed:
            await core.services.storage.save_devices(
                [core.identities.snapshot(key) for key in changed]
            )
        if observations:
            core.infrastructure.monitor.on_backend_frames(instance_id, observations)
            core.diagnosis.on_observations(observations)
            core.routing.on_observations(observations)
            await core.services.storage.append_observations(observations)
        for event in events:
            await core._publish_event(event)

    def _capabilities(self, instance_id: str, st: ZhaState, now: int) -> None:
        """What this network can deliver, with the reason where it cannot."""
        states = capability_states(st)
        for name, (state, reason) in states.items():
            self.core.declare_capability(instance_id, Capability(name, state, now, reason))


#: A signal value found at the start is stored if it is at most this old.
FIRST_VALUE_MAX_AGE_MS = 10 * 60_000


def _signal(key: DeviceKey, at: int, device: ZhaDevice) -> list[Observation]:
    out = []
    if device.lqi is not None:
        out.append(
            Observation(
                key,
                ObservationKind.LINK_QUALITY,
                at,
                device.lqi,
                Unit.LQI,
                Provenance.COORDINATOR,
                "zha_last_frame_lqi",
            )
        )
    if device.rssi is not None:
        out.append(
            Observation(
                key,
                ObservationKind.SIGNAL_STRENGTH,
                at,
                device.rssi,
                Unit.DBM,
                Provenance.COORDINATOR,
                "zha_last_frame_rssi",
            )
        )
    return out


def _unique(changes: list[BridgeChange]) -> list[BridgeChange]:
    return list(dict.fromkeys(changes))


def capability_states(st: ZhaState) -> dict[str, tuple[CapabilityState, str | None]]:
    """Capabilities (names of the collector contract) of a ZHA network."""
    yes, no, open_ = (
        CapabilityState.AVAILABLE,
        CapabilityState.UNSUPPORTED,
        CapabilityState.UNKNOWN,
    )
    out: dict[str, tuple[CapabilityState, str | None]] = {name: (no, NOT_OFFERED) for name in NEVER}
    if not st.extended:
        for name in ("frames", "rssi", "route_records", "hops"):
            out[name] = (no, NEEDS_EXTENDED)
        return out
    failed: Mapping[str, str] = {
        "frames": "last_seen",
        "route_records": "route_records",
        "hops": "last_hop",
    }
    out["frames"] = (
        CapabilityState.LIMITED,
        "ZHA keeps the last frame per device; AZD reads it once a minute",
    )
    for name, radios, others in (
        ("rssi", RSSI_RADIOS, NO_RSSI_RADIOS),
        ("route_records", ROUTE_RECORD_RADIOS, frozenset({"deconz", "xbee", "zigate"})),
        ("hops", frozenset({LAST_HOP_RADIO}), frozenset({*RSSI_RADIOS, "xbee", "zigate"})),
    ):
        if st.radio in radios:
            out[name] = (yes, None)
        elif st.radio in others:
            out[name] = (no, NOT_THIS_RADIO)
        else:
            out[name] = (open_, None)
    for name, part in failed.items():
        if part in st.missing and out[name][0] is not no:
            out[name] = (no, "not readable in this version of ZHA")
    return out
