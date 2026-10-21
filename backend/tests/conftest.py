from __future__ import annotations

import copy
from typing import Any

import pytest

from dsar.core.engine import build_case
from dsar.core.profiles import load_profiles
from support import CONFIG, FIXTURES, GENERATED_AT, HASHES, read_json


@pytest.fixture(scope="session")
def dense_ready() -> None:
    """Omite la prueba si el modelo denso no está en la caché local (nunca se descarga)."""
    from dsar.rag import dense

    reason = dense.available()
    if reason:
        pytest.skip(f"RAG denso no disponible: {reason}")


@pytest.fixture(scope="session")
def profiles() -> dict[str, Any]:
    return load_profiles(CONFIG / "perfiles-jurisdiccion.json")


@pytest.fixture(scope="session")
def records() -> list[dict[str, Any]]:
    return read_json(FIXTURES / "subject-data.json")


@pytest.fixture
def org() -> dict[str, Any]:
    return read_json(CONFIG / "politica-organizacion.json")


@pytest.fixture
def request_fixture():
    def load(name: str, **changes: Any) -> dict[str, Any]:
        request = read_json(FIXTURES / f"request-{name}.json")
        request.update(changes)
        return request
    return load


@pytest.fixture
def peru_request(request_fixture):
    def make(rights: list[str]) -> dict[str, Any]:
        request = request_fixture("access", policy_id="PE-LEY29733", request_types=rights)
        request.pop("request_type")
        return request
    return make


@pytest.fixture
def build(profiles, records):
    def run(request: dict[str, Any], organization: dict[str, Any] | None = None) -> dict[str, Any]:
        return build_case(copy.deepcopy(request), records, profiles, generated_at=GENERATED_AT,
                          source_hashes=HASHES, organization=organization)
    return run
