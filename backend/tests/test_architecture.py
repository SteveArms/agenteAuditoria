"""Dependencias entre módulos (AGENTS.md, sección 3): de arriba hacia abajo, nunca al revés."""

from __future__ import annotations

import ast
from pathlib import Path

import pytest

import dsar

SRC = Path(dsar.__file__).parent
# Subpaquete -> subpaquetes de `dsar` que puede importar ("" es `dsar` raíz, p. ej. __version__).
ALLOWED = {
    "core": set(),
    "rag": {"rag", "paths"},
    "assistant": {"assistant", "rag", "core", "paths"},
    "storage": {"storage"},
    "mail": {"mail"},
    "services": {"services", "core", "rag", "assistant", "storage", "mail", "paths", ""},
    "api": {"api", "services", ""},
    "mcp": {"mcp", "services"},
}


def dsar_imports(path: Path) -> set[str]:
    found = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        names = []
        if isinstance(node, ast.Import):
            names = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            names = [node.module]
        for name in names:
            parts = name.split(".")
            if parts[0] == "dsar":
                found.add(parts[1] if len(parts) > 1 else "")
    return found


@pytest.mark.parametrize("package", sorted(ALLOWED))
def test_layers_only_import_downwards(package):
    for path in sorted((SRC / package).rglob("*.py")):
        outside = dsar_imports(path) - ALLOWED[package]
        assert not outside, f"{path.relative_to(SRC)} importa dsar.{sorted(outside)}"
