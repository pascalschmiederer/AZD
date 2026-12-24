"""HA side of the self-diagnosis."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_fire_mqtt_message

from custom_components.azd import supervisor as supervisor_mod
from custom_components.azd import transport as transport_mod
from custom_components.azd.azd_core.ports import InboundMessage

from .conftest import INSTANCE_ID


async def test_a_full_queue_is_counted_in_the_transport_state(
    hass: HomeAssistant, mqtt: Any
) -> None:
    release = asyncio.Event()

    async def slow(_message: InboundMessage) -> None:
        await release.wait()

    with patch.object(transport_mod, "QUEUE_LIMIT", 2):
        transport = transport_mod.HaMqttTransport(hass, INSTANCE_ID)
    await transport.subscribe("zigbee2mqtt/#", slow)
    assert transport.state().dropped == 0
    for number in range(6):
        async_fire_mqtt_message(hass, "zigbee2mqtt/x", f"{number}")
    await hass.async_block_till_done(wait_background_tasks=False)
    state = transport.state()
    assert state.dropped >= 1
    # the queue length and its bound are part of the self-diagnosis.
    assert state.queue_limit == 2
    assert state.queued is not None
    assert 1 <= state.queued <= 2  # the worker holds one message
    release.set()
    await transport.close()


async def test_disk_wear_comes_only_from_a_supervisor(hass: HomeAssistant) -> None:
    """HA OS reports the disk wear of the host, nothing else is kept."""
    with patch.object(supervisor_mod, "is_hassio", return_value=False):
        assert supervisor_mod.disk_life_provider(hass) is None
    client = MagicMock()
    client.host.info = AsyncMock(
        return_value=SimpleNamespace(disk_life_time=12.5, hostname="secret-host")
    )
    with (
        patch.object(supervisor_mod, "is_hassio", return_value=True),
        patch("homeassistant.components.hassio.get_supervisor_client", return_value=client),
    ):
        provider = supervisor_mod.disk_life_provider(hass)
        assert provider is not None
        assert await provider() == {"disk_life_time": 12.5, "source": "supervisor"}
