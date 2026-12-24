"""Decoding of MQTT payloads with a size limit, shared by the message handlers."""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any


def parse_json(payload: bytes, limit: int | None = None) -> Any:
    """Decoded JSON; ``None`` if larger than ``limit`` bytes or not valid JSON."""
    if limit is not None and len(payload) > limit:
        return None
    try:
        return json.loads(payload)
    except ValueError, RecursionError:
        return None


def json_object(payload: bytes, limit: int | None = None) -> Mapping[str, Any] | None:
    """Decoded JSON object; ``None`` for anything else (see :func:`parse_json`)."""
    data = parse_json(payload, limit)
    return data if isinstance(data, Mapping) else None


__all__ = ["json_object", "parse_json"]
