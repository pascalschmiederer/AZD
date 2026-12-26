"""Release ZIP and the local manifest checks (scripts/release-bauen.py, ha-pruefen.py)."""

from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import sysconfig
import zipfile
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[2]


def _script(name: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "scripts" / name)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def test_zip_holds_exactly_the_release_content(tmp_path: Path) -> None:
    release = _script("release-bauen.py")
    target = tmp_path / "azd.zip"
    collector = tmp_path / "built.js"
    collector.write_text('var VERSION = "0.0.0";\n', encoding="utf-8")
    names = release.build(target, collector=collector)
    assert "azd_collector.cjs" in names
    assert "manifest.json" in names
    assert "__init__.py" in names
    assert "translations/de.json" in names
    assert "azd_core/runtime.py" in names
    assert "azd_core/py.typed" in names
    # The collector for the installation from the interface ships in the core.
    assert "azd_core/bundles/azd_collector.cjs" in names
    # The built panel bundle ships, its sources do not.
    assert "frontend/azd-panel.js" in names
    assert not [n for n in names if n.endswith(".ts") or "node_modules" in n]
    forbidden = (
        "azd_core/examples/",
        "azd_core/replay_summary.py",
        "azd_core/__main__.py",
        "azd_core/replay_runner.py",
    )
    assert not [n for n in names if n.startswith(forbidden)]
    assert not [n for n in names if "__pycache__" in n or n.endswith(".pyc")]
    assert not [n for n in names if n.startswith(("tests/", "docs/"))]
    # Built twice, byte-identical.
    again = tmp_path / "again.zip"
    release.build(again, collector=collector)
    assert target.read_bytes() == again.read_bytes()


def test_bundled_core_works_without_replay_tools_and_examples(tmp_path: Path) -> None:
    release = _script("release-bauen.py")
    target = tmp_path / "azd.zip"
    release.build(target)
    with zipfile.ZipFile(target) as archive:
        archive.extractall(tmp_path / "azd")
    script = (
        "import importlib, pkgutil, azd_core\n"
        "for m in pkgutil.walk_packages(azd_core.__path__, 'azd_core.'):\n"
        "    importlib.import_module(m.name)\n"
        "from azd_core.runtime import Core\n"
        "print('ok')\n"
    )
    result = subprocess.run(
        [sys.executable, "-I", "-B", "-c", script],
        cwd=tmp_path / "azd",
        capture_output=True,
        text=True,
        check=False,
        env={"PYTHONPATH": str(tmp_path / "azd")},
    )
    assert result.stdout.strip() == "ok", result.stderr


def test_integration_loads_from_zip_like_home_assistant(tmp_path: Path) -> None:
    """The integration imports from ``config/custom_components/azd`` alone.

    Home Assistant has no top-level ``azd_core`` package: the editable install of the
    development venv must not hide absolute lookups (beta 0.0.65: ``No module named
    'azd_core'`` in the config flow). ``-S`` skips the ``.pth`` files of site-packages.
    """
    release = _script("release-bauen.py")
    target = tmp_path / "azd.zip"
    release.build(target, collector=release.COLLECTOR)
    config = tmp_path / "config"
    with zipfile.ZipFile(target) as archive:
        archive.extractall(config / "custom_components" / "azd")
    script = (
        "import sys, importlib, pkgutil\n"
        f"sys.path[:0] = [{str(config)!r}, {sysconfig.get_paths()['purelib']!r}]\n"
        "try:\n"
        "    import azd_core\n"
        "    raise SystemExit('azd_core must not be importable on its own')\n"
        "except ModuleNotFoundError:\n"
        "    pass\n"
        "import custom_components.azd as azd\n"
        "for m in pkgutil.walk_packages(azd.__path__, 'custom_components.azd.'):\n"
        "    importlib.import_module(m.name)\n"
        "from custom_components.azd.azd_core.collector_install import load_bundle\n"
        "assert load_bundle() is not None\n"
        "print('ok')\n"
    )
    result = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "-c", script],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.stdout.strip() == "ok", result.stderr


def test_manifest_checks_pass_and_catch_problems(tmp_path: Path) -> None:
    checker = _script("ha-pruefen.py")
    assert checker.check() == []
    copy = tmp_path / "repo"
    shutil.copytree(ROOT / "custom_components", copy / "custom_components", symlinks=True)
    shutil.copy(ROOT / "hacs.json", copy / "hacs.json")
    (copy / "VERSION").write_text("9.9.9\n")
    hacs = json.loads((copy / "hacs.json").read_text())
    (copy / "hacs.json").write_text(json.dumps({**hacs, "version": "1"}))
    problems = checker.check(copy)
    assert any("version 0" in p or "statt 9.9.9" in p for p in problems)
    assert any("keine version" in p for p in problems)


def test_release_content_listing(tmp_path: Path) -> None:
    """Every file of the ZIP is runtime content or a license notice."""
    release = _script("release-bauen.py")
    names = release.build(tmp_path / "azd.zip", collector=release.COLLECTOR)
    legal = {"LICENSE", "NOTICE", "LICENSE-APACHE-2.0"}
    assert legal <= set(names)
    assert "Apache License" in (ROOT / "data" / "zerostack" / "LICENSE").read_text()
    allowed_suffixes = {".py", ".json", ".yaml", ".js", ".cjs", ".typed"}
    brand = {"brand/icon.png", "brand/icon@2x.png", "brand/dark_icon.png", "brand/dark_icon@2x.png"}
    assert brand <= set(names)
    unexpected = [
        n for n in names if n not in legal | brand and Path(n).suffix not in allowed_suffixes
    ]
    assert unexpected == []
    # No tests, sources, examples or documentation; the top level is the integration itself.
    assert not [n for n in names if "test" in Path(n).parts[0] or n.endswith((".md", ".ts"))]
    assert not [n for n in names if n.startswith(("azd_core/replay", "azd_core/examples"))]
    top = {n.split("/")[0] for n in names if "/" in n}
    assert top == {"azd_core", "brand", "frontend", "translations"}
    print("\n".join(names))


def test_license_is_the_plain_mit_text() -> None:
    """GitHub and the Marketplace check identify the license only from the unchanged MIT text."""
    text = (ROOT / "LICENSE").read_text(encoding="utf-8")
    assert text.startswith("MIT License\n\nCopyright (c) ")
    assert text.endswith("OTHER DEALINGS IN THE\nSOFTWARE.\n")
    assert "---" not in text
