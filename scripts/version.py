#!/usr/bin/env python3
"""Keep every version string of the project in step with the ``VERSION`` file.

``VERSION`` in the repository root is the single source of truth (see AGENTS.md).
The internal repository carries the next public version with a development counter:
``X.Y.Z-beta.N.devM`` while the next release is a beta, ``X.Y.Z-devM`` while it is
stable. A public release drops the counter (``X.Y.Z-beta.N`` or ``X.Y.Z``, the tag
``v<version>`` in the public repository ``../AZD``).

Usage::

    python3 scripts/version.py check            # exit 1 if any target differs
    python3 scripts/version.py sync             # write VERSION into every target
    python3 scripts/version.py bump             # next development build (before every commit)
    python3 scripts/version.py beta <part>      # develop the first beta of the next
                                                # patch, minor or major version
    python3 scripts/version.py stable           # develop the stable release of this version

``bump`` counts ``devM`` up. Once the public repository has the tag of the version under
development, it moves on to the next one: after ``v1.0.0-beta.8`` to ``1.0.0-beta.9.dev1``,
after ``v1.0.0`` to ``1.0.1-dev1``.

Targets are listed in ``TARGETS``. Python packages get the normalised PEP 440 form
(``X.Y.ZbN.devM``, ``X.Y.Z.devM``), every other target the SemVer form from ``VERSION``.
"""

from __future__ import annotations

import re
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).resolve().parents[1]
VERSION_FILE = ROOT / "VERSION"
SEMVER = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-beta\.([1-9]\d*)(?:\.dev([1-9]\d*))?|-dev([1-9]\d*))?$"
)
PARTS = ("patch", "minor", "major")
#: Public repository whose tags mark released versions.
PUBLIC = ROOT.parent / "AZD"


class Target(NamedTuple):
    """One file holding a version string."""

    path: Path
    read: Callable[[str], str | None]
    write: Callable[[str, str], str]
    #: Turns the ``VERSION`` value into the form this file expects.
    render: Callable[[str], str]


def parse_dev(version: str) -> tuple[int, int, int, int | None, int | None]:
    """Split a version into numbers; beta and development counter are None if absent."""
    found = SEMVER.match(version)
    if not found:
        raise ValueError(
            "VERSION does not hold MAJOR.MINOR.PATCH[-beta.N][.devM] or MAJOR.MINOR.PATCH-devM: "
            f"{version!r}"
        )
    major, minor, patch, beta, beta_dev, dev = found.groups()
    counter = beta_dev or dev
    return (
        int(major),
        int(minor),
        int(patch),
        int(beta) if beta else None,
        int(counter) if counter else None,
    )


def parse(version: str) -> tuple[int, int, int, int | None]:
    """Split a public ``X.Y.Z`` or ``X.Y.Z-beta.N``; ``N`` is None for a release."""
    major, minor, patch, beta, dev = parse_dev(version)
    if dev is not None:
        raise ValueError(f"not a public version (development counter): {version!r}")
    return major, minor, patch, beta


def format_version(
    major: int, minor: int, patch: int, beta: int | None = None, dev: int | None = None
) -> str:
    """Inverse of :func:`parse_dev`: the SemVer form used in ``VERSION``."""
    text = f"{major}.{minor}.{patch}"
    if beta is not None:
        text += f"-beta.{beta}"
    if dev is not None:
        text += f".dev{dev}" if beta is not None else f"-dev{dev}"
    return text


def public_form(version: str) -> str:
    """The public version a development version leads to (counter dropped)."""
    major, minor, patch, beta, _dev = parse_dev(version)
    return format_version(major, minor, patch, beta)


def semver(version: str) -> str:
    """SemVer form (HA manifest via AwesomeVersion, npm, collector): unchanged."""
    parse_dev(version)
    return version


def pep440(version: str) -> str:
    """Normalised PEP 440 form: ``X.Y.Z-beta.N.devM`` -> ``X.Y.ZbN.devM``."""
    major, minor, patch, beta, dev = parse_dev(version)
    text = f"{major}.{minor}.{patch}"
    if beta is not None:
        text += f"b{beta}"
    if dev is not None:
        text += f".dev{dev}"
    return text


def read_version() -> str:
    """Return the version from ``VERSION`` after validating its format."""
    version = VERSION_FILE.read_text(encoding="utf-8").strip()
    parse_dev(version)
    return version


def public_tags() -> set[str]:
    """Tags of the public repository; empty if it is missing or not readable."""
    if not (PUBLIC / ".git").exists():
        return set()
    result = subprocess.run(
        ["git", "-C", str(PUBLIC), "tag", "--list", "v*"],
        capture_output=True,
        text=True,
        check=False,
    )
    return set(result.stdout.split()) if result.returncode == 0 else set()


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


def bump() -> str:
    """Next development build; after the public release of the target, the next target."""
    major, minor, patch, beta, dev = parse_dev(read_version())
    released = f"v{format_version(major, minor, patch, beta)}" in public_tags()
    if dev is not None and not released:
        return _set_version(format_version(major, minor, patch, beta, dev + 1))
    if beta is not None:
        return _set_version(format_version(major, minor, patch, beta + 1, 1))
    return _set_version(format_version(major, minor, patch + 1, None, 1))


def start_beta(part: str) -> str:
    """Develop ``-beta.1`` of the next patch, minor or major version."""
    major, minor, patch, beta, dev = parse_dev(read_version())
    if part == "patch" and beta is None and dev is not None:
        # X.Y.Z-devM already develops the next patch version: its beta comes first.
        return _set_version(format_version(major, minor, patch, 1, 1))
    return _set_version(format_version(*_next_release(major, minor, patch, part), 1, 1))


def stable() -> str:
    """Develop the stable release of the version whose betas are under way."""
    major, minor, patch, beta, dev = parse_dev(read_version())
    if beta is None:
        raise ValueError("VERSION already leads to a stable release")
    return _set_version(format_version(major, minor, patch, None, (dev or 0) + 1))


def main(argv: list[str]) -> int:
    """Command line entry point."""
    commands = {"check", "sync", "bump", "beta", "stable"}
    arity = {"beta": 2}
    if not argv or argv[0] not in commands or len(argv) != arity.get(argv[0], 1):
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
            version = bump()
        elif command == "beta":
            version = start_beta(args[0])
        else:
            version = stable()
    except ValueError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 2
    print(f"Version is now {version}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
