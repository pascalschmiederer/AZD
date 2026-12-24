"""Deleting AZD's data after the last entry was removed, and only on request.

The checks of the deletion helper run on folders below the pytest base temp (in the
repository's tmp/); dangerous paths are only handed in to see them refused. The flow
tests go through Home Assistant's Repairs flow manager like the frontend does.
"""

from __future__ import annotations

import ast
import os
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

import pytest
from homeassistant.components.repairs import repairs_flow_manager
from homeassistant.config_entries import SOURCE_IGNORE
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from pytest_homeassistant.common import MockConfigEntry

from custom_components.azd import data_removal, hub
from custom_components.azd.const import DOMAIN
from custom_components.azd.data_removal import (
    ISSUE_DATA_LEFT,
    KIND_DATABASE,
    KIND_EXPORT,
    KIND_SET_ASIDE,
    KIND_STATE,
    STATE_FILES,
    DataFile,
    DataRemovalError,
    backup_running,
    check_base,
    check_target,
    delete_files,
    own_file_kind,
    scan,
)
from custom_components.azd.hub import HUB_KEY

from .conftest import make_entry

OWN = (
    "azd.db",
    "azd.db-wal",
    "azd.db-shm",
    "azd-routing.json",
    "azd-networkmap.json.tmp",
    "azd-energy-scan.json.broken",
    "azd.db.corrupt-20261224T101500Z-2-wal",
)


# -- the deletion helper ---------------------------------------------------------------


@pytest.fixture
def config(tmp_path: Path) -> Path:
    """A configuration directory with a space in its path and AZD's folder in it."""
    folder = tmp_path / "con fig"
    (folder / "azd" / "exports").mkdir(parents=True)
    return folder


def _write(path: Path, size: int = 10) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x" * size)
    return path


def test_own_file_names() -> None:
    assert own_file_kind("azd.db") == KIND_DATABASE
    assert own_file_kind("azd-zerostack.json") == KIND_STATE
    assert own_file_kind("azd-operations.json.broken") == KIND_STATE
    assert own_file_kind("azd.db.corrupt-20261224T101500Z") == KIND_SET_ASIDE
    assert own_file_kind("azd-export-0a1b2c3d.json.gz", in_exports=True) == KIND_EXPORT
    for foreign in (
        "notes.txt",
        "azd-mine.json",
        "azd.db.bak",
        "azd-routing.json.old",
        "azd.db.corrupt-x",
        ".git",
        "azd-export-0a1b2c3d.json.gz",
    ):
        assert own_file_kind(foreign) is None, foreign
    assert own_file_kind("azd.db", in_exports=True) is None
    assert own_file_kind("azd-export-zz.json.gz", in_exports=True) is None


def test_scan_and_delete_only_own_files(config: Path) -> None:
    base = config / "azd"
    for name in OWN:
        _write(base / name)
    export = _write(base / "exports" / "azd-export-0a1b2c3d.json.gz", 2000)
    foreign = [_write(base / "notes.txt"), _write(base / "exports" / "mine.json.gz")]
    _write(base / "sub" / "azd.db")
    inventory = scan(base, config)
    names = sorted(f.path.name for f in inventory.files)
    assert names == sorted([*OWN, export.name])
    assert inventory.size == 10 * len(OWN) + 2000
    assert "exports/ (1 x azd-export-*.json.gz, 2.0 KB)" in inventory.describe()

    # The dry run checks the same and deletes nothing.
    targets = [f.path for f in inventory.files]
    assert delete_files(inventory.base, targets, dry_run=True) == (targets, [])
    assert all(t.exists() for t in targets)

    assert delete_files(inventory.base, targets) == (targets, [])
    assert not any(t.exists() for t in targets)
    assert all(f.exists() for f in foreign)
    assert (base / "sub" / "azd.db").exists()
    assert base.is_dir()
    assert (base / "exports").is_dir()


def test_empty_folders_go_afterwards(config: Path) -> None:
    base = config / "azd"
    targets = [_write(base / "azd.db"), _write(base / "exports" / "azd-export-00000000.json.gz")]
    delete_files(check_base(base, config), targets)
    assert not base.exists()
    assert config.is_dir()


def test_refused_targets(config: Path, tmp_path: Path) -> None:
    base = check_base(config / "azd", config)
    outside = _write(tmp_path / "outside" / "azd.db")
    neighbour = _write(config / "azd-other" / "azd.db")
    link_out = base / "azd-routing.json"
    link_out.symlink_to(outside)
    own = _write(base / "azd.db")
    link_in = base / "azd-diagnosis.json"
    link_in.symlink_to(own)
    (base / "azd-background.json").mkdir()
    _write(base / ".git" / "HEAD")
    detour = tmp_path / "detour"
    detour.symlink_to(base)
    refused = [
        Path(""),
        Path("/"),
        Path.home(),
        Path.home() / ".config",
        Path("azd/azd.db"),
        base / ".." / "azd" / "azd.db",
        base,
        base / ".git",
        base / ".git" / "HEAD",
        link_out,
        link_in,
        detour / "azd.db",
        outside,
        neighbour,
        base / "azd-background.json",
        base / "notes.txt",
        base / "exports" / "azd.db",
        config / "azd-routing.json",
    ]
    for target in refused:
        with pytest.raises(DataRemovalError):
            check_target(base, target)
    # One refused target stops the whole call before anything is deleted.
    with pytest.raises(DataRemovalError):
        delete_files(base, [own, link_out])
    assert own.exists()
    assert outside.exists()
    assert neighbour.exists()


def test_refused_bases(config: Path, tmp_path: Path) -> None:
    elsewhere = tmp_path / "elsewhere" / "azd"
    elsewhere.mkdir(parents=True)
    for base in (
        Path(""),
        Path("azd"),
        config,
        config / "azd-other",
        elsewhere,
        config / ".." / "azd",
    ):
        with pytest.raises(DataRemovalError):
            check_base(base, config)
    linked = tmp_path / "linked"
    linked.mkdir()
    (linked / "azd").symlink_to(elsewhere)
    _write(elsewhere / "azd.db")
    with pytest.raises(DataRemovalError):
        scan(linked / "azd", linked)
    assert (elsewhere / "azd.db").exists()


# -- the offer after removing the last entry ---------------------------------------------


async def _setup(hass: HomeAssistant, base: str, instance: str) -> Any:
    entry = make_entry(base, instance)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    await hass.data[HUB_KEY].core.storage_ready()
    return entry


async def _flow(hass: HomeAssistant, step: str) -> tuple[Any, Any]:
    assert await async_setup_component(hass, "repairs", {})
    manager = repairs_flow_manager(hass)
    assert manager is not None
    result = await manager.async_init(DOMAIN, context={"issue_id": ISSUE_DATA_LEFT})
    assert result["type"] == "menu"
    assert result["menu_options"] == ["keep", "delete"]
    result = await manager.async_configure(result["flow_id"], {"next_step_id": step})
    return manager, result


def _issue(hass: HomeAssistant) -> ir.IssueEntry | None:
    return ir.async_get(hass).async_get_issue(DOMAIN, ISSUE_DATA_LEFT)


async def _remove_last(hass: HomeAssistant, mqtt: Any, hass_storage: dict[str, Any]) -> Path:
    entry = await _setup(hass, "zigbee2mqtt", "00000000-0000-4000-8000-0000000000b1")
    hub = hass.data[HUB_KEY]
    await hub.core.services.config_store.save({"storage": {"max_size_mb": 500}})
    hass_storage["azd.notifications"] = {"version": 1, "key": "azd.notifications", "data": {}}
    folder = Path(hass.config.path("azd"))
    _write(folder / "exports" / "azd-export-0a1b2c3d.json.gz")
    # An ignored discovery is no entry with data.
    MockConfigEntry(domain=DOMAIN, source=SOURCE_IGNORE, unique_id="other").add_to_hass(hass)
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    return folder


async def test_keep_is_the_default(hass: HomeAssistant, mqtt: Any, hass_storage: Any) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    issue = _issue(hass)
    assert issue is not None
    assert issue.is_fixable
    assert not issue.is_persistent
    placeholders = issue.translation_placeholders or {}
    assert placeholders["path"] == str(folder.resolve())
    assert "azd.db" in placeholders["content"]
    assert ".storage/azd.settings" in placeholders["content"]
    assert placeholders["size"].endswith("B")
    _manager, result = await _flow(hass, "keep")
    assert result["type"] == "create_entry"
    assert _issue(hass) is None
    assert (folder / "azd.db").exists()
    assert "azd.settings" in hass_storage
    # Adding AZD again uses the kept data; a new offer is withdrawn with the setup.
    ir.async_create_issue(
        hass,
        DOMAIN,
        ISSUE_DATA_LEFT,
        is_fixable=True,
        severity=ir.IssueSeverity.WARNING,
        translation_key=ISSUE_DATA_LEFT,
    )
    await _setup(hass, "zigbee2mqtt", "00000000-0000-4000-8000-0000000000b2")
    assert _issue(hass) is None


async def test_delete_after_confirmation(hass: HomeAssistant, mqtt: Any, hass_storage: Any) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    assert "azd.instances_left" in hass_storage  # the removed instance is noted
    foreign = _write(folder / "notes.txt")
    manager, result = await _flow(hass, "delete")
    assert result["type"] == "form"
    assert result["step_id"] == "delete"
    assert "azd.db" in result["description_placeholders"]["content"]
    assert (folder / "azd.db").exists()  # showing the confirmation deletes nothing
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert HUB_KEY not in hass.data  # the database was closed first
    assert not (folder / "azd.db").exists()
    assert not (folder / "exports").exists()
    assert sorted(p.name for p in folder.iterdir()) == ["notes.txt"]
    assert foreign.exists()
    assert "azd.settings" not in hass_storage
    assert "azd.notifications" not in hass_storage
    assert "azd.instances_left" not in hass_storage
    assert _issue(hass) is None
    # A new entry starts from scratch.
    await _setup(hass, "zigbee2mqtt", "00000000-0000-4000-8000-0000000000b3")
    assert (folder / "azd.db").exists()


async def test_no_deletion_while_a_backup_runs(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any
) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    hub = hass.data[HUB_KEY]
    await hub.pause_for_backup()
    manager, result = await _flow(hass, "delete")
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "form"
    assert result["errors"] == {"base": "backup_running"}
    assert (folder / "azd.db").exists()
    assert "azd.settings" in hass_storage
    assert hass.data[HUB_KEY] is hub
    await hub.resume_after_backup()
    result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert not (folder / "azd.db").exists()


async def test_removing_one_of_two_entries_keeps_everything(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any
) -> None:
    first = await _setup(hass, "zigbee2mqtt", "00000000-0000-4000-8000-0000000000c1")
    await _setup(hass, "zigbee2mqtt_2", "00000000-0000-4000-8000-0000000000c2")
    await hass.config_entries.async_remove(first.entry_id)
    await hass.async_block_till_done()
    assert _issue(hass) is None
    folder = Path(hass.config.path("azd"))
    assert (folder / "azd.db").exists()
    assert hass.data[HUB_KEY].core.config.instance("00000000-0000-4000-8000-0000000000c2")


async def test_delete_refused_when_an_entry_came_back(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any
) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    manager, _result = await _flow(hass, "keep")
    ir.async_create_issue(
        hass,
        DOMAIN,
        ISSUE_DATA_LEFT,
        is_fixable=True,
        severity=ir.IssueSeverity.WARNING,
        translation_key=ISSUE_DATA_LEFT,
    )
    result = await manager.async_init(DOMAIN, context={"issue_id": ISSUE_DATA_LEFT})
    make_entry("zigbee2mqtt", "00000000-0000-4000-8000-0000000000d1").add_to_hass(hass)
    result = await manager.async_configure(result["flow_id"], {"next_step_id": "delete"})
    assert result["type"] == "abort"
    assert result["reason"] == "in_use"
    assert (folder / "azd.db").exists()


def test_every_state_file_of_the_core_is_known() -> None:
    """New state files in the core must be added to the deletion list."""
    core = Path(data_removal.__file__).parent / "azd_core"
    found: set[str] = set()
    for module in core.rglob("*.py"):
        for node in ast.parse(module.read_text(encoding="utf-8")).body:
            if (
                isinstance(node, ast.Assign)
                and isinstance(node.value, ast.Constant)
                and isinstance(node.value.value, str)
                and any(isinstance(t, ast.Name) and t.id.endswith("_FILE") for t in node.targets)
            ):
                found.add(node.value.value)
    state_files = {name for name in found if name.startswith("azd-") and name.endswith(".json")}
    assert "azd-firmware.json" in state_files
    assert state_files == set(STATE_FILES)


def test_symlink_in_exports_is_skipped_and_refused(config: Path, tmp_path: Path) -> None:
    base = config / "azd"
    outside = _write(tmp_path / "outside" / "data.json.gz")
    link = base / "exports" / "azd-export-0a1b2c3d.json.gz"
    link.symlink_to(outside)
    assert scan(base, config).files == []
    with pytest.raises(DataRemovalError):
        check_target(check_base(base, config), link)
    assert outside.exists()
    assert link.is_symlink()


def test_failed_files_are_reported_and_the_rest_deleted(config: Path) -> None:
    base = check_base(config / "azd", config)
    db, wal = _write(base / "azd.db"), _write(base / "azd.db-wal")
    original = data_removal._unlink_regular

    def failing(name: str, dir_fd: int) -> None:
        if name == "azd.db":
            raise PermissionError("read-only")
        original(name, dir_fd)

    with patch.object(data_removal, "_unlink_regular", failing):
        assert delete_files(base, [db, wal]) == ([wal], [db])
    assert db.exists()
    assert not wal.exists()


async def test_backup_manager_busy(hass: HomeAssistant) -> None:
    assert not backup_running(hass)
    hass.data["backup"] = SimpleNamespace(state="idle")
    assert not backup_running(hass)
    hass.data["backup"] = SimpleNamespace(state="create_backup")
    assert backup_running(hass)
    del hass.data["backup"]


async def test_no_issue_without_data(hass: HomeAssistant, hass_storage: Any) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert _issue(hass) is None


async def test_no_issue_for_a_linked_folder(
    hass: HomeAssistant, hass_storage: Any, tmp_path: Path
) -> None:
    elsewhere = _write(tmp_path / "elsewhere" / "azd.db").parent
    os.symlink(elsewhere, hass.config.path("azd"))
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert _issue(hass) is None
    assert (elsewhere / "azd.db").exists()


async def test_refused_target_deletes_nothing(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any
) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    foreign = _write(folder / "notes.txt")
    original = data_removal.scan

    def with_foreign(base: Path, config_dir: Path) -> Any:
        inventory = original(base, config_dir)
        inventory.files.append(DataFile(inventory.base / foreign.name, 10, "state"))
        return inventory

    manager, result = await _flow(hass, "delete")
    with patch.object(data_removal, "scan", with_foreign):
        result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "abort"
    assert result["reason"] == "refused"
    assert "notes.txt" in result["description_placeholders"]["files"]
    assert (folder / "azd.db").exists()
    assert foreign.exists()
    assert "azd.settings" in hass_storage
    assert _issue(hass) is not None


async def test_partial_deletion_names_the_rest(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any
) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    original = data_removal._unlink_regular

    def failing(name: str, dir_fd: int) -> None:
        if name == "azd.db":
            raise PermissionError("read-only")
        original(name, dir_fd)

    manager, result = await _flow(hass, "delete")
    with patch.object(data_removal, "_unlink_regular", failing):
        result = await manager.async_configure(result["flow_id"], {})
    assert result["type"] == "abort"
    assert result["reason"] == "partial"
    assert result["description_placeholders"] == {"count": "1", "files": "- azd.db"}
    assert (folder / "azd.db").exists()
    assert not (folder / "exports").exists()
    assert "azd.settings" not in hass_storage


@pytest.mark.parametrize("appears", ["entry", "hub"])
async def test_entry_appearing_during_the_stop_stops_the_deletion(
    hass: HomeAssistant, mqtt: Any, hass_storage: Any, appears: str
) -> None:
    folder = await _remove_last(hass, mqtt, hass_storage)
    original = hub.async_stop_hub

    async def stop_and_race(hass_: HomeAssistant) -> None:
        await original(hass_)
        if appears == "entry":
            make_entry("zigbee2mqtt", "00000000-0000-4000-8000-0000000000e1").add_to_hass(hass_)
        else:
            hass_.data[HUB_KEY] = SimpleNamespace(backup_paused=False)  # type: ignore[misc]

    manager, result = await _flow(hass, "delete")
    with patch.object(hub, "async_stop_hub", stop_and_race):
        result = await manager.async_configure(result["flow_id"], {})
    hass.data.pop(HUB_KEY, None)
    assert result["type"] == "abort"
    assert result["reason"] == "in_use"
    assert (folder / "azd.db").exists()
    assert "azd.settings" in hass_storage
