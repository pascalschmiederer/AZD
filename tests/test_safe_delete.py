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


if __name__ == "__main__":
    # Keep test fixtures under tmp/; no automatic deletion or directory cleanup.
    unittest.main()
