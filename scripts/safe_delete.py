#!/usr/bin/env python3
"""Delete individually registered project files within fixed repository boundaries."""

from __future__ import annotations

import argparse
import hashlib
import os
import re
import stat
import subprocess
import sys
from collections.abc import Mapping, Sequence
from contextlib import ExitStack
from dataclasses import dataclass
from pathlib import Path
from types import MappingProxyType

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
ALLOWED_BASES = tuple(REPOSITORY_ROOT / name for name in ("input", "output", "tmp"))


@dataclass(frozen=True)
class OwnedFile:
    origin: str
    sha256: str
    provenance: str


# These creation records establish provenance; the digest only checks identity.
# Extend this registry only after reviewing the creation record and authorization.
# Empty on purpose: the files registered earlier are deleted, and a stale entry could
# match a later file with the same contents (one of them had the digest of the user's
# original image).
OWNED_FILES: Mapping[str, OwnedFile] = MappingProxyType({})


class DeletionRejectedError(ValueError):
    """The target failed a required boundary, type or provenance check."""


def _canonical(path: Path) -> Path:
    try:
        result = subprocess.run(
            ["realpath", "-m", "--", str(path)],
            check=True,
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError) as error:
        raise DeletionRejectedError(f"Pfad konnte nicht aufgelöst werden: {path}") from error
    value = result.stdout.removesuffix("\n")
    if not value or "\n" in value or not Path(value).is_absolute():
        raise DeletionRejectedError(f"Ungültiges realpath-Ergebnis für: {path}")
    return Path(value)


def _checked_target(original_path: str) -> Path:
    if (
        not isinstance(original_path, str)
        or not original_path
        or not original_path.startswith("/")
        or ".." in original_path
        or any(character in original_path for character in "\x00\r\n")
    ):
        raise DeletionRejectedError("Der Originalpfad muss nichtleer, absolut und ohne '..' sein.")

    original = Path(original_path)
    if _canonical(REPOSITORY_ROOT) != REPOSITORY_ROOT:
        raise DeletionRejectedError("Repository-Wurzel wurde verändert.")
    bases = tuple(_canonical(base) for base in ALLOWED_BASES)
    if any(
        actual != expected or not actual.is_relative_to(REPOSITORY_ROOT)
        for expected, actual in zip(ALLOWED_BASES, bases, strict=True)
    ):
        raise DeletionRejectedError("Eine erlaubte Basis führt aus ihrem festgelegten Pfad heraus.")

    target = _canonical(original)
    protected = {Path("/"), Path.home(), Path.home() / ".config", REPOSITORY_ROOT, *bases}
    git_directory = REPOSITORY_ROOT / ".git"
    git_target = _canonical(git_directory)
    for candidate in (original, target):
        if (
            candidate in protected
            or candidate.is_relative_to(git_directory)
            or candidate.is_relative_to(git_target)
        ):
            raise DeletionRejectedError(f"Geschütztes Löschziel: {original_path}")
    if target != original or not any(target.is_relative_to(base) for base in bases):
        raise DeletionRejectedError(
            "Ziel liegt außerhalb einer erlaubten Basis oder enthält Symlinks."
        )
    return target


def _identity(status: os.stat_result) -> tuple[int, int, int, int, int]:
    return (status.st_dev, status.st_ino, status.st_size, status.st_mtime_ns, status.st_ctime_ns)


def delete_project_file(
    original_path: str, *, origin: str, reason: str, dry_run: bool = False
) -> Path:
    """Check a fixed ownership record and remove one regular file, or preview it."""
    if not isinstance(reason, str) or not reason.strip():
        raise DeletionRejectedError("Vor dem Löschen muss ein konkreter Grund angegeben werden.")
    target = _checked_target(original_path)
    record = OWNED_FILES.get(target.relative_to(REPOSITORY_ROOT).as_posix())
    if (
        record is None
        or origin != record.origin
        or not record.provenance.strip()
        or re.fullmatch(r"[0-9a-f]{64}", record.sha256) is None
    ):
        raise DeletionRejectedError("Kein passender geprüfter Herkunftsnachweis für diese Datei.")

    try:
        with ExitStack() as resources:
            flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
            parent_fd = os.open(REPOSITORY_ROOT, flags)
            resources.callback(os.close, parent_fd)
            for component in target.parent.relative_to(REPOSITORY_ROOT).parts:
                parent_fd = os.open(component, flags, dir_fd=parent_fd)
                resources.callback(os.close, parent_fd)
            file_fd = os.open(
                target.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent_fd
            )
            with os.fdopen(file_fd, "rb") as source:
                before = os.fstat(source.fileno())
                if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
                    raise DeletionRejectedError(
                        "Nur einzelne reguläre Dateien ohne Hardlinks sind erlaubt."
                    )
                digest = hashlib.file_digest(source, "sha256").hexdigest()
                current = os.stat(target.name, dir_fd=parent_fd, follow_symlinks=False)
                parent = os.stat(target.parent, follow_symlinks=False)
                opened_parent = os.fstat(parent_fd)
                if (
                    digest != record.sha256
                    or not stat.S_ISREG(current.st_mode)
                    or _identity(before) != _identity(current)
                    or (parent.st_dev, parent.st_ino)
                    != (opened_parent.st_dev, opened_parent.st_ino)
                    or _checked_target(original_path) != target
                ):
                    raise DeletionRejectedError(
                        "Inhalt oder Pfad stimmt nicht mehr mit dem geprüften Ziel überein."
                    )
                operation = "Würde löschen" if dry_run else "Lösche"
                print(
                    f"{operation}: {target}\nGrund: {reason}\n"
                    f"Herkunft: {origin}: {record.provenance}"
                )
                if not dry_run:
                    os.unlink(target.name, dir_fd=parent_fd)
    except OSError as error:
        raise DeletionRejectedError(
            f"Datei konnte nicht sicher geprüft oder entfernt werden: {target}"
        ) from error
    return target


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Einzeln registrierte Projektdateien sicher entfernen."
    )
    parser.add_argument("--dry-run", action="store_true", help="Nur prüfen und Löschziel anzeigen.")
    parser.add_argument(
        "--origin", required=True, help="Kennung des registrierten Erstellungsauftrags."
    )
    parser.add_argument("--reason", required=True, help="Konkreter Grund für die Entfernung.")
    parser.add_argument("path", help="Absoluter Originalpfad ohne '..'.")
    args = parser.parse_args(argv)
    try:
        delete_project_file(args.path, origin=args.origin, reason=args.reason, dry_run=args.dry_run)
    except DeletionRejectedError as error:
        print(f"Abgelehnt: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
