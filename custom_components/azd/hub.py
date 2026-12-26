"""One shared core for all config entries (one per Zigbee2MQTT instance, one for ZHA).

The hub lives as long as Home Assistant runs: reloading or removing an entry only
detaches its instance (and writes the storage buffer). Thus event subscriptions of
the frontend survive reloads, and concurrent setups and unloads cannot race on
creating and stopping the core. It stops with Home Assistant and then closes the
history database ``/config/azd/azd.db`` (independent of the recorder).

The database opens in the background (an integrity check on an SD card can take a
while), so setting up an entry never waits for it. If it cannot be opened, the core
runs with live data only and a Repairs hint explains why.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import Event, HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util.hass_dict import HassKey

from . import coordinator_entities
from .azd_core.adapters.local import (
    AsyncioTaskRunner,
    LocalEventBus,
    PermissionAuthorizer,
    SystemClock,
)
from .azd_core.backend import Backend
from .azd_core.config import (
    CONFIG_SCHEMA_VERSION,
    ConfigError,
    CoreConfig,
    parse_config,
    upgrade_stored_config,
)
from .azd_core.runtime import Core, CoreServices, RuntimeMode
from .azd_core.storage import SqliteStorage
from .const import (
    BACKUP_PAUSE_LIMIT_S,
    BACKUP_STORAGE_WAIT_S,
    CAPABILITY_MANAGEMENT,
    COLLECTOR_CHECK_INTERVAL_S,
    COLLECTOR_GRACE_S,
    CONF_BACKEND,
    CONF_BASE_TOPIC,
    CONF_INSTANCE_ID,
    DATABASE_PATH,
    DOMAIN,
    ISSUE_STORAGE_SET_ASIDE,
    ISSUE_STORAGE_UNAVAILABLE,
    SETTINGS_STORE_KEY,
)
from .coordinator_entities import host_card_provider
from .instance_removal import async_offer_left
from .notification_store import NotificationCooldowns
from .supervisor import disk_life_provider, management_capability, supervisor_backend
from .transport import HaMqttConnector
from .zha import ZhaReader, registry_identifier

_LOGGER = logging.getLogger(__name__)


#: Sections of the core configuration kept in the HA store (instances are config entries).
STORED_SECTIONS = ("storage", "metrics", "diagnostics", "operations", "energy_scan")


class HaConfigStore:
    """Instances live in HA config entries; only the settings sections are kept here.

    The sections in ``STORED_SECTIONS`` are stored in ``.storage/azd.settings``; the
    core API has no command that changes instances. A section found invalid on load is
    kept unchanged under ``rejected`` instead of being overwritten by the next save.
    """

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, 1, SETTINGS_STORE_KEY)
        #: Stored sections that failed validation on load; kept as they are.
        self.rejected: dict[str, Any] = {}

    async def load(self) -> Mapping[str, Any] | None:
        """Stored settings as a core configuration without instances."""
        data = await self._store.async_load()
        if data and isinstance(data.get("rejected"), dict):
            self.rejected = dict(data["rejected"])
        if not data or not any(key in data for key in STORED_SECTIONS):
            return None
        return {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [],
            **{key: data[key] for key in STORED_SECTIONS if key in data},
        }

    async def save(self, data: Mapping[str, Any]) -> None:
        """Keep the settings sections; instances are never stored here."""
        stored: dict[str, Any] = {key: data[key] for key in STORED_SECTIONS if key in data}
        if self.rejected:
            stored["rejected"] = self.rejected
        await self._store.async_save(stored)

    async def async_remove(self) -> None:
        """Delete ``.storage/azd.settings`` (on request, after the last entry went)."""
        self.rejected = {}
        await self._store.async_remove()


@dataclass
class CollectorWatch:
    """Progress of the collector stream of one entry."""

    #: Monotonic time of setup or of the last newly accepted batch.
    since: float
    batches: int = 0


@dataclass
class AzdHub:
    """The shared core and what belongs to it."""

    hass: HomeAssistant
    core: Core
    connector: HaMqttConnector
    #: Loaded config entry id -> collector progress.
    entries: dict[str, CollectorWatch] = field(default_factory=dict)
    #: Config entry id -> unsubscribe of the coordinator entity tracking.
    entity_tracking: dict[str, Callable[[], None]] = field(default_factory=dict)
    #: Config entry id -> values behind its entities (``values.AzdValues``).
    values: dict[str, Any] = field(default_factory=dict)
    #: Config entry id -> bus events, notifications and Repairs.
    notifications: dict[str, Any] = field(default_factory=dict)
    #: Config entry id -> own devices kept current (``entity.OwnDevices``).
    own_devices: dict[str, Any] = field(default_factory=dict)
    #: Config entry id -> reader of ZHA (``zha.ZhaReader``); none for Zigbee2MQTT.
    zha: dict[str, ZhaReader] = field(default_factory=dict)
    #: Cool-downs of the notifications of all entries, kept across restarts.
    cooldowns: NotificationCooldowns | None = None
    #: Offer of the data of instances removed before the start (``instance_removal``).
    offer_left: asyncio.Task[None] | None = None
    _unsub_timer: Any = None
    _unsub_backup_limit: Any = None

    def start_health_checks(self) -> None:
        """Check every few minutes whether collector data arrives."""
        self._unsub_timer = async_track_time_interval(
            self.hass, self._check_collectors, _interval(), name="azd collector check"
        )

    async def stop(self) -> None:
        """Stop the core and the periodic checks; writes the buffer and closes the file."""
        if self._unsub_timer is not None:
            self._unsub_timer()
            self._unsub_timer = None
        for entry_id in list(self.entity_tracking):
            self.untrack_coordinator_entities(entry_id)
        self._cancel_backup_limit()
        await self.core.stop()

    async def report_storage(self) -> None:
        """After the background open: Repairs hints for an unusable or set-aside file."""
        await self.core.storage_ready()
        failure = self.core.storage_failure
        if failure is None:
            ir.async_delete_issue(self.hass, DOMAIN, ISSUE_STORAGE_UNAVAILABLE)
        else:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                ISSUE_STORAGE_UNAVAILABLE,
                is_fixable=False,
                severity=ir.IssueSeverity.ERROR,
                translation_key="storage_too_new"
                if self.core.storage_too_new
                else ISSUE_STORAGE_UNAVAILABLE,
                translation_placeholders={
                    "path": self.hass.config.path(*DATABASE_PATH),
                    "reason": failure[:500],
                },
            )
        storage = self.core.services.storage
        set_aside = getattr(storage, "set_aside", None)  # full path: Repairs are admin-only
        if set_aside:
            name = Path(set_aside).name
            # Persistent: shown once until ignored, also across restarts.
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                f"{ISSUE_STORAGE_SET_ASIDE}_{name}",
                is_fixable=False,
                is_persistent=True,
                severity=ir.IssueSeverity.WARNING,
                translation_key=ISSUE_STORAGE_SET_ASIDE,
                translation_placeholders={
                    "file": name,
                    "folder": str(Path(set_aside).parent),
                    "reason": str(getattr(storage, "set_aside_reason", ""))[:500],
                },
            )

    async def pause_for_backup(self) -> None:
        """Stop changing the database file until :meth:`resume_after_backup`.

        Waits a while for a database that is still opening. The pause ends by itself
        after ``BACKUP_PAUSE_LIMIT_S`` in case the end of the backup is never reported
        (a Supervisor backup sends start and end as separate calls).
        """
        try:
            await asyncio.wait_for(self.core.storage_ready(), BACKUP_STORAGE_WAIT_S)
        except TimeoutError:
            _LOGGER.warning(
                "history database is still opening after %d minutes; the backup continues "
                "without pausing it, so its copy of %s may be inconsistent",
                BACKUP_STORAGE_WAIT_S // 60,
                self.hass.config.path(*DATABASE_PATH),
            )
            return
        storage = self.core.services.storage
        try:
            await storage.pause()
        except asyncio.CancelledError:
            await storage.resume()
            raise
        except Exception:
            # The pause flag stays set, so the file still does not change; the buffer
            # is written after the backup.
            _LOGGER.exception("preparing the history database for the backup failed")
        self._cancel_backup_limit()
        self._unsub_backup_limit = async_call_later(
            self.hass, BACKUP_PAUSE_LIMIT_S, self._backup_limit_reached
        )

    async def resume_after_backup(self) -> None:
        """Continue writing after a backup."""
        self._cancel_backup_limit()
        await self.core.services.storage.resume()

    async def _backup_limit_reached(self, _now: Any) -> None:
        self._unsub_backup_limit = None
        _LOGGER.warning(
            "no end of the backup reported within %d minutes; history is written again. "
            "If that backup is still running, its copy of %s may be inconsistent (it is "
            "set aside and reported when restored, if the check at the start detects it)",
            BACKUP_PAUSE_LIMIT_S // 60,
            self.hass.config.path(*DATABASE_PATH),
        )
        await self.core.services.storage.resume()

    @property
    def backup_paused(self) -> bool:
        """Whether writing is paused for a backup that has not ended yet."""
        return self._unsub_backup_limit is not None

    def _cancel_backup_limit(self) -> None:
        if self._unsub_backup_limit is not None:
            self._unsub_backup_limit()
            self._unsub_backup_limit = None

    def attach(self, entry: ConfigEntry[str]) -> None:
        """Start watching a freshly set up entry."""
        self.entries[entry.entry_id] = CollectorWatch(time.monotonic())
        self.track_coordinator_entities(entry)

    def track_coordinator_entities(self, entry: ConfigEntry[str]) -> None:
        """(Re)subscribe to the coordinator entities of an entry and refresh the view."""
        self.untrack_coordinator_entities(entry.entry_id)
        self.entity_tracking[entry.entry_id] = coordinator_entities.track(
            self.hass, entry, self.core.push_update_infra
        )
        self.core.push_update_infra(entry.data[CONF_INSTANCE_ID])

    def untrack_coordinator_entities(self, entry_id: str) -> None:
        """Stop following the coordinator entities of an entry."""
        unsub = self.entity_tracking.pop(entry_id, None)
        if unsub is not None:
            unsub()

    async def _check_collectors(self, _now: Any = None) -> None:
        state, reason = management_capability(self.hass)
        for entry_id in list(self.entries):
            entry = self.hass.config_entries.async_get_entry(entry_id)
            if entry is not None and not is_zha(entry):
                self.check_collector(entry)
                # Supervisor data may arrive after setup; set_capability ignores no-ops.
                await self.core.set_capability(
                    entry.runtime_data, CAPABILITY_MANAGEMENT, state, reason
                )

    def check_collector(self, entry: ConfigEntry[str]) -> None:
        """Raise or clear the Repairs hint for missing collector data of one entry.

        The hint appears when no new batch arrived for the grace period, after setup
        as well as when a running collector falls silent, and clears with new data.
        """
        watch = self.entries.get(entry.entry_id)
        if watch is None or is_zha(entry):
            return  # ZHA has no collector
        stats = next(
            (i["ingest"] for i in self.core.status()["instances"] if i["id"] == entry.runtime_data),
            None,
        )
        issue_id = f"collector_missing_{entry.entry_id}"
        batches = stats["batches_accepted"] if stats else 0
        now = time.monotonic()
        if batches > watch.batches:
            watch.batches = batches
            watch.since = now
            ir.async_delete_issue(self.hass, DOMAIN, issue_id)
        elif now - watch.since >= COLLECTOR_GRACE_S:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                issue_id,
                is_fixable=False,
                severity=ir.IssueSeverity.WARNING,
                translation_key="collector_missing",
                translation_placeholders={
                    "name": instance_name(entry),
                    "topic": f"{entry.data[CONF_BASE_TOPIC]}/bridge/azd/events",
                },
            )


def instance_name(entry: ConfigEntry) -> str:
    """Name chosen in the options, else the entry title."""
    name = entry.options.get("name")
    return name if isinstance(name, str) and name.strip() else entry.title


def _interval() -> Any:
    from datetime import timedelta  # noqa: PLC0415 - keeps the module header short

    return timedelta(seconds=COLLECTOR_CHECK_INTERVAL_S)


HUB_KEY: HassKey[AzdHub] = HassKey(DOMAIN)
_LOCK_KEY: HassKey[asyncio.Lock] = HassKey(f"{DOMAIN}_hub_lock")


def hub_lock(hass: HomeAssistant) -> asyncio.Lock:
    """Lock around creating the hub (and deleting the data it would open)."""
    return hass.data.setdefault(_LOCK_KEY, asyncio.Lock())


async def async_get_hub(hass: HomeAssistant) -> AzdHub:
    """Return the running hub, creating and starting it on first use."""
    async with hub_lock(hass):
        hub = hass.data.get(HUB_KEY)
        if hub is not None:
            return hub
        if hass.is_stopping:
            # Its stop event has passed or is due: a core started now would never be stopped.
            raise ConfigEntryNotReady("Home Assistant is stopping")
        connector = HaMqttConnector(hass)
        config_store = HaConfigStore(hass)
        config = await _load_config(config_store)
        clock = SystemClock()
        services = CoreServices(
            clock=clock,
            storage=SqliteStorage(Path(hass.config.path(*DATABASE_PATH)), clock, config.storage),
            config_store=config_store,
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
            connector=connector,
        )
        core = Core(RuntimeMode.PRODUCTION, config, services)
        core.set_area_resolver(area_resolver(hass, core))
        # Energy scan: the Supervisor way before the start, so that a scan
        # interrupted by a restart finds it; windows of the day in HA's time zone.
        backend = supervisor_backend(hass)
        if backend is not None:
            core.energy_scan.register_backend(backend)
        core.energy_scan.local_hour = lambda ms: (
            dt_util.as_local(dt_util.utc_from_timestamp(ms / 1000)).hour
        )
        # Disk wear of the host on HA OS.
        core.infrastructure.monitor.disk_life_provider = disk_life_provider(hass)
        # Coordinator card from HA entities chosen in the entry options.
        core.infrastructure.host_card_provider = host_card_provider(hass)
        await core.start(wait_for_storage=False)
        cooldowns = NotificationCooldowns(hass)
        await cooldowns.async_load()
        entries = hass.config_entries.async_entries(DOMAIN)
        cooldowns.keep_only({e.entry_id for e in entries})
        core.active_tests.background.keep_only(
            {str(e.data[CONF_INSTANCE_ID]) for e in entries if CONF_INSTANCE_ID in e.data}
        )
        hub = AzdHub(hass, core, connector, cooldowns=cooldowns)
        hub.start_health_checks()
        hass.data[HUB_KEY] = hub
        hass.async_create_background_task(hub.report_storage(), "azd storage report")
        # Instances removed before the restart: their data is offered for deletion again.
        # In the background like the storage report: the database may take long to open.
        hub.offer_left = hass.async_create_background_task(
            async_offer_left(hass), "azd offer data left"
        )

        async def _stop(_event: Event) -> None:
            await async_stop_hub(hass)

        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _stop)
        if hass.is_stopping:
            # Home Assistant began to stop while the core started; the listener may be late.
            await async_stop_hub(hass)
            raise ConfigEntryNotReady("Home Assistant is stopping")
        return hub


def is_zha(entry: ConfigEntry[Any]) -> bool:
    """Whether the data of an entry comes from ZHA (else Zigbee2MQTT)."""
    return entry.data.get(CONF_BACKEND) == Backend.ZHA.value


def device_identifier(ieee: str, zha: bool) -> tuple[str, str]:
    """Identifier under which Zigbee2MQTT or ZHA registered a device in HA."""
    return registry_identifier(ieee) if zha else ("mqtt", f"zigbee2mqtt_{ieee}")


def area_resolver(hass: HomeAssistant, core: Core) -> Callable[[str, str], str | None]:
    """Area of a Zigbee device from the HA registry.

    Zigbee2MQTT registers its devices with the identifier ``zigbee2mqtt_<ieee>`` of the
    MQTT integration. A child device without an own area takes its parent's. ZHA puts
    every device below the coordinator, whose area says nothing about them.
    """

    def resolve(instance_id: str, ieee: str) -> str | None:
        devices = dr.async_get(hass)
        instance = core.config.instance(instance_id)
        zha = instance is not None and instance.backend is Backend.ZHA
        found = devices.async_get_devices(identifiers={device_identifier(ieee, zha)})
        area_id = next((d.area_id for d in found if d.area_id is not None), None)
        if area_id is None and not zha:
            for device in found:
                parent = devices.async_get(device.via_device_id) if device.via_device_id else None
                if parent is not None and parent.area_id is not None:
                    area_id = parent.area_id
                    break
        if area_id is None:
            return None
        area = ar.async_get(hass).async_get_area(area_id)
        return area.name if area is not None else None

    return resolve


async def _load_config(store: HaConfigStore) -> CoreConfig:
    raw = await store.load()
    if raw is None:
        return CoreConfig()
    try:
        return parse_config(upgrade_stored_config(raw))
    except ConfigError as err:
        _LOGGER.warning("stored settings invalid (%s); checking each section", err)
    # Only the invalid sections fall back to their defaults; they are kept aside
    # unchanged (``rejected``), so a later save does not destroy them.
    kept = {key: value for key, value in raw.items() if key not in STORED_SECTIONS}
    for key in STORED_SECTIONS:
        if key not in raw:
            continue
        try:
            parse_config(upgrade_stored_config({**kept, key: raw[key]}))
        except ConfigError:
            store.rejected[key] = raw[key]
            _LOGGER.warning("stored %s settings ignored; using defaults", key)
        else:
            kept[key] = raw[key]
    try:
        return parse_config(upgrade_stored_config(kept))
    except ConfigError as err:
        _LOGGER.warning("stored settings ignored (%s); using defaults", err)
        return CoreConfig()


async def async_stop_hub(hass: HomeAssistant) -> None:
    """Stop the hub (Home Assistant shuts down)."""
    hub = hass.data.pop(HUB_KEY, None)
    if hub is not None:
        await hub.stop()
