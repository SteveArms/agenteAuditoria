"""Nivel de relevancia de las fuentes y coherencia de lo que muestra el chat (conjunto nuevo rag-eval-fuentes.json)."""

from __future__ import annotations

import json

import pytest

from dsar.paths import FIXTURES_DIR
from dsar.rag.evaluate import evaluate_sources
from dsar.rag.relevance import (
    HIGH_SIMILARITY,
    MEDIUM_SIMILARITY,
    annotate,
    level_from_score,
    level_from_similarity,
)


def hit(chunk_id: str, rank: int, score: float) -> dict:
    return {"chunk_id": chunk_id, "rank": rank, "score": score}


def test_similarity_bands():
    assert level_from_similarity(HIGH_SIMILARITY) == "alta"
    assert level_from_similarity(HIGH_SIMILARITY - 0.001) == "media"
    assert level_from_similarity(MEDIUM_SIMILARITY) == "media"
    assert level_from_similarity(MEDIUM_SIMILARITY - 0.001) == "baja"


def test_fusion_scores_alone_cannot_say_a_fragment_is_high():
    """Con puntajes de fusión casi iguales, el nivel sale de la similitud, no del puntaje."""
    hits = annotate([hit("a-01", 1, 0.0328), hit("a-02", 2, 0.0323), hit("a-03", 3, 0.0320)],
                    {"a-01": 0.69, "a-02": 0.55, "a-03": 0.47})
    assert [item["relevance"] for item in hits] == ["alta", "media", "baja"]
    assert [item["similarity"] for item in hits] == [0.69, 0.55, 0.47]


def test_two_independent_signals_that_agree_raise_the_level():
    """Coseno de nivel medio + el mejor por BM25: la pregunta y el fragmento comparten las palabras clave."""
    assert level_from_similarity(0.55, lexical=1.0) == "alta"
    assert level_from_similarity(0.55, lexical=0.5) == "media"
    assert level_from_similarity(0.45, lexical=1.0) == "baja"  # sin similitud suficiente, el BM25 solo no basta
    hits = annotate([hit("a-01", 1, 0.0328), hit("a-02", 2, 0.0323)], {"a-01": 0.55, "a-02": 0.55}, {"a-01": 1.0, "a-02": 0.4})
    assert [item["relevance"] for item in hits] == ["alta", "media"]


def test_visible_chunks_minimum_level():
    from dsar.rag.relevance import visible_chunks
    chunks = [{"chunk_id": "a", "rank": 1, "relevance": "media"}, {"chunk_id": "b", "rank": 2, "relevance": "alta"},
              {"chunk_id": "c", "rank": 3, "relevance": "media"}, {"chunk_id": "d", "rank": 4, "relevance": "baja"}]
    assert [c["chunk_id"] for c in visible_chunks(chunks)] == ["a", "b", "c"]
    assert [c["chunk_id"] for c in visible_chunks(chunks, minimum="alta")] == ["a", "b"]  # el primero siempre


def test_without_embeddings_it_falls_back_to_relative_score():
    hits = annotate([hit("a-01", 1, 10.0), hit("a-02", 2, 7.0), hit("a-03", 3, 3.0)])
    assert [item["relevance"] for item in hits] == ["alta", "media", "baja"]
    assert all(item["similarity"] is None for item in hits)
    assert level_from_score(1.0, 0.0, 1) == "alta"  # sin referencia, el primero no se esconde


@pytest.mark.usefixtures("dense_ready")
def test_chat_sources_match_the_question_on_a_new_set():
    """Medición, no ajuste: el conjunto no se usó para fijar los umbrales (se fijaron con rag-eval.json)."""
    result = evaluate_sources()
    assert result["n"] == len(json.loads((FIXTURES_DIR / "rag-eval-fuentes.json").read_text(encoding="utf-8"))["queries"])
    assert result["answered"] >= 0.9, "la fuente que responde debe verse casi siempre"
    assert result["unrelated_shown"] <= 3, "casi no deben verse fragmentos sin relación"
    assert result["avg_sources"] <= 2.2, "menos relleno que con la regla anterior (2,57 por pregunta)"
