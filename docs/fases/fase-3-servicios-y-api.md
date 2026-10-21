# Fase 3 — Servicios, persistencia, API FastAPI y MCP

**Objetivo:** reunir el núcleo, el RAG y el asistente en **casos de uso** (`dsar.services`), persistirlos, y exponerlos por una **API FastAPI** y por **MCP**. Al terminar, todo el sistema funciona sin interfaz gráfica (se prueba con `/docs` de FastAPI o con un cliente HTTP).

**Depende de:** fase 2. **Rama:** `fase-3`.

## Alcance

- `dsar.storage`: interfaz `CaseRepository` + implementación SQLite; handoffs a Evidencia, Terceros e Inventario.
- `dsar.services`: casos de uso.
- `dsar.api`: FastAPI, esquemas Pydantic, errores, routers.
- `dsar.mcp`: servidor MCP con las mismas restricciones que v4.

**Fuera de alcance:** usuarios y roles (el revisor es un campo de texto, como en v4), PostgreSQL, frontend.

## Casos de uso (`dsar.services`)

| Servicio | Qué hace |
|---|---|
| `cases.register(request)` | Valida la solicitud → RAG con **consulta estructurada** (derechos + identidad, nunca el texto libre) → `core.engine.build_case` → `validate` → guarda → devuelve expediente y borrador |
| `cases.get`, `cases.list(status)` | Lectura desde el repositorio |
| `chat.ask(question, case_id, mode, model, history)` | `assistant.answer` + registro en la bitácora (también en error) |
| `drafting.draft(case_id, mode, model)` | Pide la carta al modelo (T3) y la inserta con `render_response`; devuelve borrador y avisos de `executed_claims` |
| `drafting.warnings(text)` | Avisos sobre un borrador editado por la persona |
| `decisions.review(case_id, reviewer, note, decision)` | Revisión simulada; no cambia `status` |
| `decisions.decide(case_id, reviewer, decision, note)` | Única vía a `APPROVED`/`REJECTED`; valida estado y campos; genera handoffs |
| `decisions.extend(case_id, right, reason, reviewer)` | Prórroga del art. 71 (fase 1) con decisión humana |
| `export.export_case(case_id, draft, conversation)` | Valida y escribe en `exports/<id>/`; ID con patrón fijo |
| `org_policy.get`, `org_policy.save` | Política validada y versionada en `config/historial/` |

## Endpoints (`/api`)

| Método y ruta | Servicio | Códigos |
|---|---|---|
| `GET /api/sistema/salud` | estado del RAG (`fallback_reason`) y versión | 200 |
| `GET /api/sistema/modelos` | modelos de Ollama y proveedores disponibles | 200 (lista vacía + motivo si Ollama no responde) |
| `GET /api/catalogo` | 7 casos de demostración, etiquetas de derechos y perfiles | 200 |
| `POST /api/casos` | `cases.register` | 201 · 422 |
| `GET /api/casos?estado=` | `cases.list` | 200 · 422 |
| `GET /api/casos/{id}` | `cases.get` | 200 · 404 · 422 |
| `POST /api/casos/{id}/borrador` | `drafting.draft` | 200 · 404 · 502 |
| `POST /api/borradores/avisos` | `drafting.warnings` | 200 |
| `POST /api/casos/{id}/revision` | `decisions.review` | 200 · 422 |
| `POST /api/casos/{id}/decision` | `decisions.decide` | 200 · 409 · 422 |
| `POST /api/casos/{id}/prorroga` | `decisions.extend` | 200 · 409 · 422 |
| `POST /api/casos/{id}/exportar` | `export.export_case` | 200 · 422 |
| `POST /api/chat` | `chat.ask` | 200 · 422 · 502 |
| `GET /api/plazos?derechos=&recepcion=&perfil=` | `core.engine.standalone_deadlines` | 200 · 422 |
| `GET /api/rag/buscar?q=&top_k=` | `rag.retrieve` (`top_k` 1–5) | 200 · 422 |
| `GET/PUT /api/organizacion/politica` | `org_policy` | 200 · 422 |
| `GET /api/auditoria/llm?limite=` | bitácora de llamadas | 200 |
| `GET /api/auditoria/skill` | SHA‑256 de `SKILL.md` | 200 |
| `GET /api/handoffs?caso=` | handoffs sin datos personales | 200 |

**No existen** endpoints para ejecutar derechos ni enviar comunicaciones. Una prueba recorre `app.routes` y lo comprueba.

### Errores

`ValueError` de entrada → 422; transición no permitida → 409; caso inexistente → 404; fallo del proveedor LLM → 502 con el mensaje; cualquier otro → 500 genérico en español, sin traza. Formato único: `{"error": {"codigo": "...", "mensaje": "..."}}`.

### Configuración

- `127.0.0.1:8000`; CORS solo `http://127.0.0.1:3000` y `http://localhost:3000`.
- `DSAR_DB_PATH`, `DSAR_HANDOFF_DIR`, `DSAR_EXPORT_DIR`, `OLLAMA_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLAUDE_MODEL` en `.env.example`.
- El RAG y el modelo denso se cargan al arrancar (evento de inicio), no en la primera petición.
- `/docs` solo en desarrollo.

## MCP

Mismas 8 herramientas que v4 (`crear_caso`, `estado`, `plazos`, `calcular_plazos`, `listar`, `borrador`, `consultar_norma`, `handoffs`), implementadas sobre `dsar.services`. Ninguna aprueba, rechaza ni ejecuta; `borrador` solo para casos `APPROVED`. Modo HTTP solo en `127.0.0.1` (la autenticación llega en la fase 5).

## Pruebas mínimas (`tests/services/`, `tests/api/`)

- [x] Cada endpoint: éxito y error.
- [x] Cada caso del catálogo vía `POST /api/casos` ⇒ estado esperado y `validate == []`.
- [x] Identidad pendiente ⇒ 0 registros por API.
- [x] Ninguna respuesta contiene `"executed": true`.
- [x] `/decision` en `IDENTITY_PENDING` ⇒ 409; sin revisor o justificación ⇒ 422; válida ⇒ estado final y 3 handoffs sin datos personales.
- [x] `/revision` no cambia `status`.
- [x] `/exportar` con ID inválido ⇒ 422; no se escribe fuera de `DSAR_EXPORT_DIR`.
- [x] `/chat` con evasión ⇒ bloqueo sin llamar al LLM; con Ollama caído ⇒ 502.
- [x] CORS rechaza otros orígenes.
- [x] MCP: no hay herramientas de decisión ni ejecución; `borrador` rechaza casos no aprobados.

## Criterios de aceptación

- `pytest -q` en verde.
- Flujo completo por HTTP: registrar → redactar (modo guiado o LLM simulado) → revisar → decidir → exportar.
- `docs/api.md` con la tabla de endpoints y ejemplos; `docs/integracion.md` con MCP y handoffs.

## Riesgos

- Lógica de negocio filtrándose a los routers: revisar que cada router solo llama a un servicio.
- Concurrencia en SQLite: una conexión por petición; suficiente para el prototipo, PostgreSQL en la fase 5.
