"""Controles ISO/IEC 27701:2025 que cubre un expediente (knowledge/references/iso-control-map.md).

Es una descripción del expediente para la persona revisora: no decide nada ni cambia el caso.
"""

from __future__ import annotations

import re
from typing import Any

from dsar.rag.lexical import normalize
from dsar.services import cases
from dsar.services.context import ServiceContext

MUTATING = frozenset({"rectification", "erasure", "objection"})


def _control(control: str, title: str, reason: str) -> dict[str, str]:
    return {"control": control, "title": title, "reason": reason}


def applied_controls(package: dict[str, Any]) -> list[dict[str, str]]:
    rights = set(package.get("request_types") or [package["request_type"]])
    records = package["discovered_records"]
    result = [_control("A.1.3.7", "Acceso, corrección o supresión",
                       "Flujo con estados; toda modificación queda como propuesta para aprobación humana.")]
    if rights & {"access", "portability"}:
        result.append(_control("A.1.3.9", "Copia de la PII tratada",
                               "Búsqueda por titular y retiro de datos de terceros antes de entregar la copia."))
    result.append(_control("A.1.3.10", "Gestión de solicitudes",
                           f"Plazo por derecho desde el perfil {package['policy']['policy_id']}; expediente validado."))
    if "information" in rights:
        result.append(_control("A.1.3.3 / A.1.3.4", "Información al titular",
                               "Derecho de información y lenguaje claro en el borrador."))
    if "objection" in rights:
        result.append(_control("A.1.3.6", "Oposición al tratamiento", "Oposición tramitada con aprobación humana."))
    if rights & MUTATING:
        result.append(_control("A.1.3.8", "Informar a terceros",
                               "Al aprobar, handoff al Agente de Terceros para notificar a los destinatarios."))
    if (package.get("coverage") or {}).get("missing_systems"):
        result.append(_control("A.1.2.9", "Registros del tratamiento",
                               "Sistemas declarados sin registros del titular: handoff al Agente de Inventario."))
    if any(record["restrictions"] for record in records):
        result.append(_control("A.1.4.8 / A.1.4.9", "Conservación y eliminación",
                               "Restricciones de conservación: aprobación humana antes de proponer supresión."))
    result += [
        _control("A.3.9", "Derechos de acceso", "El modelo solo recibe hechos minimizados; el MCP no decide."),
        _control("A.3.14", "Protección de registros", "Hashes SHA-256 de las entradas y validación del expediente."),
        _control("A.3.25", "Registro de eventos", f"Rastro de auditoría con {len(package['audit_trail'])} eventos."),
        _control("A.3.31", "Información de prueba", "Solo datos sintéticos (example.test)."),
    ]
    return result


def for_case(ctx: ServiceContext, case_id: str) -> list[dict[str, str]]:
    return applied_controls(cases.get(ctx, case_id))


# Títulos de los controles que el chat puede nombrar (iso-control-map.md); un código fuera de esta lista no se muestra.
KNOWN = {
    "A.1.2.9": "Registros del tratamiento",
    "A.1.3.2": "Obligaciones con los titulares",
    "A.1.3.3": "Información al titular",
    "A.1.3.4": "Información al titular",
    "A.1.3.5": "Retiro del consentimiento",
    "A.1.3.6": "Oposición al tratamiento",
    "A.1.3.7": "Acceso, corrección o supresión",
    "A.1.3.8": "Informar a terceros",
    "A.1.3.9": "Copia de la PII tratada",
    "A.1.3.10": "Gestión de solicitudes",
    "A.1.3.11": "Decisiones automatizadas",
    "A.1.4.8": "Conservación",
    "A.1.4.9": "Eliminación",
    "A.1.5.4": "Registros de transferencias",
    "A.1.5.5": "Registros de comunicaciones a terceros",
    "A.3.9": "Derechos de acceso",
    "A.3.14": "Protección de registros",
    "A.3.25": "Registro de eventos",
    "A.3.31": "Información de prueba",
}
CODE = re.compile(r"\bA\.\d+\.\d+(?:\.\d+)?\b")
# Tema de una consulta normativa → control que la responde (sobre la pregunta normalizada, sin tildes).
TOPICS: tuple[tuple[re.Pattern[str], str], ...] = tuple((re.compile(pattern), code) for pattern, code in (
    (r"\bterceros?\b|\bdestinatarios?\b", "A.1.3.8"),
    (r"\bplazos?\b|\bdias\b|\bvence|\bprorrog|\bsolicitud\w*\b|\bdsar\b", "A.1.3.10"),
    (r"\bcopia\b|\bacceso\b|\bportabilidad\b|\bformato\b", "A.1.3.9"),
    (r"\bsupresion\b|\bborrar\b|\belimin|\brectific|\bcorreg|\bcancelacion\b", "A.1.3.7"),
    (r"\boposicion\b|\boponer", "A.1.3.6"),
    (r"\bconsentimiento\b", "A.1.3.5"),
    (r"\bdecisio\w* automatizad", "A.1.3.11"),
    (r"\bconserva|\bretencion\b", "A.1.4.8"),
    (r"\binformacion\b|\binformar al titular\b", "A.1.3.3"),
))
PERSONAL_DATA_BASIS = "pedido de datos personales del titular"
HUMAN_DECISION = _control("Cláusula 5.3", "Roles y autoridades",
                          "Solo una persona aprueba o rechaza; el asistente no decide.")
# Cláusulas del sistema de gestión que una respuesta concreta sí evidencia (docs/iso-27701-trazabilidad.md).
COMMUNICATION = _control("Cláusula 7.4", "Comunicación",
                         "La respuesta al titular sigue una plantilla; el agente no envía comunicaciones.")
OPERATION = _control("Cláusula 8.1", "Planificación y control operacional",
                     "El flujo de estados del expediente lo controla el motor determinista.")
MONITORING = _control("Cláusula 9.1", "Seguimiento y medición",
                      "Cada expediente registra sus vencimientos por derecho para su seguimiento.")
AUDIT = _control("Cláusula 9.2", "Auditoría interna",
                 "El rastro de auditoría del expediente registra cada paso y decisión.")


def _known(code: str, reason: str) -> dict[str, str]:
    return _control(code, KNOWN[code], reason)


def answer_controls(result: dict[str, Any], package: dict[str, Any] | None) -> list[dict[str, str]]:
    """Controles que respaldan una respuesta del chat, según su tarea. Tabla fija: el modelo no elige controles."""
    if result["scope"] != "dsar":
        return []
    if result["scope_basis"] == PERSONAL_DATA_BASIS:
        return [_known("A.3.9", "Los valores de los registros no salen por el chat ni llegan al modelo.")]
    rights = set(package.get("request_types") or [package["request_type"]]) if package else set()
    task = result.get("task")
    if task == "T1":
        return [_known("A.1.3.7", "Tramitación con estados; las modificaciones quedan como propuesta."),
                _known("A.1.3.10", "Solicitud registrada en un expediente con plazo del perfil."),
                OPERATION, HUMAN_DECISION]
    if task == "T2":
        question = result["question"]
        text = normalize(question)
        named = [code for code in CODE.findall(question) if code in KNOWN]
        topics = [code for pattern, code in TOPICS if pattern.search(text)]
        codes = [code for code in dict.fromkeys(named + topics) if code != "A.1.3.2"]
        return [_known("A.1.3.2", "La consulta trata de las obligaciones con los titulares; "
                                  "el agente las aplica según el perfil legal del expediente.")] + \
               [_known(code, "Control nombrado en la pregunta." if code in named else "Control del tema consultado.")
                for code in codes]
    if task == "T3":
        found = [_known("A.1.3.4", "Borrador con plantilla y lenguaje claro; el asistente no lo envía.")]
        if rights & {"access", "portability"}:
            found.append(_known("A.1.3.9", "La copia incluye solo registros del titular, sin datos de terceros."))
        return found + [COMMUNICATION, HUMAN_DECISION]
    if task == "T4":
        basis = f"del perfil {package['policy']['policy_id']}" if package else "del perfil legal"
        return [_known("A.1.3.10", f"Plazos calculados por el motor a partir {basis}."), MONITORING]
    if task == "T5":
        if not package:
            return [_known("A.1.3.7", "El estado del expediente lo fija el motor, no el modelo."), OPERATION]
        # Los del expediente que tratan los derechos del titular; los de seguridad (A.3) ya están en su panel.
        return [item for item in applied_controls(package) if item["control"].startswith("A.1")] + \
               [OPERATION, AUDIT, HUMAN_DECISION]
    return []
