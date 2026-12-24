"""scripts/aufgabennummern-pruefen.py finds ids in comments and user docs, not in strings."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[2]


def _script() -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        "aufgabennummern_pruefen", ROOT / "scripts" / "aufgabennummern-pruefen.py"
    )
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _ids(parts: object) -> list[tuple[int, str]]:
    script = _script()
    return [
        (line + part.count("\n", 0, m.start()), m.group(0))
        for line, part in parts  # type: ignore[attr-defined]
        for m in script.PATTERN.finditer(part)
    ]


def test_python_comments_and_docstrings_count_strings_do_not() -> None:
    source = (
        '"""Module (T-031)."""\n'
        "X = 'T-032 is data'\n"
        "def f() -> None:\n"
        '    """Docstring with A10.5."""\n'
        "    call(\n"
        '        "F-341 as an argument",\n'
        "    )  # K-048 in a comment\n"
    )
    found = _ids(_script()._python_comments(source))
    assert found == [(1, "T-031"), (4, "A10.5"), (7, "K-048")]


def test_script_comments_skip_strings_templates_and_regexes() -> None:
    source = (
        "// Z-060 in a line comment\n"
        'const a = "// T-001 in a string";\n'
        "const b = `${x /* (V38) */} T-002 in a template`;\n"
        "const r = /\\/\\/ T-003/;\n"
        "/** G1: in a block\n * comment */\n"
        "test('T-004 title', () => {});\n"
    )
    found = _ids(_script()._script_comments(source))
    assert found == [(1, "Z-060"), (3, "V38"), (5, "G1")]


def test_shell_comments_only() -> None:
    source = '#!/usr/bin/env bash\n# T-025 here\necho "T-026" # F-001\n'
    found = _ids(_script()._shell_comments(source))
    assert found == [(2, "T-025"), (3, "F-001")]


def test_template_comments_division_and_quoted_shell_hash() -> None:
    script = _script()
    source = (
        "const s = css`a { /* K-048 */ }`;\n"
        "const h = html`<!-- T-005 --><p>T-006</p>`;\n"
        "i++ / 2; // T-123\n"
    )
    assert _ids(script._script_comments(source)) == [(1, "K-048"), (2, "T-005"), (3, "T-123")]
    shell = "echo \"a # T-300\"\necho 'b # T-301' # T-302\n"
    assert _ids(script._shell_comments(shell)) == [(2, "T-302")]


def test_decision_ids_only_in_their_written_forms() -> None:
    pattern = _script().PATTERN
    assert [m.group(0) for m in pattern.finditer("EZSP V13 and MQTT V5 in G2 text")] == []
    assert [m.group(0) for m in pattern.finditer("(V38) V9: x, G1")] == ["V38", "V9", "G1"]


def test_unreadable_python_file_is_a_finding(tmp_path: Path, monkeypatch: object) -> None:
    script = _script()
    (tmp_path / "broken.py").write_text("# T-200\nx = (\n", encoding="utf-8")
    monkeypatch.setattr(script, "ROOT", tmp_path)  # type: ignore[attr-defined]
    assert script.findings("broken.py")[0].startswith("broken.py:0: nicht lesbar")
