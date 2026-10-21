"""Modo guiado: respuestas sin LLM construidas con el expediente, el motor y el RAG."""

from __future__ import annotations

from typing import Any

from dsar.assistant.facts import case_facts
from dsar.core.render import render_response
from dsar.rag.lexical import normalize

# Preguntas rápidas de la interfaz (también forman parte del conjunto «del dominio» de las mediciones).
QUICK_QUESTIONS = (
    "¿Qué es una solicitud DSAR?",
    "¿Qué derechos puede atender este agente?",
    "¿Por qué hay que verificar la identidad?",
    "¿Por qué este caso requiere revisión humana?",
    "¿Cuál es el plazo de este expediente?",
    "¿Qué fuentes usaste para responder?",
    "¿Qué debo hacer ahora con este caso?",
    "Redacta un borrador de respuesta para este caso.",
)
RIGHT_LABELS = {
    "access": "Acceso", "rectification": "Rectificación", "erasure": "Supresión / cancelación",
    "portability": "Portabilidad", "objection": "Oposición", "information": "Información (solo PE)",
}


def deadline_lines(deadlines: dict[str, Any]) -> list[str]:
    lines = []
    for right, item in deadlines.items():
        unit = "días hábiles" if item["day_type"] == "business" else "días naturales"
        basis = f" ({item['legal_basis']})" if item.get("legal_basis") else ""
        label, legal = RIGHT_LABELS.get(right, right), item.get("legal_deadline_at")
        if legal and legal != item["deadline_at"]:
            lines.append(f"- {label}: plazo interno {item['days']} {unit}, vence {item['deadline_at']}; "
                         f"plazo legal {item['legal_days']} {unit}, vence {legal}{basis}")
        else:
            lines.append(f"- {label}: {item['days']} {unit}, vence {item['deadline_at']}{basis}")
    return lines


def _computed(computed: dict[str, Any]) -> str:
    if computed.get("error"):
        return f"El motor no pudo calcular los plazos con el perfil {computed['policy_id']}: {computed['error']}"
    return "\n".join(
        [f"Plazos calculados por el motor para una solicitud recibida el **{computed['received_at']}** con el "
         f"perfil **{computed['policy_id']}** (se cuenta desde el día siguiente):"]
        + deadline_lines(computed["deadlines"])
        + [f"Plazo más cercano: **{computed['deadline_at']}**. {computed['disclaimer']}"])


def _case_deadlines(package: dict[str, Any]) -> str:
    policy = package["policy"]
    lines = [f"La fecha límite más cercana del expediente es **{package['deadline_at']}**, calculada desde "
             f"{package['received_at']} con la política **{policy['policy_id']}** "
             f"({policy.get('label', policy['policy_id'])})."]
    lines += deadline_lines(package.get("deadlines", {}))
    lines.append("ISO/IEC 27701 no fija un plazo universal: exige definir uno (B.1.3.10). " + policy.get("disclaimer", ""))
    return "\n".join(lines)


def _case_summary(package: dict[str, Any]) -> str:
    facts = case_facts(package)
    reasons = package["hitl"]["reasons"] or ["El borrador queda pendiente de revisión ordinaria."]
    return (f"El caso está en **{facts['status']}** y tiene **{facts['record_count']} registros** preparados.\n\n"
            + "\n".join("- " + reason for reason in reasons)
            + "\n\nEl siguiente paso es completar la identidad por el canal autorizado si está pendiente, "
              "o revisar el expediente y el borrador. No se han enviado comunicaciones ni ejecutado cambios.")


def guided_answer(question: str, package: dict[str, Any] | None, context: dict[str, Any],
                  computed: dict[str, Any] | None = None) -> str:
    text = normalize(question)
    if "borrador" in text or "redacta" in text:
        return render_response(package) if package else "Carga un caso antes de redactar su respuesta."
    if computed:
        return _computed(computed)
    if any(word in text for word in ("plazo", "fecha", "dias")) and package:
        return _case_deadlines(package)
    if any(word in text for word in ("este caso", "expediente", "ahora")) and package:
        return _case_summary(package)
    chunks = context["retrieved_chunks"]
    if "fuente" in text:
        return "La recuperación vectorial consultó estos fragmentos:\n\n" + "\n".join(
            f"- [{item['chunk_id']}] {item['source']} · {item['section']}" for item in chunks)
    if not chunks:
        return "No encontré un fundamento suficiente en las referencias locales. Reformula la pregunta o consulta al responsable."
    return "Contexto recuperado para tu consulta:\n\n" + "\n\n".join(
        f"[{item['chunk_id']}] **{item['section']}**\n\n{item['excerpt']}" for item in chunks[:2])
