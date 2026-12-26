"""Setup dialog: Zigbee2MQTT (automatic or manual base topic) or ZHA.

* Automatic: uses the HA MQTT integration without own credentials and offers every
  Zigbee2MQTT instance that announces itself with a retained ``bridge/info``.
* MQTT discovery: HA itself notices new instances (``mqtt`` topics in the manifest).
* Manual: enter the base topic. A topic without a bridge info answer is reported once;
  submitting it again sets it up anyway (Zigbee2MQTT may simply be offline).
* ZHA: offered only if ZHA is set up in Home Assistant, which has at most one ZHA network.
  Without the MQTT integration it is the only choice. Nothing in ZHA is changed.
One config entry per instance; the base topic is the unique id (``zha:network`` for ZHA).
"""

from __future__ import annotations

import json
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import probatio as vol  # HA 2026.11+: API-compatible successor of voluptuous
from homeassistant.components import mqtt
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigEntryState,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.selector import (
    BooleanSelector,
    DeviceSelector,
    EntitySelector,
    EntitySelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
)
from homeassistant.helpers.service_info.mqtt import MqttServiceInfo
from homeassistant.helpers.storage import Store

from .azd_core.api import ApiInputError, ApiUnavailableError
from .azd_core.automation.notifications import (
    LIMITS,
    SEVERITIES,
    parse_notification_settings,
)
from .azd_core.backend import Backend
from .azd_core.discovery import base_topic_of
from .azd_core.infrastructure import medium as medium_mod
from .azd_core.infrastructure.host_card import ROLE_DOMAINS, ROLES, suggest_roles
from .azd_core.model import EventType
from .azd_core.ports import DiscoveredInstance
from .azd_core.profiles.former import FormerConfigError
from .azd_core.zha import ZHA_NETWORK_KEY
from .const import (
    CONF_BACKEND,
    CONF_BASE_TOPIC,
    CONF_COORDINATOR_DEVICE,
    CONF_COORDINATOR_ENTITIES,
    CONF_ENTITY_DEVICES,
    CONF_INSTANCE_ID,
    CONF_NOTIFICATIONS,
    CONF_SHOW_IN_SIDEBAR,
    CONF_ZHA_EXTENDED,
    DATABASE_PATH,
    DOMAIN,
    MAX_ENTITY_DEVICES,
    SETTINGS_STORE_KEY,
)
from .coordinator_entities import assignment, device_entities, to_registry_ids
from .former import async_former_exists, async_read_former, former_base_topic
from .hub import HUB_KEY, is_zha
from .instance_removal import async_reusable_instance
from .notifications import CONF_PERSISTENT, core_settings, notification_options
from .panel import show_in_sidebar
from .transport import discover_instances
from .zha import extended_readable, zha_entry

DISCOVERY_TIMEOUT_S = 3.0
DEFAULT_BASE_TOPIC = "zigbee2mqtt"
MAX_NAME = 100


def valid_base_topic(value: object) -> str | None:
    """The trimmed topic if it is a usable base topic, else ``None``."""
    if not isinstance(value, str):
        return None
    topic = value.strip()
    if not topic or topic != topic.strip("/") or any(c in topic for c in "+#") or len(topic) > 200:
        return None
    return topic


def _is_object(payload: bytes | bytearray | str) -> bool:
    try:
        return isinstance(json.loads(payload), dict)
    except ValueError, RecursionError:
        return False


def _label(info: DiscoveredInstance) -> str:
    details = ", ".join(p for p in (info.version and f"Z2M {info.version}", info.coordinator) if p)
    return f"{info.base_topic} ({details})" if details else info.base_topic


def _extended_error(hass: HomeAssistant) -> str | None:
    """Why the extended ZHA diagnosis cannot be turned on now."""
    readable = extended_readable(hass)
    if readable is None:
        return "zha_not_running"
    return None if readable else "zha_unreadable"


def _lines(items: list[str], limit: int = 20) -> str:
    """Markdown list for a dialog; long lists end with the number left out."""
    lines = [f"- {item}" for item in items[:limit]]
    if len(items) > limit:
        lines.append(f"- … (+{len(items) - limit})")
    return "\n".join(lines) or "-"


@dataclass(frozen=True)
class _Pending:
    """An entry about to be created."""

    base: str
    title: str
    data: dict[str, Any]
    options: dict[str, Any]


class AzdConfigFlow(ConfigFlow, domain=DOMAIN):
    """Config flow of Advanced Zigbee Diagnostics."""

    VERSION = 1

    def __init__(self) -> None:
        """Start without findings."""
        self._found: dict[str, DiscoveredInstance] = {}
        self._discovered: str | None = None
        self._nothing_found = False
        #: Manual topic the user confirmed although no instance answered on it.
        self._unanswered: str | None = None
        #: Entry waiting for the retention question of the first setup.
        self._pending: _Pending | None = None
        self._retention: dict[str, Any] | None = None

    async def _mqtt_ready(self) -> bool:
        return await mqtt.async_wait_for_mqtt_client(self.hass)

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Choose automatic or manual setup, or ZHA where it is set up."""
        zha = zha_entry(self.hass) is not None
        if zha:
            configured = {entry.unique_id for entry in self._async_current_entries()}
            zha = ZHA_NETWORK_KEY not in configured
        if not await self._mqtt_ready():
            return await self.async_step_zha() if zha else self.async_abort(reason="mqtt_missing")
        if zha:
            return self.async_show_menu(step_id="source", menu_options=["auto", "manual", "zha"])
        return self.async_show_menu(step_id="user", menu_options=["auto", "manual"])

    async def async_step_source(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """The menu with ZHA; same as the start."""
        return await self.async_step_user()

    async def async_step_zha(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Add the ZHA network: what works with it, and the extended diagnosis."""
        await self.async_set_unique_id(ZHA_NETWORK_KEY, raise_on_progress=False)
        self._abort_if_unique_id_configured()
        if zha_entry(self.hass) is None:
            return self.async_abort(reason="zha_missing")
        errors: dict[str, str] = {}
        extended = bool(user_input and user_input.get(CONF_ZHA_EXTENDED))
        if user_input is not None:
            error = _extended_error(self.hass) if extended else None
            if error is None:
                return await self._create(
                    ZHA_NETWORK_KEY,
                    "ZHA",
                    {CONF_BACKEND: Backend.ZHA.value},
                    {CONF_ZHA_EXTENDED: extended},
                )
            errors[CONF_ZHA_EXTENDED] = error
        schema = vol.Schema({vol.Required(CONF_ZHA_EXTENDED, default=extended): BooleanSelector()})
        return self.async_show_form(step_id="zha", data_schema=schema, errors=errors)

    async def async_step_auto(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Offer the instances found through HA MQTT."""
        if user_input is not None:
            base = user_input[CONF_BASE_TOPIC]
            return await self._create(base, base)
        configured = {entry.unique_id for entry in self._async_current_entries()}
        found = await discover_instances(self.hass, DISCOVERY_TIMEOUT_S)
        self._found = {i.base_topic: i for i in found if i.base_topic not in configured}
        if not self._found:
            self._nothing_found = True
            return await self.async_step_manual()
        options = [SelectOptionDict(value=t, label=_label(i)) for t, i in self._found.items()]
        schema = vol.Schema(
            {
                vol.Required(CONF_BASE_TOPIC): SelectSelector(
                    SelectSelectorConfig(options=options, mode=SelectSelectorMode.LIST)
                )
            }
        )
        return self.async_show_form(step_id="auto", data_schema=schema)

    async def async_step_manual(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Enter the base topic by hand."""
        errors: dict[str, str] = {}
        if user_input is not None:
            base = valid_base_topic(user_input.get(CONF_BASE_TOPIC))
            name = str(user_input.get("name") or "").strip()[:MAX_NAME]
            if base is None:
                errors[CONF_BASE_TOPIC] = "invalid_topic"
            else:
                await self.async_set_unique_id(base, raise_on_progress=False)
                self._abort_if_unique_id_configured()
                if self._nothing_found or base == self._unanswered or await self._answers(base):
                    return await self._create(base, name or base)
                self._unanswered = base
                errors[CONF_BASE_TOPIC] = "no_answer"
        # Switching from the former project: its base topic is the likely one.
        default = (
            (user_input or {}).get(CONF_BASE_TOPIC)
            or former_base_topic(self.hass)
            or DEFAULT_BASE_TOPIC
        )
        schema = vol.Schema(
            {
                vol.Required(CONF_BASE_TOPIC, default=default): str,
                vol.Optional("name"): str,
            }
        )
        if self._nothing_found and not errors:
            errors["base"] = "nothing_found"
        return self.async_show_form(step_id="manual", data_schema=schema, errors=errors)

    async def _answers(self, base: str) -> bool:
        """Whether a Zigbee2MQTT instance announces itself on ``base``."""
        found = await discover_instances(self.hass, DISCOVERY_TIMEOUT_S)
        return any(info.base_topic == base for info in found)

    async def async_step_mqtt(self, discovery_info: MqttServiceInfo) -> ConfigFlowResult:
        """HA noticed a Zigbee2MQTT instance by its bridge info message."""
        base = base_topic_of(discovery_info.topic)
        if base is None or valid_base_topic(base) is None or not _is_object(discovery_info.payload):
            # An empty retained payload means the instance is gone.
            return self.async_abort(reason="invalid_discovery_info")
        await self.async_set_unique_id(base)
        self._abort_if_unique_id_configured()
        self._discovered = base
        self.context["title_placeholders"] = {"name": base}
        return await self.async_step_confirm()

    async def async_step_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Confirm a discovered instance."""
        assert self._discovered is not None
        if user_input is not None:
            return await self._create(self._discovered, self._discovered)
        return self.async_show_form(
            step_id="confirm", description_placeholders={"base_topic": self._discovered}
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Change the base topic; the instance id (and its history) stays."""
        entry = self._get_reconfigure_entry()
        if is_zha(entry):
            return self.async_abort(reason="zha_no_base_topic")
        errors: dict[str, str] = {}
        if user_input is not None:
            base = valid_base_topic(user_input.get(CONF_BASE_TOPIC))
            if base is None:
                errors[CONF_BASE_TOPIC] = "invalid_topic"
            else:
                await self.async_set_unique_id(base)
                if base != entry.unique_id:
                    self._abort_if_unique_id_configured()
                return self.async_update_reload_and_abort(
                    entry, unique_id=base, data_updates={CONF_BASE_TOPIC: base}
                )
        schema = vol.Schema(
            {vol.Required(CONF_BASE_TOPIC, default=entry.data[CONF_BASE_TOPIC]): str}
        )
        return self.async_show_form(step_id="reconfigure", data_schema=schema, errors=errors)

    async def _create(
        self,
        base: str,
        title: str,
        data: Mapping[str, Any] | None = None,
        options: Mapping[str, Any] | None = None,
    ) -> ConfigFlowResult:
        # A pending discovery of the same instance must not block the user's own
        # setup; HA aborts it once this entry exists.
        await self.async_set_unique_id(base, raise_on_progress=False)
        self._abort_if_unique_id_configured()
        pending = _Pending(base, title, dict(data or {}), dict(options or {}))
        question = await self._retention_question()
        if question is not None:
            self._pending, self._retention = pending, question
            return await self.async_step_storage()
        return await self._finish(pending)

    async def _finish(self, new: _Pending) -> ConfigFlowResult:
        data = {
            CONF_BASE_TOPIC: new.base,
            CONF_INSTANCE_ID: await self._instance_id(new.base),
            **new.data,
        }
        return self.async_create_entry(title=new.title, data=data, options=new.options)

    async def _instance_id(self, base: str) -> str:
        """The id a removed instance with this base topic left its data under, so the
        instance carries on with it; otherwise a new one."""
        try:
            kept = await async_reusable_instance(self.hass, base)
        except Exception:  # only a note; a new instance is always possible
            kept = None
        return kept or str(uuid.uuid4())

    async def _retention_question(self) -> dict[str, Any] | None:
        """Retention question of the very first setup on an SD card or unsure medium.

        Asked only while no AZD entry exists, no core runs and no storage settings were
        saved before; never changes anything by itself.
        """
        if self._async_current_entries(include_ignore=False) or DOMAIN in self.hass.data:
            return None
        store: Store[dict[str, Any]] = Store(self.hass, 1, SETTINGS_STORE_KEY)
        stored = await store.async_load()
        if stored and "storage" in stored:
            return None
        path = self.hass.config.path(*DATABASE_PATH)
        found = await self.hass.async_add_executor_job(medium_mod.detect, path)
        return medium_mod.setup_retention(found)

    async def async_step_storage(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Raw data retention, preselected shorter on an SD card or unsure medium."""
        assert self._pending is not None
        assert self._retention is not None
        choices = [str(h) for h in self._retention["choices"]]
        if user_input is not None:
            hours = int(user_input["raw_retention_hours"])
            store: Store[dict[str, Any]] = Store(self.hass, 1, SETTINGS_STORE_KEY)
            stored = await store.async_load() or {}
            storage = dict(stored.get("storage") or {})
            storage["raw_retention_hours"] = hours
            # Writing less often is what saves an SD card; only with the user's tick.
            if user_input.get("write_less_often"):
                storage["flush_interval_s"] = int(self._retention["flush_interval_s"])
            await store.async_save({**stored, "storage": storage})
            return await self._finish(self._pending)
        schema = vol.Schema(
            {
                vol.Required(
                    "raw_retention_hours", default=str(self._retention["suggested"])
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=choices,
                        mode=SelectSelectorMode.LIST,
                        translation_key="raw_retention_hours",
                    )
                ),
                vol.Required("write_less_often", default=True): BooleanSelector(),
            }
        )
        return self.async_show_form(
            step_id="storage",
            data_schema=schema,
            description_placeholders={
                "minutes": str(round(int(self._retention["flush_interval_s"]) / 60))
            },
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> AzdOptionsFlow:
        """Options: display name."""
        return AzdOptionsFlow()


#: Options kept when another part of the options is saved.
_KEPT_OPTIONS = (CONF_ENTITY_DEVICES, CONF_NOTIFICATIONS, CONF_ZHA_EXTENDED)
#: Event types only one of the backends has; the other one does not offer them.
_ZIGBEE2MQTT_TYPES = frozenset({EventType.Z2M_RESTARTED, EventType.COLLECTOR_RESTARTED})
_ZHA_TYPES = frozenset({EventType.ZHA_RESTARTED})


class AzdOptionsFlow(OptionsFlow):
    """General (name, sidebar, coordinator card), entities and notifications."""

    def __init__(self) -> None:
        """Start without pending input."""
        self._data: dict[str, Any] = {}

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Choose the part of the options."""
        menu = ["general", "entities", "notifications"]
        if is_zha(self.config_entry):
            menu.append("zha")
        elif await async_former_exists(self.hass):
            menu.append("former")
        return self.async_show_menu(step_id="init", menu_options=menu)

    async def async_step_zha(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Turn the extended ZHA diagnosis on or off; on only if it can read this ZHA."""
        current = self.config_entry.options.get(CONF_ZHA_EXTENDED) is True
        errors: dict[str, str] = {}
        if user_input is not None:
            chosen = bool(user_input.get(CONF_ZHA_EXTENDED))
            error = _extended_error(self.hass) if chosen and not current else None
            if error is None:
                options = {**self.config_entry.options, CONF_ZHA_EXTENDED: chosen}
                return self.async_create_entry(data=options)
            errors[CONF_ZHA_EXTENDED], current = error, chosen
        schema = vol.Schema({vol.Required(CONF_ZHA_EXTENDED, default=current): BooleanSelector()})
        return self.async_show_form(step_id="zha", data_schema=schema, errors=errors)

    async def async_step_former(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Take over thresholds, profiles and exclusions of the former project.

        Shows what would be taken over first; only a confirmed submit saves. The former
        project's files are only read.
        """
        hub = self.hass.data.get(HUB_KEY)
        if hub is None or self.config_entry.entry_id not in hub.entries:
            return self.async_abort(reason="not_loaded")
        try:
            former = await async_read_former(self.hass)
        except FormerConfigError as err:
            return self.async_abort(
                reason="former_unreadable", description_placeholders={"reason": str(err)}
            )
        if former is None:
            return self.async_abort(reason="former_not_found")
        apply = bool(user_input and user_input.get("confirm"))
        params = {"instance_id": self.config_entry.runtime_data, "former": former, "apply": apply}
        try:
            result = await hub.core.profiles.cmd_import_former(params)
        except ApiInputError as err:
            return self.async_abort(
                reason="former_invalid", description_placeholders={"reason": str(err)[:1000]}
            )
        except ApiUnavailableError as err:
            return self.async_abort(
                reason="former_invalid", description_placeholders={"reason": str(err)}
            )
        if user_input is not None:
            if not apply:
                return self.async_abort(reason="former_cancelled")
            return self.async_create_entry(data=dict(self.config_entry.options))
        taken = result["taken"]
        skipped = result["skipped"]
        placeholders = {
            "settings": str(taken["settings"]),
            "profiles": str(taken["profiles"]),
            "devices": str(taken["devices"]),
            "skipped": _lines(skipped),
            "renamed": _lines([f"{old} -> {new}" for old, new in result["renamed"].items()]),
            "former_topic": former_base_topic(self.hass) or "-",
            "topic": self.config_entry.data[CONF_BASE_TOPIC],
        }
        schema = vol.Schema({vol.Required("confirm", default=False): BooleanSelector()})
        return self.async_show_form(
            step_id="former", data_schema=schema, description_placeholders=placeholders
        )

    def _kept(self) -> dict[str, Any]:
        return {k: v for k, v in self.config_entry.options.items() if k in _KEPT_OPTIONS}

    async def async_step_entities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Devices with own diagnostic entities (none unless chosen)."""
        hub = self.hass.data.get(HUB_KEY)
        if hub is None or self.config_entry.entry_id not in hub.entries:
            return self.async_abort(reason="not_loaded")
        mirror = hub.core.inventory(self.config_entry.runtime_data)
        current = self.config_entry.options.get(CONF_ENTITY_DEVICES) or {}
        known: dict[str, dict[str, Any]] = {
            ieee: {"name": str(d.get("name") or ieee), "router": d.get("type") == "Router"}
            for ieee, d in mirror.devices.items()
            if d.get("type") != "Coordinator"
        }
        # Chosen devices stay selectable even while the inventory is missing.
        for ieee, info in current.items() if isinstance(current, dict) else ():
            known.setdefault(ieee, info)
        errors: dict[str, str] = {}
        if user_input is not None:
            chosen = [i for i in user_input.get(CONF_ENTITY_DEVICES) or [] if i in known]
            if len(chosen) > MAX_ENTITY_DEVICES:
                errors[CONF_ENTITY_DEVICES] = "too_many_devices"
            else:
                options = {
                    **self.config_entry.options,
                    CONF_ENTITY_DEVICES: {ieee: known[ieee] for ieee in chosen},
                }
                return self.async_create_entry(data=options)
        choices = [
            SelectOptionDict(value=ieee, label=f"{info['name']} ({ieee})")
            for ieee, info in sorted(known.items(), key=lambda item: str(item[1]["name"]).lower())
        ]
        schema = vol.Schema(
            {
                vol.Optional(CONF_ENTITY_DEVICES, default=list(current)): SelectSelector(
                    SelectSelectorConfig(
                        options=choices, multiple=True, mode=SelectSelectorMode.DROPDOWN
                    )
                )
            }
        )
        return self.async_show_form(
            step_id="entities",
            data_schema=schema,
            errors=errors,
            description_placeholders={"max": str(MAX_ENTITY_DEVICES)},
        )

    async def async_step_notifications(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Which events become a notification, with cool-down and summary window."""
        errors: dict[str, str] = {}
        if user_input is not None:
            raw = {
                "enabled": bool(user_input.get("enabled", True)),
                "types": list(user_input.get("types") or []),
                "min_severity": user_input.get("min_severity"),
                "cooldown_min": int(user_input.get("cooldown_min", 0)),
                "window_s": int(user_input.get("window_s", 0)),
            }
            try:
                settings = parse_notification_settings(raw)
            except ValueError:
                errors["base"] = "invalid_notifications"
            else:
                stored = {
                    **settings.to_dict(),
                    CONF_PERSISTENT: bool(user_input.get(CONF_PERSISTENT, True)),
                }
                options = {**self.config_entry.options, CONF_NOTIFICATIONS: stored}
                return self.async_create_entry(data=options)
        current_raw = notification_options(self.config_entry)
        current = core_settings(current_raw)
        hidden = _ZIGBEE2MQTT_TYPES if is_zha(self.config_entry) else _ZHA_TYPES
        numbers = {
            key: NumberSelector(
                NumberSelectorConfig(
                    min=low,
                    max=high,
                    step=1,
                    mode=NumberSelectorMode.BOX,
                    unit_of_measurement="min" if key == "cooldown_min" else "s",
                )
            )
            for key, (low, high) in LIMITS.items()
        }
        schema = vol.Schema(
            {
                vol.Optional("enabled", default=current.enabled): BooleanSelector(),
                vol.Optional(
                    CONF_PERSISTENT, default=bool(current_raw.get(CONF_PERSISTENT, True))
                ): BooleanSelector(),
                vol.Optional("types", default=sorted(current.types - hidden)): SelectSelector(
                    SelectSelectorConfig(
                        options=sorted(t.value for t in EventType if t not in hidden),
                        multiple=True,
                        mode=SelectSelectorMode.DROPDOWN,
                        translation_key="notification_types",
                    )
                ),
                vol.Optional("min_severity", default=current.min_severity): SelectSelector(
                    SelectSelectorConfig(
                        options=list(SEVERITIES),
                        mode=SelectSelectorMode.LIST,
                        translation_key="min_severity",
                    )
                ),
                vol.Optional("cooldown_min", default=current.cooldown_min): numbers["cooldown_min"],
                vol.Optional("window_s", default=current.window_s): numbers["window_s"],
            }
        )
        return self.async_show_form(step_id="notifications", data_schema=schema, errors=errors)

    async def async_step_general(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Name, sidebar and optionally the HA device of the coordinator board."""
        errors: dict[str, str] = {}
        if user_input is not None:
            name = str(user_input.get("name") or "").strip()[:MAX_NAME]
            show = bool(user_input.get(CONF_SHOW_IN_SIDEBAR, True))
            data: dict[str, Any] = {**self._kept(), CONF_SHOW_IN_SIDEBAR: show}
            if name:
                data["name"] = name
            device = user_input.get(CONF_COORDINATOR_DEVICE)
            if not device:
                self._apply_sidebar(show)
                return self.async_create_entry(data=data)
            if device_entities(self.hass, device):
                self._data = {**data, CONF_COORDINATOR_DEVICE: device}
                return await self.async_step_coordinator()
            errors[CONF_COORDINATOR_DEVICE] = "no_entities"
        current = self.config_entry.options.get("name") or self.config_entry.title
        # The default shows what the panel actually does: one setting for all loaded
        # entries (panel.show_in_sidebar), not only this entry's own value.
        loaded = [
            entry
            for entry in self.hass.config_entries.async_entries(DOMAIN)
            if entry.state is ConfigEntryState.LOADED
        ]
        show_now = show_in_sidebar(loaded or [self.config_entry])
        device_now = self.config_entry.options.get(CONF_COORDINATOR_DEVICE)
        schema = vol.Schema(
            {
                vol.Optional("name", default=current): str,
                vol.Optional(CONF_SHOW_IN_SIDEBAR, default=show_now): bool,
                vol.Optional(
                    CONF_COORDINATOR_DEVICE, description={"suggested_value": device_now}
                ): DeviceSelector(),
            }
        )
        return self.async_show_form(step_id="general", data_schema=schema, errors=errors)

    async def async_step_coordinator(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Entity per role; proposed from the device, the board temperature only by hand."""
        device = self._data[CONF_COORDINATOR_DEVICE]
        entities = device_entities(self.hass, device)
        by_role = {
            role: sorted(e.entity_id for e in entities if e.domain in ROLE_DOMAINS[role])
            for role in ROLES
        }
        if user_input is not None:
            chosen = {
                role: user_input[role]
                for role in ROLES
                if isinstance(user_input.get(role), str) and user_input[role] in by_role[role]
            }
            self._apply_sidebar(self._data[CONF_SHOW_IN_SIDEBAR])
            return self.async_create_entry(
                data={**self._data, CONF_COORDINATOR_ENTITIES: to_registry_ids(self.hass, chosen)}
            )
        if device == self.config_entry.options.get(CONF_COORDINATOR_DEVICE):
            defaults = assignment(self.hass, self.config_entry)
        else:
            defaults = suggest_roles(entities)
        fields: dict[Any, Any] = {}
        for role in ROLES:
            if not by_role[role]:
                continue
            fields[vol.Optional(role, description={"suggested_value": defaults.get(role)})] = (
                EntitySelector(EntitySelectorConfig(include_entities=by_role[role]))
            )
        return self.async_show_form(step_id="coordinator", data_schema=vol.Schema(fields))

    def _apply_sidebar(self, show: bool) -> None:
        """One panel serves all entries: keep the sidebar option equal on all of them."""
        for other in self.hass.config_entries.async_entries(DOMAIN):
            if other.entry_id != self.config_entry.entry_id and (
                other.options.get(CONF_SHOW_IN_SIDEBAR, True) is not show
            ):
                self.hass.config_entries.async_update_entry(
                    other, options={**other.options, CONF_SHOW_IN_SIDEBAR: show}
                )
