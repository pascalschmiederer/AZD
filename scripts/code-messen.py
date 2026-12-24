#!/usr/bin/env python3
"""Count source lines per project area.

Was: Zählt Codezeilen je Bereich ohne Leerzeilen, Kommentarzeilen und (bei Python)
Docstrings; Tests und erzeugte Bundles zählen nicht mit.
Warum: Vorher-/Nachher-Messung beim Aufräumen, wiederholbar mit demselben Skript.

Usage: python3 scripts/code-messen.py [--json]
"""

from __future__ import annotations

import io
import json
import sys
import tokenize
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# area name -> (directory, suffixes)
AREAS: dict[str, tuple[str, tuple[str, ...]]] = {
    "core": ("core/src/azd_core", (".py",)),
    "ha": ("custom_components/azd", (".py",)),
    "frontend": ("frontend/src", (".ts", ".js")),
}


def python_code_lines(text: str) -> int:
    """Lines that carry Python tokens other than comments and docstrings."""
    lines: set[int] = set()
    previous = tokenize.NEWLINE
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(text).readline))
    except (tokenize.TokenError, SyntaxError):
        return sum(1 for line in text.splitlines() if line.strip() and not line.strip().startswith("#"))
    for token in tokens:
        kind = token.type
        if kind in (tokenize.COMMENT, tokenize.NL, tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT, tokenize.ENDMARKER):
            if kind in (tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT):
                previous = kind
            continue
        # A string that starts a logical line on its own is a docstring or a bare comment string.
        is_docstring = kind == tokenize.STRING and previous in (tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT)
        previous = kind
        if is_docstring:
            continue
        lines.update(range(token.start[0], token.end[0] + 1))
    return len(lines)


def script_code_lines(text: str) -> int:
    """Non-blank lines of TypeScript/JavaScript without line and block comments (approximation)."""
    count = 0
    in_block = False
    for raw in text.splitlines():
        line = raw.strip()
        if in_block:
            if "*/" in line:
                in_block = False
                line = line.split("*/", 1)[1].strip()
            else:
                continue
        if line.startswith("/*"):
            if "*/" not in line:
                in_block = True
                continue
            line = line.split("*/", 1)[1].strip()
        if not line or line.startswith("//"):
            continue
        count += 1
    return count


def measure() -> dict[str, dict[str, int]]:
    result: dict[str, dict[str, int]] = {}
    for area, (directory, suffixes) in AREAS.items():
        files = code = raw = 0
        base = ROOT / directory
        for path in sorted(base.rglob("*")):
            if path.suffix not in suffixes or not path.is_file() or "__pycache__" in path.parts:
                continue
            text = path.read_text(encoding="utf-8")
            files += 1
            raw += len(text.splitlines())
            code += python_code_lines(text) if path.suffix == ".py" else script_code_lines(text)
        result[area] = {"files": files, "lines": raw, "code": code}
    return result


def main() -> int:
    result = measure()
    if "--json" in sys.argv[1:]:
        print(json.dumps(result, indent=2))
        return 0
    print(f"{'Bereich':<12}{'Dateien':>9}{'Zeilen':>9}{'Code':>9}")
    for area, values in result.items():
        print(f"{area:<12}{values['files']:>9}{values['lines']:>9}{values['code']:>9}")
    python = [result[a] for a in ("core", "ha")]
    print(f"{'python':<12}{sum(v['files'] for v in python):>9}{sum(v['lines'] for v in python):>9}{sum(v['code'] for v in python):>9}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
