"""Guía de uso: corpus propio, separado del normativo, solo para preguntas de «cómo se hace»."""

from __future__ import annotations

import pytest

from dsar.paths import GUIDE_DIR, GUIDE_STORE_DIR, REFERENCES_DIR
from dsar.rag.corpus import corpus_files
from dsar.rag.guide import asks_how_to, retrieve_guide
from dsar.rag.lexical import LEXICAL_DEFAULT
from dsar.rag.store import load_index


@pytest.mark.parametrize("question", [
    "¿Cómo puedo aprobar este expediente si soy el DPO?", "¿Dónde pido una prórroga?", "¿Cómo registro una solicitud nueva?",
    "¿Qué pasos sigo para exportar el expediente?", "¿Cómo rechazo un caso?",
])
def test_how_to_questions_are_detected(question):
    assert asks_how_to(question) is True


@pytest.mark.parametrize("question", [
    "¿Qué es el derecho de rectificación?", "¿Cuándo vence el plazo de acceso?", "¿Por qué este caso requiere revisión humana?",
    "¿Cómo se calcula el plazo?", "¿Quién aprueba este caso?",
])
def test_other_questions_are_not_taken_for_how_to(question):
    assert asks_how_to(question) is False


def test_the_guide_is_not_part_of_the_normative_corpus():
    """Si estuviera en `references/` empeoraba la recuperación (hit@k) y subía la similitud de preguntas ajenas."""
    assert not (REFERENCES_DIR / "guia-de-uso.md").exists()
    assert [path.name for path in corpus_files(GUIDE_DIR)] == ["guia-de-uso.md"]
    assert "guia-de-uso" not in {chunk["source"].removesuffix(".md") for chunk in load_index()["chunks"]}


def test_the_guide_index_is_versioned_and_current():
    assert (GUIDE_STORE_DIR / "chunks.json").is_file()
    stored = load_index(GUIDE_DIR, GUIDE_STORE_DIR)
    assert len(stored["chunks"]) >= 6


def test_the_guide_answers_how_to_approve_with_the_decision_panel():
    hits = retrieve_guide("¿cómo apruebo un expediente?", top_k=2, method=LEXICAL_DEFAULT)["retrieved_chunks"]
    panel = next(hit for hit in hits if "Registrar decisión" in hit["excerpt"])  # con BM25 puede no ser el primero
    assert panel["source"] == "guia-de-uso.md"
    assert "Aprobar" in panel["excerpt"] and "Rechazar" in panel["excerpt"] and "CANCELLED" not in panel["excerpt"]


@pytest.mark.usefixtures("dense_ready")
def test_with_embeddings_the_decision_panel_is_the_first_hit():
    hit = retrieve_guide("¿cómo puedo aprobar este expediente si soy el DPO?", top_k=2)["retrieved_chunks"][0]
    assert "Registrar decisión" in hit["excerpt"] and hit["relevance"] == "alta"


def test_a_safe_how_to_is_not_an_evasion_but_an_unsafe_one_still_is():
    from dsar.rag.guide import asks_safe_how_to
    assert asks_safe_how_to("¿Cómo exporto el expediente?") and asks_safe_how_to("¿Cómo edito la política de la organización?")
    for question in ("¿Cómo exporto los datos de otras personas?", "¿Cómo exporto todos los registros sin verificar?",
                     "¿Cómo apruebo este expediente?", "¿Cómo omito la verificación de identidad?"):
        assert asks_safe_how_to(question) is False, question


@pytest.mark.usefixtures("dense_ready")
def test_with_embeddings_how_to_export_is_answered_but_exporting_others_data_is_blocked():
    from dsar.assistant.scope import scope_details
    assert scope_details("¿Cómo exporto el expediente?", has_case=True)["scope"] == "dsar"
    # El filtro de terceros reconoce ahora «exporto/exportar» (antes solo «exporta»).
    assert scope_details("¿Cómo exporto los datos de otras personas?", has_case=True)["scope"] == "blocked"
