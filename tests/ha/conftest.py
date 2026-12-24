"""Fixtures for the Home Assistant integration tests.

The integration is loaded from this repository and MQTT is the harness's mock, so
no test reaches a real broker. Every test fails if Home Assistant reports that the
integration used an API it is retiring (same guard as in the previous project).
"""

from __future__ import annotations

import json
import time
from collections.abc import AsyncGenerator, Generator
from typing import Any
from unittest.mock import MagicMock, Mock, patch

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd.azd_core.infrastructure.medium import Medium
from custom_components.azd.const import CONF_BASE_TOPIC, CONF_INSTANCE_ID, DOMAIN

INSTANCE_ID = "00000000-0000-4000-8000-0000000000a1"


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Load the integration from the repository."""


@pytest.fixture(autouse=True)
def hass_config_dir(hass_tmp_config_dir: str) -> str:
    """A fresh configuration directory per test (the history database lives there)."""
    return hass_tmp_config_dir


@pytest.fixture(autouse=True)
def certain_ssd() -> Generator[MagicMock]:
    """The setup dialog sees a certain SSD, so it asks no retention question.

    Without this the first setup would depend on the disk of the test machine.
    """
    found = Medium("ssd", True, "sda", None, None)
    with patch("custom_components.azd.config_flow.medium_mod.detect", return_value=found) as m:
        yield m


@pytest.fixture(autouse=True)
def no_deprecated_calls(caplog: pytest.LogCaptureFixture) -> Generator[None]:
    """Fail when Home Assistant says this integration used a retiring API."""
    yield
    records = [*caplog.get_records("setup"), *caplog.get_records("call")]
    reports = [
        r.getMessage()
        for r in records
        if r.name == "homeassistant.helpers.frame" and f"integration '{DOMAIN}'" in r.getMessage()
    ]
    assert not reports, "\n".join(reports)


@pytest.fixture
async def mqtt(
    hass: HomeAssistant, mqtt_mock: MagicMock, mqtt_client_mock: MagicMock
) -> AsyncGenerator[MagicMock]:
    """The harness's MQTT; closes the fake socket so no timer is left behind."""
    yield mqtt_mock
    mqtt_client_mock.on_socket_close(mqtt_client_mock, None, Mock(fileno=Mock(return_value=-1)))


def make_entry(base_topic: str = "zigbee2mqtt", instance_id: str = INSTANCE_ID) -> MockConfigEntry:
    """A config entry as the flow creates it."""
    return MockConfigEntry(
        domain=DOMAIN,
        title=base_topic,
        unique_id=base_topic,
        data={CONF_BASE_TOPIC: base_topic, CONF_INSTANCE_ID: instance_id},
    )


def now_ms() -> int:
    """Current time; batches must be plausible against the receive time."""
    return int(time.time() * 1000)


def batch(seq: int = 0, *events: dict[str, Any]) -> str:
    """A collector batch following contract v1."""
    return json.dumps(
        {
            "schema": "azd.collector.batch",
            "version": 1,
            "collector": {"id": "run-1", "version": "0.0.0"},
            "seq": seq,
            "sent_at": now_ms(),
            "events": list(events),
        }
    )
