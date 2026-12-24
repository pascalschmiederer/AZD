"""Checks of command parameters shared by the command modules.

Invalid values raise :class:`ApiInputError` (``invalid_request``), an unknown
instance :class:`ApiNotFoundError` (``not_found``).
"""

from __future__ import annotations

from collections.abc import Callable, Collection, Mapping
from typing import Any, Protocol

from .api import ApiInputError, ApiNotFoundError
from .model import ModelError, normalize_ieee


class _Config(Protocol):
    def instance(self, instance_id: str) -> object | None: ...


def text_param(params: Mapping[str, Any], key: str) -> str:
    """Non-empty text."""
    value = params.get(key)
    if not isinstance(value, str) or not value:
        raise ApiInputError(f"{key} is required and must be text")
    return value


def instance_param(config: _Config, params: Mapping[str, Any]) -> str:
    """``instance_id`` of a configured instance."""
    instance_id = text_param(params, "instance_id")
    if config.instance(instance_id) is None:
        raise ApiNotFoundError(f"unknown instance {instance_id!r}")
    return instance_id


def ieee_param(params: Mapping[str, Any], key: str = "ieee") -> str:
    """Normalized IEEE address."""
    try:
        return normalize_ieee(params.get(key))
    except ModelError as err:
        raise ApiInputError(f"{key} must be an IEEE address") from err


def optional_ieee(params: Mapping[str, Any], key: str = "ieee") -> str | None:
    """Normalized IEEE address, ``None`` when missing."""
    return None if params.get(key) is None else ieee_param(params, key)


def int_param(params: Mapping[str, Any], key: str, low: int, high: int) -> int:
    """Whole number from ``low`` to ``high`` (``bool`` is no number)."""
    value = params.get(key)
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ApiInputError(f"{key} must be a whole number from {low} to {high}")
    return value


def bool_param(params: Mapping[str, Any], key: str, *, default: bool) -> bool:
    """``true`` or ``false``; ``default`` when missing."""
    value = params.get(key, default)
    if not isinstance(value, bool):
        raise ApiInputError(f"{key} must be true or false")
    return value


#: Fixed periods ending now (REQUIREMENTS: last hour, 24 hours, 7 and 14 days).
PERIODS = {"1h": 3_600_000, "24h": 86_400_000, "7d": 7 * 86_400_000, "14d": 14 * 86_400_000}


def time_param(params: Mapping[str, Any], key: str) -> int:
    """Time in UTC milliseconds."""
    value = params.get(key)
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ApiInputError(f"{key} must be a time in UTC milliseconds")
    return value


def period_range(
    params: Mapping[str, Any], now: int, max_range_ms: int | None = None
) -> tuple[int, int, str | None]:
    """``from``/``to`` or a ``period`` ending now (default ``24h``); the period label or
    ``None`` for a free range, which must not exceed ``max_range_ms``."""
    period = params.get("period")
    if "from" in params or "to" in params:
        if period is not None:
            raise ApiInputError("give either period or from/to")
        start, end = time_param(params, "from"), time_param(params, "to")
        if end <= start:
            raise ApiInputError("to must be after from")
        if max_range_ms is not None and end - start > max_range_ms:
            raise ApiInputError(f"time range too long (max {max_range_ms // 86_400_000} days)")
        return start, end, None
    label = "24h" if period is None else period
    span = PERIODS.get(label) if isinstance(label, str) else None
    if span is None:
        raise ApiInputError(f"period must be one of: {', '.join(PERIODS)}")
    return now - span, now, label


def optional_instance(config: _Config, params: Mapping[str, Any]) -> str | None:
    """``instance_id`` of a configured instance, ``None`` when missing."""
    return None if params.get("instance_id") is None else instance_param(config, params)


def optional_text(params: Mapping[str, Any], key: str) -> str | None:
    """Text, ``None`` when missing."""
    value = params.get(key)
    if value is not None and not isinstance(value, str):
        raise ApiInputError(f"{key} must be text")
    return value


def settings_change(
    params: Mapping[str, Any],
    section: str,
    fields: Collection[str],
    validate: Callable[[object, str, list[str]], dict[str, Any]],
) -> Callable[[dict[str, Any]], None]:
    """Change of a settings section of ``diagnostics`` from ``params["settings"]``.

    ``null`` returns a value to its default. Unknown keys raise at once; invalid values
    when the returned function runs (inside ``core.profiles.save``).
    """
    changes = params.get("settings")
    if not isinstance(changes, Mapping) or not changes:
        raise ApiInputError("settings must be an object with at least one setting")
    unknown = sorted(set(changes) - set(fields), key=str)
    if unknown:
        raise ApiInputError(f"unknown settings: {', '.join(map(str, unknown))}")

    def change(diag: dict[str, Any]) -> None:
        current = dict(diag.get(section) or {})
        for key, value in changes.items():
            if value is None:
                current.pop(key, None)
            else:
                current[key] = value
        problems: list[str] = []
        validated = validate(current, f"diagnostics.{section}", problems)
        if problems:
            raise ApiInputError("; ".join(problems))
        if validated:
            diag[section] = validated
        else:
            diag.pop(section, None)

    return change


__all__ = [
    "PERIODS",
    "bool_param",
    "ieee_param",
    "instance_param",
    "int_param",
    "optional_ieee",
    "optional_instance",
    "optional_text",
    "period_range",
    "settings_change",
    "text_param",
    "time_param",
]
