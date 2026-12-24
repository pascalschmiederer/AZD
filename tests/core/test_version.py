"""The VERSION file is the single source of every version string, including betas."""

from __future__ import annotations

import importlib.util
import itertools
import re
import shutil
import sys
from pathlib import Path
from types import ModuleType

import pytest
from packaging.version import Version  # dependency of pytest

import azd_core

ROOT = Path(__file__).resolve().parents[2]
#: Official SemVer 2.0.0 regular expression (semver.org), used by npm and AwesomeVersion.
SEMVER_ORG = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?"
    r"(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$"
)
PYTHON_TARGETS = {
    "core/pyproject.toml",
    "core/src/azd_core/_version.py",
}


def _load_version_script() -> ModuleType:
    spec = importlib.util.spec_from_file_location("version_script", ROOT / "scripts" / "version.py")
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["version_script"] = module
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def repo_copy(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Version script working on copies of VERSION and of every real target file."""
    script = _load_version_script()
    copy = tmp_path / "repo"
    targets = []
    for target in script.TARGETS:
        relative = target.path.relative_to(ROOT)
        destination = copy / relative
        if not destination.exists():
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(target.path, destination)
        targets.append(target._replace(path=destination))
    shutil.copyfile(ROOT / "VERSION", copy / "VERSION")
    monkeypatch.setattr(script, "ROOT", copy)
    monkeypatch.setattr(script, "VERSION_FILE", copy / "VERSION")
    monkeypatch.setattr(script, "TARGETS", targets)
    script.VERSION_FILE.write_text("0.0.25\n")
    script.sync()
    return script


def _found(script: ModuleType) -> dict[str, list[str | None]]:
    found: dict[str, list[str | None]] = {}
    for target in script.TARGETS:
        relative = target.path.relative_to(script.ROOT).as_posix()
        found.setdefault(relative, []).append(target.read(target.path.read_text()))
    return found


def test_package_version_matches_version_file() -> None:
    script = _load_version_script()
    assert azd_core.__version__ == script.pep440((ROOT / "VERSION").read_text().strip())


def test_all_targets_consistent() -> None:
    assert _load_version_script().check() == []


def test_every_target_is_known() -> None:
    names = {t.path.relative_to(ROOT).as_posix() for t in _load_version_script().TARGETS}
    assert names == PYTHON_TARGETS | {
        "custom_components/azd/manifest.json",
        "z2m_extension/package.json",
        "z2m_extension/package-lock.json",
        "z2m_extension/src/version.ts",
        "core/src/azd_core/bundles/azd_collector.cjs",
        "frontend/package.json",
        "frontend/package-lock.json",
    }


def test_bump_and_sync_on_a_copy(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    script = _load_version_script()
    (tmp_path / "VERSION").write_text("1.2.3\n")
    target = tmp_path / "pyproject.toml"
    target.write_text('[project]\nversion = "1.2.3"\n')
    monkeypatch.setattr(script, "ROOT", tmp_path)
    monkeypatch.setattr(script, "VERSION_FILE", tmp_path / "VERSION")
    built = script._pattern_target("pyproject.toml", r'^(version = ")([^"]+)(")', script.pep440)
    monkeypatch.setattr(script, "TARGETS", [built])
    assert script.bump() == "1.2.4"
    assert script.bump("minor") == "1.3.0"
    assert script.bump("major") == "2.0.0"
    assert 'version = "2.0.0"' in target.read_text()
    assert script.check() == []
    with pytest.raises(ValueError, match="unknown part"):
        script.bump("build")


def test_beta_cycle_writes_each_target_in_its_form(repo_copy: ModuleType) -> None:
    script = repo_copy
    assert script.start_beta("minor") == "0.1.0-beta.1"
    assert script.VERSION_FILE.read_text() == "0.1.0-beta.1\n"
    for name, values in _found(script).items():
        expected = "0.1.0b1" if name in PYTHON_TARGETS else "0.1.0-beta.1"
        assert values == [expected] * len(values), name
    assert len(_found(script)["z2m_extension/package-lock.json"]) == 2
    assert script.check() == []

    assert script.start_beta() == "0.1.0-beta.2"
    assert _found(script)["core/pyproject.toml"] == ["0.1.0b2"]
    assert _found(script)["custom_components/azd/manifest.json"] == ["0.1.0-beta.2"]
    assert script.check() == []

    with pytest.raises(ValueError, match="is a beta"):
        script.bump()
    with pytest.raises(ValueError, match="already a beta"):
        script.start_beta("patch")

    assert script.release() == "0.1.0"
    assert {v for values in _found(script).values() for v in values} == {"0.1.0"}
    assert script.check() == []
    with pytest.raises(ValueError, match="not a beta"):
        script.release()
    with pytest.raises(ValueError, match="give patch, minor or major"):
        script.start_beta()
    assert script.start_beta("patch") == "0.1.1-beta.1"
    assert script.start_beta() == "0.1.1-beta.2"
    script.release()
    assert script.start_beta("major") == "1.0.0-beta.1"


@pytest.mark.parametrize(
    "version", ["1.2.3-beta.0", "1.2.3-beta", "1.2.3-rc.1", "1.2.3b1", "01.2.3"]
)
def test_invalid_versions_are_rejected(repo_copy: ModuleType, version: str) -> None:
    repo_copy.VERSION_FILE.write_text(version + "\n")
    with pytest.raises(ValueError, match="VERSION does not hold"):
        repo_copy.check()


@pytest.mark.parametrize("version", ["0.0.25", "0.1.0-beta.3"])
def test_check_detects_a_mismatch_in_every_target(repo_copy: ModuleType, version: str) -> None:
    script = repo_copy
    script.VERSION_FILE.write_text(version + "\n")
    script.sync()
    for target in script.TARGETS:
        original = target.path.read_text()
        # The SemVer form in a Python target or the PEP 440 form elsewhere is also a mismatch.
        other_form = script.semver if target.render is script.pep440 else script.pep440
        wrong = other_form(version)
        if wrong == target.render(version):
            wrong = "9.9.9"
        target.path.write_text(target.write(original, wrong))
        problems = script.check()
        assert len(problems) == 1, (target.path, problems)
        assert str(target.path.relative_to(script.ROOT)) in problems[0]
        target.path.write_text(original)
    assert script.check() == []


def test_forms_are_valid_and_ordered() -> None:
    script = _load_version_script()
    chain = ["0.0.25", "0.1.0-beta.1", "0.1.0-beta.2", "0.1.0-beta.10", "0.1.0", "0.1.1-beta.1"]
    python = [Version(script.pep440(v)) for v in chain]
    assert python == sorted(python)
    assert len(set(python)) == len(python)
    for version in chain:
        assert str(Version(version)) == script.pep440(version)  # already normalised
        assert SEMVER_ORG.match(script.semver(version))


def test_manifest_form_is_accepted_by_home_assistant() -> None:
    awesomeversion = pytest.importorskip("awesomeversion")
    strategy = awesomeversion.AwesomeVersionStrategy
    # Same strategies as homeassistant.loader uses for custom integrations.
    allowed = [
        strategy.CALVER,
        strategy.SEMVER,
        strategy.SIMPLEVER,
        strategy.BUILDVER,
        strategy.PEP440,
    ]
    chain = ["0.0.25", "0.1.0-beta.1", "0.1.0-beta.2", "0.1.0-beta.10", "0.1.0"]
    versions = [awesomeversion.AwesomeVersion(v, ensure_strategy=allowed) for v in chain]
    assert all(a < b for a, b in itertools.pairwise(versions))


def test_main_exit_codes(repo_copy: ModuleType, capsys: pytest.CaptureFixture[str]) -> None:
    script = repo_copy
    assert script.main([]) == 2
    assert script.main(["release", "x"]) == 2
    assert script.main(["check", "x"]) == 2
    assert script.main(["sync", "x"]) == 2
    assert script.main(["release"]) == 2
    assert "not a beta" in capsys.readouterr().err
    assert script.main(["beta", "minor"]) == 0
    assert "0.1.0-beta.1" in capsys.readouterr().out
    assert script.main(["check"]) == 0
    assert script.main(["bump"]) == 2
    assert script.main(["release"]) == 0
    assert script.main(["check"]) == 0
    assert "0.1.0 consistent" in capsys.readouterr().out
