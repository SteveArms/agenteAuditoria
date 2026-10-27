"""La consulta se codifica una sola vez por recuperación (antes, dos: ranking y similitudes)."""

from __future__ import annotations

import pytest

from dsar.rag import dense
from dsar.rag.retrieve import dense_search, hybrid_search
from dsar.rag.store import load_index


@pytest.mark.usefixtures("dense_ready")
@pytest.mark.parametrize("search", [hybrid_search, dense_search])
def test_the_query_is_encoded_once(search, monkeypatch):
    index, calls, original = load_index(), [], dense.encode_query
    monkeypatch.setattr(dense, "encode_query", lambda query: calls.append(query) or original(query))
    hits = search("¿Cuánto tarda la respuesta a un pedido de acceso?", index, 3)
    assert len(calls) == 1 and hits and all("relevance" in hit for hit in hits)
