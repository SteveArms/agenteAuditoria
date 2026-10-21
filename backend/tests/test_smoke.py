from __future__ import annotations

import importlib

import dsar

SUBPACKAGES = ("core", "rag", "assistant", "services", "storage", "api", "mcp")


def test_version() -> None:
    assert dsar.__version__ == "5.0.0.dev0"


def test_subpackages_import() -> None:
    for name in SUBPACKAGES:
        assert importlib.import_module(f"dsar.{name}")
