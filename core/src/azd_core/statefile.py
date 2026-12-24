"""JSON state files next to the history database, shared by the services.

Each service keeps its state in ``azd-<name>.json`` next to ``azd.db``. A file is
replaced atomically (write a sibling, sync, rename). A broken or too large file is set
aside as ``<name>.broken``, never deleted, so a start never fails on it and the content
can still be read by hand. Without a database path (replay, tests) there is no file.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
from collections.abc import Callable
from pathlib import Path
from typing import Any

_LOGGER = logging.getLogger(__name__)


def state_path(storage: object, name: str) -> Path | None:
    """File ``name`` next to the database of ``storage``; ``None`` without one."""
    storage_path = getattr(storage, "path", None)
    return Path(storage_path).with_name(name) if storage_path is not None else None


def read_text(path: Path, max_bytes: int | None = None) -> str | None:
    """Content of ``path``; ``None`` if it does not exist, ``ValueError`` if too large."""
    try:
        if max_bytes is not None and path.stat().st_size > max_bytes:
            raise ValueError(f"file larger than {max_bytes} bytes")
        return path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


def write_atomic(path: Path, text: str, *, sync: bool = True) -> None:
    """Replace ``path`` with ``text``: write a sibling, sync it (``sync``), rename."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        handle.write(text)
        if sync:
            handle.flush()
            os.fsync(handle.fileno())
    os.replace(temporary, path)


async def load_json(
    path: Path | None, max_bytes: int | None, apply: Callable[[Any], None], what: str
) -> str | None:
    """Hand the parsed content of ``path`` to ``apply`` (not called without a file).

    Returns ``None``, or why the file was ignored: then it is set aside as
    ``<name>.broken``. ``apply`` raises for content it does not accept.
    """
    if path is None:
        return None
    try:
        text = await asyncio.to_thread(read_text, path, max_bytes)
        if text is not None:
            apply(json.loads(text))
        return None
    except Exception as err:  # a broken file must never stop the start
        _LOGGER.warning("%s %s ignored: %s", what, path, err)
        with contextlib.suppress(OSError):
            await asyncio.to_thread(os.replace, path, path.with_name(path.name + ".broken"))
        return f"{type(err).__name__}: {err}"


__all__ = ["load_json", "read_text", "state_path", "write_atomic"]
