"""The core must not depend on Home Assistant (REQUIREMENTS: core independence)."""

from __future__ import annotations

import ast
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "core" / "src" / "azd_core"
FORBIDDEN = ("homeassistant", "aiohttp", "aiomqtt")


def test_core_imports_no_platform_library() -> None:
    offenders = []
    for path in SRC.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            names: list[str] = []
            if isinstance(node, ast.Import):
                names = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            offenders += [f"{path.name}: {n}" for n in names if n.split(".")[0] in FORBIDDEN]
    assert offenders == []


def test_core_has_no_runtime_dependencies() -> None:
    pyproject = (SRC.parents[1] / "pyproject.toml").read_text()
    assert "dependencies = []" in pyproject
