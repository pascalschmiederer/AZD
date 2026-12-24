"""Shared fixtures for core tests; everything runs in memory without network access."""

from __future__ import annotations

from collections.abc import Callable

import pytest

from azd_core.adapters.local import AsyncioTaskRunner, LocalEventBus, PermissionAuthorizer
from azd_core.adapters.memory import MemoryConfigStore, MemoryStorage
from azd_core.config import CONFIG_SCHEMA_VERSION, CoreConfig, parse_config
from azd_core.ports import Permission, Principal
from azd_core.runtime import Core, CoreServices, RuntimeMode
from azd_testing import ManualClock

INSTANCE_ID = "00000000-0000-4000-8000-000000000001"
READER = Principal("reader", "Reader", frozenset({Permission.READ}))
WRITER = Principal("writer", "Writer", frozenset({Permission.WRITE}))


def make_config(**normalizer: int) -> CoreConfig:
    """One instance on base topic ``zigbee2mqtt``."""
    return parse_config(
        {
            "schema_version": CONFIG_SCHEMA_VERSION,
            "instances": [{"id": INSTANCE_ID, "name": "Test", "base_topic": "zigbee2mqtt"}],
            "normalizer": normalizer,
        }
    )


type CoreFactory = Callable[..., Core]


@pytest.fixture
def make_core() -> CoreFactory:
    """Build a core with in-memory services."""

    def factory(mode: RuntimeMode = RuntimeMode.TEST, config: CoreConfig | None = None) -> Core:
        cfg = config or make_config()
        services = CoreServices(
            clock=ManualClock(),
            storage=MemoryStorage(),
            config_store=MemoryConfigStore(cfg.to_dict()),
            events=LocalEventBus(),
            authorizer=PermissionAuthorizer(),
            tasks=AsyncioTaskRunner(),
        )
        return Core(mode, cfg, services)

    return factory
