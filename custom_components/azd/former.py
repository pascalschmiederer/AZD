"""Reading the settings of the former project ``z2m``; never changing them.

The former integration keeps its diagnostic configuration in ``.storage/z2m.latency``
and its base topic in its config entry. Both are only read: the former project can keep
running next to AZD (own domain ``azd``) and is left as it was.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant

from .azd_core.profiles.former import FORMER_STORE_KEY, MAX_FORMER_BYTES, FormerConfigError

#: Domain of the former integration.
FORMER_DOMAIN = "z2m"


def former_store_path(hass: HomeAssistant) -> Path:
    """Path of the former project's store file."""
    return Path(hass.config.path(".storage", FORMER_STORE_KEY))


def _read(path: Path) -> dict[str, Any] | None:
    try:
        if path.stat().st_size > MAX_FORMER_BYTES:
            raise FormerConfigError(f"{path.name} is larger than {MAX_FORMER_BYTES} bytes")
        text = path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None
    except OSError as err:
        raise FormerConfigError(f"{path.name} cannot be read: {err.strerror}") from err
    try:
        data = json.loads(text)
    except (ValueError, RecursionError) as err:
        raise FormerConfigError(f"{path.name} is no valid JSON") from err
    if not isinstance(data, dict):
        raise FormerConfigError(f"{path.name} is no store file")
    return data


async def async_read_former(hass: HomeAssistant) -> dict[str, Any] | None:
    """The former store file, ``None`` if there is none; damaged: ``FormerConfigError``."""
    return await hass.async_add_executor_job(_read, former_store_path(hass))


async def async_former_exists(hass: HomeAssistant) -> bool:
    """Whether the former project left a store file."""
    return await hass.async_add_executor_job(former_store_path(hass).is_file)


def former_base_topic(hass: HomeAssistant) -> str | None:
    """Base topic of the former integration, if it is (still) set up."""
    for entry in hass.config_entries.async_entries(FORMER_DOMAIN):
        topic = entry.data.get("base_topic")
        if isinstance(topic, str) and topic.strip():
            return topic.strip()
    return None
