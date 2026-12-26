"""Reads the ZHA network of Home Assistant for the core (only reads, never sends).

**Basic** (always): the config entry and the device, entity and state registries of Home
Assistant. They name the devices and tell which ones are unavailable, nothing about radio.

**Extended** (option, off by default): ZHA's own objects in memory, the structure behind the
command ``zha/devices``. That is an internal interface of Home Assistant: it may change with
any version, so every part is read on its own, a failing part is named in ``missing`` and
the rest goes on. Reading causes no radio traffic; AZD starts no scan, it only sees what
ZHA found by itself (every four hours).

Never read: network settings and backups. They hold the network key; of the network only
the channel and the PAN ids are taken.

Nothing here is kept across a reload of ZHA, which creates all its objects anew.
"""

from __future__ import annotations

import asyncio
import importlib.metadata
import logging
import re
from collections import deque
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from typing import Any

from homeassistant.config_entries import (
    SIGNAL_CONFIG_ENTRY_CHANGED,
    ConfigEntry,
    ConfigEntryChange,
    ConfigEntryState,
)
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import CoreState, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.event import async_track_time_interval

from .azd_core.runtime import Core
from .azd_core.zha import ZhaSnapshot
from .azd_core.zha.service import LAST_HOP_RADIO, MAX_FRAMES, ROUTE_RECORD_RADIOS, ZhaFrame
from .const import CONF_ZHA_EXTENDED

_LOGGER = logging.getLogger(__name__)

ZHA = "zha"
#: Versions of the package ``zha`` AZD was checked with (kept up with every release).
TESTED_VERSIONS = ("2.4.2", "2.5.2")
POLL_INTERVAL_S = 60
#: Devices read in one go before other tasks of Home Assistant get their turn.
CHUNK = 20
_IEEE = re.compile(r"^(?:[0-9a-f]{2}:){7}[0-9a-f]{2}$")

#: Entity domain -> function of the device (the words of ``profiles/classify.py``).
_DOMAIN_TOKENS = {
    "light": "lighting",
    "switch": "on_off",
    "climate": "heating",
    "cover": "other_actuator",
    "lock": "other_actuator",
    "fan": "other_actuator",
    "siren": "other_actuator",
    "alarm_control_panel": "other_actuator",
}
#: Device class of a (binary) sensor -> function.
_CLASS_TOKENS = {
    "motion": "motion",
    "occupancy": "motion",
    "presence": "motion",
    "door": "open_close",
    "window": "open_close",
    "opening": "open_close",
    "garage_door": "open_close",
    "temperature": "climate",
    "humidity": "climate",
    "power": "metering",
    "energy": "metering",
    "current": "metering",
    "smoke": "other_sensor",
    "moisture": "other_sensor",
    "gas": "other_sensor",
    "vibration": "other_sensor",
    "carbon_monoxide": "other_sensor",
}


def zha_entry(hass: HomeAssistant) -> ConfigEntry[Any] | None:
    """The config entry of ZHA; there is at most one (ignored and disabled ones aside)."""
    entries = hass.config_entries.async_entries(ZHA, include_ignore=False, include_disabled=False)
    return entries[0] if entries else None


def online(hass: HomeAssistant, entry: ConfigEntry[Any] | None) -> bool | None:
    """Whether ZHA runs; ``None`` while it starts or stops."""
    if hass.is_stopping:
        return None
    if entry is None:
        return False if hass.state is CoreState.running else None
    if entry.state is ConfigEntryState.LOADED:
        return True
    if entry.state in (ConfigEntryState.SETUP_IN_PROGRESS, ConfigEntryState.UNLOAD_IN_PROGRESS):
        return None
    if entry.state is ConfigEntryState.NOT_LOADED and hass.state is not CoreState.running:
        return None  # its turn comes later in the start
    return False


def zha_version() -> str | None:
    """Version of the installed package ``zha`` (reads files: not in the event loop)."""
    try:
        return importlib.metadata.version(ZHA)
    except importlib.metadata.PackageNotFoundError, ValueError, OSError:
        return None


def registry_identifier(ieee: str) -> tuple[str, str]:
    """Identifier of a ZHA device in the device registry for an address of AZD."""
    digits = ieee.removeprefix("0x")
    return ZHA, ":".join(digits[i : i + 2] for i in range(0, len(digits), 2))


# -- basic: registries of Home Assistant ---------------------------------------------------


def zigbee_address(identifiers: Iterable[tuple[str, ...]]) -> str | None:
    """The address in the identifiers of a ZHA device; ``None`` for a group or part."""
    for item in identifiers:
        if len(item) == 2 and item[0] == ZHA and _IEEE.match(str(item[1]).lower()):
            return str(item[1]).lower()
    return None


def registry_devices(hass: HomeAssistant, entry: ConfigEntry[Any]) -> dict[str, dict[str, Any]]:
    """Devices of ZHA from the registries, by address, in the format of ``zha/devices``."""
    devices = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    entities = er.async_get(hass)
    found = {a: d for d in devices if (a := zigbee_address(d.identifiers)) is not None}
    parents = {d.via_device_id for d in found.values() if d.via_device_id is not None}
    out: dict[str, dict[str, Any]] = {}
    for ieee, device in found.items():
        available, tokens = _from_entities(hass, entities, device.id)
        item: dict[str, Any] = {
            "ieee": ieee,
            "name": device.name,
            "user_given_name": device.name_by_user,
            "manufacturer": device.manufacturer,
            "model": device.model,
            "software_build_id": device.sw_version,
            "tokens": tokens,
            "available": available,
        }
        if device.id in parents:
            # ZHA registers every device below its coordinator.
            item["device_type"], item["active_coordinator"] = "Coordinator", True
            item["power_source"] = "Mains"
        out[ieee] = item
    return out


def _from_entities(
    hass: HomeAssistant, registry: er.EntityRegistry, device_id: str
) -> tuple[bool | None, list[str]]:
    """Whether any entity is available, and what the device does."""
    available: bool | None = None
    tokens: dict[str, None] = {}
    for item in er.async_entries_for_device(registry, device_id):
        if item.platform != ZHA:
            continue
        state = hass.states.get(item.entity_id)
        if state is not None:
            available = bool(available) or state.state != STATE_UNAVAILABLE
        if item.entity_category is not None:
            continue
        token = _DOMAIN_TOKENS.get(item.domain)
        if item.domain in ("sensor", "binary_sensor"):
            token = _CLASS_TOKENS.get(str(item.device_class or item.original_device_class))
        if token is not None:
            tokens[token] = None
        tokens["functional"] = None
    return available, list(tokens)


# -- extended: objects of ZHA in memory ------------------------------------------------------


@dataclass
class _Session:
    """What belongs to one start of ZHA; dropped as a whole with the next one."""

    gateway: Any
    #: Last list object per table and route record. ZHA replaces the object when it read
    #: the table again and keeps it when that failed: the only sign of a new reading.
    objects: dict[tuple[str, str], Any] = field(default_factory=dict)
    frames: deque[ZhaFrame] = field(default_factory=lambda: deque(maxlen=MAX_FRAMES))
    unsubscribe: list[Callable[[], None]] = field(default_factory=list)
    #: Serial interface the frame listener hangs on (Z-Stack only).
    znp: Any = None
    stop_frames: Callable[[], None] | None = None
    #: Parts whose failure is in the log already.
    logged: set[str] = field(default_factory=set)

    def close(self) -> None:
        """Take every listener back."""
        for stop in (*self.unsubscribe, self.stop_frames):
            if stop is None:
                continue
            try:
                stop()
            except Exception:
                _LOGGER.debug("a ZHA listener was already gone", exc_info=True)
        self.unsubscribe.clear()
        self.stop_frames = self.znp = None


class ZhaReader:
    """Reads ZHA once a minute and hands everything to the core."""

    def __init__(
        self, hass: HomeAssistant, entry: ConfigEntry[Any], core: Core, instance_id: str
    ) -> None:
        self.hass = hass
        self.entry = entry
        self.core = core
        self.instance_id = instance_id
        self._session: _Session | None = None
        self._version: str | None = None
        self._version_read = False
        self._was_offline = False
        self._again = False
        self._task: asyncio.Task[None] | None = None
        self._unsubscribe: list[Callable[[], None]] = []

    @property
    def extended(self) -> bool:
        """The user's choice; off unless chosen."""
        return self.entry.options.get(CONF_ZHA_EXTENDED) is True

    @callback
    def start(self) -> None:
        """Read now, every minute and whenever ZHA starts or stops."""
        self._unsubscribe = [
            async_track_time_interval(
                self.hass, self._tick, timedelta(seconds=POLL_INTERVAL_S), name="azd zha"
            ),
            async_dispatcher_connect(self.hass, SIGNAL_CONFIG_ENTRY_CHANGED, self._on_entry),
        ]
        self.request()

    async def async_stop(self) -> None:
        """Stop reading and take all listeners back."""
        for stop in self._unsubscribe:
            stop()
        self._unsubscribe.clear()
        task, self._task = self._task, None
        if task is not None and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        self._close_session()

    @callback
    def request(self) -> None:
        """Read soon; a request during a reading leads to one more."""
        if self._task is not None and not self._task.done():
            self._again = True
            return
        self._task = self.hass.async_create_background_task(self._run(), "azd zha read")

    @callback
    def _tick(self, _now: datetime) -> None:
        self.request()

    @callback
    def _on_entry(self, _change: ConfigEntryChange, entry: ConfigEntry[Any]) -> None:
        if entry.domain != ZHA:
            return
        state = online(self.hass, zha_entry(self.hass))
        if state is not True:
            # Its objects are about to go or gone.
            self._close_session()
        if state is False:
            self._was_offline = True
        self.request()

    async def _run(self) -> None:
        while True:
            self._again = False
            try:
                await self._read()
            except Exception:
                # Never reaches Home Assistant or the other instances of AZD.
                _LOGGER.exception("reading ZHA failed; the next attempt follows in a minute")
            if not self._again:
                return

    async def _read(self) -> None:
        if not self._version_read:
            self._version = await self.hass.async_add_executor_job(zha_version)
            self._version_read = True
        entry = zha_entry(self.hass)
        state = online(self.hass, entry)
        if self._was_offline or state is False:
            # Also an interruption that is over already: the devices settle anew.
            self._was_offline = False
            await self.core.zha.ingest(self.instance_id, self._snapshot(entry, False))
        if state is False:
            return
        if state is None or entry is None:
            await self.core.zha.ingest(self.instance_id, self._snapshot(entry, None))
            return
        snapshot = self._snapshot(entry, True)
        base = registry_devices(self.hass, entry)
        if self.extended:
            read = await self._read_extended(base, snapshot.radio)
            if read is None:
                return  # ZHA was reloaded meanwhile; its signal asked for a new reading
            snapshot = replace(snapshot, **read)
        else:
            self._close_session()
            snapshot = replace(snapshot, devices=list(base.values()))
        await self.core.zha.ingest(self.instance_id, snapshot)
        session = self._session
        if session is not None and session.frames:
            frames = list(session.frames)
            session.frames.clear()
            await self.core.zha.ingest_frames(self.instance_id, frames)

    def _snapshot(self, entry: ConfigEntry[Any] | None, state: bool | None) -> ZhaSnapshot:
        radio = entry.data.get("radio_type") if entry is not None else None
        return ZhaSnapshot(
            online=state,
            extended=self.extended,
            version=self._version,
            version_tested=None if self._version is None else self._version in TESTED_VERSIONS,
            radio=radio if isinstance(radio, str) else None,
        )

    # -- extended -----------------------------------------------------------------------

    async def _read_extended(
        self, base: Mapping[str, Mapping[str, Any]], radio: str | None
    ) -> dict[str, Any] | None:
        """Fields of a snapshot from ZHA's own objects; ``None`` if ZHA was reloaded."""
        missing: set[str] = set()
        try:
            # Loaded only while ZHA runs: its packages are installed then.
            from homeassistant.components.zha.helpers import (  # noqa: PLC0415
                get_zha_gateway_proxy,
            )

            proxy = get_zha_gateway_proxy(self.hass)
            gateway = proxy.gateway
            proxies = list(proxy.device_proxies.values())
        except Exception as err:
            self._close_session()
            _LOGGER.warning("the extended ZHA diagnosis cannot read this version of ZHA: %r", err)
            return {"devices": list(base.values()), "missing": ("gateway",)}
        session = self._session
        if session is None or session.gateway is not gateway:
            self._close_session()
            session = self._session = _Session(gateway)
            self._listen(session, missing)
        coordinator, network = self._network(session, missing)
        self._listen_frames(session, radio, missing)
        devices: list[Mapping[str, Any]] = []
        for number, device in enumerate(proxies):
            if number and number % CHUNK == 0:
                await asyncio.sleep(0)
                if self._session is not session:
                    return None
            item = self._device(session, device, base, radio, missing)
            if item is not None:
                devices.append(item)
        if proxies and not devices:
            devices = list(base.values())
        return {
            "devices": devices,
            "coordinator": coordinator,
            "network": network,
            "missing": tuple(sorted(missing)),
        }

    def _failed(self, session: _Session, missing: set[str], part: str, err: object) -> None:
        missing.add(part)
        if part not in session.logged:
            session.logged.add(part)
            _LOGGER.warning("ZHA %s: %s not readable: %r", self._version, part, err)

    def _network(
        self, session: _Session, missing: set[str]
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        """Coordinator and channel. Single fields only: ``network_info`` also has the keys."""
        try:
            node = session.gateway.state.node_info
            coordinator = {
                "ieee": str(node.ieee),
                "model": node.model,
                "manufacturer": node.manufacturer,
                "version": node.version,
            }
            network = session.gateway.state.network_info
            return coordinator, {
                "channel": int(network.channel),
                "pan_id": int(network.pan_id),
                "extended_pan_id": str(network.extended_pan_id),
            }
        except Exception as err:
            self._failed(session, missing, "network", err)
            return {}, {}

    def _device(
        self,
        session: _Session,
        proxy: Any,
        base: Mapping[str, Mapping[str, Any]],
        radio: str | None,
        missing: set[str],
    ) -> dict[str, Any] | None:
        """One device; a part that fails leaves the others as they are."""
        try:
            info = dict(proxy.zha_device_info)
        except Exception as err:
            self._failed(session, missing, "neighbors", err)
            self._failed(session, missing, "routes", err)
            try:
                info = dict(proxy.device_info)
            except Exception as error:
                self._failed(session, missing, "devices", error)
                return None
        ieee = str(info.get("ieee")).lower()
        known = base.get(ieee) or {}
        info["tokens"] = known.get("tokens") or []
        info["software_build_id"] = known.get("software_build_id")
        for name in ("neighbors", "routes"):
            if name not in info:
                self._failed(session, missing, name, "field missing")
        if "device_type" not in info:
            self._failed(session, missing, "devices", "device_type missing")
        try:
            seen = proxy.device.last_seen
            info["last_seen_ms"] = None if seen is None else int(seen * 1000)
        except Exception as err:
            self._failed(session, missing, "last_seen", err)
        for name in ("neighbors", "routes"):
            try:
                table = getattr(session.gateway.application_controller.topology, name)
                # ``get``: asking a table by key would create an empty entry in ZHA.
                current = table.get(proxy.device.ieee)
            except Exception as err:
                self._failed(session, missing, name, err)
            else:
                info[f"{name}_fresh"] = _is_new(session, (ieee, name), current)
        if radio in ROUTE_RECORD_RADIOS:
            try:
                relays = proxy.device.device.relays
                info["relays"] = None if relays is None else [int(relay) for relay in relays]
            except AttributeError, TypeError, ValueError:
                # Green Power devices have none.
                if info.get("device_type") in ("Router", "EndDevice"):
                    self._failed(session, missing, "route_records", "relays not readable")
            else:
                info["relays_fresh"] = _is_new(session, (ieee, "relays"), relays)
        return info

    def _listen(self, session: _Session, missing: set[str]) -> None:
        """Follow devices joining, leaving and being removed."""

        def joined(event: Any) -> None:
            self._membership(event.device_info.ieee, True)

        def left(event: Any) -> None:
            self._membership(event.ieee, False)

        def removed(event: Any) -> None:
            address = str(event.device_info.ieee).replace(":", "").lower()
            self.core.zha.on_removed(self.instance_id, "0x" + address)

        try:
            session.unsubscribe.append(session.gateway.on_event("device_joined", joined))
            session.unsubscribe.append(session.gateway.on_event("device_left", left))
            session.unsubscribe.append(session.gateway.on_event("device_removed", removed))
        except Exception as err:
            self._failed(session, missing, "joins", err)

    @callback
    def _membership(self, address: Any, joined: bool) -> None:
        ieee = "0x" + str(address).replace(":", "").lower()
        self.entry.async_create_background_task(
            self.hass,
            self.core.zha.on_membership(self.instance_id, ieee, joined=joined),
            "azd zha membership",
        )

    def _listen_frames(self, session: _Session, radio: str | None, missing: set[str]) -> None:
        """Listen to received frames of a Z-Stack coordinator for their last hop.

        The listener only takes four numbers of each frame, never its content. zigpy
        creates the serial interface anew after a lost connection, hence every minute.
        """
        if radio != LAST_HOP_RADIO:
            return
        try:
            znp = session.gateway.application_controller._znp
            if znp is session.znp:
                return
            # Installed with ZHA.
            from zigpy_znp import commands  # noqa: PLC0415

            if session.stop_frames is not None:
                session.stop_frames()
                session.stop_frames = None
            frames, core = session.frames, self.core

            def received(message: Any) -> None:
                try:
                    source, last_hop = message.SrcAddr, message.MacSrcAddr
                    if source is not None and last_hop is not None:
                        radius = message.MsgResultRadius
                        frames.append(
                            ZhaFrame(
                                core.services.clock.now_ms(),
                                int(source),
                                int(last_hop),
                                None if radius is None else int(radius),
                            )
                        )
                except Exception:
                    # Runs inside the radio library: it must never notice.
                    _LOGGER.debug("a received frame could not be read", exc_info=True)

            listener = znp.callback_for_response(
                commands.AF.IncomingMsg.Callback(partial=True), received
            )
            session.stop_frames = lambda: znp.remove_listener(listener)
            session.znp = znp
        except Exception as err:
            self._failed(session, missing, "last_hop", err)

    @callback
    def _close_session(self) -> None:
        if self._session is not None:
            self._session.close()
            self._session = None


def _is_new(session: _Session, key: tuple[str, str], current: Any) -> bool | None:
    """Whether ZHA stored a new object since the last reading (``None``: first reading)."""
    known = key in session.objects
    before = session.objects.get(key)
    session.objects[key] = current
    if not known:
        return None
    return current is not None and current is not before


def extended_readable(hass: HomeAssistant) -> bool | None:
    """Whether the extended diagnosis can read this ZHA; ``None`` while ZHA is not running.

    Reads each needed object once; nothing is kept and nothing is listened to.
    """
    if online(hass, zha_entry(hass)) is not True:
        return None
    try:
        from homeassistant.components.zha.helpers import (  # noqa: PLC0415
            get_zha_gateway_proxy,
        )

        proxy = get_zha_gateway_proxy(hass)
        proxies = list(proxy.device_proxies.values())
        for device in proxies[:1]:
            if "device_type" not in device.zha_device_info:
                return False
    except Exception:
        _LOGGER.warning("this version of ZHA cannot be read by AZD", exc_info=True)
        return False
    return True
