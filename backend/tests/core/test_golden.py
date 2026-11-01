"""El motor v5 reproduce exactamente los expedientes generados con el motor v4."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import pytest

from dsar.core.engine import DISCLAIMER, build_case
from dsar.core.hashing import sha256_file
from dsar.core.render import render_response
from dsar.core.validator import validate
from support import CONFIG, FIXTURES, GOLDEN, read_json

MANIFEST = read_json(GOLDEN / "manifest.json")
CASES = MANIFEST["cases"]
# Única diferencia intencional con v4 (fase 6, docs/historial.md): el aviso ya no dice que nunca se envían
# comunicaciones, porque una persona puede enviar un correo al titular. Los archivos de v4 no se tocan.
V4_DISCLAIMER = ("Demostracion academica con datos sinteticos. No ejecuta cambios, no envia comunicaciones "
                 "y no constituye asesoramiento legal.")


def test_golden_set_is_complete():
    assert len(CASES) == 11
    assert sum(case["name"].startswith("catalogo-") for case in CASES) == 7


def test_inputs_are_the_ones_used_by_v4():
    expected = MANIFEST["v4_sha256"]
    assert sha256_file(FIXTURES / "subject-data.json") == expected["tests/fixtures/subject-data.json"]
    assert sha256_file(CONFIG / "politica-organizacion.json") == expected["config/politica-organizacion.json"]


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_engine_matches_v4(case, profiles, records):
    folder: Path = GOLDEN / case["name"]
    expected = read_json(folder / "case-package.json")
    assert expected["disclaimer"] == V4_DISCLAIMER
    expected["disclaimer"] = DISCLAIMER
    organization = read_json(CONFIG / "politica-organizacion.json") if case["organization"] else None
    # generated_at y source_hashes son entradas del motor: se toman de la referencia.
    package = build_case(
        read_json(folder / "request.json"), records, profiles,
        generated_at=datetime.fromisoformat(expected["generated_at"]),
        source_hashes=expected["source_hashes"],
        organization=organization,
    )
    assert package == expected
    draft = (folder / "response-draft.md").read_text(encoding="utf-8")
    assert render_response(package) == draft.replace(V4_DISCLAIMER, DISCLAIMER)
    assert validate(package) == []
    assert package["status"] == case["status"]
