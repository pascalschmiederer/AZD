"""Five states of the devices, missing devices and the values for the entities."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import pytest

from azd_core.api import ApiRequest
from azd_core.automation import network_values
from azd_core.automation.values import DEVICE_COUNT_KEYS, PROBLEM_KEYS
from azd_core.bridge import removed_device
from azd_core.device_status import DEVICE_STATES, device_status
from azd_core.infrastructure.monitor import Incident
from azd_core.outages import GRACE_MS, STATE_FILE
from azd_core.ports import InboundMessage
from azd_core.runtime import Core
from azd_testing import ManualClock
from azd_testing.zha_data import small_network

from .conftest import INSTANCE_ID, READER, WRITER, CoreFactory
from .test_outages import _log
from .test_zha import KEY, PLUG, TEMP, snapshot
from .test_zha import run as run_zha

BASE = "zigbee2mqtt"
LAMPS = [f"0x00124b00000000{i:02x}" for i in range(1, 6)]
Scenario = Callable[[Core, ManualClock], Awaitable[None]]


def run(make_core: CoreFactory, scenario: Scenario) -> None:
    async def main() -> None:
        core = make_core()
        clock = core.services.clock
        assert isinstance(clock, ManualClock)
        await core.start()
        try:
            await scenario(core, clock)
        finally:
            await core.stop()

    asyncio.run(main())


def send(core: Core, topic: str, payload: Any, *, retained: bool = False) -> None:
    core.ingest_bridge(
        INSTANCE_ID,
        InboundMessage(
            f"{BASE}/{topic}",
            json.dumps(payload).encode(),
            retained,
            core.services.clock.now_ms(),
        ),
    )


def inventory(core: Core, ieees: list[str], **fields: Any) -> None:
    devices = [
        {
            "ieee_address": ieee,
            "friendly_name": f"Lamp {ieee[-1]}",
            "type": "Router",
            "power_source": "Mains (single phase)",
            "interview_state": "SUCCESSFUL",
            **fields,
        }
        for ieee in ieees
    ]
    coordinator = {"ieee_address": "0x00124b00000000ff", "type": "Coordinator"}
    send(core, "bridge/devices", [coordinator, *devices])


def available(core: Core, ieee: str, state: str) -> None:
    send(core, f"Lamp {ieee[-1]}/availability", {"state": state})


def network(core: Core, clock: ManualClock) -> None:
    """Five lamps, all online, well after the start."""
    send(core, "bridge/state", {"state": "online"})
    inventory(core, LAMPS)
    for ieee in LAMPS:
        available(core, ieee, "online")
    clock.advance(GRACE_MS + 1)


def counts(core: Core) -> dict[str, int]:
    status = device_status(core, INSTANCE_ID)
    assert status.reason is None
    return {state: len(found) for state, found in status.devices.items() if found}


async def values(core: Core) -> dict[str, Any]:
    found = await network_values(core, INSTANCE_ID, {*DEVICE_COUNT_KEYS, *PROBLEM_KEYS})
    assert set(found) == {*DEVICE_COUNT_KEYS, *PROBLEM_KEYS}
    return {key: item["value"] for key, item in found.items()}


def test_online_offline_and_back(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        assert counts(core) == {"online": 5}
        heard: list[str] = []
        stop = core.outages.subscribe(heard.append)
        available(core, LAMPS[0], "offline")
        assert heard == [INSTANCE_ID]
        assert counts(core) == {"online": 4, "offline": 1}
        (lamp,) = device_status(core, INSTANCE_ID).devices["offline"]
        assert lamp == {"ieee": LAMPS[0], "name": "Lamp 1", "since": clock.now_ms()}
        found = await values(core)
        assert (found["devices_total"], found["devices_offline"]) == (5, 1)
        # One device is no problem of the network.
        assert (found["network_problem"], found["communication_failure"]) == (False, False)
        available(core, LAMPS[0], "online")
        assert counts(core) == {"online": 5}
        stop()
        available(core, LAMPS[0], "offline")
        assert len(heard) == 2

    run(make_core, scenario)


def test_change_while_the_values_are_read(
    make_core: CoreFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        handle = core.api.handle

        async def slow(*args: Any) -> Any:
            answer = await handle(*args)
            available(core, LAMPS[0], "offline")
            return answer

        monkeypatch.setattr(core.api, "handle", slow)
        assert (await network_values(core, INSTANCE_ID))["devices_offline"]["value"] == 1

    run(make_core, scenario)


def test_without_the_backend_nothing_is_claimed(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        assert set((await values(core)).values()) == {None}
        network(core, clock)
        available(core, LAMPS[0], "offline")
        clock.advance(1_000)
        send(core, "bridge/state", {"state": "offline"})
        # No device is called offline because Zigbee2MQTT is.
        assert set((await values(core)).values()) == {None}
        incidents = core.infrastructure.monitor.state(INSTANCE_ID).incidents
        incidents["z2m_offline"] = Incident("z2m_offline", clock.now_ms(), "test")
        found = await values(core)
        assert (found["network_problem"], found["communication_failure"]) == (True, True)
        assert found["devices_offline"] is None
        incidents.clear()

        clock.advance(3_600_000)
        send(core, "bridge/state", {"state": "online"})
        available(core, LAMPS[1], "offline")
        # Offline before the restart: offline. Only found so after it: not known yet.
        assert counts(core) == {"online": 3, "offline": 1, "unknown": 1}
        clock.advance(GRACE_MS)
        assert counts(core) == {"online": 3, "offline": 2}

    run(make_core, scenario)


def test_no_availability_is_unknown_and_not_zero(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        send(core, "bridge/state", {"state": "online"})
        inventory(core, LAMPS)
        found = await values(core)
        assert (found["devices_total"], found["devices_unknown"]) == (5, 5)
        assert found["devices_online"] is None
        assert found["devices_offline"] is None

    run(make_core, scenario)


def test_all_offline_is_a_failure_of_the_network(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        for ieee in LAMPS[:4]:
            available(core, ieee, "offline")
        assert (await values(core))["communication_failure"] is False
        available(core, LAMPS[4], "offline")
        found = await values(core)
        assert (found["network_problem"], found["communication_failure"]) == (True, True)

    run(make_core, scenario)


@pytest.mark.parametrize(
    "choice",
    [{"settings": {"availability_check": False}}, {"profile": "switched_light"}],
)
def test_excluded_by_the_profile(make_core: CoreFactory, choice: dict[str, Any]) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        available(core, LAMPS[0], "offline")
        core.config.diagnostics.setdefault("instances", {})[INSTANCE_ID] = {
            "devices": {LAMPS[0]: choice}
        }
        assert counts(core) == {"online": 4, "excluded": 1}
        # Also when it is gone.
        inventory(core, LAMPS[1:])
        assert counts(core) == {"online": 4, "excluded": 1}

    run(make_core, scenario)


def test_disabled_in_zigbee2mqtt_is_excluded(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        send(core, "bridge/state", {"state": "online"})
        inventory(core, LAMPS, disabled=True)
        assert counts(core) == {"excluded": 5}

    run(make_core, scenario)


def test_missing_until_back_or_confirmed(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        send(core, "bridge/devices", [])  # nothing at all is no inventory
        inventory(core, LAMPS[2:])
        assert counts(core) == {"online": 3, "unknown": 2}
        clock.advance(GRACE_MS)
        assert counts(core) == {"online": 3, "missing": 2}
        assert (await values(core))["devices_total"] == 5
        inventory(core, LAMPS[1:])
        available(core, LAMPS[1], "online")
        assert counts(core) == {"online": 4, "missing": 1}

        async def confirm(principal: Any, **params: Any) -> Any:
            params["instance_id"] = INSTANCE_ID
            request = ApiRequest("1", "availability/confirm_missing", params)
            return await core.api.handle(request, principal)

        assert (await confirm(READER)).error.code.value == "forbidden"
        assert (await confirm(WRITER, ieee=LAMPS[1])).error.code.value == "not_found"
        answer = await confirm(WRITER, ieee=LAMPS[0])
        assert answer.result["devices"] == [{"ieee": LAMPS[0], "name": "Lamp 1"}]
        assert (await confirm(WRITER)).result["devices"] == []
        assert counts(core) == {"online": 4}

    run(make_core, scenario)


@pytest.mark.parametrize("answer_first", [True, False])
@pytest.mark.parametrize("by_name", [True, False])
def test_removed_in_zigbee2mqtt_is_not_missing(
    make_core: CoreFactory, answer_first: bool, by_name: bool
) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        answer = {
            "data": {"id": "Lamp 1" if by_name else LAMPS[0], "block": False, "force": False},
            "status": "ok",
        }
        if answer_first:
            send(core, "bridge/response/device/remove", answer)
            assert counts(core) == {"online": 5}
        inventory(core, LAMPS[1:])
        if not answer_first:
            send(core, "bridge/response/device/remove", answer)
        clock.advance(GRACE_MS)
        assert counts(core) == {"online": 4}

    run(make_core, scenario)


def test_only_a_successful_removal_counts() -> None:
    assert removed_device(b'{"data":{"id":"x"},"status":"ok"}') == "x"
    for payload in (
        b'{"data":{},"status":"error","error":"x"}',
        b'{"data":{"id":"x"},"status":"error"}',
        b'{"data":[],"status":"ok"}',
        b"[]",
        b"{",
    ):
        assert removed_device(payload) is None


def test_failed_pairing_is_no_known_device(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        network(core, clock)
        inventory(core, ["0x00124b0000000009"], interview_state="IN_PROGRESS")
        inventory(core, LAMPS)
        clock.advance(GRACE_MS)
        assert counts(core) == {"online": 5}

    run(make_core, scenario)


def test_known_devices_survive_a_restart(tmp_path: Path) -> None:
    async def scenario() -> None:
        log, clock = _log(tmp_path)
        await log.load(None)
        records = {i: {"name": i[-1], "type": "Router"} for i in LAMPS}
        log.take_inventory("net", records, clock.now)
        await log.close()
        again, clock = _log(tmp_path)
        await again.load(None)
        again.take_inventory("net", {LAMPS[0]: records[LAMPS[0]]}, clock.now)
        assert set(again.missing("net")) == set(LAMPS[1:])
        await again.close()
        last, _clock = _log(tmp_path)
        await last.load(None)
        assert set(last.missing("net")) == set(LAMPS[1:])
        assert last.missing("net")[LAMPS[1]].missing_since == clock.now
        # A file from before the known devices were kept.
        path = tmp_path / STATE_FILE
        data = json.loads(path.read_text())
        del data["instances"]["net"]["known"]
        path.write_text(json.dumps(data))
        old, _clock = _log(tmp_path)
        await old.load(None)
        assert old.missing("net") == {}

    asyncio.run(scenario())


def test_zha(make_core: CoreFactory) -> None:
    async def scenario(core: Core, clock: ManualClock) -> None:
        await core.zha.ingest(INSTANCE_ID, snapshot())
        clock.advance(GRACE_MS + 1)
        assert sum(counts(core).values()) == 3
        devices = small_network()
        # A device ZHA could not hand over is not gone.
        part = [d for d in devices if d["ieee"].replace(":", "") not in PLUG]
        await core.zha.ingest(INSTANCE_ID, snapshot(part, missing=("devices",)))
        assert core.outages.missing(INSTANCE_ID) == {}
        await core.zha.ingest(INSTANCE_ID, snapshot(part))
        assert set(core.outages.missing(INSTANCE_ID)) == {PLUG}
        clock.advance(GRACE_MS)
        assert counts(core)["missing"] == 1
        # Removed in ZHA by the user.
        core.zha.on_removed(INSTANCE_ID, TEMP)
        part = [d for d in part if d["ieee"].replace(":", "") not in TEMP]
        await core.zha.ingest(INSTANCE_ID, snapshot(part))
        assert set(core.outages.missing(INSTANCE_ID)) == {PLUG}
        # Without the extended diagnosis only the user takes devices away.
        part = [d for d in part if d["ieee"].replace(":", "") not in KEY]
        await core.zha.ingest(INSTANCE_ID, snapshot(part, extended=False))
        assert set(core.outages.missing(INSTANCE_ID)) == {PLUG}
        await core.zha.ingest(INSTANCE_ID, snapshot(online=False, devices=None))
        assert device_status(core, INSTANCE_ID).reason is not None

    run_zha(make_core, scenario)


def test_every_state_has_a_value() -> None:
    assert {f"devices_{state}" for state in DEVICE_STATES} < set(DEVICE_COUNT_KEYS)
