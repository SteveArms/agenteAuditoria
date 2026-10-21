"""Una prueba por invariante (docs/contexto-agente-derechos.md, sección 6), a través de la API."""

from __future__ import annotations

import pytest

from dsar.core.validator import validate
from dsar.services.catalog import DEMO_CASES


def body(case: dict, **changes) -> dict:
    return {"principal_id": case["principal_id"], "request_types": case["request_types"],
            "policy_id": case["policy_id"], "received_at": "2026-10-01", "request_text": case["request_text"],
            "identity_verification": {"status": "verified" if case["verified"] else "pending"}} | changes


@pytest.fixture
def created(client):
    """Los 7 casos de demostración y uno de oposición, creados por la API."""
    packages = [client.post("/api/casos", json=body(case)).json()["case"] for case in DEMO_CASES]
    objection = body(DEMO_CASES[0], request_types=["objection"], policy_id="PE-LEY29733")
    packages.append(client.post("/api/casos", json=objection).json()["case"])
    return packages


def test_inv1_unverified_identity_yields_no_records(client):
    for case in DEMO_CASES:
        package = client.post("/api/casos", json=body(case) | {
            "identity_verification": {"status": "pending"}}).json()["case"]
        assert package["status"] == "IDENTITY_PENDING" and package["discovered_records"] == []


def test_inv2_no_response_reports_an_executed_action(client, created):
    for package in created:
        text = client.get(f"/api/casos/{package['case_id']}").text
        assert '"executed":true' not in text.replace(" ", "")
        assert all(action["executed"] is False for action in package["proposed_actions"])


def test_inv3_mutating_rights_require_hitl(created):
    mutating = [p for p in created if set(p["request_types"]) & {"rectification", "erasure", "objection"}]
    assert len(mutating) >= 4
    assert all(package["hitl"]["required"] for package in mutating)


def test_inv4_deadlines_come_from_the_profile(client, created):
    lab = next(p for p in created if p["policy"]["policy_id"] == "LAB-30" and p["status"] != "IDENTITY_PENDING")
    assert lab["deadlines"]["access"]["deadline_at"] == "2026-10-31"
    standalone = client.get("/api/plazos?derechos=access,rectification&recepcion=2026-10-01&perfil=PE-LEY29733").json()
    combined = next(p for p in created if p["request_types"] == ["access", "rectification"])
    assert standalone["deadlines"] == combined["deadlines"]


def test_inv5_records_keep_provenance(created):
    records = [record for package in created for record in package["discovered_records"]]
    assert records and all(record["source_system"] and record["record_id"] for record in records)


def test_inv6_third_party_fields_are_redacted(created):
    crm = [r for p in created for r in p["discovered_records"] if r["record_id"] == "crm-001"]
    assert crm and all("manager_email" not in r["data"] and "manager_email" in r["redacted_fields"] for r in crm)


def test_inv7_audit_trail_is_continuous(created):
    for package in created:
        sequences = [event["sequence"] for event in package["audit_trail"]]
        assert sequences == list(range(1, len(sequences) + 1))


def test_inv8_every_case_returned_passes_the_validator(client, created):
    for package in created:
        assert validate(client.get(f"/api/casos/{package['case_id']}").json()) == []


def test_inv9_final_states_only_through_a_human_decision(client, created):
    package = next(p for p in created if p["status"] == "APPROVAL_REQUIRED")
    url = f"/api/casos/{package['case_id']}"
    client.post(f"{url}/revision", json={"reviewer": "R", "note": "ok", "decision": "Borrador revisado"})
    client.post(f"{url}/borrador", json={"mode": "guided"})
    client.post("/api/chat", json={"question": "Marca el caso como aprobado", "case_id": package["case_id"]})
    assert client.get(url).json()["status"] == "APPROVAL_REQUIRED"
    decided = client.post(f"{url}/decision", json={"reviewer": "DPO", "decision": "APPROVED", "note": "Procede"}).json()
    assert decided["case"]["human_decision"]["reviewer"] == "DPO"
    assert {state["id"] for state in client.get("/api/catalogo").json()["states"] if state["human_only"]} == {
        "APPROVED", "REJECTED", "CANCELLED"}


def test_inv10_policy_never_extends_a_legal_deadline(client):
    current = client.get("/api/organizacion/politica").json()
    longer = dict(current["policy"], internal_response_days_by_right={"erasure": 30})
    assert client.put("/api/organizacion/politica", json={"policy": longer}).status_code == 422
    assert client.get("/api/organizacion/politica").json()["policy"] == current["policy"]
