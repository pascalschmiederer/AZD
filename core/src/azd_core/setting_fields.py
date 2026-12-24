"""Fields of the integer settings sections inside ``diagnostics`` (engine, infrastructure).

Shared validation and API description of :mod:`.diagnosis.settings` and
:mod:`.infrastructure.settings`. Like them, this module imports nothing from the rest of
the package, so the profile validation can use it without an import cycle.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True, slots=True)
class SettingField:
    """One setting: integer with range and unit, or a choice (``minimum`` is ``None``)."""

    key: str
    default: int | str
    minimum: int | None
    maximum: int | None
    unit: str | None
    origin: str
    origin_note: str


@dataclass(frozen=True, slots=True)
class IntField(SettingField):
    """An integer setting (always with range and unit)."""

    default: int
    minimum: int
    maximum: int
    unit: str


def validate_fields(
    raw: object,
    path: str,
    problems: list[str],
    fields: Mapping[str, SettingField],
    choices: Mapping[str, tuple[str, ...]] | None = None,
) -> dict[str, Any]:
    """Validated stored values (only those given); problems name the field."""
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        problems.append(f"{path}: must be an object")
        return {}
    out: dict[str, Any] = {}
    for key in sorted(set(raw) - set(fields), key=str):
        problems.append(f"{path}.{key}: unknown setting")
    for key, field in fields.items():
        if key not in raw or raw[key] is None:
            continue
        value = raw[key]
        allowed = (choices or {}).get(key)
        if allowed is not None:
            if value not in allowed:
                problems.append(f"{path}.{key}: one of {', '.join(allowed)} required")
                continue
        elif (
            isinstance(value, bool)
            or not isinstance(value, int)
            or not field.minimum <= value <= field.maximum  # type: ignore[operator]
        ):
            problems.append(f"{path}.{key}: whole number {field.minimum}..{field.maximum} required")
            continue
        out[key] = value
    return out


def describe_fields(
    stored: Mapping[str, Any],
    current: object,
    fields: Mapping[str, SettingField],
    choices: Mapping[str, tuple[str, ...]] | None = None,
) -> dict[str, Any]:
    """Stored values, effective values (``current``) and field descriptions for the API.

    With ``choices`` (even empty) every field names its ``choices`` (``None`` for
    integers); without, the key is left out.
    """

    def field_info(f: SettingField) -> dict[str, Any]:
        allowed = (choices or {}).get(f.key)
        info: dict[str, Any] = {"kind": "integer" if allowed is None else "choice"}
        if choices is not None:
            info["choices"] = list(allowed) if allowed is not None else None
        return {
            **info,
            "default": f.default,
            "min": f.minimum,
            "max": f.maximum,
            "unit": f.unit,
            "origin": f.origin,
            "origin_note": f.origin_note,
        }

    return {
        "settings": dict(stored),
        "effective": {
            key: {
                "value": getattr(current, key),
                "source": "configured" if key in stored else "default",
            }
            for key in fields
        },
        "fields": {f.key: field_info(f) for f in fields.values()},
    }


__all__ = ["IntField", "SettingField", "describe_fields", "validate_fields"]
