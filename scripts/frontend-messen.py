#!/usr/bin/env python3
"""Measure the size of the shared frontend.

Was: Counts code lines without blank and comment lines per area of frontend/ (src by
     folder, tests; same counter as scripts/code-messen.py), the sizes of the committed
     bundles (raw and gzip) and, with --zeit, the runtime of scripts/frontend-pruefen.sh.
Warum: Before/after comparison for cleanups, reproducible instead of estimated.
Aufruf: python3 scripts/frontend-messen.py [--zeit] [--json]
"""

from __future__ import annotations

import argparse
import gzip
import importlib.util
import json
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "frontend"
BUNDLES = (
    "custom_components/azd/frontend/azd-panel.js",
    "custom_components/azd/frontend/azd-card.js",
)


def _load_counter():
    """Line counter for TypeScript shared with scripts/code-messen.py, not a copy."""
    spec = importlib.util.spec_from_file_location(
        "code_messen", REPO / "scripts" / "code-messen.py"
    )
    module = importlib.util.module_from_spec(spec)  # type: ignore[arg-type]
    spec.loader.exec_module(module)  # type: ignore[union-attr]
    return module.script_code_lines


script_code_lines = _load_counter()


def code_lines(path: Path) -> int:
    return script_code_lines(path.read_text(encoding="utf-8"))


def measure_lines() -> dict[str, int]:
    areas: dict[str, int] = {}
    for path in sorted(FRONTEND.glob("src/**/*.ts")):
        rel = path.relative_to(FRONTEND / "src")
        key = f"src/{rel.parts[0]}" if len(rel.parts) > 1 else "src/(wurzel)"
        areas[key] = areas.get(key, 0) + code_lines(path)
    areas["src gesamt"] = sum(v for k, v in areas.items() if k.startswith("src/"))
    for sub in ("unit", "browser"):
        areas[f"test/{sub}"] = sum(code_lines(p) for p in FRONTEND.glob(f"test/{sub}/*.ts"))
    return areas


def measure_bundles() -> dict[str, dict[str, int]]:
    result = {}
    for rel in BUNDLES:
        data = (REPO / rel).read_bytes()
        result[Path(rel).name] = {"bytes": len(data), "gzip": len(gzip.compress(data, 9))}
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--zeit", action="store_true", help="also time scripts/frontend-pruefen.sh")
    parser.add_argument("--json", action="store_true", help="print JSON")
    args = parser.parse_args()
    out: dict[str, object] = {"zeilen": measure_lines(), "bundles": measure_bundles()}
    if args.zeit:
        start = time.monotonic()
        # Output of the check goes to stderr so that --json stays parseable.
        proc = subprocess.run(
            ["bash", str(REPO / "scripts/frontend-pruefen.sh")],
            cwd=REPO,
            check=False,
            stdout=sys.stderr,
        )
        out["frontend_pruefen_s"] = round(time.monotonic() - start, 1)
        out["frontend_pruefen_exit"] = proc.returncode
    if args.json:
        print(json.dumps(out, indent=2, ensure_ascii=False))
        return 0
    print("Codezeilen ohne Leer-/Kommentarzeilen:")
    for key, value in out["zeilen"].items():  # type: ignore[union-attr]
        print(f"  {key:<20} {value:>7}")
    print("Bundles (Bytes / gzip):")
    for name, size in out["bundles"].items():  # type: ignore[union-attr]
        print(f"  {name:<20} {size['bytes']:>9} / {size['gzip']:>7}")
    if args.zeit:
        seconds, code = out["frontend_pruefen_s"], out["frontend_pruefen_exit"]
        print(f"frontend-pruefen.sh: {seconds} s, Exit {code}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
