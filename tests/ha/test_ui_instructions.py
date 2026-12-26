"""Every instruction in the interface texts that tells the user where to go is checked.

User report 2026-12-24: the coordinator board said "… → Konfigurieren", but the gear of
an AZD entry opened the panel, so the options were unreachable. Here every text of the
panel (frontend locales) and of the integration (HA translations) that names a place to
click (an arrow path, "unter „…“", the gear, "Konfigurieren") must be listed in
``CHECKS`` with a check that the place exists, or in ``NOT_INSTRUCTIONS`` with the
reason it is no instruction. A new instruction without a check fails this test.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

from homeassistant.components import frontend
from homeassistant.core import HomeAssistant

from custom_components.azd.const import CONF_COORDINATOR_DEVICE, DOMAIN
from custom_components.azd.panel import PANEL_URL_PATH

from .conftest import make_entry

ROOT = Path(__file__).resolve().parents[2]
LOCALES = ROOT / "frontend" / "src" / "locales"
TRANSLATIONS = ROOT / "custom_components" / "azd" / "translations"
VIEWS = ROOT / "frontend" / "src" / "views"

#: A text that points to a place in an interface.
INSTRUCTION = re.compile(r"→|unter „|under \"|Zahnrad|\bgear\b|Konfigurieren|\bConfigure\b")

#: Texts with an arrow that is no way to click, with the reason.
NOT_INSTRUCTIONS = {
    "banner.collector_update.text": "versions old → new",
    "chart.marker.firmware": "versions old → new",
    "coord.host.update_available": "versions old → new",
    "event.summary.address_changed": "values old → new",
    "event.summary.firmware_changed": "values old → new",
    "event.summary.rating_changed": "values old → new",
    "fw.change.option": "versions old → new",
    "route.fact.direction": "direction of a route",
    "route.subtitle": "order of the hops of a route",
}


def _strings(data: Any, prefix: str = "") -> Iterator[tuple[str, str]]:
    if isinstance(data, dict):
        for key, value in data.items():
            yield from _strings(value, f"{prefix}.{key}" if prefix else key)
    elif isinstance(data, str):
        yield prefix, data


def _load(path: Path) -> dict[str, Any]:
    data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return data


def _panel_texts() -> dict[str, dict[str, str]]:
    return {lang: _load(LOCALES / f"{lang}.json") for lang in ("de", "en")}


def _ha_texts() -> dict[str, dict[str, str]]:
    return {lang: dict(_strings(_load(TRANSLATIONS / f"{lang}.json"))) for lang in ("de", "en")}


def _source(name: str) -> str:
    return (VIEWS / name).read_text(encoding="utf-8")


# -- checks: each makes sure the named place exists ----------------------------------------


def _settings_section(section: str, label_key: str) -> Callable[[], None]:
    """ "Einstellungen → <label>": the settings page has this section with this label."""

    def check() -> None:
        router = (ROOT / "frontend" / "src" / "router.ts").read_text(encoding="utf-8")
        assert f'"{section}"' in router.split("export type SettingsSection", 1)[1].split(";")[0]
        settings = _source("settings.ts")
        assert f'{{ id: "{section}", label: i18n.t("{label_key}")' in settings
        texts = _panel_texts()
        for lang, settings_word in (("de", "Einstellungen"), ("en", "Settings")):
            assert texts[lang]["nav.settings"] == settings_word
            assert f"{settings_word} → {texts[lang][label_key]}" in _all_values(lang), label_key

    return check


def _all_values(lang: str) -> str:
    return "\n".join(_panel_texts()[lang].values())


def _system_has(*markers: str) -> Callable[[], None]:
    """What "Einstellungen → System" promises sits in the system view of that section."""

    def check() -> None:
        assert "<azd-system" in _source("settings.ts")
        system = _source("system.ts")
        for marker in markers:
            assert marker in system, marker

    return check


def _panel_label(key: str, view: str, quoted: dict[str, str]) -> Callable[[], None]:
    """ "unter „<label>“": a label with exactly this text is shown in ``view``."""

    def check() -> None:
        texts = _panel_texts()
        assert f'i18n.t("{key}")' in _source(view)
        for lang, label in quoted.items():
            assert texts[lang][key] == label

    return check


def _external(reason: str) -> Callable[[], None]:
    """A place in another program (Zigbee2MQTT); checked by hand, named here."""

    def check() -> None:
        assert reason

    return check


CHECKS: dict[str, Callable[[], None]] = {
    "band.add_instance": _settings_section("instances", "settings.instances"),
    "capability.reason.zs_unchecked": _settings_section("system", "settings.system"),
    "device.coordinator_hint": _panel_label(
        "diag.stop.coordinator",
        "coordinator.ts",
        {"de": "Coordinator bis HA", "en": "Coordinator to HA"},
    ),
    "radio.reason.not_set_up": _panel_label("radio.setup.open", "radio.ts", {"de": "Einrichten"}),
    "route.history_incomplete": _panel_label(
        "route.changes", "device-route.ts", {"de": "Letzte Wechsel"}
    ),
    "collector_install.dialog.undo": _external(
        "Zigbee2MQTT 2.x frontend: menu 'Extensions' lists external extensions"
    ),
    "collector_install.other_copies": _external(
        "Zigbee2MQTT 2.x frontend: menu 'Extensions' lists external extensions"
    ),
    # Checked in test_coordinator_board_instruction (needs Home Assistant).
    "coord.host.not_configured": lambda: None,
    # Checked in test_zha_option_instruction.
    "zha.basic_hint": lambda: None,
}
#: The system view must carry what the texts above promise there.
SYSTEM_PROMISES = _system_has("renderBackground", "zerostack/check")


def test_every_instruction_has_a_check() -> None:
    found: set[str] = set()
    for lang, texts in _panel_texts().items():
        for key, value in texts.items():
            if INSTRUCTION.search(value) and key not in NOT_INSTRUCTIONS:
                found.add(key)
                assert key in CHECKS, f"{lang}: {key!r} names a place but has no check: {value}"
    for lang, texts in _ha_texts().items():
        for key, value in texts.items():
            if INSTRUCTION.search(value):
                found.add(key)
                assert key in CHECKS, f"{lang}: {key!r} names a place but has no check: {value}"
    # No check for a text that no longer exists or no longer names a place.
    assert set(CHECKS) <= found, sorted(set(CHECKS) - found)


def test_every_instruction_leads_somewhere() -> None:
    for key, check in CHECKS.items():
        try:
            check()
        except AssertionError as err:
            raise AssertionError(f"{key}: {err}") from err
    SYSTEM_PROMISES()


def test_zha_option_instruction() -> None:
    """Gear of the entry → "ZHA diagnosis": the options menu and its field say the same.
    ``test_zha.py`` opens that step."""
    texts, ha = _panel_texts(), _ha_texts()
    for lang, gear in (("de", "Zahnrad (Konfigurieren)"), ("en", "gear (Configure)")):
        hint = texts[lang]["zha.basic_hint"]
        assert f"{gear} → {ha[lang]['options.step.init.menu_options.zha']}." in hint
        assert (
            ha[lang]["options.step.zha.data.zha_extended"].casefold()
            == texts[lang]["zha.extended"].casefold()
        )


async def test_coordinator_board_instruction(hass: HomeAssistant, mqtt: Any) -> None:
    """Gear of the entry → General → "Coordinator device": the options flow has it, and
    the gear opens the options because the panel is no config panel of the integration."""
    texts = _panel_texts()
    ha = _ha_texts()
    de, en = texts["de"]["coord.host.not_configured"], texts["en"]["coord.host.not_configured"]
    assert "Zahnrad" in de
    assert "gear" in en
    menu_de = ha["de"]["options.step.init.menu_options.general"]
    menu_en = ha["en"]["options.step.init.menu_options.general"]
    assert f"→ {menu_de} →" in de
    assert f"→ {menu_en} →" in en
    field = f"options.step.general.data.{CONF_COORDINATOR_DEVICE}"
    assert ha["de"][field].startswith("Coordinator-Gerät")
    assert "„Coordinator-Gerät“" in de
    assert ha["en"][field].startswith("Coordinator device")
    assert '"Coordinator device"' in en

    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    panel = hass.data[frontend.DATA_PANELS][PANEL_URL_PATH]
    # With a config panel the gear of every entry would open the panel instead.
    assert panel.to_response()["config_panel_domain"] is None
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert "general" in result["menu_options"]
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    schema = result["data_schema"]
    assert schema is not None
    assert CONF_COORDINATOR_DEVICE in {str(k) for k in schema.schema}
    assert DOMAIN == "azd"
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
