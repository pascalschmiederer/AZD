"""Was: Das Release-ZIP ``azd.zip`` bauen (Inhalt von custom_components/azd).

Warum: Der Marketplace installiert mit ``zip_release`` nur dieses ZIP. Es enthält genau den
HA-Adapter, den Laufzeitteil von ``azd_core`` (ohne Testhilfen, Beispiele und
Kommandozeile), Lizenz und Herkunftshinweise (``LICENSE``, ``NOTICE``,
``LICENSE-APACHE-2.0``) und, sobald vorhanden, das gebaute Frontend und den gebauten Sammler
(SYSTEMBESCHREIBUNG.md, „Auslieferung des Core“). Der Symlink auf den Core wird dabei
durch echte Dateien ersetzt. Gleiche Eingaben ergeben ein bytegleiches ZIP (feste Zeitstempel und
Rechte, sortierte Einträge); der Release-Workflow auf GitHub baut es so aus dem Tag nach.

Der gebaute Sammler liegt versioniert im Core (``azd_core/bundles/azd_collector.cjs``;
``bash scripts/sammler-pruefen.sh`` prüft, dass er zum Quelltext passt). Er kommt
damit ohnehin ins ZIP und wird für die Installation von Hand zusätzlich als
``azd_collector.cjs`` in die oberste Ebene aufgenommen; seine Version muss ``VERSION``
entsprechen.

Aufruf: python3 scripts/release-bauen.py [ZIEL]   (Standard: tmp/release/azd.zip)
"""

from __future__ import annotations

import sys
import zipfile
from collections.abc import Iterator
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INTEGRATION = ROOT / "custom_components" / "azd"
CORE = ROOT / "core" / "src" / "azd_core"
#: Parts of the core that are not needed inside Home Assistant (no replay mode there).
CORE_EXCLUDED = ("examples", "__main__.py", "replay_runner.py", "replay_summary.py")
#: Fixed timestamp so that equal inputs give byte-identical archives.
FIXED_TIME = (2020, 1, 1, 0, 0, 0)
#: Line of the release tag annotation with the SHA-256 of the locally built ZIP; the release
#: workflow (.github/workflows/release.yml) rebuilds the ZIP and compares it with this value.
CHECKSUM_LABEL = "azd.zip SHA-256: "


def _skip(path: Path) -> bool:
    return "__pycache__" in path.parts or path.suffix in {".pyc", ".pyo"}


#: License and origin notices that every release carries: name in the ZIP
#: and source relative to the repository root.
LEGAL_FILES = (
    ("LICENSE", "LICENSE"),
    ("NOTICE", "NOTICE"),
    ("LICENSE-APACHE-2.0", "data/zerostack/LICENSE"),
)

#: Built collector shipped in the core (scripts/sammler-pruefen.sh keeps it current).
COLLECTOR = CORE / "bundles" / "azd_collector.cjs"


def release_files(root: Path = ROOT, collector: Path | None = None) -> Iterator[tuple[str, Path]]:
    """``(name in the ZIP, source file)`` for every file of the release, sorted."""
    integration = root / "custom_components" / "azd"
    core = root / "core" / "src" / "azd_core"
    files: dict[str, Path] = {}
    for path in integration.rglob("*"):
        relative = path.relative_to(integration)
        if relative.parts[0] == "azd_core" or path.is_dir() or _skip(path):
            continue
        files[relative.as_posix()] = path
    for path in core.rglob("*"):
        relative = path.relative_to(core)
        if path.is_dir() or _skip(path) or relative.parts[0] in CORE_EXCLUDED:
            continue
        files[f"azd_core/{relative.as_posix()}"] = path
    for name, source in LEGAL_FILES:
        files[name] = root / source
    if collector is not None:
        files["azd_collector.cjs"] = collector
    yield from sorted(files.items())


def build(target: Path, root: Path = ROOT, collector: Path | None = None) -> list[str]:
    """Write the ZIP and return the names it contains."""
    target.parent.mkdir(parents=True, exist_ok=True)
    names = []
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, source in release_files(root, collector):
            info = zipfile.ZipInfo(name, FIXED_TIME)
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, source.read_bytes())
            names.append(name)
    return names


def main(argv: list[str]) -> int:
    """Build and report."""
    target = Path(argv[0]) if argv else ROOT / "tmp" / "release" / "azd.zip"
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    if not COLLECTOR.is_file():
        print(
            "Fehler: Sammler fehlt; bash scripts/sammler-pruefen.sh --build ausführen.",
            file=sys.stderr,
        )
        return 2
    if f'VERSION = "{version}"' not in COLLECTOR.read_text(encoding="utf-8"):
        print(
            f"Fehler: {COLLECTOR} ist nicht Version {version}; python3 scripts/version.py sync.",
            file=sys.stderr,
        )
        return 2
    names = build(target, collector=COLLECTOR)
    print(f"{target}: {len(names)} Dateien")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
