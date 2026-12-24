#!/usr/bin/env python3
"""Prüft den tmp-Starter mit Testkopien ausschließlich unter repo/tmp/."""

import sys

sys.dont_write_bytecode = True

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


REPO_WURZEL = Path(__file__).resolve().parents[1]
TMP_VERZEICHNIS = REPO_WURZEL / "tmp"

if (
    TMP_VERZEICHNIS.is_symlink()
    or not TMP_VERZEICHNIS.is_dir()
    or Path.cwd().resolve() != TMP_VERZEICHNIS.resolve()
):
    raise SystemExit(
        "Tests nur über bash scripts/im-tmp.sh python3 -B ../tests/test_im_tmp.py starten."
    )


class StarterPruefung(unittest.TestCase):
    def setUp(self):
        self.bereich = Path(tempfile.mkdtemp(prefix="starter-test-", dir=TMP_VERZEICHNIS))
        self.testrepo = self.bereich / "Projekt mit Leerzeichen"
        self.starter = self.testrepo / "scripts" / "im-tmp.sh"
        self.starter.parent.mkdir(parents=True)
        shutil.copyfile(REPO_WURZEL / "scripts" / "im-tmp.sh", self.starter)
        self.test_tmp = self.testrepo / "tmp"
        self.umgebung = os.environ.copy()
        # Keine über die Shell-Umgebung eingebundenen Startskripte ausführen.
        self.umgebung.pop("BASH_ENV", None)
        self.umgebung.pop("ENV", None)

    def starten(self, *befehl):
        return subprocess.run(
            ["bash", "--noprofile", "--norc", str(self.starter), *befehl],
            cwd=TMP_VERZEICHNIS,
            env=self.umgebung,
            capture_output=True,
            text=True,
            timeout=10,
        )

    def test_tmp_anlage_arbeitsverzeichnis_und_umgebung(self):
        self.assertFalse(self.test_tmp.exists())
        lauf = self.starten(
            "bash", "--noprofile", "--norc", "-c",
            'printf "%s\\n" "$PWD" "$TMPDIR" "$TMP" "$TEMP" "$XDG_CACHE_HOME"',
        )
        self.assertEqual(lauf.returncode, 0, lauf.stderr)
        self.assertTrue(self.test_tmp.is_dir())
        self.assertEqual(
            lauf.stdout.splitlines(),
            [str(self.test_tmp)] * 4 + [str(self.test_tmp / "cache")],
        )

    def test_argumente_bleiben_unveraendert(self):
        argumente = ["Text mit Leerzeichen", "*", "$HOME", "--beispiel"]
        lauf = self.starten(
            "bash", "--noprofile", "--norc", "-c",
            'printf "%s\\n" "$@"', "argumenttest", *argumente,
        )
        self.assertEqual(lauf.returncode, 0, lauf.stderr)
        self.assertEqual(lauf.stdout.splitlines(), argumente)

    def test_exitcode_wird_weitergegeben(self):
        lauf = self.starten("bash", "--noprofile", "--norc", "-c", "exit 17")
        self.assertEqual(lauf.returncode, 17)

    def test_fehlender_befehl_wird_abgelehnt(self):
        lauf = self.starten()
        self.assertEqual(lauf.returncode, 2)
        self.assertIn("Verwendung:", lauf.stderr)

    def test_unbekannter_befehl_liefert_fehlercode(self):
        lauf = self.starten("__nicht_vorhandener_starter_testbefehl__")
        self.assertEqual(lauf.returncode, 127)

    def test_tmp_symlink_wird_vor_befehlsausfuehrung_abgelehnt(self):
        # Das simulierte Außenziel liegt ebenfalls innerhalb von repo/tmp/.
        ziel = self.bereich / "symlink-ziel"
        ziel.mkdir()
        marker = ziel / "marker.txt"
        marker.write_text("unverändert\n", encoding="utf-8")
        self.test_tmp.symlink_to(ziel, target_is_directory=True)
        lauf = self.starten(
            "bash", "--noprofile", "--norc", "-c",
            'printf "verändert\\n" > marker.txt',
        )
        self.assertEqual(lauf.returncode, 1)
        self.assertIn("Symlink", lauf.stderr)
        self.assertEqual(marker.read_text(encoding="utf-8"), "unverändert\n")


if __name__ == "__main__":
    # Testdaten zur Prüfung in tmp/ belassen; keine automatische Löschung.
    unittest.main()
