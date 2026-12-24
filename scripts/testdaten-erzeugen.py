"""Testdatensätze erzeugen oder prüfen (docs/TESTDATENFORMAT.md).

Was: Schreibt je Szenario aus ``azd_testing.datasets`` einen Testdatensatz
(``azd.export`` v1 mit ``messages``) nach ``tests/testdaten/`` und die erwartete
Zusammenfassung des Replays nach ``tests/testdaten/erwartet/``.
Warum: Die Datensätze sind erzeugt und deterministisch; ``--pruefen`` belegt, dass die
eingecheckten Dateien zum Generator passen (ohne etwas zu schreiben).

Aufruf (aus tmp/, siehe scripts/im-tmp.sh):
    venv/bin/python -B ../scripts/testdaten-erzeugen.py [--nur ID,ID] [--pruefen]
Exitcodes: 0 erzeugt bzw. alles passt, 1 Abweichung (--pruefen), 2 falsche Argumente.
"""

from __future__ import annotations

import argparse
import asyncio
import gzip
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "tests") not in sys.path:
    sys.path.insert(0, str(ROOT / "tests"))  # test helpers (azd_testing)

from azd_core.replay_summary import summarize_file  # noqa: E402
from azd_testing.datasets import (  # noqa: E402
    SCENARIOS,
    Scenario,
    comparable,
    dump_dataset,
    dump_summary,
    file_name,
    generate,
)

TARGET = ROOT / "tests" / "testdaten"


def read_dataset(path: Path) -> dict[str, Any]:
    """A data set file as a document."""
    data = path.read_bytes()
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    document: dict[str, Any] = json.loads(data)
    return document


async def build(item: Scenario, folder: Path) -> tuple[Path, dict[str, Any]]:
    """Write the data set of ``item`` into ``folder``; return its path and summary."""
    document = await generate(item)
    path = folder / file_name(item)
    path.write_bytes(dump_dataset(document, compressed=item.compressed))
    return path, await summarize_file(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--nur", help="nur diese Szenarien (Kennungen, kommagetrennt)")
    parser.add_argument("--pruefen", action="store_true", help="nur vergleichen, nichts schreiben")
    args = parser.parse_args(argv)
    chosen = list(SCENARIOS)
    if args.nur:
        wanted = {n.strip() for n in args.nur.split(",")}
        unknown = wanted - {s.id for s in SCENARIOS}
        if unknown:
            print(f"Unbekannte Szenarien: {', '.join(sorted(unknown))}", file=sys.stderr)
            return 2
        chosen = [s for s in SCENARIOS if s.id in wanted]
    differences = 0
    if args.pruefen:
        # Working folder inside tmp/ (the starter sets TMPDIR there).
        with tempfile.TemporaryDirectory(prefix="testdaten-") as folder:
            for item in chosen:
                path, summary = asyncio.run(build(item, Path(folder)))
                committed = TARGET / file_name(item)
                expected = TARGET / "erwartet" / f"{item.id}.json"
                if not committed.is_file() or comparable(read_dataset(committed)) != comparable(
                    read_dataset(path)
                ):
                    print(f"{item.id}: Datensatz weicht vom Generator ab", file=sys.stderr)
                    differences += 1
                if not expected.is_file() or json.loads(expected.read_bytes()) != summary:
                    print(f"{item.id}: erwartete Zusammenfassung weicht ab", file=sys.stderr)
                    differences += 1
        print(f"{len(chosen)} Datensätze geprüft, {differences} Abweichung(en)")
        return 1 if differences else 0
    (TARGET / "erwartet").mkdir(parents=True, exist_ok=True)
    for item in chosen:
        path, summary = asyncio.run(build(item, TARGET))
        (TARGET / "erwartet" / f"{item.id}.json").write_bytes(dump_summary(summary))
        print(f"{path.relative_to(ROOT)}: {path.stat().st_size} Bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
