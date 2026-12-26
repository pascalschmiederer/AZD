"""Texts of the persistent notifications in German and English.

The core writes English event summaries; a notification shows a text in the language of
Home Assistant, built from the event type and its details like the event history of the
interface does. These texts live here and not in the ``exceptions`` translation
category, which is meant for errors. Unknown types and details fall back to the
English summary of the core, so nothing is lost. Placeholders use ``str.format``.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .azd_core.model import DiagnosticEvent

#: Text per language and key; both languages have the same keys (checked by a test).
TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "title": "AZD {instance}: {type}",
        "header": "{count} event(s), severity {severity}, {first} to {last} (UTC).",
        "more": "… and {count} more (see the AZD event history).",
        "devices": "Devices: {devices}",
        "incident_start": "Start: {text}.",
        "incident_end": "Over after {duration}: {text}.",
        "kind.coordinator_unresponsive": "coordinator not responding",
        "kind.mass_outage": "{count} devices offline together",
        "kind.host_transport": "host or integration problem",
        "kind.z2m_offline": "Zigbee2MQTT not reachable",
        "kind.zha_offline": "ZHA not running",
        "kind.capture_disturbed": "no data reaching AZD",
        "z2m_restarted": "Zigbee2MQTT is online again after an interruption.",
        "zha_restarted": "ZHA is running again after an interruption.",
        "stabilized": "The network is stable again: {minutes} min without a new disturbance.",
        "stabilized_unknown": "The network is stable again.",
        "coordinator_reset": "The coordinator restarted (reason: {reason}).",
        "transport_failure": (
            "The serial link to the coordinator failed ({layer}, status {status})."
        ),
        "stack_status": "The coordinator's Zigbee stack reports: {status}.",
        "rating_changed": "Rating changed: {from} → {to}.",
        "rating_removed": "No longer rated: the device was removed.",
        "level.critical": "critical",
        "level.warning": "warning",
        "level.watch": "worth a look",
        "level.normal": "unremarkable",
        "level.insufficient": "too little data",
        "level.limited": "nothing conspicuous (without response times)",
        "test_failed": "{test} failed ({reason}).",
        "test.coordinator_check": "Check for missing routers",
        "test.health_check": "Reachability check",
        "test.e2e_test": "End-to-end test",
        "test.other": "A test",
        "pairing_failed": "Pairing failed: the device left the network again after {seconds} s.",
        "pairing_failed_unknown": "Pairing failed: the device left the network again.",
        "collector_restarted": "The collector in Zigbee2MQTT restarted.",
        "address_changed": "The device changed its network address: {from} → {to}.",
        "firmware_changed": "New coordinator firmware: {from} → {to}.",
        "minutes": "{value} min",
        "seconds": "{value} s",
    },
    "de": {
        "title": "AZD {instance}: {type}",
        "header": "{count} Ereignis(se), Kategorie {severity}, {first} bis {last} (UTC).",
        "more": "… und {count} weitere (im Ereignisverlauf von AZD).",
        "devices": "Geräte: {devices}",
        "incident_start": "Beginn: {text}.",
        "incident_end": "Vorbei nach {duration}: {text}.",
        "kind.coordinator_unresponsive": "Coordinator reagiert nicht",
        "kind.mass_outage": "{count} Geräte gleichzeitig offline",
        "kind.host_transport": "Problem bei Host oder Integration",
        "kind.z2m_offline": "Zigbee2MQTT nicht erreichbar",
        "kind.zha_offline": "ZHA läuft nicht",
        "kind.capture_disturbed": "keine Daten bei AZD",
        "z2m_restarted": "Zigbee2MQTT ist nach einer Unterbrechung wieder online.",
        "zha_restarted": "ZHA läuft nach einer Unterbrechung wieder.",
        "stabilized": "Das Netz ist wieder stabil: {minutes} min ohne neue Störung.",
        "stabilized_unknown": "Das Netz ist wieder stabil.",
        "coordinator_reset": "Der Coordinator ist neu gestartet (Grund: {reason}).",
        "transport_failure": (
            "Die serielle Verbindung zum Coordinator ist ausgefallen ({layer}, Status {status})."
        ),
        "stack_status": "Der Zigbee-Stack des Coordinators meldet: {status}.",
        "rating_changed": "Bewertung geändert: {from} → {to}.",
        "rating_removed": "Keine Bewertung mehr: Das Gerät wurde entfernt.",
        "level.critical": "kritisch",
        "level.warning": "Warnung",
        "level.watch": "beobachten",
        "level.normal": "unauffällig",
        "level.insufficient": "zu wenig Daten",
        "level.limited": "keine Auffälligkeiten (ohne Antwortzeiten)",
        "test_failed": "{test} ist fehlgeschlagen ({reason}).",
        "test.coordinator_check": "Prüfung auf fehlende Router",
        "test.health_check": "Erreichbarkeitsprüfung",
        "test.e2e_test": "Ende-zu-Ende-Test",
        "test.other": "Ein Test",
        "pairing_failed": (
            "Pairing fehlgeschlagen: Das Gerät hat das Netz nach {seconds} s wieder verlassen."
        ),
        "pairing_failed_unknown": (
            "Pairing fehlgeschlagen: Das Gerät hat das Netz wieder verlassen."
        ),
        "collector_restarted": "Der Sammler in Zigbee2MQTT ist neu gestartet.",
        "address_changed": "Das Gerät hat seine Netzwerkadresse gewechselt: {from} → {to}.",
        "firmware_changed": "Neue Firmware am Coordinator: {from} → {to}.",
        "minutes": "{value} min",
        "seconds": "{value} s",
    },
}

#: Event types of an infrastructure problem with a ``kind`` and a ``phase``.
_INCIDENT_TYPES = frozenset(
    {"infrastructure_problem", "mass_outage", "capture_disturbed", "communication_interrupted"}
)


def language(code: str | None) -> str:
    """``de`` for German Home Assistant languages, else ``en``."""
    return "de" if (code or "").lower().split("-")[0] == "de" else "en"


def text(lang: str, key: str, **placeholders: Any) -> str:
    """Text of ``key`` in ``lang`` (``en`` as fallback) with its placeholders filled."""
    template = TEXTS.get(lang, TEXTS["en"]).get(key) or TEXTS["en"].get(key, key)
    try:
        return template.format(**placeholders)
    except KeyError, IndexError, ValueError:
        return template


def _num(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return value


def _duration(lang: str, ms: object) -> str:
    value = _num(ms) or 0
    if value < 120_000:
        return text(lang, "seconds", value=round(value / 1000))
    return text(lang, "minutes", value=round(value / 60_000))


def _hex(value: object, width: int) -> str:
    number = _num(value)
    return "?" if number is None else f"0x{int(number):0{width}X}"


def _incident(event: DiagnosticEvent, lang: str, d: Mapping[str, Any]) -> str | None:
    kind = str(d.get("kind") or ("mass_outage" if event.type.value == "mass_outage" else ""))
    if f"kind.{kind}" not in TEXTS["en"]:
        return None
    count = _num(d.get("offline_together"))
    what = text(lang, f"kind.{kind}", count=int(count) if count is not None else len(event.devices))
    if d.get("phase") == "end":
        return text(lang, "incident_end", text=what, duration=_duration(lang, d.get("duration_ms")))
    return text(lang, "incident_start", text=what)


def _level(lang: str, value: object) -> str:
    key = f"level.{value}"
    return text(lang, key) if key in TEXTS["en"] else str(value)


def _firmware(d: Mapping[str, Any], side: str) -> str:
    release, revision = d.get(f"{side}_release"), d.get(f"{side}_revision")
    if release and revision:
        return f"{release} ({revision})"
    return str(release or revision or "?")


def event_summary(event: DiagnosticEvent, lang: str) -> str:
    """Summary of one event in ``lang``; the core's English text when nothing fits."""
    d = event.details
    kind = event.type.value
    result: str | None = None
    if kind in _INCIDENT_TYPES:
        result = _incident(event, lang, d)
    elif kind in ("z2m_restarted", "zha_restarted"):
        result = text(lang, kind)
    elif kind == "stabilized":
        minutes = _num(d.get("stabilization_min"))
        result = (
            text(lang, "stabilized_unknown")
            if minutes is None
            else text(lang, "stabilized", minutes=int(minutes))
        )
    elif kind == "coordinator_reset":
        result = text(lang, "coordinator_reset", reason=str(d.get("reason_name") or "unknown"))
    elif kind == "transport_failure":
        result = text(
            lang,
            "transport_failure",
            layer=str(d.get("source") or "?"),
            status=_hex(d.get("status"), 2),
        )
    elif kind == "stack_status":
        result = text(lang, "stack_status", status=str(d.get("status_name") or "unknown"))
    elif kind == "rating_changed":
        if d.get("category") == "removed":
            result = text(lang, "rating_removed")
        else:
            result = text(
                lang,
                "rating_changed",
                **{
                    "from": _level(lang, d.get("from_level")),
                    "to": _level(lang, d.get("to_level")),
                },
            )
    elif kind == "test_failed":
        test = f"test.{d.get('test')}"
        result = text(
            lang,
            "test_failed",
            test=text(lang, test if test in TEXTS["en"] else "test.other"),
            reason=str(d.get("reason") or "?"),
        )
    elif kind == "pairing_failed":
        seconds = _num(d.get("left_after_s"))
        result = (
            text(lang, "pairing_failed_unknown")
            if seconds is None
            else text(lang, "pairing_failed", seconds=round(seconds))
        )
    elif kind == "collector_restarted":
        result = text(lang, "collector_restarted")
    elif kind == "address_changed":
        result = text(
            lang,
            "address_changed",
            **{"from": _hex(d.get("from_nwk"), 4), "to": _hex(d.get("to_nwk"), 4)},
        )
    elif kind == "firmware_changed":
        result = text(
            lang,
            "firmware_changed",
            **{"from": _firmware(d, "from"), "to": _firmware(d, "to")},
        )
    return result if result is not None else event.summary
