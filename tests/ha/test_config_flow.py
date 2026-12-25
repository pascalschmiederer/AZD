"""Setup dialog: automatic, manual, MQTT discovery, reconfigure, options."""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock, patch

from homeassistant.config_entries import SOURCE_MQTT, SOURCE_USER, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers.service_info.mqtt import MqttServiceInfo

from custom_components.azd.azd_core.infrastructure.medium import Medium
from custom_components.azd.azd_core.ports import DiscoveredInstance
from custom_components.azd.const import (
    CONF_BASE_TOPIC,
    CONF_INSTANCE_ID,
    DOMAIN,
    SETTINGS_STORE_KEY,
)

from .conftest import make_entry

FOUND = [
    DiscoveredInstance("zigbee2mqtt", "2.1.0", "zstack3x0 20240710"),
    DiscoveredInstance("lab/z2m", None, None),
]


def _discover(found: list[DiscoveredInstance]) -> Any:
    return patch("custom_components.azd.config_flow.discover_instances", return_value=found)


async def _start(hass: HomeAssistant) -> Any:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.MENU
    assert result["menu_options"] == ["auto", "manual"]
    return result


async def test_automatic_offers_found_instances(hass: HomeAssistant, mqtt: Any) -> None:
    make_entry("lab/z2m").add_to_hass(hass)
    result = await _start(hass)
    with _discover(FOUND):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"next_step_id": "auto"}
        )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "auto"
    schema = result["data_schema"]
    assert schema is not None
    options = schema.schema[CONF_BASE_TOPIC].config["options"]
    # Already configured instances are not offered again.
    assert [o["value"] for o in options] == ["zigbee2mqtt"]
    assert "zstack3x0" in options[0]["label"]
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "zigbee2mqtt"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_TOPIC] == "zigbee2mqtt"
    assert len(result["data"][CONF_INSTANCE_ID]) == 36
    assert result["result"].unique_id == "zigbee2mqtt"


async def test_automatic_without_findings_falls_back_to_manual(
    hass: HomeAssistant, mqtt: Any
) -> None:
    result = await _start(hass)
    with _discover([]):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"next_step_id": "auto"}
        )
    assert result["step_id"] == "manual"
    assert result["errors"] == {"base": "nothing_found"}


async def test_manual_validates_and_prevents_duplicates(hass: HomeAssistant, mqtt: Any) -> None:
    make_entry("zigbee2mqtt").add_to_hass(hass)
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    for bad in ("a/#", "/z2m", "z2m/", "   "):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: bad}
        )
        assert result["errors"] == {CONF_BASE_TOPIC: "invalid_topic"}
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_BASE_TOPIC: "zigbee2mqtt"}
    )
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "already_configured"


async def test_manual_with_name(hass: HomeAssistant, mqtt: Any) -> None:
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    with _discover(FOUND), patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: " lab/z2m ", "name": "Upstairs"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Upstairs"
    assert result["data"][CONF_BASE_TOPIC] == "lab/z2m"


async def test_manual_reuses_the_id_of_a_removed_instance(hass: HomeAssistant, mqtt: Any) -> None:
    """The same base topic again carries on under the removed instance's id."""
    from custom_components.azd.instance_removal import async_note_removed

    removed = "00000000-0000-4000-8000-0000000000e1"
    await async_note_removed(hass, removed, "lab/z2m")
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    with _discover(FOUND), patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "lab/z2m"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_INSTANCE_ID] == removed


async def test_manual_topic_without_answer_needs_a_second_submit(
    hass: HomeAssistant, mqtt: Any
) -> None:
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    with _discover(FOUND), patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "typo"}
        )
        assert result["errors"] == {CONF_BASE_TOPIC: "no_answer"}
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "typo"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_TOPIC] == "typo"


async def test_own_setup_wins_over_a_pending_discovery(hass: HomeAssistant, mqtt: Any) -> None:
    pending = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_MQTT}, data=_service_info("zigbee2mqtt/bridge/info")
    )
    assert pending["step_id"] == "confirm"
    result = await _start(hass)
    with _discover(FOUND):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"next_step_id": "auto"}
        )
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "zigbee2mqtt"}
        )
        await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert hass.config_entries.flow.async_progress() == []


async def test_without_mqtt_the_flow_explains(hass: HomeAssistant) -> None:
    with patch(
        "custom_components.azd.config_flow.mqtt.async_wait_for_mqtt_client", return_value=False
    ):
        result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "mqtt_missing"


def _service_info(topic: str, payload: str = '{"version": "2.1.0"}') -> MqttServiceInfo:
    return MqttServiceInfo(
        topic=topic,
        payload=payload,
        qos=0,
        retain=True,
        subscribed_topic="+/bridge/info",
        timestamp=0,
    )


async def test_mqtt_discovery_confirms(hass: HomeAssistant, mqtt: Any) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_MQTT}, data=_service_info("zigbee2mqtt/bridge/info")
    )
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "confirm"
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_TOPIC] == "zigbee2mqtt"


async def test_mqtt_discovery_rejects_foreign_or_known(hass: HomeAssistant, mqtt: Any) -> None:
    make_entry("zigbee2mqtt").add_to_hass(hass)
    known = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_MQTT}, data=_service_info("zigbee2mqtt/bridge/info")
    )
    assert known["reason"] == "already_configured"
    foreign = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_MQTT}, data=_service_info("x/bridge/state")
    )
    assert foreign["reason"] == "invalid_discovery_info"
    # An empty retained payload means the instance was removed.
    for payload in ("", "online"):
        gone = await hass.config_entries.flow.async_init(
            DOMAIN, context={"source": SOURCE_MQTT}, data=_service_info("old/bridge/info", payload)
        )
        assert gone["reason"] == "invalid_discovery_info"


async def test_reconfigure_keeps_the_instance_id(hass: HomeAssistant, mqtt: Any) -> None:
    entry = make_entry("zigbee2mqtt")
    entry.add_to_hass(hass)
    make_entry("taken", "00000000-0000-4000-8000-0000000000b2").add_to_hass(hass)
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await entry.start_reconfigure_flow(hass)
        taken = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "taken"}
        )
        assert taken["reason"] == "already_configured"
        result = await entry.start_reconfigure_flow(hass)
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: "renamed"}
        )
        # The reload (and setups of the other entry) run as tasks: finish them while the
        # setup is still patched, never during the teardown (lingering core tasks).
        await hass.async_block_till_done()
    assert result["reason"] == "reconfigure_successful"
    assert entry.data[CONF_BASE_TOPIC] == "renamed"
    assert entry.unique_id == "renamed"
    assert entry.data[CONF_INSTANCE_ID] == make_entry().data[CONF_INSTANCE_ID]


async def test_options_change_the_name(hass: HomeAssistant, mqtt: Any) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.options.async_init(entry.entry_id)
        result = await hass.config_entries.options.async_configure(
            result["flow_id"], {"next_step_id": "general"}
        )
        result = await hass.config_entries.options.async_configure(
            result["flow_id"], {"name": "Ground floor"}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options == {"name": "Ground floor", "show_in_sidebar": True}


async def test_options_default_follows_the_panel_of_all_loaded_entries(
    hass: HomeAssistant, mqtt: Any
) -> None:
    """Review N1: the form shows what the single panel does, not one entry's own value."""
    first = make_entry()
    second = make_entry("garage", "00000000-0000-4000-8000-0000000000b2")
    first.add_to_hass(hass)
    second.add_to_hass(hass)
    hass.config_entries.async_update_entry(first, options={"show_in_sidebar": False})
    for entry in (first, second):
        entry.mock_state(hass, ConfigEntryState.LOADED)
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.options.async_init(second.entry_id)
        result = await hass.config_entries.options.async_configure(
            result["flow_id"], {"next_step_id": "general"}
        )
    data_schema = result["data_schema"]
    assert data_schema is not None
    schema = data_schema.schema
    defaults = {
        str(key): key.default() for key in schema if callable(getattr(key, "default", None))
    }
    assert defaults["show_in_sidebar"] is False


async def _manual(hass: HomeAssistant, topic: str = "lab/z2m") -> Any:
    result = await _start(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"next_step_id": "manual"}
    )
    with _discover(FOUND):
        return await hass.config_entries.flow.async_configure(
            result["flow_id"], {CONF_BASE_TOPIC: topic}
        )


async def test_first_setup_on_an_sd_card_asks_for_the_raw_retention(
    hass: HomeAssistant, mqtt: Any, certain_ssd: MagicMock, hass_storage: dict[str, Any]
) -> None:
    certain_ssd.return_value = Medium("sd_card", True, "mmcblk0", None, None)
    hass_storage[SETTINGS_STORE_KEY] = {
        "version": 1,
        "key": SETTINGS_STORE_KEY,
        "data": {"metrics": {"kept": True}},
    }
    result = await _manual(hass)
    assert result["type"] is FlowResultType.FORM
    assert result["step_id"] == "storage"
    fields = {str(f): f for f in result["data_schema"].schema}
    assert list(fields) == ["raw_retention_hours", "write_less_often"]
    assert fields["raw_retention_hours"].default() == "24"
    # Profile "sd_card": writing less often is preselected, the user confirms it.
    assert fields["write_less_often"].default() is True
    assert result["description_placeholders"] == {"minutes": "5"}
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"raw_retention_hours": "12", "write_less_often": True}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"][CONF_BASE_TOPIC] == "lab/z2m"
    stored = hass_storage[SETTINGS_STORE_KEY]["data"]
    assert stored == {
        "metrics": {"kept": True},
        "storage": {"raw_retention_hours": 12, "flush_interval_s": 300},
    }


async def test_first_setup_keeps_the_write_interval_without_the_tick(
    hass: HomeAssistant, mqtt: Any, certain_ssd: MagicMock, hass_storage: dict[str, Any]
) -> None:
    certain_ssd.return_value = Medium("usb", False, "sdc", None, None)
    result = await _manual(hass)
    assert result["step_id"] == "storage"
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], {"raw_retention_hours": "24", "write_less_often": False}
        )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert hass_storage[SETTINGS_STORE_KEY]["data"] == {"storage": {"raw_retention_hours": 24}}


async def test_retention_question_only_once_and_only_when_needed(
    hass: HomeAssistant, mqtt: Any, certain_ssd: MagicMock, hass_storage: dict[str, Any]
) -> None:
    # A certain SSD asks nothing.
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await _manual(hass)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert SETTINGS_STORE_KEY not in hass_storage
    # A second instance asks nothing either, even on an unsure medium.
    certain_ssd.return_value = Medium("unknown", False, None, "not_readable", None)
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await _manual(hass, "zigbee2mqtt")
    assert result["type"] is FlowResultType.CREATE_ENTRY


async def test_stored_storage_settings_suppress_the_question(
    hass: HomeAssistant, mqtt: Any, certain_ssd: MagicMock, hass_storage: dict[str, Any]
) -> None:
    certain_ssd.return_value = Medium("unknown", False, None, "not_readable", None)
    hass_storage[SETTINGS_STORE_KEY] = {
        "version": 1,
        "key": SETTINGS_STORE_KEY,
        "data": {"storage": {"raw_retention_hours": 48}},
    }
    with patch("custom_components.azd.async_setup_entry", return_value=True):
        result = await _manual(hass)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert hass_storage[SETTINGS_STORE_KEY]["data"] == {"storage": {"raw_retention_hours": 48}}
