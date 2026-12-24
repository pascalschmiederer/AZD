"""scripts/release-bauen.py accepts a beta VERSION and checks the collector against it."""

from __future__ import annotations

import importlib.util
import sys
import zipfile
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _release_script() -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        "release_bauen", ROOT / "scripts" / "release-bauen.py"
    )
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize(
    ("collector_version", "exit_code"),
    [("0.1.0-beta.2", 0), ("0.1.0b2", 2), ("0.1.0", 2)],
)
def test_beta_release_requires_collector_in_semver_form(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, collector_version: str, exit_code: int
) -> None:
    script = _release_script()
    fake_root = tmp_path / "repo"
    fake_root.mkdir()
    (fake_root / "VERSION").write_text("0.1.0-beta.2\n")
    collector = tmp_path / "azd_collector.cjs"
    collector.write_text(f'var VERSION = "{collector_version}";\n')
    # Only VERSION is read from ``ROOT``; ``build()`` still packs the real integration
    # read-only, and the ZIP is written to tmp_path.
    monkeypatch.setattr(script, "ROOT", fake_root)
    monkeypatch.setattr(script, "COLLECTOR", collector)
    target = tmp_path / "out" / "azd-0.1.0-beta.2.zip"
    assert script.main([str(target)]) == exit_code
    assert target.exists() == (exit_code == 0)
    if exit_code == 0:
        with zipfile.ZipFile(target) as archive:
            assert archive.read("azd_collector.cjs") == collector.read_bytes()
