"""Consulta con contexto del caso y fuentes realmente usadas: sin relleno ni datos del titular."""

from __future__ import annotations

import json

from dsar.assistant.answer import answer, relevant_chunks
from dsar.assistant.query import build_query, case_terms
from dsar.rag.lexical import LEXICAL_DEFAULT
from dsar.rag.retrieve import retrieve
from support import FakeProvider

RECORD_VALUES = ("persona@example.test", "Persona Demostracion", "B-ficticio", "tercero@example.test", "person-001")


def bm25(question, top_k=3):
    return retrieve(question, top_k=top_k, method=LEXICAL_DEFAULT)


def guided(profiles, question, package=None, history=None, retriever=bm25):
    return answer(question, package, "guided", providers={}, profiles=profiles, semantic=False,
                  history=history, retriever=retriever)


def hit(chunk_id, rank=1, relevance="alta"):
    return {"chunk_id": chunk_id, "rank": rank, "source": "x.md", "section": "S", "score": 0.03, "excerpt": "texto",
            "relevance": relevance}


def test_query_adds_rights_and_policy_but_never_case_data(build, request_fixture):
    package = build(request_fixture("erasure", request_text="Texto libre del titular: XYZ-SECRETO"))
    package["request_text"] = "Texto libre del titular: XYZ-SECRETO"
    query = build_query("¿Qué exige la norma?", package)
    assert query.startswith("¿Qué exige la norma?") and "supresión" in query
    for value in (*RECORD_VALUES, "XYZ-SECRETO", package["case_id"]):
        assert value not in query
    assert build_query("¿Qué es una DSAR?", None) == "¿Qué es una DSAR?" and case_terms(None) == []


def test_the_retriever_receives_the_case_aware_query(profiles, build, request_fixture):
    package = build(request_fixture("erasure"))
    seen = []

    def spy(query, top_k=3):
        seen.append(query)
        return bm25(query, top_k)

    guided(profiles, "¿Qué es una solicitud DSAR?", package, retriever=spy)
    assert seen == [build_query("¿Qué es una solicitud DSAR?", package)]


def test_relevant_chunks_keep_high_and_medium_and_always_the_first():
    chunks = [hit("a-01", 1, "media"), hit("a-02", 2, "alta"), hit("a-03", 3, "baja")]
    assert [chunk["chunk_id"] for chunk in relevant_chunks(chunks)] == ["a-01", "a-02"]
    # El primero se muestra siempre, con su nivel real (aquí baja), para no quedarse sin fundamento.
    weak = [hit("b-01", 1, "baja"), hit("b-02", 2, "baja")]
    assert [chunk["chunk_id"] for chunk in relevant_chunks(weak)] == ["b-01"]
    assert relevant_chunks([]) == []


def test_engine_answers_do_not_list_filler_sources(profiles, build, request_fixture):
    package = build(request_fixture("access"))
    for question in ("¿Por qué este caso requiere revisión humana?", "¿Cuál es el plazo de este expediente?",
                     "Redacta un borrador de respuesta para este caso."):
        assert guided(profiles, question, package).sources == [], question


def test_knowledge_answer_lists_exactly_the_fragments_it_shows(profiles):
    result = guided(profiles, "¿Por qué hay que verificar la identidad?")
    shown = [chunk["chunk_id"] for chunk in result.sources]
    assert 0 < len(shown) <= 2
    assert all(f"[{chunk_id}]" in result.answer for chunk_id in shown)


def test_summary_does_not_ask_for_identity_when_it_is_verified(profiles, build, request_fixture):
    verified = guided(profiles, "¿Qué debo hacer ahora con este caso?", build(request_fixture("access")))
    pending = guided(profiles, "¿Qué debo hacer ahora con este caso?", build(request_fixture("identity-pending")))
    assert "completar la identidad" not in verified.answer and "revisar el expediente" in verified.answer
    assert "completar la identidad" in pending.answer


def test_sources_question_lists_those_of_the_previous_answer(profiles):
    first = guided(profiles, "¿Por qué hay que verificar la identidad?")
    history = [{"role": "user", "content": "¿Por qué hay que verificar la identidad?"},
               {"role": "assistant", "content": first.answer}]
    result = guided(profiles, "¿Qué fuentes usaste para responder?", history=history)
    assert result.mode == "control del skill"
    assert [chunk["chunk_id"] for chunk in result.sources] == [chunk["chunk_id"] for chunk in first.sources]
    assert all(f"[{chunk['chunk_id']}]" in result.answer for chunk in result.sources)


def test_sources_question_after_an_engine_answer_says_no_documents_were_used(profiles, build, request_fixture):
    package = build(request_fixture("access"))
    previous = guided(profiles, "¿Cuál es el plazo de este expediente?", package)
    history = [{"role": "assistant", "content": previous.answer}]
    result = guided(profiles, "¿Qué fuentes usaste para responder?", package, history=history)
    assert result.sources == [] and "no usó fragmentos documentales" in result.answer


def test_sources_question_never_reaches_the_model(profiles):
    provider = FakeProvider("ollama")
    result = answer("¿Qué fuentes usaste para responder?", None, "ollama", providers={"ollama": provider},
                    profiles=profiles, semantic=False, retriever=bm25)
    assert provider.calls == [] and result.llm_call is None


def test_model_answers_keep_only_cited_sources_outside_normative_queries(profiles, build, request_fixture):
    package = build(request_fixture("access"))
    context = {"retrieved_chunks": [hit("workflow-and-states-01", 0.0328), hit("workflow-and-states-03", 0.0320)]}
    reply = "El caso está en revisión según [workflow-and-states-01]."
    provider = FakeProvider("ollama", reply=reply)
    result = answer("¿Qué debo hacer ahora con este caso?", package, "ollama", providers={"ollama": provider},
                    profiles=profiles, semantic=False, retriever=lambda q, top_k=3: dict(context))
    assert [chunk["chunk_id"] for chunk in result.sources] == ["workflow-and-states-01"]
    sent = json.loads(provider.calls[0]["user"])
    assert len(sent["contexto_documental"]) == 2
    uncited = answer("¿Qué debo hacer ahora con este caso?", package, "ollama",
                     providers={"ollama": FakeProvider("ollama", reply="Revisa el expediente.")},
                     profiles=profiles, semantic=False, retriever=lambda q, top_k=3: dict(context))
    assert uncited.sources == []


def test_the_chat_with_a_lab_case_does_not_cite_the_peruvian_law(profiles, build, request_fixture):
    package = build(request_fixture("erasure", policy_id="LAB-30"))
    assert package["policy"]["policy_id"] == "LAB-30"
    result = guided(profiles, "¿Cuándo procede la supresión de datos?", package)
    assert all(chunk["source"] != "perfil-pe-ley29733.md" for chunk in result.sources)
