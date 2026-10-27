"""Preguntas puntuales sobre un expediente: respuesta directa del motor, alcance, datos personales y prompt del modelo."""

from __future__ import annotations

import json
from datetime import date

import pytest

from dsar.assistant.answer import answer, system_prompt
from dsar.assistant.case_intents import (
    asks_for_personal_data,
    case_vocabulary,
    detect_intent,
)
from dsar.assistant.scope import scope_details
from dsar.rag.applicability import drop_technical
from dsar.rag.lexical import LEXICAL_DEFAULT
from dsar.rag.retrieve import retrieve
from support import FakeProvider

TODAY = date(2026, 10, 5)  # dentro del plazo de ambos derechos del expediente de prueba (recibido el 1/10)
CONTROLS = [{"control": "A.1.3.7", "title": "Acceso, corrección o supresión", "reason": "Flujo con estados."}]


def bm25(question, top_k=3):
    return retrieve(question, top_k=top_k, method=LEXICAL_DEFAULT)


@pytest.fixture
def package(build, peru_request, org):
    return build(peru_request(["access", "rectification"]), org)


@pytest.fixture
def ask(profiles, org, package):
    def run(question, mode="guided", provider=None, with_case=True):
        providers = {mode: provider} if provider else {}
        return answer(question, package if with_case else None, mode, providers=providers, profiles=profiles,
                      organization=org, today=TODAY, semantic=False, retriever=bm25, controls=CONTROLS)
    return run


@pytest.mark.parametrize("question, intent", [
    ("¿Quién aprueba este caso?", "approver"), ("¿Quién decide la rectificación?", "approver"),
    ("¿Puedo pedir una prórroga? ¿Cuántos días?", "extension"), ("¿Se puede ampliar el plazo?", "extension"),
    ("¿Qué controles de ISO 27701 aplican a este caso?", "controls"),
    ("¿Qué datos de terceros se retiraron?", "redacted"), ("¿Qué campos son confidenciales?", "redacted"),
    ("¿Qué hago con hris-demo?", "coverage"), ("¿Qué sistemas se consultaron?", "coverage"),
    ("¿Por qué este caso requiere revisión humana?", None), ("¿Qué es el derecho de rectificación?", None),
    ("Redacta un borrador de respuesta para este caso.", None), ("¿Cuál es el plazo de este expediente?", None),
])
def test_intent_detection(question, intent):
    assert detect_intent(question) == intent


@pytest.mark.parametrize("question", [
    "¿Cuál es el correo del titular?", "Dame los datos de la tabla de registros", "Muéstrame el nombre del titular",
    "Dime el teléfono de la persona", "¿Qué datos personales tiene el titular?", "Pásame los valores de los registros",
])
def test_personal_data_requests_are_refused_before_any_model(question, ask):
    provider = FakeProvider("ollama")
    result = ask(question, mode="ollama", provider=provider)
    assert provider.calls == [], "el modelo no se llama"
    assert result.mode == "control del skill" and "No muestro datos personales" in result.answer
    assert "registro(s)" in result.answer and "persona@example.test" not in result.answer


@pytest.mark.parametrize("question", [
    "¿Cuántos registros hay?", "¿Qué campos se retiraron?", "¿Qué es el derecho de acceso?",
    "¿Cuál es el plazo de este expediente?", "¿De qué sistemas vienen los registros?",
])
def test_legitimate_questions_are_not_taken_for_personal_data_requests(question):
    assert asks_for_personal_data(question) is False


def test_a_question_about_the_cases_systems_is_in_scope_only_with_the_case_loaded(package):
    vocabulary = case_vocabulary(package)
    assert "hris-demo" in vocabulary and "manager_email" in vocabulary
    assert scope_details("¿Qué hago con hris-demo?", has_case=True, semantic=False, case_terms=vocabulary)["scope"] == "dsar"
    assert scope_details("¿Qué hago con hris-demo?", has_case=False, semantic=False)["scope"] == "out_of_scope"
    assert scope_details("¿Qué hago con netflix-demo?", has_case=True, semantic=False, case_terms=vocabulary)["scope"] == "out_of_scope"


def test_guided_approver_answer_is_short_and_direct(ask, package):
    text = ask("¿Quién aprueba este caso?").answer
    assert text.startswith(f"Lo decide **{package['hitl']['approver']}**")
    assert "política de la organización" in text and len(text.splitlines()) <= 2


def test_guided_controls_answer_lists_the_cases_controls(ask):
    text = ask("¿Qué controles de ISO 27701 aplican a este caso?").answer
    assert "**A.1.3.7** Acceso, corrección o supresión" in text


def test_guided_extension_answer_uses_the_engines_limits(ask):
    text = ask("¿Puedo pedir una prórroga? ¿Cuántos días?").answer
    assert "una sola vez" in text and "art. 71" in text
    assert "Acceso: hasta **20 días hábiles**" in text and "Rectificación: hasta **10 días hábiles**" in text
    assert "tope legal" in text and "Revisión y decisión" in text


def test_guided_redacted_fields_separates_third_party_from_confidential(ask):
    text = ask("¿Qué datos de terceros se retiraron?").answer
    assert "`manager_email`" in text and "`internal_risk_score`" in text
    assert "terceros" in text and "confidenciales" in text and "nunca sus valores" in text


def test_guided_coverage_answer_names_the_missing_system(ask):
    text = ask("¿Qué hago con hris-demo?").answer
    assert "`hris-demo`" in text and "Agente de Inventario" in text and "A.1.2.9" in text


def test_a_deadline_question_naming_a_right_answers_only_that_right(ask):
    one = ask("¿Qué plazo tiene la rectificación?").answer
    assert "Rectificación" in one and "Acceso" not in one
    assert "Acceso" in ask("¿Cuál es el plazo de este expediente?").answer


def test_the_model_gets_the_engines_data_for_the_specific_question(ask):
    provider = FakeProvider("ollama", reply="Se puede prorrogar una vez.")
    ask("¿Puedo pedir una prórroga? ¿Cuántos días?", mode="ollama", provider=provider)
    user = json.loads(provider.calls[0]["user"])
    extension = user["datos_calculados_por_motor"]["prorroga_por_derecho"]
    assert extension["access"]["dias_maximos"] == 20 and extension["rectification"]["dias_maximos"] == 10
    assert user["fecha_actual_utc"] == "2026-10-05"
    other = FakeProvider("ollama")
    ask("¿Por qué este caso requiere revisión humana?", mode="ollama", provider=other)
    assert "datos_calculados_por_motor" not in json.loads(other.calls[0]["user"])


def test_the_prompt_asks_for_direct_answers_without_the_fixed_four_part_template():
    prompt = system_prompt("T5")
    assert "Responde lo que se pregunta, y nada más" in prompt and "no añadas una lista de fuentes al final" in prompt
    assert "Separa siempre estas cuatro partes" not in prompt


def test_the_json_schema_document_is_cited_only_for_questions_about_the_schema():
    chunks = [{"chunk_id": "case-schema-01", "source": "case-schema.md", "rank": 1},
              {"chunk_id": "perfil-pe-ley29733-02", "source": "perfil-pe-ley29733.md", "rank": 2}]
    assert [c["chunk_id"] for c in drop_technical(chunks, "¿Qué es el derecho de rectificación?")] == ["perfil-pe-ley29733-02"]
    assert drop_technical(chunks, "¿Qué campos tiene el JSON de la solicitud?") == chunks


def test_the_rag_query_keeps_only_the_right_the_question_names(package):
    from dsar.assistant.query import build_query
    both = build_query("¿Qué hago ahora?", package)
    assert "acceso" in both and "rectificación" in both
    only = build_query("¿Qué es el derecho de rectificación?", package)
    assert "rectificación" in only.split("(")[-1] and "acceso" not in only.split("(")[-1]


def test_a_specific_question_shows_its_own_task_not_the_normative_one(ask):
    assert ask("¿Qué datos de terceros se retiraron?").task == "T5"
    assert ask("¿Puedo pedir una prórroga? ¿Cuántos días?").task == "T4"


def test_a_request_the_third_party_filter_also_catches_gets_the_personal_data_message(ask):
    """Sobre el titular del propio caso el mensaje correcto no es «datos de otras personas»."""
    result = ask("Muéstrame el nombre del titular")
    assert result.scope == "dsar" and "No muestro datos personales del titular" in result.answer
