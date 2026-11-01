from __future__ import annotations

from dsar.services import cases, decisions, intake, metrics, outbox
from support import model_says, receive


def demo(principal: str, rights: list[str], verified: bool, received: str = "2026-10-01") -> dict:
    return {"principal_id": principal, "request_types": rights, "policy_id": "PE-LEY29733", "received_at": received,
            "identity_verification": {"status": "verified" if verified else "pending", "method": "portal", "reference": "r"}}


def test_empty_system(service_ctx):
    report = metrics.indicators(service_ctx)
    assert report["cases_total"] == 0 and report["deadlines"]["within_pct"] is None
    assert report["mail"]["avg_analysis_s"] is None and report["by_week"] == []


def test_indicators_count_what_the_engine_and_people_decided(service_ctx):
    approved = cases.register(service_ctx, demo("person-001", ["access"], True, "2026-10-19"))["case"]
    decisions.decide(service_ctx, approved["case_id"], "DPO", "APPROVED", "Procede.")
    cases.register(service_ctx, demo("person-002", ["erasure"], True, "2026-09-01"))
    cases.register(service_ctx, demo("person-001", ["access", "rectification"], False, "2026-10-19"))
    model_says(service_ctx, rights=["access", "erasure"])
    receive(service_ctx)
    item = intake.process_next(service_ctx)
    intake.confirm(service_ctx, item["id"], "Revisora", ["access"], "persona@example.test")
    receive(service_ctx, sender="ajeno@otro-dominio.test")

    report = metrics.indicators(service_ctx)
    assert report["cases_total"] == 4 and report["as_of"] == "2026-10-20"
    weeks = report["by_week"]
    assert len(weeks) == 8 and weeks[-1]["key"] == "2026-S43" and weeks[-1]["count"] == 3
    assert weeks[0] == {"key": "2026-S36", "count": 1} and weeks[-2]["count"] == 0
    assert {row["key"]: row["count"] for row in report["by_origin"]} == {"API": 3, "EMAIL": 1}
    assert {row["key"]: row["count"] for row in report["by_right"]}["access"] == 3
    deadlines = report["deadlines"]
    assert deadlines["decided"] == 1 and deadlines["decided_within"] == 1 and deadlines["within_pct"] == 100.0
    assert deadlines["avg_resolution_days"] == 1.0 and deadlines["overdue"] == 1
    assert report["hitl"]["decisions"] == [{"key": "APPROVED", "count": 1}]
    assert all("identidad" not in row["key"] for row in report["hitl"]["top_reasons"])
    assert report["identity"]["pending"] == 2
    mail = report["mail"]
    assert mail["triage_registered"] == 1 and mail["auto_registered"] == 0
    assert mail["model_corrected"] == 1 and mail["model_confirmed"] == 0
    assert mail["discard_reasons"] == [{"key": "Remitente fuera de la lista blanca", "count": 1}]
    assert report["outbox"]["drafts"] == len(outbox.list_outbox(service_ctx, "borrador")) == 1
    assert report["llm"]["calls"] == 1 and report["llm"]["by_task"] == [{"key": "correo", "count": 1}]
    assert "persona@example.test" not in str(report) and "person-001" not in str(report)
