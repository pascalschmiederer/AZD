"""In Home Assistant: export and full recording only for administrators.

The panel is visible to every user; the server refuses export and recording actions
for non-administrators, the recording state stays readable for them.
"""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from custom_components.azd.hub import HUB_KEY

from .conftest import INSTANCE_ID, make_entry


async def _setup(hass: HomeAssistant) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()


async def _command(client: Any, command: str, **params: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "azd/command", "command": command, "params": params})
    message = await client.receive_json()
    assert message["success"], message
    result: dict[str, Any] = message["result"]
    return result


async def test_non_admin_may_not_export_or_record(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    for command, params in (
        ("export/create", {"instance_id": INSTANCE_ID}),
        ("recording/start", {"duration_h": 1}),
        ("recording/stop", {}),
        ("recording/discard", {}),
        ("recording/export", {"instance_id": INSTANCE_ID}),
    ):
        answer = await _command(client, command, **params)
        assert answer["error"]["code"] == "forbidden", command
    status = await _command(client, "recording/status")
    assert status["ok"] is True
    assert status["result"]["state"] == "idle"


async def test_admin_gets_the_export_document(
    hass: HomeAssistant, mqtt: Any, hass_ws_client: Any
) -> None:
    await _setup(hass)
    client = await hass_ws_client(hass)
    answer = await _command(client, "export/create", instance_id=INSTANCE_ID, period="1h")
    assert answer["ok"] is True, answer
    document = answer["result"]
    assert document["format"] == "azd.export"
    assert document["selection"]["presence_sensitive"] == "removed"
    assert document["selection"]["switching"] == "summary_only"
