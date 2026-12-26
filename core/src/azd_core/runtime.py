"""The core runtime: wires configuration, ports, ingestion and the API together."""

from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
import platform
import sqlite3
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from enum import StrEnum
from typing import Any

from . import instance_data as leftovers
from ._version import __version__
from .active_tests import register_active_test_commands
from .active_tests.probe import RESPONSE_TOPIC
from .adapters.memory import MemoryStorage
from .api import (
    API_VERSION,
    Api,
    ApiEvent,
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from .backend import FEATURES, Backend, Feature
from .bridge import BridgeMirror, removed_device
from .collector_install import register_collector_commands
from .config import (
    CONFIG_SCHEMA_VERSION,
    STORAGE_LIMITS,
    STORAGE_PROFILES,
    ConfigError,
    CoreConfig,
    InstanceConfig,
    parse_config,
    storage_profile,
)
from .device_history import register_device_history_command
from .device_status import register_device_status_commands
from .diagnosis.commands import register_diagnosis_commands
from .energy_scan.scanner import register_energy_scan_commands
from .export.commands import register_export_commands
from .firmware.service import register_firmware_commands
from .infrastructure.commands import register_infrastructure_commands
from .infrastructure.monitor import monotonic_ms
from .ingest.contract import BATCH_VERSION, EVENTS_TOPIC
from .ingest.normalizer import Normalizer
from .instance_data import InstanceData
from .inventory import BridgeChange, DeviceExtras, NetworkInventory
from .management import register_management_commands
from .metrics.commands import register_metrics_commands
from .model import (
    SCHEMA_VERSION,
    Capability,
    CapabilitySet,
    CapabilityState,
    Certainty,
    DeviceKey,
    DiagnosticEvent,
    EventQuery,
    EventType,
    IdentityRegistry,
    ModelError,
    Observation,
    ObservationKind,
    Resolution,
    StatsQuery,
    parse_event_cursor,
)
from .networkmap import register_network_map_commands
from .operations import register_operations_commands
from .outages import AvailabilityLog
from .params import (
    instance_param,
    int_param,
    optional_ieee,
    optional_instance,
    optional_text,
    period_range,
    text_param,
    time_param,
)
from .ports import (
    Authorizer,
    Clock,
    ConfigStore,
    Connector,
    EventBus,
    InboundMessage,
    MqttTransport,
    SafetyError,
    Storage,
    TaskRunner,
    TransportKind,
)
from .profiles.commands import register_profile_commands
from .routing.service import register_routing_commands
from .storage import StorageError, StorageTooNewError
from .z2m_log import register_log_commands
from .zerostack.service import register_zerostack_commands
from .zha import ZhaInventory, ZhaService


class RuntimeMode(StrEnum):
    """Production talks to real networks; replay and test never may."""

    PRODUCTION = "production"
    REPLAY = "replay"
    TEST = "test"


_ALLOWED_TRANSPORTS = {
    RuntimeMode.PRODUCTION: {TransportKind.PRODUCTION},
    RuntimeMode.REPLAY: {TransportKind.REPLAY},
    RuntimeMode.TEST: {TransportKind.TEST, TransportKind.REPLAY},
}


@dataclass(frozen=True, slots=True)
class CoreServices:
    """Port implementations supplied by the hosting runtime."""

    clock: Clock
    storage: Storage
    config_store: ConfigStore
    events: EventBus
    authorizer: Authorizer
    tasks: TaskRunner
    #: Opens production transports; ``None`` in replay and tests without a network.
    connector: Connector | None = None


_LOGGER = logging.getLogger(__name__)

#: Handler of pushed API events of the bridge mirror (``bridge_changed``, ``device_changed``).
type UpdateHandler = Callable[[ApiEvent], None]
#: ``(instance_id, ieee) -> area name`` supplied by the host (Home Assistant registry).
type AreaResolver = Callable[[str, str], str | None]
#: Collector values kept per device for the device view (latest only, in memory).
_COLLECTOR_KINDS = (
    ObservationKind.LINK_QUALITY,
    ObservationKind.SIGNAL_STRENGTH,
    ObservationKind.ROUND_TRIP_TIME,
)
#: Upper bound of devices with remembered collector values (all instances).
MAX_COLLECTOR_DEVICES = 20_000


def _new_inventory(instance: InstanceConfig) -> NetworkInventory:
    match instance.backend:
        case Backend.ZIGBEE2MQTT:
            return BridgeMirror(instance.id, instance.base_topic)
        case Backend.ZHA:
            return ZhaInventory(instance.id)


class Core:
    """One core serving any number of Zigbee networks."""

    def __init__(self, mode: RuntimeMode, config: CoreConfig, services: CoreServices) -> None:
        self.mode = mode
        self.services = services
        self.identities = IdentityRegistry()
        self.api = Api(services.authorizer)
        self._config = config
        self._transports: dict[str, MqttTransport] = {}
        self._normalizers: dict[str, Normalizer] = {}
        self._capabilities: dict[str, CapabilitySet] = {}
        self._capability_checks = 0
        #: Read-only inventory per instance (Zigbee2MQTT: the bridge mirror).
        self._inventories: dict[str, NetworkInventory] = {}
        self._update_handlers: list[UpdateHandler] = []
        self._area_resolver: AreaResolver | None = None
        #: Last collector observation and latest collector values per device.
        self._collector_at: dict[DeviceKey, int] = {}
        self._collector_values: dict[DeviceKey, dict[str, dict[str, Any]]] = {}
        self._started = False
        self._config_lock = asyncio.Lock()
        self._opened: set[str] = set()
        #: Set once stored device identities are restored (or the storage failed).
        self._storage_ready: asyncio.Event | None = None
        self._stopping = False
        #: Why the configured storage could not be opened (live data only then); may
        #: contain paths, for logs and administrators.
        self.storage_failure: str | None = None
        #: The same without folder names, for ``system/status``.
        self._storage_failure_public: str | None = None
        #: Whether that failure was a database written by a newer AZD.
        self.storage_too_new = False
        for instance in config.instances:
            self._add_normalizer(instance.id)
        services.storage.configure(config.storage)
        self._register_commands()
        #: Full recording; its state is loaded in :meth:`start`.
        self.recording = register_export_commands(self)
        #: Tasks, radio coordinator and journal of the active operations.
        self.operations = register_operations_commands(self)
        #: "Vom Gerät abrufen", Zigbee2MQTT actions and the bridge request layer.
        self.management = register_management_commands(self)
        #: Device, network, wake-up and end-to-end tests, background checks.
        self.active_tests = register_active_test_commands(self)
        #: Zigbee2MQTT log.
        self.z2m_log = register_log_commands(self)
        #: Collector installation from the interface.
        self.collector_install = register_collector_commands(self)
        # Key metrics of a period.
        register_metrics_commands(self)
        # Diagnostic profiles and thresholds.
        self.profiles = register_profile_commands(self)
        #: Device ratings and rating change events.
        self.diagnosis = register_diagnosis_commands(self)
        #: Energy scan, management access and restart after interruptions.
        self.energy_scan = register_energy_scan_commands(self)
        #: Router usage, path and parent per device.
        self.routing = register_routing_commands(self)
        #: Online/offline changes of the devices and past outages.
        self.outages = AvailabilityLog(self)
        register_device_status_commands(self)
        # What happened to one device (events, routing, tests), read only.
        register_device_history_command(self)
        #: Network map: tables, stable layout, map scan.
        self.network_map = register_network_map_commands(self)
        #: Coordinator, infrastructure and self-diagnosis.
        self.infrastructure = register_infrastructure_commands(self)
        #: ZeroStack check and opt-in coordinator telemetry.
        self.zerostack = register_zerostack_commands(self)
        #: Coordinator firmware changes and the before/after comparison.
        self.firmware = register_firmware_commands(self)
        #: Intake of the ZHA data the host reads.
        self.zha = ZhaService(self)

    @property
    def config(self) -> CoreConfig:
        """Current configuration."""
        return self._config

    def _add_normalizer(self, instance_id: str) -> None:
        instance = self._config.instance(instance_id)
        if instance is not None:
            self._inventories[instance_id] = _new_inventory(instance)
        caps = self._capabilities.setdefault(instance_id, CapabilitySet())
        self._normalizers[instance_id] = Normalizer(
            instance_id, self.identities, caps, self.services.clock, self._config.normalizer
        )

    def attach_transport(self, instance_id: str, transport: MqttTransport) -> None:
        """Assign the MQTT transport of an instance; enforces the test/production split."""
        if self._config.instance(instance_id) is None:
            raise ValueError(f"unknown instance {instance_id}")
        if transport.kind not in _ALLOWED_TRANSPORTS[self.mode]:
            raise SafetyError(
                f"a {self.mode.value} runtime must not use a {transport.kind.value} transport"
            )
        self._transports[instance_id] = transport

    async def start(self, *, wait_for_storage: bool = True) -> None:
        """Open the storage, restore device identities and subscribe every instance.

        ``wait_for_storage=True``: the storage is opened first; a ``StorageError``
        (for example a file written by a newer AZD) is raised and nothing is connected.

        ``wait_for_storage=False`` (Home Assistant): the storage
        opens in the background, because an integrity check on slow media can take
        long. Instances connect at once; their messages wait in the transport queues
        (with their limits) until the stored identities are restored, so address
        timelines are never built twice. Queries meanwhile answer ``unavailable``.
        If opening fails, the core keeps running with live data and an in-memory
        history only (:attr:`storage_failure`).
        """
        if self._started:
            return  # already running (e.g. one application served twice in tests)
        self._stopping = False
        self._storage_ready = asyncio.Event()
        # Protect a running or kept full recording before the storage cleans up.
        await self.recording.load()
        # Tasks interrupted by a crash or restart end as cancelled; nothing reruns.
        await self.operations.load()
        # Scans and interrupted interventions; restarts what a crashed scan stopped.
        await self.energy_scan.load()
        # Last known routes and parent history.
        await self.routing.load()
        # Newest neighbour/routing tables and the kept map layout.
        await self.network_map.load()
        # Heartbeat, open infrastructure incidents, storage medium.
        await self.infrastructure.monitor.load()
        # Online/offline changes; blind since the last heartbeat before this start.
        await self.outages.load(self.infrastructure.monitor.alive_at)
        # Stored ZeroStack wish and last check result.
        await self.zerostack.load()
        # Last known coordinator firmware.
        await self.firmware.load()
        # Results and last checks of the background checks.
        await self.active_tests.background.load()
        # Reported and waiting levels of the diagnosis hysteresis.
        await self.diagnosis.load()
        if wait_for_storage:
            await self._open_storage(fallback=False)
            self.services.tasks.start("storage", self._run_storage(opened=True))
        else:
            self.services.tasks.start("storage", self._run_storage(opened=False))
        for instance in self._config.instances:
            await self._check_base_topic(instance)
            await self._connect(instance)
        self.services.tasks.start("recording", self.recording.run())
        if self.mode is not RuntimeMode.REPLAY:
            # In replay the ingest path drives the ratings on the replay clock.
            self.services.tasks.start("diagnosis", self.diagnosis.run())
            self.services.tasks.start("infrastructure", self.infrastructure.monitor.run())
            # Background checks of routers; they do nothing until switched on.
            self.services.tasks.start("background_checks", self.active_tests.background.run())
        self._started = True

    async def storage_ready(self) -> None:
        """Wait until the storage is open (or has failed and been replaced)."""
        if self._storage_ready is None:
            raise RuntimeError("the core is not started")
        await self._storage_ready.wait()

    @property
    def storage_is_ready(self) -> bool:
        """Whether stored identities are restored and queries reach the storage."""
        return self._storage_ready is not None and self._storage_ready.is_set()

    async def _open_storage(self, *, fallback: bool) -> None:
        storage = self.services.storage
        try:
            snapshots = await storage.open()
        except Exception as err:
            if not fallback:
                raise
            if self._stopping:
                _LOGGER.debug("storage open ended by the stop: %s", err)
                return
            if not isinstance(err, StorageError):
                _LOGGER.exception("opening the storage failed unexpectedly")
            self._use_fallback_storage(storage, err)
            snapshots = []
        for snapshot in snapshots:
            self.identities.restore(snapshot)
        # Capability states published before, read while nothing is buffered yet (the
        # query writes the buffer first); instances added later load them on first ingest.
        for instance_id, normalizer in list(self._normalizers.items()):
            if not normalizer.capability_gate.baseline_loaded:
                baseline = await self._stored_capabilities(instance_id)
                normalizer.capability_gate.set_baseline(baseline)
        assert self._storage_ready is not None
        self._storage_ready.set()

    def _use_fallback_storage(self, failed: Storage, err: Exception) -> None:
        """Keep running with live data and an in-memory history after a failed open."""
        self.storage_failure = str(err)
        redact = getattr(failed, "redact", None)
        self._storage_failure_public = redact(str(err)) if redact else str(err)
        self.storage_too_new = isinstance(err, StorageTooNewError)
        _LOGGER.error(
            "HISTORY DATABASE UNAVAILABLE: running with live data only, history is kept "
            "in memory until restart: %s",
            err,
        )
        fallback = MemoryStorage()
        fallback.configure(self._config.storage)
        take = getattr(failed, "take_buffered", None)
        if take is not None:
            observations, events = take()
            fallback.observations.extend(observations)
            fallback.events.extend(events)
        take_zerostack = getattr(failed, "take_buffered_zerostack", None)
        if take_zerostack is not None:
            fallback.append_zerostack(take_zerostack())
        self.services = replace(self.services, storage=fallback)

    async def _run_storage(self, *, opened: bool) -> None:
        try:
            if not opened:
                await self._open_storage(fallback=True)
        finally:
            # Never leave ingestion waiting, also not when stopped while opening.
            if self._storage_ready is not None:
                self._storage_ready.set()
        if self._stopping:
            return  # stopped while opening: nothing to run
        await self.services.storage.run(self.services.events.publish)

    async def stop(self, timeout_s: float = 10.0) -> None:
        """Stop background tasks, release transports and write and close the storage."""
        self._stopping = True
        await self.operations.stop()
        await self.energy_scan.close()
        await self.management.close()
        await self.services.tasks.shutdown(timeout_s)
        if self.services.connector is not None:
            await self.services.connector.close_all()
            for instance_id in self._opened:
                self._transports.pop(instance_id, None)
            self._opened.clear()
        await self.diagnosis.close()
        await self.routing.close()
        await self.network_map.close()
        await self.infrastructure.monitor.close()
        await self.outages.close()
        await self.zerostack.close()
        await self.firmware.close()
        await self.active_tests.background.close()
        await self.services.storage.close()
        self._started = False

    async def _connect(self, instance: InstanceConfig) -> None:
        # Saved infrastructure state and the gap of a stop of AZD (also when HA adds the
        # instance only after the start).
        try:
            await self.infrastructure.monitor.attach(instance.id)
        except Exception:
            _LOGGER.exception("restoring the infrastructure state of %s failed", instance.id)
        # Blind until the backend says it is online.
        self.outages.pause(instance.id, self.services.clock.now_ms())
        if instance.backend is not Backend.ZIGBEE2MQTT:
            return  # No MQTT: the host reads the data (azd_core.zha).
        connector = self.services.connector
        if instance.id not in self._transports and connector is not None:
            self.attach_transport(instance.id, await connector.open(instance))
            self._opened.add(instance.id)
        transport = self._transports.get(instance.id)
        if transport is not None:
            topic = f"{instance.base_topic}/{EVENTS_TOPIC}"
            await transport.subscribe(topic, self._handler_for(instance.id))
            # Zigbee2MQTT inventory, availability and device states: read only.
            # A changed base topic starts an empty mirror.
            mirror = self._inventories.get(instance.id)
            if not isinstance(mirror, BridgeMirror) or mirror.base_topic != instance.base_topic:
                self._inventories[instance.id] = _new_inventory(instance)
            await transport.subscribe(f"{instance.base_topic}/#", self._bridge_handler(instance.id))

    async def _disconnect(self, instance_id: str) -> None:
        self.outages.pause(instance_id, self.services.clock.now_ms())
        self.operations.forget(instance_id)
        self.management.forget(instance_id)
        self.active_tests.forget(instance_id)
        self.z2m_log.forget(instance_id)
        self.collector_install.forget(instance_id)
        self.zerostack.forget(instance_id)
        self.zha.forget(instance_id)
        self._transports.pop(instance_id, None)
        if instance_id in self._opened and self.services.connector is not None:
            await self.services.connector.close(instance_id)
        self._opened.discard(instance_id)

    def _handler_for(self, instance_id: str) -> Any:
        async def handle(message: InboundMessage) -> None:
            await self.ingest(instance_id, message)
            if self.mode is RuntimeMode.REPLAY:
                await self.infrastructure.monitor.evaluate_if_due(instance_id)
                await self.diagnosis.evaluate_if_due(instance_id)

        return handle

    def _bridge_handler(self, instance_id: str) -> Any:
        async def handle(message: InboundMessage) -> None:
            self.ingest_bridge(instance_id, message)
            if self.mode is RuntimeMode.REPLAY:
                await self.infrastructure.monitor.evaluate_if_due(instance_id)
                await self.diagnosis.evaluate_if_due(instance_id)

        return handle

    def ingest_bridge(self, instance_id: str, message: InboundMessage) -> None:
        """Feed one Zigbee2MQTT message to the mirror and push what changed."""
        mirror = self._inventories.get(instance_id)
        if not isinstance(mirror, BridgeMirror):
            return
        # bridge/info, bridge/state and markers of other AZD installations.
        self.energy_scan.on_message(instance_id, mirror.base_topic, message)
        if message.topic.startswith(f"{mirror.base_topic}/bridge/azd/"):
            if message.topic == f"{mirror.base_topic}/{RESPONSE_TOPIC}":
                # Answers of the collector's query channel: reads of the active tests,
                # table pages of the map scan; each takes only its own open ids.
                for owner in (self.active_tests, self.network_map):
                    try:
                        owner.on_response(instance_id, message)
                    except Exception:
                        # Never log the payload; a broken answer must not stop the handler.
                        _LOGGER.exception("query channel answer of instance %s failed", instance_id)
            return
        try:
            changes = mirror.handle(
                message.topic, message.payload, message.retained, self.services.clock.now_ms()
            )
            self._push_changes(instance_id, changes)
            self._watch_availability(instance_id, mirror, message, changes)
            if any(change.part == "info" for change in changes):
                # Coordinator firmware of bridge/info against the last known one.
                self.firmware.on_info(instance_id, mirror.info, mirror.coordinator_release)
            # Answers to AZD's own requests and to "Vom Gerät abrufen".
            self.management.on_message(instance_id, mirror, message)
            # Answers and wake-ups of the active tests.
            self.active_tests.on_message(instance_id, mirror, message)
            # Lines of the Zigbee2MQTT log.
            self.z2m_log.on_message(instance_id, mirror, message)
            # bridge/info and bridge/extensions for the collector installation.
            self.collector_install.on_message(instance_id, mirror.base_topic, message)
            # bridge/state, bridge/health and bridge/event for the diagnosis.
            self.diagnosis.on_bridge_message(instance_id, mirror.base_topic, message)
            # bridge/info, bridge/health, availability, message rate.
            self.infrastructure.monitor.on_bridge_message(instance_id, mirror.base_topic, message)
        except Exception:
            # Never log the payload: it may carry sensor values.
            _LOGGER.exception("bridge message of instance %s failed", instance_id)

    def _watch_availability(
        self,
        instance_id: str,
        mirror: BridgeMirror,
        message: InboundMessage,
        changes: list[BridgeChange],
    ) -> None:
        """Hand availability, inventory and backend state of Zigbee2MQTT to the log."""
        topic, now = message.topic, self.services.clock.now_ms()
        if topic == f"{mirror.base_topic}/bridge/state":
            self.outages.on_backend_state(instance_id, mirror.state, mirror.state_at or now)
        elif topic == f"{mirror.base_topic}/bridge/response/device/remove":
            removed = removed_device(message.payload) if not message.retained else None
            if removed is not None:
                self.outages.on_removed(instance_id, removed, now)
        if any(change.part == "devices" for change in changes):
            self.outages.take_inventory(instance_id, mirror.devices, now)
            # Availability may arrive before the inventory names the device.
            for ieee in mirror.devices:
                self.outages.observe(instance_id, ieee, mirror.availability(ieee))
        elif topic.endswith("/availability"):
            for change in changes:
                if change.ieee is not None:
                    self.outages.observe(instance_id, change.ieee, mirror.availability(change.ieee))

    def _push_changes(self, instance_id: str, changes: list[BridgeChange]) -> None:
        if not self._update_handlers:
            return
        for change in changes:
            if change.part is not None:
                event = ApiEvent(
                    "bridge_changed", {"instance_id": instance_id, "part": change.part}
                )
            elif change.ieee is not None:
                device = self._device_entry(instance_id, change.ieee)
                data = {"instance_id": instance_id, "ieee": change.ieee, "device": device}
                event = ApiEvent("device_changed", data)
            else:
                continue
            for handler in list(self._update_handlers):
                try:
                    handler(event)
                except Exception:
                    _LOGGER.exception("update subscriber failed")

    def push_update_infra(self, instance_id: str) -> None:
        """Tell the views that the infrastructure state of an instance changed."""
        now = self.services.clock.now_ms()
        self.push_update(
            ApiEvent("infrastructure_updated", {"instance_id": instance_id, "at": now})
        )

    def push_update(self, event: ApiEvent) -> None:
        """Hand an API event to every update subscriber; a failing one is logged."""
        for handler in list(self._update_handlers):
            try:
                handler(event)
            except Exception:
                _LOGGER.exception("update subscriber failed")

    def _backend_status(self, instance: InstanceConfig) -> dict[str, Any]:
        """Further status of a backend other than Zigbee2MQTT, under its own name."""
        status = self.zha.status(instance.id)
        return {} if status is None else {"zha": status}

    @property
    def storage_ready_event(self) -> asyncio.Event | None:
        """Set once stored identities are restored; ``None`` before the start."""
        return self._storage_ready

    def declare_capability(self, instance_id: str, capability: Capability) -> None:
        """What a backend can deliver at all: shown, but no event (nothing changed)."""
        caps = self._capabilities.get(instance_id)
        if caps is None:
            return
        found = next((c for c in caps.all() if c.name == capability.name), None)
        if found is None or (found.state, found.reason) != (capability.state, capability.reason):
            caps.update(capability)

    def estimated_hops(self, instance_id: str, radius: int | None) -> int | None:
        """Hops of a relayed frame from its remaining radius (assumed initial radius)."""
        normalizer = self._normalizers.get(instance_id)
        return None if normalizer is None else normalizer.hops_of(radius)

    def normalizer(self, instance_id: str) -> Normalizer | None:
        """Collector stream state of an instance (``None`` for an unknown instance)."""
        return self._normalizers.get(instance_id)

    def transport_for(self, instance_id: str) -> MqttTransport | None:
        """MQTT transport of an instance (``None`` without connection)."""
        return self._transports.get(instance_id)

    def subscribe_updates(self, handler: UpdateHandler) -> Callable[[], None]:
        """Receive ``bridge_changed`` and ``device_changed`` events; returns unsubscribe."""
        self._update_handlers.append(handler)

        def unsubscribe() -> None:
            if handler in self._update_handlers:
                self._update_handlers.remove(handler)

        return unsubscribe

    def set_area_resolver(self, resolver: AreaResolver | None) -> None:
        """Area of a device from the host (Home Assistant registry); ``None`` removes it."""
        self._area_resolver = resolver

    def _remember_collector(self, observations: Any) -> None:
        for observation in observations:
            key = observation.device
            if key not in self._collector_at and len(self._collector_at) >= MAX_COLLECTOR_DEVICES:
                continue
            if observation.at > self._collector_at.get(key, -1):
                self._collector_at[key] = observation.at
            if observation.kind in _COLLECTOR_KINDS and observation.value is not None:
                values = self._collector_values.setdefault(key, {})
                previous = values.get(observation.kind.value)
                if previous is None or observation.at >= previous["at"]:
                    values[observation.kind.value] = {
                        "value": observation.value,
                        "unit": observation.unit.value,
                        "at": observation.at,
                        "source": "collector",
                    }

    def _extras(self, instance_id: str, ieee: str) -> DeviceExtras:
        key = DeviceKey(instance_id, ieee)
        try:
            history = self.identities.history(key)
        except ModelError:
            history = ()  # known from the inventory only
        area = None
        if self._area_resolver is not None:
            try:
                area = self._area_resolver(instance_id, ieee)
            except Exception:
                _LOGGER.exception("area lookup failed")
        return DeviceExtras(
            nwk=history[-1].nwk if history and history[-1].valid_to is None else None,
            address_changes=max(0, len(history) - 1),
            addresses=tuple(
                {"nwk": a.nwk, "from": a.valid_from, "to": a.valid_to} for a in history
            ),
            collector_at=self._collector_at.get(key),
            collector_values=self._collector_values.get(key, {}),
            registry_name=self.identities.name(key),
            area=area,
            area_source="ha" if area is not None else None,
        )

    def _device_entry(self, instance_id: str, ieee: str) -> dict[str, Any]:
        return self._inventories[instance_id].list_entry(ieee, self._extras(instance_id, ieee))

    async def ingest(self, instance_id: str, message: InboundMessage) -> None:
        """Normalize one collector message and store and publish its results."""
        ready = self._storage_ready
        if ready is not None and not ready.is_set():
            await ready.wait()  # stored identities first (see start)
        normalizer = self._normalizers.get(instance_id)
        if normalizer is None:
            return  # removed while waiting
        if not normalizer.capability_gate.baseline_loaded and self.storage_is_ready:
            # Once per instance added after the start: the states published before, so a
            # restart does not report every capability again.
            normalizer.capability_gate.set_baseline(await self._stored_capabilities(instance_id))
        try:
            began = monotonic_ms()
            result = normalizer.ingest(message)
            self.collector_install.on_ingest(instance_id)
            # ZeroStack state and telemetry; restores the stored setting.
            self.zerostack.on_batch(
                instance_id, normalizer.collector_run, result.zerostack, message.received_at
            )
            changed = self.identities.take_changed()
            if changed:
                snapshots = [self.identities.snapshot(key) for key in changed]
                await self.services.storage.save_devices(snapshots)
            if result.observations:
                await self._store_observations(result.observations)
            # Counts, path segments and processing time for the infrastructure.
            self.infrastructure.monitor.on_ingest(
                instance_id, message, result.observations, monotonic_ms() - began
            )
            if result.events:
                # Restarts and gaps join their disturbance group (correlation_id).
                result.events = self.infrastructure.monitor.on_events(instance_id, result.events)
                await self.services.storage.append_events(result.events)
                for event in result.events:
                    self.services.events.publish(event)
        except Exception:
            # One bad message must never stop the ingestion of later ones.
            _LOGGER.exception("ingest failed for instance %s", instance_id)
            normalizer.stats.internal_errors += 1

    async def _store_observations(self, observations: list[Observation]) -> None:
        """Feed observations to every consumer and store them (ingest path)."""
        self._remember_collector(observations)
        # Last sign of life per device for the diagnosis.
        self.diagnosis.on_observations(observations)
        # Last route, join parent and last hop per device.
        self.routing.on_observations(observations)
        # Radio time of "Vom Gerät abrufen".
        self.management.on_collector(observations)
        self.active_tests.on_collector(observations)
        await self.services.storage.append_observations(observations)

    async def import_observations(self, instance_id: str, observations: list[Observation]) -> None:
        """Store observations of an export like collector data (replay only).

        A replay of an export of stored data has no collector batches; its raw values
        take the same path as normalized ones, so ratings and routes come from them.
        """
        if self.mode is not RuntimeMode.REPLAY:
            raise RuntimeError("observations are only imported in replay mode")
        ready = self._storage_ready
        if ready is not None and not ready.is_set():
            await ready.wait()
        if instance_id not in self._normalizers:
            return
        if observations:
            await self._store_observations(observations)
        await self.infrastructure.monitor.evaluate_if_due(instance_id)
        await self.diagnosis.evaluate_if_due(instance_id)

    def status(self) -> dict[str, Any]:
        """Self-diagnosis snapshot; contains no secrets."""
        now = self.services.clock.now_ms()
        instances = []
        for instance in self._config.instances:
            normalizer = self._normalizers[instance.id]
            transport = self._transports.get(instance.id)
            hidden = len(self.hidden_devices(instance.id))
            instances.append(
                {
                    "id": instance.id,
                    "name": instance.name,
                    "base_topic": instance.base_topic,
                    "backend": instance.backend.value,
                    "features": sorted(FEATURES[instance.backend]),
                    **self._backend_status(instance),
                    "transport": transport.kind.value if transport else None,
                    "connection": transport.state().to_dict() if transport else None,
                    "devices": len(self.identities.devices(instance.id)) - hidden,
                    "hidden_devices": hidden,
                    "ingest": normalizer.stats.to_dict(),
                    "collector": _collector_state(normalizer.stats.last_batch_at, now),
                    "capabilities": [c.to_dict() for c in self._capabilities[instance.id].all()],
                    "bridge": self._bridge_summary(instance.id),
                    "requests": self.management.request_stats(instance.id),
                    "collector_install": self.collector_install.status(instance.id, normalizer),
                    # Self-diagnosis per instance.
                    "self_diagnosis": self.infrastructure.monitor.instance_status(instance.id),
                }
            )
        return {
            "version": __version__,
            "api_version": API_VERSION,
            "schema_version": SCHEMA_VERSION,
            "config_schema_version": CONFIG_SCHEMA_VERSION,
            "collector_contract_version": BATCH_VERSION,
            # Versions of the platform below the core (settings tab "Info").
            "platform": {"python": platform.python_version(), "sqlite": sqlite3.sqlite_version},
            "mode": self.mode.value,
            "started": self._started,
            # When this snapshot was taken; the frontend shows it as "as of".
            "generated_at": self.services.clock.now_ms(),
            "tasks": self.services.tasks.running(),
            "storage": {
                **self.services.storage.stats(),
                "ready": self.storage_is_ready,
                "failure": self._storage_failure_public,
            },
            "instances": instances,
            # Storage medium, write rate, active tasks.
            "self_diagnosis": {
                **self.infrastructure.monitor.core_status(),
                "active_tasks": len(self.operations.active()),
            },
        }

    # -- API commands -----------------------------------------------------------------

    def _register_commands(self) -> None:
        # The read-only Zigbee2MQTT mirror sends nothing to Zigbee2MQTT.
        self.api.register_all(
            command("system/info", "read", "Versions and registered commands.", self._cmd_info),
            command(
                "system/status", "read", "Self-diagnosis of core and instances.", self._cmd_status
            ),
            command("instance/list", "read", "Configured instances.", self._cmd_instances),
            command("device/list", "read", "Known devices of one instance.", self._cmd_devices),
            command(
                "bridge/summary",
                "read",
                "Zigbee2MQTT bridge state and counts.",
                self._cmd_bridge_summary,
            ),
            command(
                "device/get", "read", "Details of one device with sources.", self._cmd_device_get
            ),
            command(
                "device/state", "read", "Diagnostic fields of one device.", self._cmd_device_state
            ),
            command(
                "device/bindings",
                "read",
                "Endpoints, clusters and bindings.",
                self._cmd_device_bindings,
            ),
            command(
                "binding/list", "read", "Every binding of the network.", self._cmd_binding_list
            ),
            command("group/list", "read", "Zigbee groups with members.", self._cmd_group_list),
            command("scene/list", "read", "Scenes of groups and devices.", self._cmd_scene_list),
            command("event/recent", "read", "Newest diagnostic events.", self._cmd_events),
            command(
                "event/list", "read", "Filtered event history, page by page.", self._cmd_event_list
            ),
            command("stats/query", "read", "Statistics of a time range.", self._cmd_stats),
            command("storage/settings", "read", "Retention and size settings.", self._cmd_storage),
            command(
                "storage/settings/update",
                "write",
                "Change retention and size settings (shorter retention deletes data).",
                self._cmd_storage_update,
            ),
        )

    async def _cmd_info(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return {
            "version": __version__,
            "api_version": API_VERSION,
            "schema_version": SCHEMA_VERSION,
            "commands": self.api.commands(),
        }

    async def _cmd_status(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return self.status()

    async def _cmd_instances(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        instances: list[dict[str, Any]] = self._config.to_dict()["instances"]
        return instances

    async def _cmd_devices(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        instance_id = text_param(params, "instance_id")
        mirror = self.inventory(instance_id)
        # Union of the Zigbee2MQTT inventory and the devices the collector has seen.
        ieees = dict.fromkeys(mirror.devices)
        ieees.update(dict.fromkeys(key.ieee for key in self.identities.devices(instance_id)))
        hidden = self.hidden_devices(instance_id)
        return [
            mirror.list_entry(ieee, self._extras(instance_id, ieee))
            for ieee in ieees
            if ieee not in hidden
        ]

    def hidden_devices(self, instance_id: str) -> set[str]:
        """Devices left out of lists and counts: Zigbee2MQTT does not list them and the
        setting ``outside_devices`` hides them. Empty until the inventory has arrived:
        before that every device would look like an unknown one."""
        mirror = self._inventories.get(instance_id)
        if (
            self.diagnosis.settings.outside_devices != "hide"
            or mirror is None
            or mirror.devices_at is None
        ):
            return set()
        return {key.ieee for key in self.identities.devices(instance_id)} - set(mirror.devices)

    def inventory(self, instance_id: str) -> NetworkInventory:
        """Inventory of an instance, whatever its backend is."""
        instance = self._instance_or_404(instance_id)
        inventory = self._inventories.get(instance_id)
        if inventory is None:
            inventory = self._inventories[instance_id] = _new_inventory(instance)
        return inventory

    def has_feature(self, instance_id: str, feature: Feature) -> bool:
        """Whether the backend of an instance offers ``feature`` at all."""
        return feature in FEATURES[self._instance_or_404(instance_id).backend]

    def bridge_mirror(self, instance_id: str) -> BridgeMirror:
        """The inventory with its Zigbee2MQTT side (topics, names, readable properties)."""
        mirror = self.inventory(instance_id)
        if not isinstance(mirror, BridgeMirror):
            raise ApiUnavailableError("only available with Zigbee2MQTT")
        return mirror

    def _bridge_summary(self, instance_id: str) -> dict[str, Any] | None:
        mirror = self._inventories.get(instance_id)
        return mirror.summary() if mirror is not None else None

    def _device_params(self, params: Mapping[str, Any]) -> tuple[str, str, NetworkInventory]:
        instance_id = text_param(params, "instance_id")
        mirror = self.inventory(instance_id)
        ieee = optional_ieee(params)
        if ieee is None:
            raise ApiInputError("ieee is required")
        known = ieee in mirror.devices
        if not known:
            known = DeviceKey(instance_id, ieee) in set(self.identities.devices(instance_id))
        if not known:
            raise ApiNotFoundError(f"unknown device {ieee}")
        return instance_id, ieee, mirror

    async def _cmd_bridge_summary(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        instance_id = optional_instance(self._config, params)
        ids = [instance_id] if instance_id else [i.id for i in self._config.instances]
        return [{"instance_id": i, **self.inventory(i).summary()} for i in ids]

    async def _cmd_device_get(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id, ieee, mirror = self._device_params(params)
        return {"instance_id": instance_id, **mirror.details(ieee, self._extras(instance_id, ieee))}

    async def _cmd_device_state(self, params: Mapping[str, Any]) -> dict[str, Any]:
        _, ieee, mirror = self._device_params(params)
        return {"ieee": ieee, **mirror.public_state(ieee)}

    async def _cmd_device_bindings(self, params: Mapping[str, Any]) -> dict[str, Any]:
        _, ieee, mirror = self._device_params(params)
        return mirror.bindings(ieee)

    async def _cmd_binding_list(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        return self.inventory(text_param(params, "instance_id")).binding_list()

    async def _cmd_group_list(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        return self.inventory(text_param(params, "instance_id")).group_list()

    async def _cmd_scene_list(self, params: Mapping[str, Any]) -> dict[str, Any]:
        mirror = self.inventory(text_param(params, "instance_id"))
        return mirror.scene_list(optional_ieee(params))

    async def _cmd_events(self, params: Mapping[str, Any]) -> list[dict[str, Any]]:
        limit = int_param({"limit": 50, **params}, "limit", 1, 1000)
        instance_id = optional_instance(self._config, params)
        try:
            events = await self.services.storage.recent_events(instance_id, limit)
        except StorageError as err:
            raise ApiUnavailableError(str(err)) from err
        return [e.to_dict() for e in events]

    async def _cmd_event_list(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = optional_instance(self._config, params)
        limit = int_param({"limit": 100, **params}, "limit", 1, 1000)
        raw_types = params.get("type")
        if raw_types is None:
            raw_types = []
        elif isinstance(raw_types, str):
            raw_types = [raw_types]
        if not isinstance(raw_types, list) or len(raw_types) > len(EventType):
            raise ApiInputError(f"type must be text or a list of at most {len(EventType)} texts")
        try:
            types = tuple(dict.fromkeys(EventType(t) for t in raw_types))
        except ValueError:
            known = ", ".join(t.value for t in EventType)
            raise ApiInputError(f"type must be one of: {known}") from None
        cursor = optional_text(params, "cursor")
        if cursor is not None:
            try:
                parse_event_cursor(cursor)
            except ModelError:
                raise ApiInputError("cursor is invalid") from None
        start, end = (
            None if params.get(key) is None else time_param(params, key) for key in ("from", "to")
        )
        if start is not None and end is not None and end <= start:
            raise ApiInputError("to must be after from")
        query = EventQuery(
            instance_id=instance_id,
            ieee=optional_ieee(params),
            types=types,
            start=start,
            end=end,
            limit=limit,
            cursor=cursor,
        )
        try:
            page = await self.services.storage.list_events(query)
        except StorageError as err:
            raise ApiUnavailableError(str(err)) from err
        return {"events": [e.to_dict() for e in page.events], "next_cursor": page.next_cursor}

    async def _cmd_stats(self, params: Mapping[str, Any]) -> dict[str, Any]:
        instance_id = instance_param(self._config, params)
        kind = params.get("kind")
        kind_value = _stats_kind(kind)
        cursor = optional_text(params, "cursor")
        resolution = params.get("resolution", "auto")
        if resolution != "auto" and resolution not in {r.value for r in Resolution}:
            raise ApiInputError("resolution must be auto, raw, 5m or 1h")
        start, end, _ = period_range(params, self.services.clock.now_ms())
        ieee = optional_ieee(params)
        chosen = None if resolution == "auto" else Resolution(resolution)
        after = None
        if cursor is not None:
            # Follow-up page: time range and resolution come from the first page.
            page = _StatsCursor.parse(cursor)
            if (page.instance_id, page.ieee, page.kind) != (instance_id, ieee, kind):
                raise ApiInputError("cursor does not match instance_id, ieee or kind")
            if chosen is not None and chosen is not page.resolution:
                raise ApiInputError("cursor does not match resolution")
            start, end, chosen, after = page.start, page.end, page.resolution, page.after
        try:
            query = StatsQuery(
                instance_id=instance_id,
                start=start,
                end=end,
                ieee=ieee,
                kind=kind_value,
                resolution=chosen,
                cursor=after,
            )
            result = await self.services.storage.query_stats(query)
        except ModelError as err:
            raise ApiInputError(str(err)) from err
        except StorageError as err:
            raise ApiUnavailableError(str(err)) from err
        if result.get("next_cursor") is not None:
            result["next_cursor"] = _StatsCursor(
                instance_id=instance_id,
                ieee=ieee,
                kind=kind,
                start=start,
                end=end,
                resolution=Resolution(result["resolution"]),
                after=result["next_cursor"],
            ).encode()
        return result

    async def _cmd_storage(self, params: Mapping[str, Any]) -> dict[str, Any]:
        return {
            "settings": self._config.to_dict()["storage"],
            "limits": {k: {"min": lo, "max": hi} for k, (lo, hi) in STORAGE_LIMITS.items()},
            # Named sets of settings and the one the current settings match (or "custom").
            "profiles": {name: dict(values) for name, values in STORAGE_PROFILES.items()},
            "profile": storage_profile(self._config.storage),
            # Retention the size limit actually leaves (None per kind: setting holds).
            "effective_retention": self.services.storage.stats().get("effective_retention"),
        }

    async def _cmd_storage_update(self, params: Mapping[str, Any]) -> dict[str, Any]:
        unknown = sorted(set(params) - set(STORAGE_LIMITS))
        if unknown:
            raise ApiInputError(f"unknown settings: {', '.join(unknown)}")
        if not params:
            raise ApiInputError("give at least one setting")
        await self.update_storage_settings(params)
        return await self._cmd_storage({})

    async def update_config_section(
        self, name: str, change: Callable[[Any], Any], *, persist: bool = True
    ) -> None:
        """Replace one section of the configuration with ``change(current)``.

        Validated as a whole and saved before it takes effect: on any error the
        previous configuration stays in force.
        """
        async with self._config_lock:
            stored = self._config.to_dict()
            stored[name] = change(stored.get(name))
            await self._apply_config(stored, persist=persist)

    async def update_storage_settings(
        self, changes: Mapping[str, Any], *, persist: bool = True
    ) -> None:
        """Change storage settings (validated like the configuration); effective at once."""
        async with self._config_lock:
            stored = self._config.to_dict()
            stored["storage"] = {**stored["storage"], **changes}
            await self._apply_config(stored, persist=persist)

    async def add_instance(self, instance: InstanceConfig, *, persist: bool = True) -> None:
        """Add an instance (HA: one per config entry, not persisted here)."""
        raw = CoreConfig(instances=(instance,)).to_dict()["instances"][0]
        # Serialized so that concurrent changes cannot overwrite each other.
        async with self._config_lock:
            previous = self._config.to_dict()
            stored = self._config.to_dict()
            stored["instances"].append(raw)
            await self._apply_config(stored, persist=persist)
            await self._check_base_topic(instance)
            self._add_normalizer(instance.id)
            if self._started:
                try:
                    await self._connect(instance)
                except BaseException:
                    # Roll back so that a retry with the same id is possible.
                    await self._disconnect(instance.id)
                    self._normalizers.pop(instance.id, None)
                    self._capabilities.pop(instance.id, None)
                    self._inventories.pop(instance.id, None)
                    await self._apply_config(previous, persist=persist)
                    raise

    async def _check_base_topic(self, instance: InstanceConfig) -> None:
        """Kept routing, map, firmware and availability state belong to one base topic.

        The same instance id with another base topic (HA: reconfigured entry) is another
        network: that state starts empty, as before. With the same base topic (reload,
        restart) it is kept.
        """
        topics = self.routing.state.base_topics
        known = topics.get(instance.id)
        if known is not None and known != instance.base_topic:
            _LOGGER.info(
                "instance %s moved from base topic %s to %s: routing, map, firmware and "
                "availability state start empty",
                instance.id,
                known,
                instance.base_topic,
            )
            for owner in (self.routing, self.network_map, self.firmware, self.outages):
                try:
                    await owner.remove_instance(instance.id)
                except Exception:
                    _LOGGER.exception("resetting the state of %s failed", instance.id)
        if topics.get(instance.id) != instance.base_topic:
            topics[instance.id] = instance.base_topic
            self.routing.state.dirty = True

    async def remove_instance(self, instance_id: str, *, persist: bool = True) -> None:
        """Remove an instance and close its connection.

        Its history and its entries in the state files are kept (in HA this also runs on
        every reload of the entry); :meth:`delete_instance_data` deletes them on request.
        """
        async with self._config_lock:
            self._instance_or_404(instance_id)
            stored = self._config.to_dict()
            stored["instances"] = [i for i in stored["instances"] if i["id"] != instance_id]
            await self._apply_config(stored, persist=persist)
            await self._disconnect(instance_id)
            self.diagnosis.forget(instance_id)
            self.network_map.forget(instance_id)
            self.infrastructure.monitor.forget(instance_id)
            self._normalizers.pop(instance_id, None)
            self._capabilities.pop(instance_id, None)
            self._inventories.pop(instance_id, None)

    async def instance_data(self, instance_id: str) -> InstanceData:
        """Rows and state file entries a removed instance left (see :mod:`.instance_data`)."""
        return await leftovers.inventory(self, instance_id)

    async def instance_ids_with_data(self) -> set[str]:
        """Instances with rows or state file entries, configured or not."""
        return await leftovers.instance_ids(self)

    async def delete_instance_data(self, instance_id: str) -> InstanceData:
        """Delete what a removed instance left; refused while it is configured or the
        storage is paused for a backup (see :mod:`.instance_data`)."""
        await self.storage_ready()
        async with self._config_lock:
            return await leftovers.delete(self, instance_id)

    def _instance_or_404(self, instance_id: str) -> InstanceConfig:
        instance = self._config.instance(instance_id)
        if instance is None:
            raise ApiNotFoundError(f"unknown instance {instance_id!r}")
        return instance

    async def _apply_config(self, stored: dict[str, Any], *, persist: bool = True) -> None:
        try:
            config = parse_config(stored)
        except ConfigError as err:
            raise ApiInputError("; ".join(err.problems)) from err
        if persist:
            await self.services.config_store.save(config.to_dict())
        self._config = config
        self.services.storage.configure(config.storage)

    async def set_capability(
        self, instance_id: str, name: str, state: CapabilityState, reason: str | None = None
    ) -> bool:
        """Record a capability detected by the runtime (e.g. management access).

        Returns whether the state changed; a change is published as an event.
        """
        caps = self._capabilities.get(instance_id)
        if caps is None:
            raise ValueError(f"unknown instance {instance_id}")
        now = self.services.clock.now_ms()
        first = all(item.name != name for item in caps.all())
        changed = caps.update(Capability(name, state, now, reason))
        if not changed:
            return False
        event = DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.CAPABILITY_CHANGED,
            at=now,
            certainty=Certainty.OBSERVED,
            summary=f"Capability {name} is now {state.value}.",
            details={"capability": name, "state": state.value, "reason": reason},
        )
        if first:
            if self._stopping:
                # Stopping or stopped: no background task may outlive stop() (it would wait
                # for a storage that is closing); the next start detects it again.
                return True
            # The first detection after a start is only an event if the state differs from
            # the one stored before the restart; the history may still be opening.
            self._capability_checks += 1
            self.services.tasks.start(
                f"capability:{event.instance_id}:{name}:{self._capability_checks}",
                self._publish_if_new(event, name, state.value),
            )
            return True
        await self._publish_event(event)
        return True

    async def _publish_event(self, event: DiagnosticEvent) -> None:
        await self.services.storage.append_events([event])
        self.services.events.publish(event)

    async def publish_test_failed(
        self,
        instance_id: str,
        at: int,
        summary: str,
        details: dict[str, Any],
        devices: tuple[str, ...] = (),
    ) -> None:
        """Event ``test_failed`` of an active test or check; a failure is only logged."""
        event = DiagnosticEvent(
            instance_id=instance_id,
            type=EventType.TEST_FAILED,
            at=at,
            certainty=Certainty.OBSERVED,
            summary=summary,
            devices=devices,
            details=details,
        )
        try:
            await self._publish_event(event)
        except Exception:
            _LOGGER.exception("test_failed event could not be stored")

    async def _publish_if_new(self, event: DiagnosticEvent, name: str, state: str) -> None:
        try:
            await asyncio.wait_for(self.storage_ready(), _HISTORY_WAIT_S)
            if await self._last_capability_state(event.instance_id, name) == state:
                return  # unchanged across the restart
        except TimeoutError, StorageError, RuntimeError:
            pass  # no history to compare with: report the change
        await self._publish_event(event)

    async def _stored_capabilities(self, instance_id: str) -> dict[str, str]:
        """State per capability in the newest stored capability events (empty without)."""
        try:
            page = await self.services.storage.list_events(
                EventQuery(
                    instance_id=instance_id, types=(EventType.CAPABILITY_CHANGED,), limit=500
                )
            )
        except StorageError, RuntimeError:
            return {}
        states: dict[str, str] = {}
        for event in page.events:  # newest first
            name, state = event.details.get("capability"), event.details.get("state")
            if isinstance(name, str) and isinstance(state, str):
                states.setdefault(name, state)
        return states

    async def _last_capability_state(self, instance_id: str, name: str) -> str | None:
        """State of ``name`` in the newest stored capability event, if one is found."""
        page = await self.services.storage.list_events(
            EventQuery(instance_id=instance_id, types=(EventType.CAPABILITY_CHANGED,), limit=200)
        )
        for event in page.events:
            if event.details.get("capability") == name:
                state = event.details.get("state")
                return state if isinstance(state, str) else None
        return None


#: How long a first capability detection waits for the history to open (seconds).
_HISTORY_WAIT_S = 120.0

#: Collector data counts as current for this long after the last accepted batch.
COLLECTOR_ACTIVE_MS = 5 * 60_000


def _collector_state(last_batch_at: int | None, now: int) -> dict[str, Any]:
    """Judgement of the collector stream for the frontend (``active``, ``quiet``, ``none``)."""
    if last_batch_at is None:
        state = "none"
    elif now - last_batch_at <= COLLECTOR_ACTIVE_MS:
        state = "active"
    else:
        state = "quiet"
    return {"state": state, "active_window_s": COLLECTOR_ACTIVE_MS // 1000}


@dataclass(frozen=True, slots=True)
class _StatsCursor:
    """``stats/query`` paging state: the resolved range and resolution of the first
    page plus the storage's position, so the time window stays fixed across pages."""

    instance_id: str
    ieee: str | None
    kind: str | None
    start: int
    end: int
    resolution: Resolution
    after: str

    _PREFIX = "s1."

    def encode(self) -> str:
        data = [self.instance_id, self.ieee, self.kind, self.start, self.end]
        data += [self.resolution.value, self.after]
        raw = json.dumps(data, separators=(",", ":")).encode()
        return self._PREFIX + base64.urlsafe_b64encode(raw).decode().rstrip("=")

    @classmethod
    def parse(cls, text: str) -> _StatsCursor:
        try:
            if not text.startswith(cls._PREFIX) or len(text) > 2000:
                raise ValueError
            body = text.removeprefix(cls._PREFIX)
            data = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
            instance_id, ieee, kind, start, end, resolution, after = data
            texts = [instance_id, after, *(v for v in (ieee, kind) if v is not None)]
            if not all(isinstance(v, str) for v in texts) or not all(
                isinstance(v, int) and not isinstance(v, bool) for v in (start, end)
            ):
                raise ValueError
            return cls(instance_id, ieee, kind, start, end, Resolution(resolution), after)
        except ValueError, TypeError, binascii.Error:
            raise ApiInputError("cursor is invalid") from None


def _stats_kind(kind: Any) -> ObservationKind | None:
    try:
        return None if kind is None else ObservationKind(kind)
    except ValueError:
        known = ", ".join(k.value for k in ObservationKind)
        raise ApiInputError(f"kind must be one of: {known}") from None
