"""Controles ISO que acompañan cada respuesta del chat: tabla fija por tarea, nunca elegidos por el modelo."""

from __future__ import annotations

from dsar.services.chat import ask
from dsar.services.controls import KNOWN, answer_controls


def result(question: str = "pregunta", task: str | None = "T2", scope: str = "dsar",
           basis: str = "pregunta sobre derechos", answer: str = "") -> dict:
    return {"question": question, "task": task, "scope": scope, "scope_basis": basis, "answer": answer}


def codes(items: list[dict[str, str]]) -> list[str]:
    return [item["control"] for item in items]


def package(rights: list[str]) -> dict:
    return {"request_types": rights, "request_type": rights[0], "policy": {"policy_id": "PE-LEY29733"},
            "discovered_records": [], "audit_trail": [], "coverage": {}}


def test_out_of_scope_and_blocked_answers_have_no_controls():
    assert answer_controls(result(scope="out_of_scope", task=None), None) == []
    assert answer_controls(result(scope="blocked", task=None), None) == []


def test_personal_data_refusal_cites_access_rights():
    assert codes(answer_controls(result(basis="pedido de datos personales del titular"), None)) == ["A.3.9"]


def test_each_task_has_its_fixed_controls():
    assert codes(answer_controls(result(task="T1"), None)) == ["A.1.3.7", "A.1.3.10", "Cláusula 8.1", "Cláusula 5.3"]
    assert codes(answer_controls(result(task="T3"), package(["erasure"]))) == ["A.1.3.4", "Cláusula 7.4", "Cláusula 5.3"]
    assert codes(answer_controls(result(task="T3"), package(["access"]))) == \
        ["A.1.3.4", "A.1.3.9", "Cláusula 7.4", "Cláusula 5.3"]
    deadline = answer_controls(result(task="T4"), package(["access"]))
    assert codes(deadline) == ["A.1.3.10", "Cláusula 9.1"] and "PE-LEY29733" in deadline[0]["reason"]
    assert codes(answer_controls(result(task="T5"), None)) == ["A.1.3.7", "Cláusula 8.1"]


def test_case_explanation_reuses_the_case_controls_without_security_ones():
    found = codes(answer_controls(result(task="T5"), package(["rectification"])))
    assert found[0] == "A.1.3.7" and "A.1.3.8" in found
    assert found[-3:] == ["Cláusula 8.1", "Cláusula 9.2", "Cláusula 5.3"]
    assert not any(code.startswith("A.3") for code in found)


def test_only_clauses_an_answer_evidences_are_shown():
    # Las de la dirección o de la organización (4.x, 5.1, 6.x, 9.3, 10.x) no dependen de una respuesta.
    shown = {code for task in ("T1", "T2", "T3", "T4", "T5")
             for code in codes(answer_controls(result(task=task), package(["access"])))}
    assert {code for code in shown if code.startswith("Cláusula")} == \
        {"Cláusula 5.3", "Cláusula 7.4", "Cláusula 8.1", "Cláusula 9.1", "Cláusula 9.2"}


def test_norm_questions_name_the_control_of_their_topic():
    assert codes(answer_controls(result("qué dice la ISO sobre avisar a terceros"), None)) == ["A.1.3.2", "A.1.3.8"]
    assert codes(answer_controls(result("cuántos días tengo para responder"), None)) == ["A.1.3.2", "A.1.3.10"]
    assert codes(answer_controls(result("qué exige el A.1.3.11"), None)) == ["A.1.3.2", "A.1.3.11"]
    assert codes(answer_controls(result("qué es una solicitud DSAR"), None)) == ["A.1.3.2", "A.1.3.10"]


def test_obligations_reason_describes_the_query_not_a_procedure():
    reason = answer_controls(result("qué derechos tengo sobre mis datos"), None)[0]["reason"]
    assert reason.startswith("La consulta trata de las obligaciones con los titulares")


def test_codes_outside_the_map_or_in_the_model_answer_are_ignored():
    found = answer_controls(result("qué exige el A.9.9.9", answer="Según A.1.3.6 y A.1.4.4…"), None)
    assert codes(found) == ["A.1.3.2"]
    assert all(item["title"] == KNOWN[item["control"]] for item in found)


def test_chat_response_carries_the_controls(service_ctx):
    out = ask(service_ctx, "cuál es el plazo para responder una solicitud de acceso")
    assert out["task"] == "T4" and codes(out["controls"]) == ["A.1.3.10", "Cláusula 9.1"]
    assert ask(service_ctx, "cuál es la capital de Francia")["controls"] == []


def test_chat_api_returns_controls_with_title_and_reason(client):
    body = client.post("/api/chat", json={"question": "qué dice la ISO sobre avisar a terceros", "mode": "guided"}).json()
    assert codes(body["controls"]) == ["A.1.3.2", "A.1.3.8"]
    assert all(item["title"] and item["reason"] for item in body["controls"])
