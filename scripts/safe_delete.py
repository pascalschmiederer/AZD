#!/usr/bin/env python3
"""Delete individually registered project files within fixed repository boundaries.

Two kinds of targets, each with its own provenance check:

* Registered files (``--origin``): a fixed entry in ``OWNED_FILES`` with creation record and
  SHA-256.
* Finished agent status files (``--finished-status``): ``agenten_status/<task>.md``, see
  ``finished_status_task``. Agents create these files themselves and git ignores them; the
  project rules want them removed once their task is listed as done.
"""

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
STATUS_DIRECTORY = REPOSITORY_ROOT / "agenten_status"
ALLOWED_BASES = (
    *(REPOSITORY_ROOT / name for name in ("input", "output", "tmp")),
    STATUS_DIRECTORY,
)
#: Task lists that decide whether a status file is finished.
DONE_FILE = REPOSITORY_ROOT / "DONE.md"
TODO_FILE = REPOSITORY_ROOT / "TODO.md"
#: Permanent files of the status directory: description and the coordinator's overview.
KEPT_STATUS_FILES = frozenset({"LIESMICH.md", "koordinator.md"})
#: ``t042-readme.md``, ``review-t058.md``, ``t011b.md``: optional ``review-`` prefix, the task
#: id in lower case without the hyphen, optional ``-part`` suffixes. The id is ``T-`` plus
#: the digits and the optional letter.
STATUS_FILE_NAME = re.compile(r"(?:review-)?t(?P<task>\d{3}[a-z]?)(?:-[a-z0-9]+)*\.md")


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


def _remove_regular_file(
    original_path: str,
    target: Path,
    *,
    expected_sha256: str | None,
    report: str,
    dry_run: bool,
) -> None:
    """Open the target without following links, re-check it and unlink it (or only report)."""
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
                    (expected_sha256 is not None and digest != expected_sha256)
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
                print(f"{operation}: {target}\n{report}")
                if not dry_run:
                    os.unlink(target.name, dir_fd=parent_fd)
    except OSError as error:
        raise DeletionRejectedError(
            f"Datei konnte nicht sicher geprüft oder entfernt werden: {target}"
        ) from error


def _require_reason(reason: str) -> None:
    if not isinstance(reason, str) or not reason.strip():
        raise DeletionRejectedError("Vor dem Löschen muss ein konkreter Grund angegeben werden.")


def delete_project_file(
    original_path: str, *, origin: str, reason: str, dry_run: bool = False
) -> Path:
    """Check a fixed ownership record and remove one regular file, or preview it."""
    _require_reason(reason)
    target = _checked_target(original_path)
    record = OWNED_FILES.get(target.relative_to(REPOSITORY_ROOT).as_posix())
    if (
        record is None
        or origin != record.origin
        or not record.provenance.strip()
        or re.fullmatch(r"[0-9a-f]{64}", record.sha256) is None
    ):
        raise DeletionRejectedError("Kein passender geprüfter Herkunftsnachweis für diese Datei.")
    _remove_regular_file(
        original_path,
        target,
        expected_sha256=record.sha256,
        report=f"Grund: {reason}\nHerkunft: {origin}: {record.provenance}",
        dry_run=dry_run,
    )
    return target


def _task_headings(path: Path) -> set[str]:
    """Task ids that open a level-2 heading (``## <id> <dash> <title>``) in a task list."""
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as error:
        raise DeletionRejectedError(f"Aufgabenliste nicht lesbar: {path}") from error
    return set(re.findall(r"^## (T-\d{3}[a-z]?)(?![0-9a-z])", text, flags=re.MULTILINE))


def _git_status_of(target: Path) -> tuple[bool, bool]:
    """``(tracked, ignored)`` of a path according to git in this repository."""
    relative = target.relative_to(REPOSITORY_ROOT).as_posix()
    results = []
    for args in (["ls-files", "--error-unmatch"], ["check-ignore", "-q"]):
        try:
            result = subprocess.run(
                ["git", "-C", str(REPOSITORY_ROOT), *args, "--", relative],
                check=False,
                capture_output=True,
                timeout=10,
            )
        except (OSError, subprocess.SubprocessError) as error:
            raise DeletionRejectedError("git-Status konnte nicht geprüft werden.") from error
        # 0: yes, 1: no; anything else is a git error and refuses the deletion.
        if result.returncode not in (0, 1):
            raise DeletionRejectedError("git-Status konnte nicht geprüft werden.")
        results.append(result.returncode == 0)
    return results[0], results[1]


def finished_status_task(target: Path) -> str:
    """The finished task a status file belongs to, or a refusal.

    Provenance rule (all must hold): the file lies directly in ``agenten_status/``, is not one
    of ``KEPT_STATUS_FILES``, its name follows ``STATUS_FILE_NAME`` (the naming agents use for
    ``agenten_status/<task>.md``), git does not track it and ignores it (agents create these
    files, they are never versioned), and its task opens a heading in ``DONE.md`` but none in
    ``TODO.md`` (a task still listed as open may have a running agent).
    """
    if target.parent != _canonical(STATUS_DIRECTORY):
        raise DeletionRejectedError("Keine Statusdatei direkt in agenten_status/.")
    if target.name in KEPT_STATUS_FILES:
        raise DeletionRejectedError(f"{target.name} bleibt dauerhaft in agenten_status/.")
    match = STATUS_FILE_NAME.fullmatch(target.name)
    if match is None:
        raise DeletionRejectedError(f"Dateiname ist keine Statusdatei einer Aufgabe: {target.name}")
    task = f"T-{match['task']}"
    tracked, ignored = _git_status_of(target)
    if tracked or not ignored:
        raise DeletionRejectedError("Statusdatei ist versioniert oder nicht von git ignoriert.")
    if task not in _task_headings(DONE_FILE):
        raise DeletionRejectedError(f"{task} steht nicht als erledigt in DONE.md.")
    if task in _task_headings(TODO_FILE):
        raise DeletionRejectedError(f"{task} steht noch in TODO.md.")
    return task


def delete_finished_status_file(original_path: str, *, reason: str, dry_run: bool = False) -> Path:
    """Remove the status file of a finished task (``finished_status_task``), or preview it."""
    _require_reason(reason)
    target = _checked_target(original_path)
    task = finished_status_task(target)
    _remove_regular_file(
        original_path,
        target,
        expected_sha256=None,
        report=f"Grund: {reason}\nHerkunft: Statusdatei der erledigten Aufgabe {task}",
        dry_run=dry_run,
    )
    return target


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Einzeln registrierte Projektdateien oder Statusdateien erledigter Aufgaben "
            "sicher entfernen."
        )
    )
    parser.add_argument("--dry-run", action="store_true", help="Nur prüfen und Löschziel anzeigen.")
    kind = parser.add_mutually_exclusive_group(required=True)
    kind.add_argument("--origin", help="Kennung des registrierten Erstellungsauftrags.")
    kind.add_argument(
        "--finished-status",
        action="store_true",
        help="Statusdatei einer erledigten Aufgabe unter agenten_status/ entfernen.",
    )
    parser.add_argument("--reason", required=True, help="Konkreter Grund für die Entfernung.")
    parser.add_argument("paths", nargs="+", metavar="path", help="Absoluter Pfad ohne '..'.")
    args = parser.parse_args(argv)
    status = 0
    for path in args.paths:
        try:
            if args.finished_status:
                delete_finished_status_file(path, reason=args.reason, dry_run=args.dry_run)
            else:
                delete_project_file(
                    path, origin=args.origin, reason=args.reason, dry_run=args.dry_run
                )
        except DeletionRejectedError as error:
            print(f"Abgelehnt: {path}: {error}", file=sys.stderr)
            status = 2
    return status


if __name__ == "__main__":
    raise SystemExit(main())
