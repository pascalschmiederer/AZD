"""Backend per instance and the inventory behind it."""

from __future__ import annotations

from typing import Any

import pytest

from azd_core.backend import FEATURES, Backend, Feature
from azd_core.bridge import BridgeMirror
from azd_core.config import ConfigError, parse_config
from azd_core.inventory import BridgeChange, DeviceExtras, NetworkInventory
from azd_core.ports import InboundMessage

from .conftest import INSTANCE_ID, CoreFactory

IEEE = "0x00124b0000000001"


def _config(**extra: object) -> dict[str, Any]:
    instance = {"id": INSTANCE_ID, "name": "Test", "base_topic": "zigbee2mqtt", **extra}
    return {"schema_version": 1, "instances": [instance]}


def test_stored_settings_without_backend_stay_zigbee2mqtt_and_unchanged() -> None:
    config = parse_config(_config())
    assert config.instances[0].backend is Backend.ZIGBEE2MQTT
    # Older versions and the API see exactly what they saw before.
    assert config.to_dict()["instances"] == _config()["instances"]
    assert parse_config(_config(backend="zigbee2mqtt")) == config


@pytest.mark.parametrize("backend", ["deconz", "", None, 1, ["zigbee2mqtt"]])
def test_unknown_backend_is_refused(backend: object) -> None:
    with pytest.raises(ConfigError, match=r"instances\[0\]\.backend"):
        parse_config(_config(backend=backend))


def test_backend_zha_is_kept_in_the_stored_settings() -> None:
    config = parse_config(_config(backend="zha", base_topic="zha:network"))
    assert config.instances[0].backend is Backend.ZHA
    assert config.to_dict()["instances"][0]["backend"] == "zha"


def test_every_backend_has_a_feature_list() -> None:
    assert set(FEATURES) == set(Backend)
    assert FEATURES[Backend.ZIGBEE2MQTT] == set(Feature)


def test_status_names_backend_and_features(make_core: CoreFactory) -> None:
    instance = make_core().status()["instances"][0]
    assert instance["backend"] == "zigbee2mqtt"
    assert instance["features"] == sorted(Feature)


def _device(name: str) -> dict[str, Any]:
    return {"ieee": IEEE, "name": name, "nwk": 1, "type": "Router", "endpoints": []}


def test_inventory_works_without_zigbee2mqtt() -> None:
    inventory = NetworkInventory(INSTANCE_ID)
    assert inventory.set_devices({IEEE: _device("Lamp")}, {IEEE: ("light",)}, 10) == [
        BridgeChange(part="devices")
    ]
    assert inventory.set_devices({IEEE: _device("Lamp")}, {}, 11) == []
    assert inventory.update_values(IEEE, {"linkquality": 80}, 12) == [BridgeChange(ieee=IEEE)]
    assert inventory.update_values(IEEE, {"linkquality": 80}, 13) == []
    details = inventory.details(IEEE, DeviceExtras())
    # No value may claim to come from Zigbee2MQTT.
    assert details["diagnostics"]["linkquality"]["source"] == "backend_state"
    assert "z2m" not in str({k: v for k, v in details.items() if k != "last_seen"})
    assert inventory.availability(IEEE) is None
    assert inventory.set_devices({}, {}, 14) == [BridgeChange(part="devices")]
    assert inventory.state_of(IEEE) == {"values": {}, "at": None}


def test_other_inventory_ignores_bridge_messages(make_core: CoreFactory) -> None:
    """The Zigbee2MQTT input reaches a Zigbee2MQTT inventory only."""
    core = make_core()
    assert core.inventory(INSTANCE_ID) is core.bridge_mirror(INSTANCE_ID)
    assert isinstance(core.inventory(INSTANCE_ID), BridgeMirror)
    core._inventories[INSTANCE_ID] = other = NetworkInventory(INSTANCE_ID)
    core.ingest_bridge(
        INSTANCE_ID, InboundMessage("zigbee2mqtt/bridge/state", b"online", False, 1_000)
    )
    assert other.state is None
