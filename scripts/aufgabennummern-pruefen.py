"""Was: Aufgaben- und Anforderungsnummern in der Doku und in Code-Kommentaren finden.

Warum: Kennungen wie „T-nnn“, „Ann.n“, „F-nnn“, „K-nnn“, „Z-nnn“, „Vnn“ oder „Gn“ sagen nur
etwas, wer die Aufgaben- und Anforderungslisten der Entwicklung kennt. Doku und Kommentare
sollen das Warum selbst erklären.

Geprüft werden:
- Doku in ``USER_DOCS`` (ganzer Text): README, CHANGELOG und alle Dateien unter ``docs/``.
- Code-Kommentare und Python-Docstrings in versionierten ``.py``-, ``.ts``-, ``.mjs``-,
  ``.js``-, ``.cjs``- und ``.sh``-Dateien. Strings bleiben außen vor: Testtitel tragen
  Kennungen als Nachweis, und einzelne API-Texte sind Teil des Vertrags mit der Oberfläche.
  Gebaute Bundles (``custom_components/azd/frontend/``, ``azd_core/bundles/``) zählen
  nicht.

Aufruf: python3 scripts/aufgabennummern-pruefen.py [DATEI ...]
Ohne Dateien prüft es alle oben genannten. Exit 0 ohne Fund, 1 mit Funden.
"""

from __future__ import annotations

import io
import re
import subprocess
import sys
import tokenize
from collections.abc import Iterator
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
#: Published documentation for users and developers: no task numbers anywhere in the text.
USER_DOCS = (
    "README.md",
    "README.de.md",
    "CHANGELOG.md",
    "CHANGELOG.de.md",
    "docs/FUNKTIONEN.md",
    "docs/FUNKTIONEN.de.md",
    "docs/INSTALLATION_HA.md",
    "docs/INSTALLATION_HA.de.md",
    "docs/SAMMLER_INSTALLATION.md",
    "docs/SAMMLER_INSTALLATION.de.md",
    "docs/MIGRATION_ALTPROJEKT.md",
    "docs/MIGRATION_ALTPROJEKT.de.md",
    "docs/EXPORTFORMAT.md",
    "docs/EXPORTFORMAT.de.md",
    "docs/ENTWICKLUNG.md",
    "docs/ENTWICKLUNG.de.md",
    "docs/API.md",
    "docs/API.de.md",
    "docs/ARCHITEKTUR.md",
    "docs/ARCHITEKTUR.de.md",
    "docs/DATENMODELL.md",
    "docs/DATENMODELL.de.md",
    "docs/SAMMLER_VERTRAG.md",
    "docs/SAMMLER_VERTRAG.de.md",
    "docs/TESTDATENFORMAT.md",
    "docs/TESTDATENFORMAT.de.md",
    "docs/KOMPATIBILITAET.md",
    "docs/KOMPATIBILITAET.de.md",
)
CODE_SUFFIXES = (".py", ".ts", ".mjs", ".js", ".cjs", ".sh")
#: Built files: their comments come from the sources, which are checked themselves.
BUILT = ("custom_components/azd/frontend/", "core/src/azd_core/bundles/")
#: Task (T-nnn, with a letter), requirement (Ann.n), matrix (F-, K- and Z-nnn), decision
#: (Vnn) and principle (Gn) ids. Lower case anchors such as ``#aufgaben-t-010a`` do not
#: match on purpose: they are link targets, not text.
#: ``Vnn`` and ``Gn`` only in the forms the ids were written in: right after an opening
#: bracket or a list separator, or followed by a colon, bracket or separator, so that
#: "EZSP V13" or "MQTT V5" in running text do not count.
PATTERN = re.compile(
    r"\b(?:T-\d{3}[a-z]?|A\d{1,2}\.\d+|[FKZ]-\d{3})\b"
    r"|(?:(?<=[(\[])|(?<=[,;/] ))[VG]\d{1,2}\b"
    r"|\b[VG]\d{1,2}(?=[):,;/])"
)


class UnreadableError(ValueError):
    """A Python file the tokenizer cannot read: reported instead of skipped silently."""


def _python_comments(text: str) -> Iterator[tuple[int, str]]:
    """Comments and docstrings of a Python file with their first line."""
    try:
        tokens = list(tokenize.generate_tokens(io.StringIO(text).readline))
    except (tokenize.TokenError, SyntaxError) as error:
        raise UnreadableError(str(error)) from error
    previous = tokenize.NEWLINE
    brackets = 0
    for token in tokens:
        # A string that starts a logical statement is a docstring or a bare string
        # comment; strings inside brackets (arguments, test titles) are data.
        docstring = (
            token.type == tokenize.STRING
            and brackets == 0
            and previous in (tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT)
        )
        if token.type == tokenize.COMMENT or docstring:
            yield token.start[0], token.string
        if token.type == tokenize.OP and token.string in "([{":
            brackets += 1
        elif token.type == tokenize.OP and token.string in ")]}":
            brackets -= 1
        if token.type not in (tokenize.COMMENT, tokenize.NL):
            previous = token.type


#: Characters after which ``/`` starts a regular expression, not a division.
_REGEX_BEFORE = set("(,=:[!&|?{};+-*%<>~^")


def _skip_string(text: str, i: int) -> int:
    """End of the quoted string starting at ``i``."""
    j = i + 1
    while j < len(text) and text[j] != text[i]:
        j += 2 if text[j] == "\\" else 1
    return j + 1


def _skip_template(text: str, i: int, templates: list[int], depth: int) -> int:
    """End of a template literal part starting at ``i`` (a backtick or the ``}`` that
    closes a ``${}``); an opening ``${`` is pushed with the current brace depth."""
    j = i + 1
    while j < len(text):
        if text[j] == "\\":
            j += 2
            continue
        if text[j] == "`":
            return j + 1
        if text.startswith("${", j):
            templates.append(depth)
            return j + 2
        j += 1
    return j


def _skip_regex(text: str, i: int) -> int:
    """End of the regular expression literal starting at ``i``."""
    j, in_class = i + 1, False
    while j < len(text) and text[j] != "\n":
        c = text[j]
        if c == "\\":
            j += 2
            continue
        if c == "[":
            in_class = True
        elif c == "]":
            in_class = False
        elif c == "/" and not in_class:
            break
        j += 1
    return j + 1


def _script_comments(text: str) -> Iterator[tuple[int, str]]:
    """Comments of a TypeScript/JavaScript file: a small lexer that skips strings,
    template literals (with nested ``${}``) and regular expressions."""
    i, n = 0, len(text)
    templates: list[int] = []  # brace depth at each open ``${``
    depth = 0
    last = ""
    while i < n:
        ch = text[i]
        if text.startswith(("//", "/*"), i):
            line = text[i + 1] == "/"
            end = text.find("\n" if line else "*/", i + 2)
            end = n if end < 0 else (end if line else end + 2)
            yield text.count("\n", 0, i) + 1, text[i:end]
            i = end
        elif ch in "'\"":
            i, last = _skip_string(text, i), "x"
        elif ch == "`" or (ch == "}" and templates and templates[-1] == depth):
            if ch == "}":
                templates.pop()
            end = _skip_template(text, i, templates, depth)
            # CSS and HTML comments inside css`` and html`` templates are comments too.
            for match in re.finditer(r"/\*.*?\*/|<!--.*?-->", text[i:end], re.S):
                yield text.count("\n", 0, i + match.start()) + 1, match.group(0)
            i, last = end, "x"
        elif ch == "/" and _regex_starts(text, i, last):
            i, last = _skip_regex(text, i), "x"
        else:
            depth += {"{": 1, "}": -1}.get(ch, 0)
            last = last if ch.isspace() else ch
            i += 1


def _regex_starts(text: str, i: int, last: str) -> bool:
    """Whether ``/`` at ``i`` starts a regular expression; ``i++ / 2`` is a division."""
    before = text[:i].rstrip()
    if before.endswith(("++", "--")):
        return False
    return last == "" or last in _REGEX_BEFORE or _after_keyword(text, i)


def _after_keyword(text: str, i: int) -> bool:
    word = re.search(r"(\w+)\s*$", text[max(0, i - 12) : i])
    return word is not None and word.group(1) in ("return", "typeof", "case", "in", "of", "void")


def _shell_comments(text: str) -> Iterator[tuple[int, str]]:
    """Whole-line and trailing ``#`` comments of a shell script (simple, good enough)."""
    for number, line in enumerate(text.splitlines(), 1):
        # Quoted text is no comment: blank it out (same length) before looking for ``#``.
        unquoted = re.sub(r"'[^']*'|\"(?:\\.|[^\"\\])*\"", lambda m: " " * len(m.group(0)), line)
        match = re.search(r"(?:^|\s)(#.*)$", unquoted)
        if match and not line.lstrip().startswith("#!"):
            yield number, line[match.start(1) :]


def findings(path: str) -> list[str]:
    """``path:line: id`` for every id in the checked part of one file."""
    text = (ROOT / path).read_text(encoding="utf-8")
    if path in USER_DOCS:
        parts: Iterator[tuple[int, str]] = iter([(1, text)])
    elif path.endswith(".py"):
        parts = _python_comments(text)
    elif path.endswith(".sh"):
        parts = _shell_comments(text)
    else:
        parts = _script_comments(text)
    out = []
    try:
        for first, part in parts:
            for match in PATTERN.finditer(part):
                line = first + part.count("\n", 0, match.start())
                out.append(f"{path}:{line}: {match.group(0)}")
    except UnreadableError as error:
        out.append(f"{path}:0: nicht lesbar ({error})")
    return out


def default_files() -> list[str]:
    tracked = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()
    code = [
        p
        for p in tracked
        if p.endswith(CODE_SUFFIXES)
        and not p.startswith(BUILT)
        and not p.startswith("custom_components/azd/azd_core/")
        and (ROOT / p).is_file()
    ]
    return [*USER_DOCS, *sorted(code)]


def main(argv: list[str]) -> int:
    files = argv or default_files()
    found = [f for path in files for f in findings(path)]
    for line in found:
        print(line)
    if found:
        print(
            f"{len(found)} Kennung(en) in Doku oder Kommentaren. Das Warum ausschreiben "
            "statt auf eine Aufgabe oder Anforderung zu verweisen.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
