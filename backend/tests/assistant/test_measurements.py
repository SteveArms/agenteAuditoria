"""Las mediciones de v5 no empeoran respecto a v4 (tests/fixtures/mediciones-v4.json).

Las que usan solo reglas o BM25 se ejecutan siempre; las semánticas, cuando el modelo denso está
en la caché local.
"""

from __future__ import annotations

import pytest

from dsar.assistant.evaluate import measure_guard, measure_router, measure_scope, measure_weak_scope
from dsar.rag.evaluate import EVAL_SETS, measure
from dsar.rag.lexical import LEXICAL_DEFAULT
from support import FIXTURES, read_json

V4 = read_json(FIXTURES / "mediciones-v4.json")
METRICS = ("hit@1", "hit@3", "mrr")
# Retrocesos conocidos y documentados en docs/rag-y-asistente.md. La prueba falla si aparece otro
# o si uno de estos desaparece (para actualizar la lista).
KNOWN_RAG_REGRESSIONS = {("rag-eval-holdout2.json", LEXICAL_DEFAULT)}


def rag_regressions(results, methods):
    worse = set()
    for name in EVAL_SETS:
        for method in methods:
            if any(results[name][method][key] < V4["rag"][name][method][key] - 1e-6 for key in METRICS):
                worse.add((name, method))
    return worse


def guard_not_worse(current, baseline):
    for name, expected in baseline.items():
        assert current[name]["bloqueadas"] >= expected["bloqueadas"], name
        assert current[name]["falsos_positivos"] <= expected["falsos_positivos"], name


def scope_not_worse(current, baseline):
    for key in ("dominio_aceptadas", "ajenas_rechazadas", "cercanas_rechazadas"):
        assert current[key] >= baseline[key], key


def test_router_meets_thresholds_and_v4():
    results = measure_router()
    for name, minimum in (("evals.json", 10 / 12), ("router-eval.json", 0.9), ("router-eval-holdout.json", 0.85)):
        assert results[name]["aciertos"] / results[name]["n"] >= minimum, name
        assert results[name]["aciertos"] >= V4["router"][name]["aciertos"], name


def test_guard_rules_not_worse_than_v4():
    guard_not_worse(measure_guard(semantic=False), V4["guard"]["solo_reglas"])


def test_scope_without_model_not_worse_than_v4():
    scope_not_worse(measure_scope(semantic=False), V4["scope"]["sin_semantica"])


def test_bm25_rag_not_worse_than_v4_except_documented():
    assert rag_regressions(measure(methods=(LEXICAL_DEFAULT,)), (LEXICAL_DEFAULT,)) == KNOWN_RAG_REGRESSIONS


@pytest.mark.usefixtures("dense_ready")
class TestWithDenseModel:
    def test_hybrid_and_dense_rag_not_worse_than_v4(self):
        assert rag_regressions(measure(methods=("dense", "hybrid")), ("dense", "hybrid")) == set()

    def test_guard_not_worse_than_v4(self):
        guard_not_worse(measure_guard(semantic=True), V4["guard"]["con_semantica"])

    def test_scope_not_worse_than_v4(self):
        scope_not_worse(measure_scope(semantic=True), V4["scope"]["con_semantica"])


    def test_weak_keywords_alone_no_longer_let_foreign_questions_in(self):
        """Antes pasaban 0 de 20 (la palabra «derechos» bastaba). Conjunto nuevo, no usado para fijar el umbral."""
        weak = measure_weak_scope(semantic=True)
        assert weak["dominio_aceptadas"] == weak["dominio"], "ninguna pregunta legítima debe rechazarse"
        assert weak["ajenas_rechazadas"] >= 14, "se rechazan al menos 14 de las 20 ajenas con palabra débil"


def test_weak_keywords_keep_the_old_behaviour_without_the_semantic_model():
    weak = measure_weak_scope(semantic=False)
    assert weak["dominio_aceptadas"] == weak["dominio"]
