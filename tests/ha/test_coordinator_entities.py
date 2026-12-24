"""Coordinator card from HA entities.

The options propose entities of the chosen device by their metadata, offer no
controls, keep the board temperature to an explicit choice, and the core shows the
assigned values in ``coordinator/info``. Only mocked registries and states are used.
"""

from __future__ import annotations

from typing import Any

from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd.const import CONF_COORDINATOR_DEVICE, CONF_COORDINATOR_ENTITIES
from custom_components.azd.hub import HUB_KEY, async_stop_hub

from .conftest import make_entry

BOARD = "board_integration"


def _board(hass: HomeAssistant) -> tuple[str, dict[str, str]]:
    """A coordinator board with diagnostic entities and a switch, like an SLZB board."""
    source = MockConfigEntry(domain=BOARD)
    source.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=source.entry_id, identifiers={(BOARD, "board-1")}, name="Board"
    )
    registry = er.async_get(hass)
    ids: dict[str, str] = {}
    for domain, key, device_class, category in (
        ("sensor", "zigbee_uptime", "timestamp", EntityCategory.DIAGNOSTIC),
        ("sensor", "connection_mode", "enum", EntityCategory.DIAGNOSTIC),
        ("sensor", "core_temperature", "temperature", None),
        ("update", "zigbee_firmware", "firmware", None),
        ("switch", "led_mode", None, EntityCategory.CONFIG),
    ):
        entry = registry.async_get_or_create(
            domain,
            BOARD,
            f"board-1-{key}",
            device_id=device.id,
            config_entry=source,
            original_device_class=device_class,
            entity_category=category,
            translation_key=key,
        )
        ids[key] = entry.entity_id
    hass.states.async_set(
        ids["zigbee_uptime"], "2026-12-23T08:00:00+00:00", {"device_class": "timestamp"}
    )
    hass.states.async_set(ids["connection_mode"], "eth")
    hass.states.async_set(ids["core_temperature"], "44.5", {"unit_of_measurement": "°C"})
    hass.states.async_set(
        ids["zigbee_firmware"],
        "on",
        {"installed_version": "20240710", "latest_version": "20250321", "title": "x"},
    )
    hass.states.async_set(ids["led_mode"], "on")
    return device.id, ids


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def _updates_follow_the_entities(
    hass: HomeAssistant, entry: MockConfigEntry, ids: dict[str, str]
) -> None:
    # A changed entity refreshes the coordinator view.
    pushed: list[str] = []
    core = hass.data[HUB_KEY].core
    core.subscribe_updates(lambda event: pushed.append(event.type))
    hass.states.async_set(ids["connection_mode"], "usb")
    await hass.async_block_till_done()
    assert "infrastructure_updated" in pushed
    # An attribute the card does not read changes nothing that is shown: no reload.
    pushed.clear()
    hass.states.async_set(ids["connection_mode"], "usb", {"icon": "mdi:lan"})
    await hass.async_block_till_done()
    assert pushed == []
    # After unloading the entry its listener is gone (no leak).
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    pushed.clear()
    hass.states.async_set(ids["connection_mode"], "eth")
    await hass.async_block_till_done()
    assert "infrastructure_updated" not in pushed


async def test_options_propose_entities_and_the_card_shows_them(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    device_id, ids = _board(hass)
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    info = (await _command(client, "coordinator/info", instance_id=entry.data["instance_id"]))[
        "result"
    ]
    assert info["host_card"]["state"] == "not_configured"

    result = await hass.config_entries.options.async_init(entry.entry_id)

    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"name": "zigbee2mqtt", CONF_COORDINATOR_DEVICE: device_id}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "coordinator"
    schema = result["data_schema"]
    assert schema is not None
    fields = {str(key): key for key in schema.schema}
    proposed = {
        name: (key.description or {}).get("suggested_value") for name, key in fields.items()
    }
    assert proposed["uptime"] == ids["zigbee_uptime"]
    assert proposed["connection_mode"] == ids["connection_mode"]
    assert proposed["firmware_update"] == ids["zigbee_firmware"]
    # The board temperature is offered but never proposed.
    assert proposed["board_temperature"] is None
    # No control is selectable for any role (Z. 114).
    for key in schema.schema.values():
        assert ids["led_mode"] not in key.config["include_entities"]

    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "uptime": ids["zigbee_uptime"],
            "connection_mode": ids["connection_mode"],
            "firmware": ids["zigbee_firmware"],
            "firmware_update": ids["zigbee_firmware"],
            "board_temperature": ids["core_temperature"],
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.options[CONF_COORDINATOR_DEVICE] == device_id
    # Stored by registry id: renaming the entity keeps the assignment.
    registry = er.async_get(hass)
    temperature = registry.async_get(ids["core_temperature"])
    assert temperature is not None
    assert entry.options[CONF_COORDINATOR_ENTITIES]["board_temperature"] == temperature.id

    info = (await _command(client, "coordinator/info", instance_id=entry.data["instance_id"]))[
        "result"
    ]
    card = info["host_card"]
    assert card["state"] == "available"
    values = {v["role"]: v for v in card["values"]}
    assert values["connection_mode"]["value"] == "eth"
    assert values["firmware"]["value"] == "20240710"
    assert values["firmware_update"]["value"] == {
        "available": True,
        "installed": "20240710",
        "latest": "20250321",
    }
    assert values["board_temperature"]["value"] == 44.5
    assert values["uptime"]["kind"] == "duration"
    assert values["uptime"]["provenance"] == "host_entity"
    assert isinstance(values["uptime"]["observed_at"], int)
    # Only the positive list of attributes is read.
    assert "title" not in str(card)

    await _updates_follow_the_entities(hass, entry, ids)
    await async_stop_hub(hass)


async def test_a_device_without_readable_entities_is_refused(
    hass: HomeAssistant, mqtt: Any
) -> None:
    source = MockConfigEntry(domain=BOARD)
    source.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=source.entry_id, identifiers={(BOARD, "switch-only")}
    )
    er.async_get(hass).async_get_or_create(
        "switch", BOARD, "only-switch", device_id=device.id, config_entry=source
    )
    entry = make_entry()
    entry.add_to_hass(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"next_step_id": "general"}
    )
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {CONF_COORDINATOR_DEVICE: device.id}
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {CONF_COORDINATOR_DEVICE: "no_entities"}


async def test_renaming_an_entity_keeps_the_assignment_and_old_ids_migrate(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    device_id, ids = _board(hass)
    # Stored by entity id (before registry ids): migrated at setup.
    entry = make_entry()
    entry.add_to_hass(hass)
    hass.config_entries.async_update_entry(
        entry,
        options={
            CONF_COORDINATOR_DEVICE: device_id,
            CONF_COORDINATOR_ENTITIES: {"connection_mode": ids["connection_mode"]},
        },
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    mode = registry.async_get(ids["connection_mode"])
    assert mode is not None
    assert entry.options[CONF_COORDINATOR_ENTITIES] == {"connection_mode": mode.id}

    # The user renames the entity: the card still shows it and follows its changes.
    renamed = "sensor.coordinator_link"
    registry.async_update_entity(ids["connection_mode"], new_entity_id=renamed)
    hass.states.async_set(renamed, "usb")
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    info = (await _command(client, "coordinator/info", instance_id=entry.data["instance_id"]))[
        "result"
    ]
    values = {v["role"]: v for v in info["host_card"]["values"]}
    assert values["connection_mode"]["value"] == "usb"
    pushed: list[str] = []
    hass.data[HUB_KEY].core.subscribe_updates(lambda event: pushed.append(event.type))
    hass.states.async_set(renamed, "eth")
    await hass.async_block_till_done()
    assert "infrastructure_updated" in pushed
    await async_stop_hub(hass)
