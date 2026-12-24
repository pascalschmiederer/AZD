"""Command tables: kind, permission and impact of every command are pinned in
``command_access.json``, and docs/API.md (English) and docs/API.de.md (German) document every
command with kind and permission, both with the same command tables."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from .conftest import CoreFactory

DOCS = Path(__file__).resolve().parents[2] / "docs"
#: Both language versions of the API documentation.
API_DOCS = ("API.md", "API.de.md")
#: ``| `name` | `kind` ... | `permission` |`` rows of the command tables.
_ROW = re.compile(
    r"^\| `(?P<name>[a-z0-9_/]+)` \| `(?P<kind>query|action)`[^|]*\| `(?P<perm>read|write)`", re.M
)


def _rows(text: str) -> dict[str, tuple[str, str]]:
    return {m["name"]: (m["kind"], m["perm"]) for m in _ROW.finditer(text)}


@pytest.mark.parametrize("doc", API_DOCS)
def test_every_command_is_documented_with_its_kind_and_permission(
    make_core: CoreFactory, doc: str
) -> None:
    text = (DOCS / doc).read_text(encoding="utf-8")
    rows = _rows(text)
    commands = make_core().api.commands()
    missing = [c["name"] for c in commands if f"`{c['name']}`" not in text]
    assert missing == []
    wrong = [
        c["name"]
        for c in commands
        if c["name"] in rows and rows[c["name"]] != (c["kind"], c["permission"])
    ]
    assert wrong == []
    assert len(rows) >= len(commands) // 2  # the tables, not only prose, carry them
    # A removed command (e.g. the removed device management) must not stay in a table.
    assert sorted(set(rows) - {c["name"] for c in commands}) == []


def test_both_languages_have_the_same_command_tables() -> None:
    """The German version stays a translation: same commands in the tables, same kind and
    permission, and every command named in one version is named in the other."""
    english, german = ((DOCS / doc).read_text(encoding="utf-8") for doc in API_DOCS)
    assert _rows(english) == _rows(german)
    named = re.compile(r"`([a-z0-9_]+(?:/[a-z0-9_]+)+)`")
    assert set(named.findall(english)) == set(named.findall(german))


def test_access_and_impact_of_every_command_are_pinned(make_core: CoreFactory) -> None:
    """A changed security rating must be a deliberate change of command_access.json."""
    pinned = json.loads((Path(__file__).with_name("command_access.json")).read_text("utf-8"))
    actual = {
        c["name"]: [c["kind"], c["permission"], c["impact"]] for c in make_core().api.commands()
    }
    assert actual == pinned
