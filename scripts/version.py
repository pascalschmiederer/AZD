#!/usr/bin/env python3
"""Keep every version string of the project in step with the ``VERSION`` file.

``VERSION`` in the repository root is the single source of truth (see AGENTS.md).
It holds ``MAJOR.MINOR.PATCH`` or a pre-release ``MAJOR.MINOR.PATCH-beta.N`` (SemVer).

Usage::

    python3 scripts/version.py check            # exit 1 if any target differs
    python3 scripts/version.py sync             # write VERSION into every target
    python3 scripts/version.py bump [part]      # part: patch (default), minor, major
    python3 scripts/version.py beta <part>      # start a beta of the next version: X.Y.Z-beta.1
    python3 scripts/version.py beta             # next beta of the current one: -beta.N+1
    python3 scripts/version.py release          # drop the beta suffix: X.Y.Z-beta.N -> X.Y.Z

``bump`` refuses to run on a beta; use ``beta`` or ``release`` there.

Targets are listed in ``TARGETS``. Python packages get the normalised PEP 440 form
(``X.Y.ZbN``), every other target the SemVer form from ``VERSION``.
"""

from __future__ import annotations

import re
import sys
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[1]
VERSION_FILE = ROOT / "VERSION"
SEMVER = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-beta\.([1-9]\d*))?$")
PARTS = ("patch", "minor", "major")


class Target(NamedTuple):
    """One file holding a version string."""

    path: Path
    read: Callable[[str], str | None]
    write: Callable[[str, str], str]
    #: Turns the ``VERSION`` value into the form this file expects.
    render: Callable[[str], str]


def parse(version: str) -> tuple[int, int, int, int | None]:
    """Split ``X.Y.Z`` or ``X.Y.Z-beta.N`` into numbers; ``N`` is None for a release."""
    found = SEMVER.match(version)
    if not found:
        raise ValueError(f"VERSION does not hold MAJOR.MINOR.PATCH[-beta.N]: {version!r}")
    major, minor, patch, beta = found.groups()
    return int(major), int(minor), int(patch), int(beta) if beta else None


def format_version(major: int, minor: int, patch: int, beta: int | None = None) -> str:
    """Inverse of :func:`parse`: the SemVer form used in ``VERSION``."""
    base = f"{major}.{minor}.{patch}"
    return base if beta is None else f"{base}-beta.{beta}"


def semver(version: str) -> str:
    """SemVer form (HA manifest via AwesomeVersion, npm, collector): unchanged."""
    parse(version)
    return version


def pep440(version: str) -> str:
    """Normalised PEP 440 form for Python packages: ``X.Y.Z-beta.N`` -> ``X.Y.ZbN``."""
    major, minor, patch, beta = parse(version)
    base = f"{major}.{minor}.{patch}"
    return base if beta is None else f"{base}b{beta}"


def read_version() -> str:
    """Return the version from ``VERSION`` after validating its format."""
    version = VERSION_FILE.read_text(encoding="utf-8").strip()
    parse(version)
    return version


def _pattern_target(relative: str, pattern: str, render: Callable[[str], str] = semver) -> Target:
    """Build a target whose version is matched by the second of three regex groups."""
    path = ROOT / relative
    regex = re.compile(pattern, re.MULTILINE)

    def read(text: str) -> str | None:
        found = regex.search(text)
        return found.group(2) if found else None

    def write(text: str, version: str) -> str:
        new, count = regex.subn(lambda m: f"{m.group(1)}{version}{m.group(3)}", text, count=1)
        if count != 1:
            raise ValueError(f"version not found in {relative}")
        return new

    return Target(path, read, write, render)


TARGETS = [
    _pattern_target("core/pyproject.toml", r'^(version = ")([^"]+)(")', pep440),
    _pattern_target("core/src/azd_core/_version.py", r'^(__version__ = ")([^"]+)(")', pep440),
    _pattern_target("custom_components/azd/manifest.json", r'^(  "version": ")([^"]+)(")'),
    _pattern_target("z2m_extension/package.json", r'^(  "version": ")([^"]+)(")'),
    _pattern_target("z2m_extension/src/version.ts", r'^(export const VERSION = ")([^"]+)(")'),
    # Built collector shipped in the core; bash scripts/sammler-pruefen.sh checks
    # that it equals a fresh build, so only its version line may change here.
    _pattern_target(
        "core/src/azd_core/bundles/azd_collector.cjs", r'^(var VERSION = ")([^"]+)(";)$'
    ),
    # package-lock.json carries the version twice: top level and the root package "".
    _pattern_target(
        "z2m_extension/package-lock.json",
        r'\A(\{\n  "name": "azd-collector",\n  "version": ")([^"]+)(")',
    ),
    _pattern_target(
        "z2m_extension/package-lock.json",
        r'^(    "": \{\n      "name": "azd-collector",\n      "version": ")([^"]+)(")',
    ),
    # Shared frontend; the bundles themselves carry no version, the URL that
    # loads them does (manifest version).
    _pattern_target("frontend/package.json", r'^(  "version": ")([^"]+)(")'),
    _pattern_target(
        "frontend/package-lock.json",
        r'\A(\{\n  "name": "azd-frontend",\n  "version": ")([^"]+)(")',
    ),
    _pattern_target(
        "frontend/package-lock.json",
        r'^(    "": \{\n      "name": "azd-frontend",\n      "version": ")([^"]+)(")',
    ),
]


def check() -> list[str]:
    """Return human-readable mismatches; empty when everything agrees."""
    version = read_version()
    problems = []
    for target in TARGETS:
        expected = target.render(version)
        found = target.read(target.path.read_text(encoding="utf-8"))
        if found != expected:
            problems.append(
                f"{target.path.relative_to(ROOT)}: {found!r} != {expected!r} (VERSION {version!r})"
            )
    return problems


def sync() -> None:
    """Write the ``VERSION`` value, in each target's form, into every target file."""
    version = read_version()
    for target in TARGETS:
        text = target.path.read_text(encoding="utf-8")
        target.path.write_text(target.write(text, target.render(version)), encoding="utf-8")


def _set_version(version: str) -> str:
    VERSION_FILE.write_text(version + "\n", encoding="utf-8")
    sync()
    return version


def _next_release(major: int, minor: int, patch: int, part: str) -> tuple[int, int, int]:
    if part == "patch":
        return major, minor, patch + 1
    if part == "minor":
        return major, minor + 1, 0
    if part == "major":
        return major + 1, 0, 0
    raise ValueError(f"unknown part {part!r}; use patch, minor or major")


def bump(part: str = "patch") -> str:
    """Raise one part of a release version, reset the lower parts, sync and return it."""
    major, minor, patch, beta = parse(read_version())
    if beta is not None:
        raise ValueError("VERSION is a beta; use 'beta' for the next beta or 'release'")
    return _set_version(format_version(*_next_release(major, minor, patch, part)))


def start_beta(part: str | None = None) -> str:
    """Start ``-beta.1`` of the next version (``part`` given) or count the beta up."""
    major, minor, patch, beta = parse(read_version())
    if beta is None:
        if part is None:
            raise ValueError("VERSION is a release; give patch, minor or major for the beta")
        return _set_version(format_version(*_next_release(major, minor, patch, part), 1))
    if part is not None:
        raise ValueError("VERSION is already a beta; use 'beta' without part or 'release'")
    return _set_version(format_version(major, minor, patch, beta + 1))


def release() -> str:
    """Turn ``X.Y.Z-beta.N`` into the release ``X.Y.Z``."""
    major, minor, patch, beta = parse(read_version())
    if beta is None:
        raise ValueError("VERSION is not a beta; use 'bump' for a new release")
    return _set_version(format_version(major, minor, patch))


def main(argv: list[str]) -> int:
    """Command line entry point."""
    commands = {"check", "sync", "bump", "beta", "release"}
    if not argv or argv[0] not in commands or len(argv) > (2 if argv[0] in {"bump", "beta"} else 1):
        print(__doc__, file=sys.stderr)
        return 2
    command, args = argv[0], argv[1:]
    if command == "check":
        problems = check()
        for problem in problems:
            print(f"Version mismatch: {problem}", file=sys.stderr)
        if not problems:
            print(f"Version {read_version()} consistent")
        return 1 if problems else 0
    if command == "sync":
        sync()
        print(f"Synced version {read_version()}")
        return 0
    try:
        if command == "bump":
            version = bump(*args)
        elif command == "beta":
            version = start_beta(*args)
        else:
            version = release()
    except ValueError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2
    print(f"Version is now {version}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
