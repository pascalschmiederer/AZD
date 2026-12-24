"""Configuration model: validation and limits."""

from __future__ import annotations

from typing import Any

import pytest

from azd_core.config import (
    CONFIG_SCHEMA_VERSION,
    ConfigError,
    parse_config,
    upgrade_stored_config,
)

from .conftest import INSTANCE_ID

SECOND = "00000000-0000-4000-8000-000000000002"


def _cfg(*instances: dict[str, Any], **extra: Any) -> dict[str, Any]:
    return {"schema_version": CONFIG_SCHEMA_VERSION, "instances": list(instances), **extra}


def _inst(inst_id: str = INSTANCE_ID, **extra: Any) -> dict[str, Any]:
    return {"id": inst_id, "name": "Home", "base_topic": "zigbee2mqtt", **extra}


def test_stored_broker_of_the_removed_own_client_is_ignored() -> None:
    """Old configurations may still carry ``broker``; HA brings the broker."""
    config = parse_config(_cfg(_inst(broker={"host": "h", "password": "s3cret"})))
    assert config.to_dict()["instances"] == [_inst()]
    assert "s3cret" not in repr(config.to_dict())


def test_all_problems_are_reported_together() -> None:
    bad = {"id": "x", "name": "", "base_topic": "z2m/#"}
    with pytest.raises(ConfigError) as info:
        parse_config(_cfg(bad, normalizer={"dedup_window": 1}, schema_version=7))
    text = " ".join(info.value.problems)
    for fragment in ("schema_version", ".id", ".name", ".base_topic", "dedup"):
        assert fragment in text


def test_duplicate_ids_and_topics_rejected() -> None:
    with pytest.raises(ConfigError, match="more than once"):
        parse_config(_cfg(_inst(), _inst()))
    with pytest.raises(ConfigError, match="used twice"):
        parse_config(_cfg(_inst(), _inst(SECOND)))
    other_topic = {**_inst(SECOND), "base_topic": "z2m2"}
    assert len(parse_config(_cfg(_inst(), other_topic)).instances) == 2


def test_not_an_object() -> None:
    with pytest.raises(ConfigError):
        parse_config([])


def test_storage_settings_defaults_and_limits() -> None:
    defaults = parse_config(_cfg()).storage
    assert (defaults.raw_retention_hours, defaults.rollup_5m_retention_days) == (48, 14)
    assert (defaults.rollup_1h_retention_days, defaults.event_retention_days) == (90, 90)
    assert defaults.max_size_mb == 1024
    custom = parse_config(_cfg(storage={"raw_retention_hours": 24, "max_size_mb": 200}))
    assert custom.storage.raw_retention_hours == 24
    assert parse_config(custom.to_dict()).storage == custom.storage
    with pytest.raises(ConfigError) as info:
        parse_config(_cfg(storage={"raw_retention_hours": 0, "flush_interval_s": True}))
    assert len(info.value.problems) == 2
    with pytest.raises(ConfigError, match="storage: must be an object"):
        parse_config(_cfg(storage=[]))


def test_old_default_write_interval_is_upgraded_on_load() -> None:
    old = _cfg(storage={"flush_interval_s": 5, "raw_retention_hours": 24})
    upgraded = parse_config(upgrade_stored_config(old)).storage
    assert (upgraded.flush_interval_s, upgraded.raw_retention_hours) == (120, 24)
    sixty = parse_config(upgrade_stored_config(_cfg(storage={"flush_interval_s": 60}))).storage
    assert sixty.flush_interval_s == 120
    assert old["storage"]["flush_interval_s"] == 5  # input not changed
    for kept in (1, 30, 90, 300):
        stored = _cfg(storage={"flush_interval_s": kept})
        assert parse_config(upgrade_stored_config(stored)).storage.flush_interval_s == kept
    for untouched in (_cfg(), _cfg(storage=[]), _cfg(storage={"flush_interval_s": True})):
        assert upgrade_stored_config(untouched) is untouched
    # Only loading upgrades: a 5 set through the API now stays.
    assert parse_config(old).storage.flush_interval_s == 5
