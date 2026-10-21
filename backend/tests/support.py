"""Constantes y utilidades compartidas por las pruebas."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
FIXTURES = BACKEND_ROOT / "tests" / "fixtures"
GOLDEN = BACKEND_ROOT / "tests" / "golden"
CONFIG = BACKEND_ROOT / "config"
GENERATED_AT = datetime(2026, 10, 1, 12, 0, tzinfo=timezone.utc)
HASHES = {"request": "0" * 64, "data": "1" * 64, "policies": "2" * 64}


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))
