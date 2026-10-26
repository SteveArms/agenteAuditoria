"""Consulta al RAG con el contexto del expediente: solo hechos no personales, sin LLM."""

from __future__ import annotations

from typing import Any

RIGHT_TERMS = {
    "access": "acceso", "rectification": "rectificación", "erasure": "supresión cancelación",
    "portability": "portabilidad", "objection": "oposición", "information": "información",
}


def case_terms(package: dict[str, Any] | None) -> list[str]:
    """Derechos y perfil del caso. Nunca registros, `request_text` ni datos del titular."""
    if not package:
        return []
    rights = package.get("request_types") or [package["request_type"]]
    terms = [RIGHT_TERMS.get(right, right) for right in rights]
    policy = (package.get("policy") or {}).get("policy_id")
    return [*terms, policy] if policy else terms


def build_query(question: str, package: dict[str, Any] | None) -> str:
    terms = case_terms(package)
    return f"{question} ({'; '.join(terms)})" if terms else question
