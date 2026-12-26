"""Delete the data AZD keeps, after the last instance was removed and only on request.

The single place where the integration deletes files. Removing the last config entry
keeps everything; a Repairs issue (:mod:`.repairs`) then offers to delete it, showing
size and content first. Deleted are only files AZD creates itself, by a fixed list of
names or patterns, in the fixed folder ``<config>/azd`` (from ``hass.config.path``,
never from an input) and its ``exports`` subfolder, plus the stores
``.storage/azd.settings``, ``.storage/azd.notifications`` and ``.storage/azd.instances_left``
through HA's store API.

Every target is checked before it is removed: the path is absolute and has no ``..``;
it is not a symlink; its canonical path is a real child of the canonical base (the
base itself and anything outside are refused); the base must be the real ``azd``
folder of the configuration directory (a symlinked base is refused). Folders are
never removed recursively: ``exports`` and the base go with ``rmdir`` only when they
are empty, so files of others stay together with their folder. Nothing is deleted
while a backup runs or while an AZD entry exists, and the history database is
closed (the shared core stopped) first.
"""

from __future__ import annotations

import contextlib
import logging
import os
import re
import stat
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .azd_core.active_tests.background import STATE_FILE as BACKGROUND_FILE
from .azd_core.diagnosis.state import STATE_FILE as DIAGNOSIS_FILE
from .azd_core.energy_scan.store import STATE_FILE as ENERGY_SCAN_FILE
from .azd_core.export.recording import STATE_FILE as RECORDING_FILE
from .azd_core.firmware.tracker import STATE_FILE as FIRMWARE_FILE
from .azd_core.infrastructure.monitor import STATE_FILE as INFRASTRUCTURE_FILE
from .azd_core.networkmap.state import STATE_FILE as NETWORK_MAP_FILE
from .azd_core.operations.journal import JOURNAL_FILE
from .azd_core.outages import STATE_FILE as AVAILABILITY_FILE
from .azd_core.routing.state import STATE_FILE as ROUTING_FILE
from .azd_core.zerostack.service import STATE_FILE as ZEROSTACK_FILE
from .const import (
    DATABASE_PATH,
    DOMAIN,
    EXPORT_FOLDER,
    INSTANCES_LEFT_STORE_KEY,
    SETTINGS_STORE_KEY,
)
from .notification_store import STORE_KEY as NOTIFICATIONS_STORE_KEY

_LOGGER = logging.getLogger(__name__)

#: Repairs issue offering to delete the data after the last entry was removed.
ISSUE_DATA_LEFT = "data_left"

DATABASE_NAME = DATABASE_PATH[1]
EXPORTS_NAME = EXPORT_FOLDER[1]
#: State files next to the database (``statefile`` also writes ``.tmp``/``.broken``).
STATE_FILES = frozenset(
    {
        AVAILABILITY_FILE,
        BACKGROUND_FILE,
        DIAGNOSIS_FILE,
        ENERGY_SCAN_FILE,
        FIRMWARE_FILE,
        RECORDING_FILE,
        INFRASTRUCTURE_FILE,
        NETWORK_MAP_FILE,
        JOURNAL_FILE,
        ROUTING_FILE,
        ZEROSTACK_FILE,
    }
)
#: Stores in ``.storage`` (removed through :class:`Store`, never as a path).
STORE_KEYS = (SETTINGS_STORE_KEY, NOTIFICATIONS_STORE_KEY, INSTANCES_LEFT_STORE_KEY)

_DATABASE_FILES = frozenset({DATABASE_NAME, f"{DATABASE_NAME}-wal", f"{DATABASE_NAME}-shm"})
#: A damaged database set aside by the storage (``azd.db.corrupt-<UTC stamp>[-n]``).
_SET_ASIDE = re.compile(
    re.escape(DATABASE_NAME) + r"\.corrupt-[0-9]{8}T[0-9]{6}Z(-[0-9]+)?(-wal|-shm)?", re.ASCII
)
#: File names written by the action ``azd.export``.
_EXPORT = re.compile(r"azd-export-[0-9a-f]{8}\.json\.gz", re.ASCII)

KIND_DATABASE = "database"
KIND_STATE = "state"
KIND_SET_ASIDE = "set_aside"
KIND_EXPORT = "export"


#: Reasons of :class:`DataRemovalError` (also the abort reasons of the fix flow).
REASON_IN_USE = "in_use"
REASON_BACKUP = "backup_running"
REASON_REFUSED = "refused"
REASON_PARTIAL = "partial"


class DataRemovalError(Exception):
    """Deleting was refused or incomplete.

    ``reason`` is one of the ``REASON_*`` codes; ``files`` names what was refused or
    what remains (relative to the base where possible).
    """

    def __init__(self, message: str, reason: str = REASON_REFUSED, files: Iterable[str] = ()):
        super().__init__(message)
        self.reason = reason
        self.files = list(files)


def own_file_kind(name: str, *, in_exports: bool = False) -> str | None:
    """Kind of an AZD file by its name, ``None`` for anything AZD does not create."""
    if in_exports:
        return KIND_EXPORT if _EXPORT.fullmatch(name) else None
    if name in _DATABASE_FILES:
        return KIND_DATABASE
    stem = name
    for suffix in (".tmp", ".broken"):
        if name.endswith(suffix):
            stem = name.removesuffix(suffix)
    if stem in STATE_FILES:
        return KIND_STATE
    if _SET_ASIDE.fullmatch(name):
        return KIND_SET_ASIDE
    return None


def data_base(hass: HomeAssistant) -> Path:
    """The fixed data folder ``<config>/azd``; never taken from an input."""
    return Path(hass.config.path(DATABASE_PATH[0]))


def check_base(base: Path, config_dir: Path) -> Path:
    """Canonical base, if it is the real ``azd`` folder of the configuration directory."""
    raw = str(base)
    if not raw or not base.is_absolute() or ".." in base.parts:
        raise DataRemovalError(f"base {raw!r} is not a plain absolute path", files=[raw])
    if base.name != DATABASE_PATH[0]:
        raise DataRemovalError(f"base {raw!r} is not the AZD data folder", files=[raw])
    if base.is_symlink():
        raise DataRemovalError(f"base {raw!r} is a symbolic link", files=[raw])
    try:
        real = Path(os.path.realpath(base, strict=False))
        real_config = Path(os.path.realpath(config_dir, strict=True))
    except OSError as err:
        raise DataRemovalError(f"base {raw!r} cannot be resolved: {err}", files=[raw]) from err
    forbidden = {Path("/"), Path.home(), Path.home() / ".config"}
    if real in forbidden or real != real_config / DATABASE_PATH[0]:
        raise DataRemovalError(
            f"base {raw!r} is not inside the configuration directory", files=[raw]
        )
    return real


def check_target(base: Path, target: Path) -> Path:
    """The target, if AZD may delete it; raises :class:`DataRemovalError` otherwise.

    ``base`` must be the canonical base from :func:`check_base`.
    """
    raw = str(target)
    if not raw or not target.is_absolute() or ".." in target.parts:
        raise DataRemovalError(f"{raw!r} is not a plain absolute path", files=[raw])
    if target.is_symlink():
        raise DataRemovalError(f"{raw!r} is a symbolic link", files=[raw])
    try:
        real = Path(os.path.realpath(target, strict=True))
    except OSError as err:
        raise DataRemovalError(f"{raw!r} cannot be resolved: {err}", files=[raw]) from err
    if real != target:
        raise DataRemovalError(f"{raw!r} leads through a symbolic link", files=[raw])
    if real == base or base not in real.parents:
        raise DataRemovalError(f"{raw!r} is not below {base}", files=[raw])
    parent = real.parent
    if parent == base:
        kind = own_file_kind(real.name)
    elif parent == base / EXPORTS_NAME and not parent.is_symlink():
        kind = own_file_kind(real.name, in_exports=True)
    else:
        raise DataRemovalError(f"{raw!r} is not in a folder AZD writes to", files=[raw])
    if kind is None:
        raise DataRemovalError(f"{raw!r} is not a file AZD creates", files=[raw])
    if not real.is_file():
        raise DataRemovalError(f"{raw!r} is not a regular file", files=[raw])
    return real


@dataclass(frozen=True)
class DataFile:
    """One file AZD created, with its size."""

    path: Path
    size: int
    kind: str


@dataclass
class DataInventory:
    """What AZD keeps: own files below the base and the stores that exist."""

    base: Path
    files: list[DataFile] = field(default_factory=list)
    stores: list[str] = field(default_factory=list)

    @property
    def size(self) -> int:
        return sum(f.size for f in self.files)

    @property
    def empty(self) -> bool:
        return not self.files and not self.stores

    def describe(self) -> str:
        """Language-neutral list of names and sizes for the confirmation."""
        lines: list[str] = []
        for item in self.files:
            if item.kind != KIND_EXPORT:
                lines.append(f"- {item.path.name} ({format_size(item.size)})")
        exports = [f for f in self.files if f.kind == KIND_EXPORT]
        if exports:
            size = format_size(sum(f.size for f in exports))
            lines.append(f"- {EXPORTS_NAME}/ ({len(exports)} x azd-export-*.json.gz, {size})")
        lines.extend(f"- .storage/{key}" for key in self.stores)
        return "\n".join(lines)


def format_size(size: int) -> str:
    """Size in B, KB, MB or GB (decimal, one digit)."""
    value = float(size)
    for unit in ("B", "KB", "MB"):
        if value < 1000:
            return f"{value:.0f} {unit}" if unit == "B" else f"{value:.1f} {unit}"
        value /= 1000
    return f"{value:.1f} GB"


def scan(base: Path, config_dir: Path) -> DataInventory:
    """AZD's own files below the base (blocking); others and links are left out."""
    if not base.exists() and not base.is_symlink():
        return DataInventory(base)
    real = check_base(base, config_dir)
    inventory = DataInventory(real)
    folders = [(real, False)]
    exports = real / EXPORTS_NAME
    if exports.is_dir() and not exports.is_symlink():
        folders.append((exports, True))
    for folder, in_exports in folders:
        for item in sorted(folder.iterdir()):
            kind = own_file_kind(item.name, in_exports=in_exports)
            if kind is None or item.is_symlink() or not item.is_file():
                continue
            inventory.files.append(DataFile(item, item.stat().st_size, kind))
    return inventory


def _open_folder(name: str | Path, dir_fd: int | None = None) -> int:
    """File descriptor of a folder; a symlink in its place is refused by the OS."""
    return os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=dir_fd)


def _unlink_regular(name: str, dir_fd: int) -> None:
    """Delete ``name`` in the folder ``dir_fd`` if it is still a regular file."""
    info = os.stat(name, dir_fd=dir_fd, follow_symlinks=False)
    if not stat.S_ISREG(info.st_mode):
        raise DataRemovalError(f"{name} is no longer a regular file")
    os.unlink(name, dir_fd=dir_fd)


def delete_files(
    base: Path, targets: Iterable[Path], *, dry_run: bool = False
) -> tuple[list[Path], list[Path]]:
    """Delete own files one by one (blocking) and empty AZD folders afterwards.

    Every target is checked by :func:`check_target` first; a refused target raises
    before anything is deleted. With ``dry_run`` the same checks run and nothing is
    deleted. The files are deleted relative to opened folder descriptors (no symlink
    followed), each one tried even if another fails. Returns the deleted (or, with
    ``dry_run``, deletable) files and those that could not be deleted.
    """
    checked = [check_target(base, Path(target)) for target in targets]
    if dry_run:
        return checked, []
    deleted: list[Path] = []
    failed: list[Path] = []
    base_fd = _open_folder(base)
    try:
        exports_fd: int | None = None
        if any(path.parent != base for path in checked):
            exports_fd = _open_folder(EXPORTS_NAME, dir_fd=base_fd)
        try:
            for path in checked:
                folder_fd = base_fd if path.parent == base else exports_fd
                try:
                    if folder_fd is None:
                        raise DataRemovalError(f"{path} has no opened folder")
                    _unlink_regular(path.name, folder_fd)
                except FileNotFoundError:
                    deleted.append(path)  # gone already
                except (OSError, DataRemovalError) as err:
                    _LOGGER.warning("could not delete %s: %s", path, err)
                    failed.append(path)
                else:
                    deleted.append(path)
        finally:
            if exports_fd is not None:
                os.close(exports_fd)
        # Only empty folders go; anything else in them stays, and so does the folder.
        with contextlib.suppress(OSError):
            os.rmdir(EXPORTS_NAME, dir_fd=base_fd)
    finally:
        os.close(base_fd)
    with contextlib.suppress(OSError):
        os.rmdir(base)
    return deleted, failed


def backup_running(hass: HomeAssistant) -> bool:
    """Whether HA's backup manager is busy or AZD is paused for a backup."""
    from .hub import HUB_KEY  # noqa: PLC0415 - avoids an import cycle

    hub = hass.data.get(HUB_KEY)
    if hub is not None and hub.backup_paused:
        return True
    # Looked up by name: importing the backup integration would make it a dependency.
    manager: Any = hass.data.get("backup")
    state = getattr(manager, "state", None)
    return state is not None and str(state) != "idle"


async def async_inventory(hass: HomeAssistant) -> DataInventory:
    """Own files and existing stores, read in the executor."""
    config_dir = Path(hass.config.config_dir)
    inventory = await hass.async_add_executor_job(scan, data_base(hass), config_dir)
    for key in STORE_KEYS:
        if key == INSTANCES_LEFT_STORE_KEY:
            continue  # only a note on removed instances, no data of its own; deleted anyway
        try:
            exists = await Store[Any](hass, 1, key).async_load() is not None
        except Exception:  # an unreadable store still exists and may be removed
            exists = True
        if exists:
            inventory.stores.append(key)
    return inventory


@dataclass
class RemovalResult:
    """What :func:`async_delete_all_data` deleted."""

    files: list[Path]
    stores: list[str]
    size: int


def _check_allowed(hass: HomeAssistant, *, hub_may_run: bool = False) -> None:
    from .hub import HUB_KEY  # noqa: PLC0415 - avoids an import cycle

    if hass.config_entries.async_entries(DOMAIN, include_ignore=False) or (
        not hub_may_run and hass.data.get(HUB_KEY) is not None
    ):
        raise DataRemovalError("an AZD entry exists", REASON_IN_USE)
    if backup_running(hass):
        raise DataRemovalError("a backup is running", REASON_BACKUP)


async def async_delete_all_data(hass: HomeAssistant) -> RemovalResult:
    """Delete all AZD data; only without AZD entries and while no backup runs.

    Runs under the lock that creates the shared core, so no entry can start it
    meanwhile. Stops the core first (it writes its buffer and closes the database),
    checks again, then deletes the own files and removes the stores through HA's
    store API. Files that cannot be deleted are tried all the same and reported
    afterwards (``REASON_PARTIAL``); the stores are removed anyway.
    """
    from .hub import HUB_KEY, async_stop_hub, hub_lock  # noqa: PLC0415 - import cycle

    async with hub_lock(hass):
        _check_allowed(hass, hub_may_run=True)
        hub = hass.data.get(HUB_KEY)
        stores: list[Any] = []
        if hub is not None:
            # The same store objects as the hub: a pending delayed save is cancelled.
            stores = [hub.core.services.config_store, hub.cooldowns]
        await async_stop_hub(hass)
        inventory = await async_inventory(hass)
        _check_allowed(hass)
        deleted, failed = await hass.async_add_executor_job(
            delete_files, inventory.base, [f.path for f in inventory.files]
        )
        _check_allowed(hass)
        for owner in stores:
            if owner is not None:
                await owner.async_remove()
        removed: list[str] = []
        for key in STORE_KEYS:
            await Store[Any](hass, 1, key).async_remove()
            if key in inventory.stores:
                removed.append(key)
    _LOGGER.info(
        "deleted AZD data on request: %d files below %s, stores %s",
        len(deleted),
        inventory.base,
        ", ".join(removed) or "none",
    )
    if failed:
        names = [str(path.relative_to(inventory.base)) for path in failed]
        raise DataRemovalError("some files remain", REASON_PARTIAL, names)
    return RemovalResult(deleted, removed, inventory.size)
