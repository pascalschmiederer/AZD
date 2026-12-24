"""Command tables: kind, permission and impact of every command are pinned in
``command_access.json``, and docs/API.md documents every command with kind and permission."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .conftest import CoreFactory

API_DOC = Path(__file__).resolve().parents[2] / "docs" / "API.md"
#: ``| `name` | `kind` ... | `permission` |`` rows of the command tables.
_ROW = re.compile(
    r"^\| `(?P<name>[a-z0-9_/]+)` \| `(?P<kind>query|action)`[^|]*\| `(?P<perm>read|write)`", re.M
)


def test_every_command_is_documented_with_its_kind_and_permission(
    make_core: CoreFactory,
) -> None:
    text = API_DOC.read_text(encoding="utf-8")
    rows = {m["name"]: (m["kind"], m["perm"]) for m in _ROW.finditer(text)}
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


def test_access_and_impact_of_every_command_are_pinned(make_core: CoreFactory) -> None:
    """A changed security rating must be a deliberate change of command_access.json."""
    pinned = json.loads((Path(__file__).with_name("command_access.json")).read_text("utf-8"))
    actual = {
        c["name"]: [c["kind"], c["permission"], c["impact"]] for c in make_core().api.commands()
    }
    assert actual == pinned
