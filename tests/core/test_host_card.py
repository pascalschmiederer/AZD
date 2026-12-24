"""Coordinator card from host entities.

The proposal works from entity metadata only (no fixed entity ids), never proposes the
board temperature or a control, and the card reports missing values as unavailable.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from azd_core.infrastructure.catalog import INFRA_METRICS, NUMERIC_FIELDS
from azd_core.infrastructure.host_card import (
    EntityInfo,
    EntityReading,
    card,
    suggest_roles,
    valid_assignment,
)

from .conftest import READER, CoreFactory
from .test_infrastructure import Harness, _live

NOW = 1_800_000_000_000
FUTURE = "2030-01-01T00:00:00+00:00"

#: Entities of a coordinator board as an HA integration registers them (names made up).
BOARD = [
    EntityInfo("sensor.board_core_uptime", "sensor", "timestamp", None, "core_uptime", True),
    EntityInfo("sensor.board_zigbee_uptime", "sensor", "timestamp", None, "zigbee_uptime", True),
    EntityInfo("sensor.board_connection_mode", "sensor", "enum", None, "connection_mode", True),
    EntityInfo("sensor.board_core_temp", "sensor", "temperature", "°C", "core_temperature", True),
    EntityInfo("sensor.board_ram", "sensor", "data_size", "kB", "ram_usage", True),
    EntityInfo("update.board_core_firmware", "update", "firmware", None, "core_firmware", False),
    EntityInfo("update.board_zigbee_firmware", "update", "firmware", None, "zigbee_firmware"),
    EntityInfo("switch.board_led", "switch", None, None, "led_mode", False),
]


def test_suggestion_uses_metadata_and_prefers_the_radio_chip() -> None:
    chosen = suggest_roles(BOARD)
    assert chosen == {
        "uptime": "sensor.board_zigbee_uptime",
        "connection_mode": "sensor.board_connection_mode",
        "firmware_update": "update.board_zigbee_firmware",
        # No firmware sensor: the update entity tells the installed version.
        "firmware": "update.board_zigbee_firmware",
    }
    # Never the board temperature (only by explicit choice) and never a switch.
    assert "board_temperature" not in chosen
    assert "switch.board_led" not in chosen.values()


def test_suggestion_without_matching_entities_is_empty() -> None:
    assert suggest_roles([EntityInfo("switch.led", "switch"), EntityInfo("light.x", "light")]) == {}
    assert suggest_roles([]) == {}


@pytest.mark.parametrize(
    ("role", "entity_id", "ok"),
    [
        ("board_temperature", "sensor.t", True),
        ("board_temperature", "switch.t", False),
        ("firmware_update", "sensor.f", False),
        ("firmware_update", "update.f", True),
        ("connection_mode", "binary_sensor.eth", True),
        ("uptime", "button.restart", False),
        ("leds", "sensor.x", False),
        ("uptime", "no_domain", False),
        ("uptime", None, False),
    ],
)
def test_only_read_only_entities_can_be_assigned(role: str, entity_id: object, ok: bool) -> None:
    assert valid_assignment(role, entity_id) is ok


def _reading(role: str, entity_id: str, state: str | None, **kw: object) -> EntityReading:
    return EntityReading(
        role=role,
        entity_id=entity_id,
        domain=entity_id.split(".", 1)[0],
        name=str(kw.pop("name", role)),
        state=state,
        changed_at=NOW - 5_000,
        **kw,  # type: ignore[arg-type]
    )


def test_card_normalises_values_with_origin_and_time() -> None:
    readings = [
        _reading("connection_mode", "sensor.mode", "eth"),
        _reading(
            "uptime",
            "sensor.up",
            "2027-01-15T07:00:00+00:00",
            device_class="timestamp",
        ),
        _reading("firmware", "update.fw", "off", attributes={"installed_version": "v2.9.0"}),
        _reading(
            "firmware_update",
            "update.fw",
            "on",
            attributes={"installed_version": "v2.9.0", "latest_version": "v2.9.2"},
        ),
        _reading("board_temperature", "sensor.temp", "41.26", unit="°C"),
    ]
    out = card(readings, NOW, supported=True)
    assert out["state"] == "available"
    values = {v["role"]: v for v in out["values"]}
    assert [v["role"] for v in out["values"]] == [
        "connection_mode", "uptime", "firmware", "firmware_update", "board_temperature",
    ]  # fmt: skip
    assert values["connection_mode"]["value"] == "eth"
    # NOW is 2027-01-15T08:00Z: up for one hour.
    assert (values["uptime"]["kind"], values["uptime"]["value"]) == ("duration", 3600)
    assert values["uptime"]["unit"] == "s"
    assert values["firmware"]["value"] == "v2.9.0"
    assert values["firmware_update"]["value"] == {
        "available": True,
        "installed": "v2.9.0",
        "latest": "v2.9.2",
    }
    assert values["board_temperature"]["value"] == 41.3
    assert values["board_temperature"]["unit"] == "°C"
    for value in out["values"]:
        assert value["provenance"] == "host_entity"
        assert value["observed_at"] == NOW - 5_000
        assert value["available"] is True


@pytest.mark.parametrize(
    ("reading", "kind"),
    [
        (_reading("uptime", "sensor.up", "unavailable", device_class="timestamp"), "duration"),
        (_reading("uptime", "sensor.up", "12", unit="weeks"), "duration"),
        (_reading("uptime", "sensor.up", "-5", unit="s"), "duration"),
        # A start in the future (beyond clock skew) gives no uptime.
        (_reading("uptime", "sensor.up", FUTURE, device_class="timestamp"), "duration"),
        (_reading("board_temperature", "sensor.t", "hot", unit="°C"), "number"),
        (_reading("board_temperature", "sensor.t", "40", unit="%"), "number"),
        (_reading("board_temperature", "sensor.t", "nan", unit="°C"), "number"),
        (_reading("firmware_update", "update.f", "unknown"), "update"),
        (_reading("connection_mode", "sensor.m", None), "text"),
        (_reading("connection_mode", "sensor.m", "unknown"), "text"),
    ],
)  # fmt: skip
def test_missing_values_are_unavailable_never_zero(reading: EntityReading, kind: str) -> None:
    """No value is ``null`` with ``available: false``, never 0 or healthy."""
    out = card([reading], NOW, supported=True)
    assert out["state"] == "available"
    (value,) = out["values"]
    assert value["kind"] == kind
    assert value["value"] is None
    assert value["available"] is False


def test_a_binary_sensor_is_a_state_to_translate_not_on_off() -> None:
    """The interface translates the state ("connected"); the card never shows on/off."""
    for state, value in (("on", True), ("off", False), ("unavailable", None)):
        out = card(
            [_reading("connection_mode", "binary_sensor.eth", state, device_class="connectivity")],
            NOW,
            supported=True,
        )
        (item,) = out["values"]
        assert (item["kind"], item["value"]) == ("binary", value)
        assert item["device_class"] == "connectivity"
        assert item["available"] is (value is not None)


def test_uptime_in_minutes_and_long_text_is_cut() -> None:
    out = card(
        [
            _reading("uptime", "sensor.up", "90", unit="min"),
            _reading("connection_mode", "sensor.m", "x" * 200),
        ],
        NOW,
        supported=True,
    )
    values = {v["role"]: v["value"] for v in out["values"]}
    assert values["uptime"] == 5400
    assert values["connection_mode"] == "x" * 64


def test_controls_are_dropped_and_states_of_the_card() -> None:
    assert card(None, NOW, supported=False) == {
        "state": "unsupported",
        "reason": "platform",
        "values": [],
    }
    assert card(None, NOW, supported=True)["state"] == "not_configured"
    assert card([], NOW, supported=True)["state"] == "not_configured"
    # A switch smuggled into the readings is never shown (Z. 114).
    only_switch = [_reading("connection_mode", "switch.led", "on")]
    assert card(only_switch, NOW, supported=True)["state"] == "not_configured"


def test_coordinator_info_reports_the_card_per_platform(make_core: CoreFactory) -> None:
    async def body(h: Harness) -> None:
        info, err = await h.call("coordinator/info", READER)
        assert err is None
        # No host entities without Home Assistant: unsupported, not "empty".
        assert info["host_card"] == {"state": "unsupported", "reason": "platform", "values": []}
        service = h.core.infrastructure
        service.host_card_provider = lambda _instance: None
        info, _ = await h.call("coordinator/info", READER)
        assert info["host_card"]["state"] == "not_configured"
        service.host_card_provider = lambda _instance: [
            _reading("board_temperature", "sensor.temp", "38.0", unit="°C"),
            _reading("connection_mode", "sensor.mode", "usb"),
        ]
        info, _ = await h.call("coordinator/info", READER)
        assert info["host_card"]["state"] == "available"
        assert [v["role"] for v in info["host_card"]["values"]] == [
            "connection_mode",
            "board_temperature",
        ]

        def broken(_instance: str) -> list[EntityReading] | None:
            raise RuntimeError("registry gone")

        service.host_card_provider = broken
        info, err = await h.call("coordinator/info", READER)
        assert err is None
        assert info["host_card"] == {"state": "unavailable", "reason": "read_failed", "values": []}
        assert "registry gone" not in json.dumps(info)

    _live(make_core, body)


# -- infrastructure measures are documented ------------------------------------------


def _leaves(value: object, prefix: str = "") -> list[tuple[str, object]]:
    if isinstance(value, dict):
        out: list[tuple[str, object]] = []
        for key, item in value.items():
            out += _leaves(item, f"{prefix}.{key}" if prefix else key)
        return out
    if isinstance(value, list):
        return [leaf for item in value for leaf in _leaves(item, prefix)]
    return [(prefix, value)]


#: Numeric values that are no measure: times, ids, thresholds, settings, check timing.
_NOT_MEASURES = (
    "_at", "since", ".from", ".to", "timeout_s", "stale_after_ms", "reference", "setup_s",
)  # fmt: skip


def test_every_numeric_infrastructure_value_belongs_to_a_documented_measure(
    make_core: CoreFactory,
) -> None:
    docs = Path(__file__).resolve().parents[2] / "docs"
    for file, title in (
        ("DATENMODELL.md", "Infrastructure metrics"),
        ("DATENMODELL.de.md", "Infrastruktur-Kennzahlen"),
    ):
        text = (docs / file).read_text("utf-8")
        table = text.split(f"### {title}", 1)[1].split("\n### ", 1)[0]
        rows = re.findall(r"^\| `([a-z0-9_]+)` \|(.*)\|$", table, flags=re.MULTILINE)
        assert {name for name, _ in rows} == set(INFRA_METRICS), file
        for name, rest in rows:
            cells = [c.strip() for c in rest.split("|")]
            # Source, method, reference, period, unit, minimum, meaning.
            assert len(cells) == 7, (file, name)
            assert all(cells), (file, name)
    assert set(NUMERIC_FIELDS.values()) <= set(INFRA_METRICS)

    async def body(h: Harness) -> None:
        await h.core.infrastructure.monitor.evaluate(h.core.config.instances[0].id)
        status, _ = await h.call("system/status", READER)
        path, _ = await h.call("infrastructure/path", READER)
        answers = {
            "self_diagnosis": status["instances"][0]["self_diagnosis"],
            "core": status["self_diagnosis"],
            "path": path,
        }
        found = set()
        for answer in answers.values():
            for key, value in _leaves(answer):
                if isinstance(value, bool) or not isinstance(value, int | float):
                    continue
                if any(key.endswith(s) or s in key for s in _NOT_MEASURES):
                    continue
                # Versions are identifiers, not measures (product id, transport revision).
                if key.startswith(("incidents", "z2m.health_check", "flag_reference", "versions")):
                    continue
                owner = next((v for k, v in NUMERIC_FIELDS.items() if key.startswith(k)), None)
                assert owner is not None, f"{key} has no documented measure (G5)"
                found.add(owner)
        assert found

    _live(make_core, body)
