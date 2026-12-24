"""Instances (one per HA config entry) and the connector port."""

from __future__ import annotations

import asyncio
from typing import Any

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.api import ApiRequest, ApiResponse, ErrorCode
from azd_core.config import InstanceConfig
from azd_core.discovery import parse_bridge_info
from azd_core.model import CapabilityState
from azd_core.ports import DiscoveredInstance, SafetyError, TransportKind
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import FakeConnector, ManualClock

from .conftest import INSTANCE_ID, READER, WRITER, make_config


def _core(connector: FakeConnector | None = None) -> tuple[Core, FakeConnector]:
    connector = connector or FakeConnector()
    cfg = make_config()
    services = CoreServices(
        clock=ManualClock(),
        storage=MemoryStorage(),
        config_store=MemoryConfigStore(cfg.to_dict()),
        events=LocalEventBus(),
        authorizer=PermissionAuthorizer(),
        tasks=AsyncioTaskRunner(),
        connector=connector,
    )
    return Core(RuntimeMode.TEST, cfg, services), connector


def _call(core: Core, command: str, principal: Any = WRITER, **params: Any) -> ApiResponse:
    return asyncio.run(core.api.handle(ApiRequest("1", command, params), principal))


def _code(response: ApiResponse) -> ErrorCode | None:
    return response.error.code if response.error else None


def _ok(response: ApiResponse) -> Any:
    assert response.error is None, response.error
    return response.result


def test_start_opens_and_subscribes_every_instance() -> None:
    core, connector = _core()
    asyncio.run(core.start())
    transport = connector.transports[INSTANCE_ID]
    assert [t for t, _ in transport._subscriptions] == [
        "zigbee2mqtt/bridge/azd/events",
        "zigbee2mqtt/#",
    ]
    status = core.status()["instances"][0]
    assert status["connection"]["connected"] is True
    asyncio.run(core.stop())
    assert connector.closed == [INSTANCE_ID]
    assert core.status()["instances"][0]["connection"] is None


def test_connector_must_respect_the_runtime_mode() -> None:
    core, _ = _core(FakeConnector(TransportKind.PRODUCTION))
    with pytest.raises(SafetyError):
        asyncio.run(core.start())


def test_add_and_remove_while_running_are_persisted() -> None:
    core, connector = _core()

    async def scenario() -> None:
        await core.start()
        instance = InstanceConfig("00000000-0000-4000-8000-000000000002", "Two", "z2m2")
        await core.add_instance(instance)
        assert instance.id in connector.transports
        await core.remove_instance(instance.id)
        assert instance.id not in connector.transports
        await core.stop()

    asyncio.run(scenario())
    assert [i.id for i in core.config.instances] == [INSTANCE_ID]
    store = core.services.config_store
    assert isinstance(store, MemoryConfigStore)
    saved = asyncio.run(store.load())
    assert saved is not None
    assert [i["id"] for i in saved["instances"]] == [INSTANCE_ID]


def test_instances_are_not_managed_through_the_api() -> None:
    """HA config entries own the instances; the own-broker commands are gone."""
    core, _ = _core()
    for command in ("instance/add", "instance/update", "instance/remove"):
        assert _code(_call(core, command, id=INSTANCE_ID)) is ErrorCode.UNKNOWN_COMMAND
    for command in ("connection/check", "instance/discover"):
        assert _code(_call(core, command)) is ErrorCode.UNKNOWN_COMMAND
    listed = _ok(_call(core, "instance/list", READER))
    assert listed == [{"id": INSTANCE_ID, "name": "Test", "base_topic": "zigbee2mqtt"}]


def test_programmatic_instances_and_capabilities() -> None:
    core, connector = _core()

    async def scenario() -> None:
        await core.start()
        instance = InstanceConfig("00000000-0000-4000-8000-000000000002", "HA", "lab")
        await core.add_instance(instance, persist=False)
        assert instance.id in connector.transports
        store = core.services.config_store
        assert isinstance(store, MemoryConfigStore)
        saved = await store.load()
        assert saved is not None
        assert len(saved["instances"]) == 1  # not persisted
        assert await core.set_capability(
            instance.id, "management", CapabilityState.AVAILABLE, "add-on found"
        )
        assert not await core.set_capability(instance.id, "management", CapabilityState.AVAILABLE)
        await _settle(core)
        caps = {c["name"]: c["state"] for c in core.status()["instances"][1]["capabilities"]}
        assert caps == {"management": "available"}
        storage = core.services.storage
        assert isinstance(storage, MemoryStorage)
        assert len(storage.events) == 1
        await core.remove_instance(instance.id, persist=False)
        assert instance.id not in connector.transports
        await core.stop()

    asyncio.run(scenario())


async def _settle(core: Core) -> None:
    """Let background tasks of the core (first capability detection) finish."""
    for _ in range(100):
        if not any(name.startswith("capability:") for name in core.services.tasks.running()):
            return
        await asyncio.sleep(0)
    raise AssertionError("capability task did not finish")


def test_capability_detected_while_stopping_leaves_no_task() -> None:
    """A first detection after stop() started a task that waited for the closed storage
    and outlived the core (lingering task in the HA tests)."""
    core, _connector = _core()

    async def scenario() -> None:
        await core.start()
        await core.stop()
        assert await core.set_capability(
            INSTANCE_ID, "management", CapabilityState.UNSUPPORTED, "stopping"
        )
        assert core.services.tasks.running() == []
        storage = core.services.storage
        assert isinstance(storage, MemoryStorage)
        assert not storage.events

    asyncio.run(scenario())


def test_unchanged_capability_after_restart_is_no_new_event() -> None:
    """Review finding from the real HA: every restart logged "management is now unsupported"."""
    storage = MemoryStorage()

    def restart() -> Core:
        cfg = make_config()
        services = CoreServices(
            clock=ManualClock(),
            storage=storage,
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
            connector=FakeConnector(),
        )
        return Core(RuntimeMode.TEST, cfg, services)

    async def run_once(state: CapabilityState) -> None:
        core = restart()
        await core.start()
        await core.set_capability(INSTANCE_ID, "management", state, "no Home Assistant Supervisor")
        await _settle(core)
        await core.stop()

    async def scenario() -> None:
        await run_once(CapabilityState.UNSUPPORTED)
        assert len(storage.events) == 1
        await run_once(CapabilityState.UNSUPPORTED)  # restart, nothing changed
        assert len(storage.events) == 1
        await run_once(CapabilityState.AVAILABLE)  # restart with a real change
        assert [e.details["state"] for e in storage.events] == ["unsupported", "available"]

    asyncio.run(scenario())


def test_failed_connect_rolls_the_instance_back() -> None:
    class Broken(FakeConnector):
        fail = False

        async def open(self, instance: InstanceConfig) -> Any:
            if self.fail:
                raise ConnectionError("subscribe failed")
            return await super().open(instance)

    connector = Broken()
    core, _ = _core(connector)
    asyncio.run(core.start())
    connector.fail = True
    before = core.config.instances
    instance = InstanceConfig("00000000-0000-4000-8000-000000000003", "HA", "lab")
    with pytest.raises(ConnectionError):
        asyncio.run(core.add_instance(instance, persist=False))
    assert core.config.instances == before
    assert all(i["id"] != instance.id for i in core.status()["instances"])
    connector.fail = False
    asyncio.run(core.add_instance(instance, persist=False))  # a retry works
    assert instance.id in connector.transports


def test_bridge_info_parsing() -> None:
    info = parse_bridge_info(
        "home/z2m/bridge/info",
        b'{"version": "2.1.0", "coordinator": {"type": "zstack3x0", "meta": {"revision": 2024}}}',
    )
    assert info == DiscoveredInstance("home/z2m", "2.1.0", "zstack3x0 2024")
    assert parse_bridge_info("z2m/bridge/info", b"not json") == DiscoveredInstance("z2m")
    assert parse_bridge_info("z2m/bridge/state", b"{}") is None
    assert parse_bridge_info("/bridge/info", b"{}") is None
