#!/usr/bin/env python3
"""Exercise deletion boundaries using only newly created data under repo/tmp/."""

# This standalone unittest runner deliberately has no pytest dependency.
# ruff: noqa: PT009, PT027

import hashlib
import importlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from types import MappingProxyType, SimpleNamespace
from unittest.mock import patch

sys.dont_write_bytecode = True
REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
TEMP_DIRECTORY = REPOSITORY_ROOT / "tmp"
if (
    TEMP_DIRECTORY.is_symlink()
    or not TEMP_DIRECTORY.is_dir()
    or Path.cwd().resolve() != TEMP_DIRECTORY.resolve()
):
    raise SystemExit("Nur über scripts/im-tmp.sh python3 -B ../tests/test_safe_delete.py starten.")

sys.path.insert(0, str(REPOSITORY_ROOT / "scripts"))
safe_delete = importlib.import_module("safe_delete")


class SafeDeletionTests(unittest.TestCase):
    def setUp(self):
        self.directory = Path(tempfile.mkdtemp(prefix="safe-delete-test-", dir=TEMP_DIRECTORY))
        self.target = self.directory / "owned file with spaces.txt"
        self.content = b"Created exclusively by the safe-delete test.\n"
        with self.target.open("xb") as stream:
            stream.write(self.content)
        self.key = self.target.relative_to(REPOSITORY_ROOT).as_posix()
        self.record = safe_delete.OwnedFile(
            "T-020-test",
            hashlib.sha256(self.content).hexdigest(),
            "Created exclusively by this test's setUp with exclusive file creation.",
        )
        self.records = {self.key: self.record}
        self.registry_patch = patch.object(
            safe_delete, "OWNED_FILES", MappingProxyType(self.records)
        )
        self.registry_patch.start()
        self.addCleanup(self.registry_patch.stop)
        self.reason = "Eigens angelegte Testdatei zur Prüfung der Löschhilfe entfernen."

    def remove(self, path=None, **options):
        parameters = {"origin": "T-020-test", "reason": self.reason, **options}
        with redirect_stdout(io.StringIO()) as output:
            result = safe_delete.delete_project_file(
                str(self.target) if path is None else path, **parameters
            )
        return result, output.getvalue()

    def assert_refused(self, path=None, **options):
        for dry_run in (True, False):
            with self.subTest(path=path, dry_run=dry_run):
                with self.assertRaises(safe_delete.DeletionRejectedError):
                    self.remove(path, dry_run=dry_run, **options)
                self.assertTrue(self.target.exists())

    def test_registered_file_with_spaces_is_deleted(self):
        result, output = self.remove()
        self.assertEqual(result, self.target)
        self.assertFalse(self.target.exists())
        self.assertTrue(self.directory.is_dir())
        self.assertIn(str(self.target), output)
        self.assertIn(self.reason, output)
        self.assertIn(self.record.provenance, output)

    def test_dry_run_preserves_registered_file(self):
        result, output = self.remove(dry_run=True)
        self.assertEqual(result, self.target)
        self.assertEqual(self.target.read_bytes(), self.content)
        self.assertIn("Würde löschen", output)

    def test_protected_and_unqualified_paths_are_rejected(self):
        paths = [
            "",
            " ",
            "relative.txt",
            "~/.config",
            "/",
            str(Path.home()),
            str(Path.home() / ".config"),
            str(REPOSITORY_ROOT),
            str(REPOSITORY_ROOT / ".git"),
            str(REPOSITORY_ROOT / ".git/HEAD"),
            str(self.directory) + "/../owned.txt",
            str(self.target) + "\n",
            str(self.target) + "\x00",
            *map(str, safe_delete.ALLOWED_BASES),
        ]
        for path in paths:
            self.assert_refused(path)

    def test_outside_and_similarly_named_neighbor_paths_are_rejected(self):
        for path in (
            "/var/forbidden-safe-delete-target",
            str(REPOSITORY_ROOT / "tmp-fremd/owned.txt"),
            str(REPOSITORY_ROOT / "input-fremd/owned.txt"),
            str(REPOSITORY_ROOT / "README.md"),
        ):
            self.assert_refused(path)

    def test_matching_hash_without_registered_provenance_is_rejected(self):
        self.records.clear()
        self.assert_refused()

    def test_wrong_origin_is_rejected(self):
        self.assert_refused(origin="T-unknown")

    def test_missing_creation_evidence_is_rejected(self):
        self.records[self.key] = safe_delete.OwnedFile(self.record.origin, self.record.sha256, "")
        self.assert_refused()

    def test_changed_contents_are_rejected(self):
        self.target.write_bytes(b"Different test content.\n")
        self.assert_refused()

    def test_invalid_registered_digest_is_rejected(self):
        self.records[self.key] = safe_delete.OwnedFile(
            self.record.origin, "", self.record.provenance
        )
        self.assert_refused()

    def test_directory_is_rejected(self):
        child = self.directory / "directory"
        child.mkdir()
        self.records[child.relative_to(REPOSITORY_ROOT).as_posix()] = self.record
        self.assert_refused(str(child))
        self.assertTrue(child.is_dir())

    def test_fifo_is_rejected_without_blocking(self):
        fifo = self.directory / "fifo"
        os.mkfifo(fifo)
        self.records[fifo.relative_to(REPOSITORY_ROOT).as_posix()] = self.record
        self.assert_refused(str(fifo))
        self.assertTrue(fifo.exists())

    def test_leaf_symlink_is_rejected(self):
        link = self.directory / "link.txt"
        link.symlink_to(self.target)
        self.assert_refused(str(link))
        self.assertTrue(link.is_symlink())

    def test_escaping_parent_symlink_is_rejected(self):
        link = self.directory / "outside"
        link.symlink_to(Path.home(), target_is_directory=True)
        # Never leave a link out of the repository behind under tmp/; unlink removes
        # only the link itself, never its target.
        self.addCleanup(link.unlink)
        self.assert_refused(str(link / "forbidden-safe-delete-target"))
        self.assertTrue(link.is_symlink())

    def test_in_repository_parent_symlink_is_rejected(self):
        link = self.directory / "alias"
        link.symlink_to(self.directory, target_is_directory=True)
        self.assert_refused(str(link / self.target.name))

    def test_hardlinked_file_is_rejected(self):
        other = self.directory / "hardlink.txt"
        os.link(self.target, other)
        self.assert_refused()
        self.assertEqual(other.read_bytes(), self.content)

    def test_realpath_failure_is_rejected(self):
        for error in (FileNotFoundError(), subprocess.CalledProcessError(1, "realpath")):
            with patch.object(safe_delete.subprocess, "run", side_effect=error):
                self.assert_refused()

    def test_invalid_realpath_output_is_rejected(self):
        with patch.object(
            safe_delete.subprocess, "run", return_value=SimpleNamespace(stdout="relative\n")
        ):
            self.assert_refused()

    def test_escaping_base_is_rejected_without_changing_real_bases(self):
        canonical = safe_delete._canonical

        def altered_base(path):
            if path == REPOSITORY_ROOT / "input":
                return Path.home()
            return canonical(path)

        with patch.object(safe_delete, "_canonical", side_effect=altered_base):
            self.assert_refused()

    def test_file_replaced_during_hash_is_rejected(self):
        file_digest = safe_delete.hashlib.file_digest
        preserved = self.directory / "preserved-original.txt"

        def replace_after_hash(stream, algorithm):
            result = file_digest(stream, algorithm)
            self.target.rename(preserved)
            with self.target.open("xb") as replacement:
                replacement.write(self.content)
            return result

        with (
            patch.object(safe_delete.hashlib, "file_digest", side_effect=replace_after_hash),
            self.assertRaises(safe_delete.DeletionRejectedError),
        ):
            self.remove()
        self.assertEqual(self.target.read_bytes(), self.content)
        self.assertEqual(preserved.read_bytes(), self.content)

    def test_missing_reason_is_rejected(self):
        self.assert_refused(reason="")

    def test_allowed_bases_are_fixed_repository_folders(self):
        self.assertEqual(
            safe_delete.ALLOWED_BASES,
            tuple(REPOSITORY_ROOT / name for name in ("input", "output", "tmp", "agenten_status")),
        )
        self.assertEqual(safe_delete.STATUS_DIRECTORY, REPOSITORY_ROOT / "agenten_status")

    def test_cli_dry_run_preserves_registered_file(self):
        with redirect_stdout(io.StringIO()) as output:
            status = safe_delete.main(
                [
                    "--dry-run",
                    "--origin",
                    self.record.origin,
                    "--reason",
                    self.reason,
                    "--",
                    str(self.target),
                ]
            )
        self.assertEqual(status, 0)
        self.assertIn("Würde löschen", output.getvalue())
        self.assertEqual(self.target.read_bytes(), self.content)

    def test_cli_refusal_has_nonzero_status(self):
        with redirect_stderr(io.StringIO()) as output:
            status = safe_delete.main(
                [
                    "--origin",
                    self.record.origin,
                    "--reason",
                    self.reason,
                    "--",
                    "/",
                ]
            )
        self.assertEqual(status, 2)
        self.assertIn("Abgelehnt", output.getvalue())
        self.assertTrue(self.target.exists())


#: Task headings in DONE.md and TODO.md use an en dash.
DASH = "\N{EN DASH}"


class FinishedStatusDeletionTests(unittest.TestCase):
    """Status files of finished tasks; the status directory is a test copy under tmp/."""

    def setUp(self):
        self.directory = Path(tempfile.mkdtemp(prefix="safe-delete-status-", dir=TEMP_DIRECTORY))
        # A space in the path: allowed paths with spaces must work.
        self.root = self.directory / "repo with spaces"
        self.status = self.root / "agenten_status"
        self.status.mkdir(parents=True)
        self.done = self.root / "DONE.md"
        self.todo = self.root / "TODO.md"
        self.done.write_text(
            f"# Erledigte Aufgaben\n\n## T-042 {DASH} Fertig\n\n## T-011f {DASH} Rest\n\n"
            f"## T-0431 {DASH} Andere Nummer\n\n## T-053 {DASH} Wieder offen\n\n"
            "- Text nennt T-044 nur im Fließtext.\n",
            encoding="utf-8",
        )
        self.todo.write_text(f"# Offene Aufgaben\n\n## T-053 {DASH} Offen\n", encoding="utf-8")
        self.target = self.create("t042-readme2.md")
        for name, value in (
            ("STATUS_DIRECTORY", self.status),
            ("ALLOWED_BASES", (*safe_delete.ALLOWED_BASES, self.status)),
            ("DONE_FILE", self.done),
            ("TODO_FILE", self.todo),
        ):
            patcher = patch.object(safe_delete, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.reason = "Statusdatei einer erledigten Testaufgabe entfernen."

    def create(self, name, directory=None):
        path = (self.status if directory is None else directory) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("x", encoding="utf-8") as stream:
            stream.write("# Status\n\nVom Test angelegt.\n")
        return path

    def remove(self, path, **options):
        parameters = {"reason": self.reason, **options}
        with redirect_stdout(io.StringIO()) as output:
            result = safe_delete.delete_finished_status_file(str(path), **parameters)
        return result, output.getvalue()

    def assert_refused(self, path, keep=None, **options):
        keep = Path(path) if keep is None else keep
        for dry_run in (True, False):
            with self.subTest(path=str(path), dry_run=dry_run):
                with self.assertRaises(safe_delete.DeletionRejectedError):
                    self.remove(path, dry_run=dry_run, **options)
                self.assertTrue(keep.exists() or keep.is_symlink())

    def test_finished_status_file_is_deleted(self):
        result, output = self.remove(self.target)
        self.assertEqual(result, self.target)
        self.assertFalse(self.target.exists())
        self.assertTrue(self.status.is_dir())
        self.assertIn("T-042", output)
        self.assertIn(self.reason, output)

    def test_review_prefix_and_task_letter_are_recognised(self):
        review = self.create("review-t042.md")
        letter = self.create("t011f.md")
        self.remove(review)
        self.remove(letter)
        self.assertFalse(review.exists())
        self.assertFalse(letter.exists())

    def test_dry_run_preserves_status_file(self):
        _, output = self.remove(self.target, dry_run=True)
        self.assertIn("Würde löschen", output)
        self.assertTrue(self.target.exists())

    def test_unfinished_or_unknown_tasks_are_rejected(self):
        for name in (
            # Still open in TODO.md; a longer number; only in running text; only the
            # same number with a letter is done (twice).
            "t053.md",
            "t043.md",
            "t044.md",
            "t011.md",
            "t011b.md",
        ):
            self.assert_refused(self.create(name))

    def test_names_outside_the_naming_rule_are_rejected(self):
        for name in (
            "koordinator.md",
            "LIESMICH.md",
            "rel.md",
            "T042.md",
            "t042.txt",
            "t042 readme.md",
            "t042-.md",
            "xt042.md",
        ):
            self.assert_refused(self.create(name))

    def test_files_below_the_status_directory_are_rejected(self):
        self.assert_refused(self.create("t042.md", self.status / "sub"))

    def test_similarly_named_neighbor_directory_is_rejected(self):
        neighbor = self.create("t042.md", self.root / "agenten_status-x")
        self.assert_refused(neighbor)
        self.assert_refused(REPOSITORY_ROOT / "agenten_status-x" / "t042.md", keep=self.target)

    def test_protected_and_unqualified_paths_are_rejected(self):
        for path in (
            "",
            " ",
            "agenten_status/t042-readme2.md",
            "~/.config",
            "/",
            str(Path.home()),
            str(Path.home() / ".config"),
            str(REPOSITORY_ROOT),
            str(REPOSITORY_ROOT / ".git"),
            str(REPOSITORY_ROOT / ".git" / "HEAD"),
            str(self.status),
            str(REPOSITORY_ROOT / "agenten_status"),
            str(self.status) + "/../agenten_status/t042-readme2.md",
            str(self.target) + "\n",
        ):
            self.assert_refused(path, keep=self.target)

    def test_symlinks_are_rejected(self):
        outside = self.status / "t042-outside.md"
        outside.symlink_to(Path.home(), target_is_directory=True)
        # unlink removes only the link, never its target.
        self.addCleanup(outside.unlink)
        self.assert_refused(outside)
        inside = self.status / "t042-alias.md"
        inside.symlink_to(self.target)
        self.assert_refused(inside)
        self.assertTrue(self.target.exists())
        alias = self.root / "alias"
        alias.symlink_to(self.status, target_is_directory=True)
        self.assert_refused(alias / self.target.name, keep=self.target)

    def test_tracked_or_not_ignored_files_are_rejected(self):
        for state in ((True, True), (False, False), (True, False)):
            with patch.object(safe_delete, "_git_status_of", return_value=state):
                self.assert_refused(self.target)

    def test_git_status_is_read_from_the_repository(self):
        self.assertEqual(safe_delete._git_status_of(REPOSITORY_ROOT / "README.md"), (True, False))
        self.assertEqual(safe_delete._git_status_of(self.target), (False, True))

    def test_git_failure_is_rejected(self):
        run = subprocess.run

        def failing_git(command, *args, **kwargs):
            if command[0] == "git":
                return SimpleNamespace(returncode=128)
            return run(command, *args, **kwargs)

        with patch.object(safe_delete.subprocess, "run", side_effect=failing_git):
            self.assert_refused(self.target)

    def test_missing_task_list_is_rejected(self):
        self.done.rename(self.root / "DONE.bak")
        self.assert_refused(self.target)

    def test_missing_reason_is_rejected(self):
        self.assert_refused(self.target, reason=" ")

    def test_cli_dry_run_and_refusal(self):
        open_task = self.create("t053.md")
        with redirect_stdout(io.StringIO()) as output, redirect_stderr(io.StringIO()) as errors:
            status = safe_delete.main(
                [
                    "--dry-run",
                    "--finished-status",
                    "--reason",
                    self.reason,
                    "--",
                    str(self.target),
                    str(open_task),
                ]
            )
        self.assertEqual(status, 2)
        self.assertIn("Würde löschen", output.getvalue())
        self.assertIn("T-053", errors.getvalue())
        self.assertTrue(self.target.exists())
        self.assertTrue(open_task.exists())

    def test_cli_needs_exactly_one_kind(self):
        for kind in ([], ["--finished-status", "--origin", "T-020-test"]):
            with (
                self.subTest(kind=kind),
                redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                safe_delete.main([*kind, "--reason", self.reason, str(self.target)])
        self.assertTrue(self.target.exists())


if __name__ == "__main__":
    # Keep test fixtures under tmp/; no automatic deletion or directory cleanup.
    unittest.main()
