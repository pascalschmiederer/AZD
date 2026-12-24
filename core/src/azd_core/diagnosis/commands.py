"""API commands of the diagnosis engine; docs/API.md, "Diagnosis engine"."""

from __future__ import annotations

import math
from collections.abc import Mapping
from functools import partial
from typing import TYPE_CHECKING, Any

from ..api import (
    ApiInputError,
    ApiNotFoundError,
    ApiUnavailableError,
    command,
)
from ..metrics.commands import _known_devices, _range, _target
from ..model import ModelError
from ..params import bool_param, settings_change
from ..profiles.model import instance_layers
from ..storage import StorageError
from .engine import DiagnosisEngine
from .rules import rate_test
from .settings import ENGINE_KEY, FIELDS, describe, validate_engine

if TYPE_CHECKING:
    from ..runtime import Core

#: Most answers one test result may carry.
MAX_TEST_ANSWERS = 1000


async def _evaluate(
    core: Core, engine: DiagnosisEngine, params: Mapping[str, Any]
) -> dict[str, Any]:
    instance_id, ieee = _target(core, params)
    with_devices = bool_param(params, "include_devices", default=True)
    query = dict(params)
    if "period" not in query and "from" not in query and "to" not in query:
        query["period"] = engine.settings.period
    start, end, period = _range(query, core.services.clock.now_ms())
    if not core.storage_is_ready:
        raise ApiUnavailableError("storage is not ready yet")
    if ieee is not None and ieee not in _known_devices(core, instance_id):
        raise ApiNotFoundError(f"unknown device {ieee}")
    try:
        result = await engine.evaluate(instance_id, start, end, ieee=ieee)
    except ModelError as err:
        raise ApiInputError(str(err)) from err
    except StorageError as err:
        raise ApiUnavailableError(str(err)) from err
    result["period"] = period
    if not with_devices:
        result["devices"] = None
    return result


def _number_list(value: object) -> list[float]:
    if not isinstance(value, list) or len(value) > MAX_TEST_ANSWERS:
        raise ApiInputError(f"answers_ms must be a list of at most {MAX_TEST_ANSWERS} numbers")
    out = []
    for item in value:
        if (
            isinstance(item, bool)
            or not isinstance(item, int | float)
            or not math.isfinite(item)
            or not 0 <= item <= 600_000
        ):
            raise ApiInputError("answers_ms: numbers from 0 to 600000 ms required")
        out.append(float(item))
    return out


def _count(params: Mapping[str, Any], key: str, *, optional: bool) -> int | None:
    value = params.get(key)
    if value is None and optional:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= 100_000:
        raise ApiInputError(f"{key} must be a whole number from 0 to 100000")
    return value


async def _rate_test(
    core: Core, engine: DiagnosisEngine, params: Mapping[str, Any]
) -> dict[str, Any]:
    """Rate a test result with the device's effective profile."""
    instance_id, ieee = _target(core, params)
    if ieee is None:
        raise ApiInputError("ieee is required")
    if ieee not in _known_devices(core, instance_id):
        raise ApiNotFoundError(f"unknown device {ieee}")
    answers = _number_list(params.get("answers_ms", []))
    failures = (_count(params, "failures", optional=False) if "failures" in params else 0) or 0
    retries = _count(params, "retries", optional=True)
    layers = instance_layers(core.config.diagnostics, instance_id)
    _info, values, custom = engine._profile(instance_id, ieee, layers)
    result = rate_test(
        values,
        custom_min_samples=custom,
        answers_ms=answers,
        failures=failures,
        retries=retries,
        eng=engine.settings,
    )
    result.update(instance_id=instance_id, ieee=ieee, profile=_info)
    return result


async def _engine_settings(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    return describe(core.config.diagnostics)


async def _engine_update(core: Core, params: Mapping[str, Any]) -> dict[str, Any]:
    """Change engine settings; ``null`` returns a value to its default."""
    await core.profiles.save(settings_change(params, ENGINE_KEY, FIELDS, validate_engine), None)
    return describe(core.config.diagnostics)


def register_diagnosis_commands(core: Core) -> DiagnosisEngine:
    """Register the engine commands; returns the engine."""
    engine = DiagnosisEngine(core)
    core.api.register_all(
        command(
            "diagnostics/evaluate",
            "read",
            "Device ratings with category, reasons, period and certainty.",
            partial(_evaluate, core, engine),
        ),
        command(
            "diagnostics/rate_test",
            "read",
            "Rate a test result with the device's effective profile.",
            partial(_rate_test, core, engine),
        ),
        command(
            "diagnostics/engine",
            "read",
            "Settings of the diagnosis engine with defaults, ranges and origin.",
            partial(_engine_settings, core),
        ),
        command(
            "diagnostics/engine/update",
            "write",
            "Change settings of the diagnosis engine (null = default).",
            partial(_engine_update, core),
        ),
    )
    return engine


__all__ = ["register_diagnosis_commands"]
