"""Diagnostic events in Home Assistant.

Per entry:

* every stored diagnostic event of the instance is fired as ``azd_event`` on the HA
  event bus (for automations; unfiltered, without measurements);
* the core's :class:`Notifier` filters, groups and rate-limits the events by the
  options of the entry; each resulting notification is fired as ``azd_notification``
  and, when enabled, shown as a persistent notification (one slot per instance and
  event type, so a newer one replaces the older);
* the cool-down survives restarts and reloads (``notification_store``);
* open infrastructure problems (coordinator hangs, mass outage, host transport,
  Zigbee2MQTT offline) are Repairs issues while they last.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.components.logbook import async_log_entry
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.translation import async_get_translations

from .azd_core.automation import Notification, Notifier, parse_notification_settings
from .azd_core.model import DiagnosticEvent, EventType
from .azd_core.runtime import Core
from .const import CONF_NOTIFICATIONS, DOMAIN, EVENT_DIAGNOSTIC, EVENT_NOTIFICATION, ISSUE_INCIDENT
from .hub import instance_name
from .notification_store import NotificationCooldowns
from .notification_texts import event_summary, language, text

_LOGGER = logging.getLogger(__name__)

#: HA-only option: also show a persistent notification (the bus event always fires).
CONF_PERSISTENT = "persistent"
#: Open incidents that are a Repairs issue (AZD's own capture problems are not: they
#: have the collector hint and are no fault of the Zigbee network).
REPAIR_KINDS = (
    "coordinator_unresponsive",
    "mass_outage",
    "host_transport",
    "z2m_offline",
    "zha_offline",
)
_INCIDENT_TYPES = frozenset(
    {
        EventType.INFRASTRUCTURE_PROBLEM,
        EventType.MASS_OUTAGE,
        EventType.COMMUNICATION_INTERRUPTED,
        EventType.Z2M_RESTARTED,
        EventType.ZHA_RESTARTED,
        EventType.STABILIZED,
    }
)
#: Events that also go into the HA logbook, in the HA language (real test 2026-12-23).
#: Not the frequent per-device ones (ratings, tests, capabilities): the logbook shows
#: what happened to the network and to AZD's capture, the panel shows the rest.
LOGBOOK_TYPES = frozenset(
    {
        EventType.INFRASTRUCTURE_PROBLEM,
        EventType.MASS_OUTAGE,
        EventType.COMMUNICATION_INTERRUPTED,
        EventType.Z2M_RESTARTED,
        EventType.ZHA_RESTARTED,
        EventType.STABILIZED,
        EventType.DATA_GAP,
        EventType.COLLECTOR_RESTARTED,
        EventType.COORDINATOR_RESET,
        EventType.RECORDING_STOPPED,
        EventType.TRANSPORT_FAILURE,
        EventType.PLANNED_INTERRUPTION,
        EventType.CAPTURE_DISTURBED,
        EventType.RECOVERY_ACTION,
        EventType.FIRMWARE_CHANGED,
    }
)
#: Lines of event summaries in a persistent notification.
MAX_LINES = 10


def notification_options(entry: ConfigEntry[Any]) -> dict[str, Any]:
    """Stored notification options of an entry (empty: defaults)."""
    raw = entry.options.get(CONF_NOTIFICATIONS)
    return dict(raw) if isinstance(raw, Mapping) else {}


def core_settings(options: Mapping[str, Any]) -> Any:
    """Core settings from the options; invalid stored values fall back to defaults."""
    raw = {k: v for k, v in options.items() if k != CONF_PERSISTENT}
    try:
        return parse_notification_settings(raw)
    except ValueError as err:
        _LOGGER.warning("stored notification options ignored (%s); using defaults", err)
        return parse_notification_settings(None)


def _iso(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000, UTC).isoformat()


class EntryNotifications:
    """Bus events, notifications and Repairs of one entry."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry: ConfigEntry[Any],
        core: Core,
        cooldowns: NotificationCooldowns | None = None,
    ) -> None:
        self.hass = hass
        self.entry = entry
        self.core = core
        self.instance_id: str = entry.runtime_data
        options = notification_options(entry)
        self.persistent = bool(options.get(CONF_PERSISTENT, True))
        self.notifier = Notifier(core_settings(options))
        # A restart or reload keeps the cool-down of what was notified last.
        self._cooldowns = cooldowns
        if cooldowns is not None:
            self.notifier.restore_sent_times(cooldowns.get(entry.entry_id), self._now())
        self._timer: Callable[[], None] | None = None
        self._timer_at: int | None = None
        self._unsubscribe = core.services.events.subscribe(self._on_event)
        self.sync_repairs()

    @callback
    def update_options(self) -> None:
        """Options changed: new filter and window apply to future events."""
        options = notification_options(self.entry)
        self.persistent = bool(options.get(CONF_PERSISTENT, True))
        self.notifier.update(core_settings(options))
        self._schedule()

    @callback
    def stop(self, *, remove_issues: bool = False) -> None:
        """Entry unloads; with ``remove_issues`` (entry removed) its Repairs go too.

        Groups still waiting for their window or cool-down are dropped (logged).
        """
        if pending := self.notifier.pending():
            _LOGGER.info(
                "%s: %d pending notification group(s) dropped on unload",
                instance_name(self.entry),
                pending,
            )
        self._unsubscribe()
        self._cancel_timer()
        if remove_issues:
            for kind in REPAIR_KINDS:
                ir.async_delete_issue(self.hass, DOMAIN, self._issue_id(kind))

    def _now(self) -> int:
        return self.core.services.clock.now_ms()

    @callback
    def _on_event(self, event: DiagnosticEvent) -> None:
        if event.instance_id != self.instance_id:
            return
        self.hass.bus.async_fire(
            EVENT_DIAGNOSTIC,
            {
                **event.to_dict(),
                "config_entry_id": self.entry.entry_id,
                "instance_name": instance_name(self.entry),
            },
        )
        if event.type in LOGBOOK_TYPES:
            async_log_entry(
                self.hass,
                f"AZD {instance_name(self.entry)}",
                event_summary(event, language(self.hass.config.language)),
                DOMAIN,
            )
        if event.type in _INCIDENT_TYPES:
            self.sync_repairs()
        self.notifier.add(event, self._now())
        self._schedule()

    # -- flushing ---------------------------------------------------------------------

    @callback
    def _cancel_timer(self) -> None:
        if self._timer is not None:
            self._timer()
            self._timer = None
            self._timer_at = None

    @callback
    def _schedule(self) -> None:
        due = self.notifier.next_due()
        if due is None:
            self._cancel_timer()
            return
        if self._timer is not None and self._timer_at == due:
            return
        self._cancel_timer()
        delay = max(0.0, (due - self._now()) / 1000)
        self._timer_at = due
        self._timer = async_call_later(self.hass, delay, self._flush)

    async def _flush(self, _now: Any = None) -> None:
        self._timer = None
        self._timer_at = None
        sent = self.notifier.flush(self._now())
        for notification in sent:
            await self._deliver(notification)
        if sent and self._cooldowns is not None:
            self._cooldowns.update(self.entry.entry_id, self.notifier.sent_times())
        self._schedule()

    async def _deliver(self, notification: Notification) -> None:
        data = notification.to_dict()
        mirror = self.core.inventory(self.instance_id)
        names = {ieee: mirror.name_of(ieee) or ieee for ieee in notification.devices}
        self.hass.bus.async_fire(
            EVENT_NOTIFICATION,
            {
                **data,
                "device_names": [names[i] for i in notification.devices],
                "config_entry_id": self.entry.entry_id,
                "instance_name": instance_name(self.entry),
            },
        )
        if self.persistent:
            title, message = await self._texts(notification, names)
            persistent_notification.async_create(
                self.hass,
                message,
                title=title,
                notification_id=f"{DOMAIN}_{self.entry.entry_id}_{notification.type}",
            )

    async def _texts(self, notification: Notification, names: Mapping[str, str]) -> tuple[str, str]:
        """Title and Markdown body in the HA language (German or English).

        Type and severity names come from the option selectors; the rest, event
        summaries included, from :mod:`.notification_texts`.
        """
        lang = language(self.hass.config.language)
        selectors = await async_get_translations(
            self.hass, self.hass.config.language, "selector", [DOMAIN]
        )
        label = selectors.get(
            f"component.{DOMAIN}.selector.notification_types.options.{notification.type}",
            notification.type,
        )
        severity = selectors.get(
            f"component.{DOMAIN}.selector.min_severity.options.{notification.severity}",
            notification.severity,
        )
        title = text(lang, "title", instance=instance_name(self.entry), type=label)
        lines = [
            text(
                lang,
                "header",
                count=notification.count,
                severity=severity,
                first=_iso(notification.first_at),
                last=_iso(notification.last_at),
            ),
            "",
        ]
        shown = notification.events[:MAX_LINES]
        if len(shown) == len(notification.summaries[:MAX_LINES]):
            lines.extend(f"- {event_summary(event, lang)}" for event in shown)
        else:
            lines.extend(f"- {summary}" for summary in notification.summaries[:MAX_LINES])
        if notification.count > len(notification.summaries[:MAX_LINES]):
            lines.append(
                text(
                    lang,
                    "more",
                    count=notification.count - len(notification.summaries[:MAX_LINES]),
                )
            )
        if notification.devices:
            lines.extend(["", text(lang, "devices", devices=", ".join(names.values()))])
        return title, "\n".join(lines)

    # -- Repairs ------------------------------------------------------------------------

    def _issue_id(self, kind: str) -> str:
        return f"{ISSUE_INCIDENT}_{self.entry.entry_id}_{kind}"

    @callback
    def sync_repairs(self) -> None:
        """One Repairs issue per open infrastructure problem; closed ones are removed."""
        incidents = self.core.infrastructure.monitor.state(self.instance_id).incidents
        for kind in REPAIR_KINDS:
            incident = incidents.get(kind)
            if incident is None:
                ir.async_delete_issue(self.hass, DOMAIN, self._issue_id(kind))
                continue
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                self._issue_id(kind),
                is_fixable=False,
                severity=ir.IssueSeverity.ERROR
                if kind in ("coordinator_unresponsive", "mass_outage")
                else ir.IssueSeverity.WARNING,
                translation_key=f"incident_{kind}",
                translation_placeholders={
                    "name": instance_name(self.entry),
                    "since": _iso(incident.started_at),
                    "devices": str(len(incident.devices)),
                },
            )
