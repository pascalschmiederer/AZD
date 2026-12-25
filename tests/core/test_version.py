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
    (tmp_path / "VERSION").write_text("1.2.3-dev1\n")
    target = tmp_path / "pyproject.toml"
    target.write_text('[project]\nversion = "1.2.3.dev1"\n')
    monkeypatch.setattr(script, "ROOT", tmp_path)
    monkeypatch.setattr(script, "VERSION_FILE", tmp_path / "VERSION")
    monkeypatch.setattr(script, "public_tags", set)
    built = script._pattern_target("pyproject.toml", r'^(version = ")([^"]+)(")', script.pep440)
    monkeypatch.setattr(script, "TARGETS", [built])
    assert script.bump() == "1.2.3-dev2"
    assert 'version = "1.2.3.dev2"' in target.read_text()
    assert script.check() == []
    with pytest.raises(ValueError, match="unknown part"):
        script.start_beta("build")


def test_dev_counter_moves_on_after_the_public_release(
    repo_copy: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    script = repo_copy
    tags: set[str] = {"v1.0.0-beta.7"}
    monkeypatch.setattr(script, "public_tags", lambda: tags)
    script.VERSION_FILE.write_text("1.0.0-beta.8.dev1\n")
    script.sync()
    assert script.bump() == "1.0.0-beta.8.dev2"
    for name, values in _found(script).items():
        expected = "1.0.0b8.dev2" if name in PYTHON_TARGETS else "1.0.0-beta.8.dev2"
        assert values == [expected] * len(values), name
    assert script.check() == []
    # The release script tags the public version; the next commit develops the next beta.
    tags.add("v1.0.0-beta.8")
    assert script.bump() == "1.0.0-beta.9.dev1"
    assert script.bump() == "1.0.0-beta.9.dev2"
    # Towards the stable release, then on to the next patch once it is tagged.
    assert script.stable() == "1.0.0-dev3"
    with pytest.raises(ValueError, match="already leads to a stable"):
        script.stable()
    assert script.bump() == "1.0.0-dev4"
    tags.add("v1.0.0")
    assert script.bump() == "1.0.1-dev1"
    assert script.start_beta("patch") == "1.0.1-beta.1.dev1"
    assert script.start_beta("minor") == "1.1.0-beta.1.dev1"
    assert script.start_beta("major") == "2.0.0-beta.1.dev1"
    assert script.check() == []


def test_a_public_version_without_counter_starts_counting_at_its_successor(
    repo_copy: ModuleType, monkeypatch: pytest.MonkeyPatch
) -> None:
    script = repo_copy
    monkeypatch.setattr(script, "public_tags", set)
    script.VERSION_FILE.write_text("1.0.0-beta.8\n")
    script.sync()
    assert script.bump() == "1.0.0-beta.9.dev1"
    assert script.public_form("1.0.0-beta.9.dev1") == "1.0.0-beta.9"
    assert script.public_form("1.0.1-dev4") == "1.0.1"
    with pytest.raises(ValueError, match="not a public version"):
        script.parse("1.0.0-beta.9.dev1")


@pytest.mark.parametrize(
    "version",
    [
        "1.2.3-beta.0",
        "1.2.3-beta",
        "1.2.3-rc.1",
        "1.2.3b1",
        "01.2.3",
        "1.2.3-dev0",
        "1.2.3.dev1",
        "1.2.3-beta.1-dev1",
        "1.2.3-dev1.beta.1",
    ],
)
def test_invalid_versions_are_rejected(repo_copy: ModuleType, version: str) -> None:
    repo_copy.VERSION_FILE.write_text(version + "\n")
    with pytest.raises(ValueError, match="VERSION does not hold"):
        repo_copy.check()


@pytest.mark.parametrize("version", ["0.0.25", "0.1.0-beta.3", "1.0.0-beta.8.dev2", "1.0.1-dev3"])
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


#: Order of a development cycle; Python sorts a development build before its target.
CHAIN = [
    "0.0.25",
    "0.1.0-beta.1",
    "0.1.0-beta.2.dev1",
    "0.1.0-beta.2.dev2",
    "0.1.0-beta.2",
    "0.1.0-beta.10",
    "0.1.0-dev1",
    "0.1.0",
    "0.1.1-dev1",
    "0.1.1-beta.1",
]


def test_forms_are_valid_and_python_order_follows_the_cycle() -> None:
    script = _load_version_script()
    python = [Version(script.pep440(v)) for v in CHAIN]
    # PEP 440 puts X.Y.Z.devM before every beta of X.Y.Z; within a target the order holds.
    assert python[:6] == sorted(python[:6])
    assert python[6] < python[7]
    assert python[8] < python[9]
    assert len(set(python)) == len(python)
    for version in CHAIN:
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
    for version in CHAIN:
        awesomeversion.AwesomeVersion(version, ensure_strategy=allowed)
    public = ["0.0.25", "0.1.0-beta.1", "0.1.0-beta.2", "0.1.0-beta.10", "0.1.0"]
    versions = [awesomeversion.AwesomeVersion(v, ensure_strategy=allowed) for v in public]
    assert all(a < b for a, b in itertools.pairwise(versions))


def test_main_exit_codes(
    repo_copy: ModuleType, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    script = repo_copy
    monkeypatch.setattr(script, "public_tags", set)
    assert script.main([]) == 2
    assert script.main(["stable", "x"]) == 2
    assert script.main(["check", "x"]) == 2
    assert script.main(["sync", "x"]) == 2
    assert script.main(["bump", "minor"]) == 2
    assert script.main(["beta"]) == 2
    assert script.main(["stable"]) == 2
    assert "already leads to a stable" in capsys.readouterr().err
    assert script.main(["beta", "minor"]) == 0
    assert "0.1.0-beta.1.dev1" in capsys.readouterr().out
    assert script.main(["check"]) == 0
    assert script.main(["bump"]) == 0
    assert "0.1.0-beta.1.dev2" in capsys.readouterr().out
    assert script.main(["stable"]) == 0
    assert script.main(["check"]) == 0
    assert "0.1.0-dev3 consistent" in capsys.readouterr().out
    assert script.main(["beta", "build"]) == 2
