# API (`dsar.api`)

API FastAPI delgada sobre los casos de uso de `dsar.services`. Cada ruta valida la forma de la
entrada (Pydantic), llama a **un** servicio y serializa el resultado. Ninguna ruta contiene reglas
de negocio: estados, plazos, HITL y registros entregables los decide `dsar.core`.

```bash
# desde backend/
python -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000
```

- Solo en `127.0.0.1:8000`. CORS solo para `http://127.0.0.1:3000` y `http://localhost:3000`.
- `/docs` y `/openapi.json` solo con `DSAR_ENV=development` (valor por defecto); con otro valor no se publican.
- Al arrancar se cargan el índice RAG y, si está disponible, el modelo denso.
- **No existen** rutas para ejecutar derechos ni enviar comunicaciones. `tests/api/test_api.py`
  comprueba que las rutas son exactamente las de la tabla.

## Endpoints

| Método y ruta | Servicio | Códigos |
|---|---|---|
| `GET /api/sistema/salud` | `system.health`: versión, instante actual de la API en UTC (`now`), estado del correo (`mail.source`, `mail.send_enabled`) y del RAG (`fallback_reason`) | 200 |
| `GET /api/sistema/modelos` | `system.models`: proveedores y modelos de Ollama | 200 (lista vacía + `reason` si Ollama no responde) |
| `GET /api/catalogo` | `catalog.catalog`: 7 casos de demostración, derechos, perfiles (con `legal_days` por derecho), estados, preguntas rápidas | 200 |
| `POST /api/casos` | `cases.register` | 201 · 422 |
| `GET /api/indicadores` | `metrics.indicators`: plazos (dentro del plazo, tiempo medio, vencidos), volumen por estado, derecho, canal y semana, revisión humana, correo (registrados solos o tras triaje, correcciones al modelo, descartes) y modelos; sin datos personales | 200 |
| `GET /api/casos?estado=` | `cases.list_cases`; cada fila lleva `open` (el expediente aún espera una resolución: no es un estado terminal de `core.states.TERMINAL_STATES`) | 200 · 422 |
| `GET /api/casos/{id}` | `cases.get` | 200 · 404 · 422 |
| `GET /api/casos/{id}/controles` | `controls.for_case`: controles ISO/IEC 27701 que cubre el expediente (descriptivo; añadido en la fase 4 para la interfaz) | 200 · 404 · 422 |
| `POST /api/casos/{id}/borrador` | `drafting.draft` (`mode`: `guided`, `ollama`, `gemini`, `claude_code`; `letter`: en modo guiado añade la carta al titular que redacta el motor con `core.render.guided_letter`, sin LLM) | 200 · 404 · 422 · 502 |
| `POST /api/borradores/avisos` | `drafting.warnings`: frases que afirman acciones ejecutadas | 200 · 422 |
| `POST /api/casos/{id}/revision` | `decisions.review`: revisión simulada (queda registrada con `simulated: true`); **no cambia `status`** | 200 · 404 · 422 |
| `POST /api/casos/{id}/decision` | `decisions.decide`: única vía a `APPROVED`/`REJECTED`/`CANCELLED`; genera handoffs. Expediente, decisión y handoffs se guardan en una sola transacción | 200 · 404 · 409 · 422 |
| `POST /api/casos/{id}/reanudar` | `decisions.resume` (fase 6): una persona reanuda un trámite suspendido (`core.procedures.resume_case`); los plazos se desplazan los días suspendidos | 200 · 404 · 409 · 422 |
| `GET /api/casos/{id}/prorroga/opciones?derecho=&dias=` | `decisions.extension_options`: límites de la prórroga (días máximos = plazo igual al legal, art. 71.1), días propuestos, nueva fecha, tope legal y fecha límite para comunicarla; `allowed` y `reason` si no se puede. No guarda nada | 200 · 404 · 422 |
| `POST /api/casos/{id}/prorroga` | `decisions.extend`: prórroga del art. 71; registra el día (`decided_at`: el día de trabajo, ver «Fechas y horas»; el que valida el núcleo) y el instante (`decided_at_utc`) para que la interfaz lo muestre en la zona del navegador | 200 · 404 · 409 · 422 |
| `POST /api/casos/{id}/exportar` | `export.export_case` → `DSAR_EXPORT_DIR/<id>/`; con la identidad sin verificar responde 409 (`core.procedures.ensure_exportable`) | 200 · 404 · 409 · 422 |
| `POST /api/chat` | `chat.ask`: alcance → filtro → enrutador → RAG → LLM; registra la llamada | 200 · 404 · 422 · 502 |
| `GET /api/plazos?derechos=&recepcion=&perfil=` | `cases.deadlines` → `core.engine.standalone_deadlines` | 200 · 422 |
| `GET /api/rag/buscar?q=&top_k=` | `system.search_knowledge` (`top_k` 1–5) | 200 · 422 |
| `GET /api/organizacion/politica` | `org_policy.get` | 200 |
| `PUT /api/organizacion/politica` | `org_policy.save`: valida y archiva la versión anterior en `config/historial/` | 200 · 422 |
| `GET /api/auditoria/llm?limite=` | `system.llm_log`: bitácora de llamadas a modelos, sin texto de prompt ni respuesta | 200 · 422 |
| `GET /api/auditoria/skill` | `system.skill_fingerprint`: SHA-256 de `SKILL.md` | 200 |
| `POST /api/casos/{id}/identidad` | `cases.verify_identity` (fase 6): una persona verifica la identidad de un caso en `IDENTITY_PENDING`; el motor busca los registros y lo deja en `REVIEW` o `APPROVAL_REQUIRED` | 200 · 404 · 409 · 422 |
| `GET /api/correos?estado=&caso=` | `intake.list_inbound`: cola de correos entrantes, sin el cuerpo | 200 · 422 |
| `GET /api/correos/resumen` | `intake.summary`: correos por estado | 200 |
| `POST /api/correos/sincronizar` | `intake.synchronize`: descarga un lote del buzón y analiza hasta `limit` correos | 200 · 422 · 502 (buzón) |
| `POST /api/correos/simular` | `intake.simulate`: deja un correo sintético en la cola; solo con `DSAR_ENV=development` | 200 · 404 · 422 |
| `POST /api/correos/demo` | `intake.load_demo`: encola `count` (1–500) correos del generador de la demo; sin `seed`, una nueva cada vez; solo con `DSAR_ENV=development` | 200 · 404 · 422 |
| `POST /api/correos/reabrir` | `intake.reopen`: una persona pasa a triaje, en lote (1–200), correos descartados por su contenido; los de remitentes ajenos no tienen cuerpo y no se reabren (409) | 200 · 404 · 409 · 422 |
| `GET /api/correos/{id}` | `intake.get`: correo con cuerpo, adjuntos (huellas) y propuesta | 200 · 404 |
| `POST /api/correos/{id}/confirmar` · `/descartar` | `intake.confirm` / `intake.discard`: triaje humano | 200 · 404 · 409 · 422 |
| `GET /api/salida?estado=&caso=` · `POST /api/salida` | `outbox.list_outbox` / `outbox.prepare` (identidad, subsanación, respuesta) | 200 · 201 · 404 · 409 · 422 |
| `GET /api/salida/{id}` · `PUT /api/salida/{id}` | `outbox.get` / `outbox.edit` (solo borradores) | 200 · 404 · 409 · 422 |
| `POST /api/salida/{id}/enviar` | `outbox.send`: **única ruta de envío**; exige persona, `DSAR_MAIL_SEND_ENABLED`, destinatario en la lista blanca y texto sin acciones ejecutadas; si es una subsanación, aplica antes `core.procedures.observe_request` (art. 66.2): el caso pasa a `ON_HOLD` y el plazo se suspende | 200 · 404 · 409 · 422 · 502 |
| `POST /api/salida/{id}/descartar` | `outbox.discard` | 200 · 404 · 409 · 422 |
| `GET /api/handoffs?caso=` (los parámetros no declarados se rechazan con 422, igual que en `/casos`, `/plazos` y `/rag/buscar`) | `system.handoffs`: handoffs sin datos personales | 200 · 422 |

`{id}` sigue el patrón fijo `^DSAR-(API|MCP|EMAIL)-[0-9A-F]{12}$` en toda ruta y en la exportación. Un
identificador que no lo cumple da 422; un `..%2F` ni siquiera coincide con una ruta (404). En ningún
caso se escribe fuera de `DSAR_EXPORT_DIR`.

## Errores

Formato único, en español:

```json
{"error": {"codigo": "transicion_no_permitida", "mensaje": "No se puede decidir un caso en estado IDENTITY_PENDING."}}
```

| Situación | Código HTTP | `codigo` |
|---|---|---|
| Forma de la entrada inválida (Pydantic), con `detalles` por campo | 422 | `entrada_invalida` |
| `ValueError` del motor o de un servicio (`CaseInputError`) | 422 | `entrada_invalida` |
| Transición no permitida (`TransitionError`) | 409 | `transicion_no_permitida` |
| Caso o ruta inexistente | 404 | `no_encontrado` |
| Fallo del proveedor LLM (`LLMError`); el mensaje es el del proveedor y no se sustituye por otro modo | 502 | `proveedor_llm` |
| Cualquier otro error | 500 | `error_interno` (mensaje genérico, sin traza) |

## Configuración

Variables de entorno (ver `.env.example`):

- `DSAR_DB_PATH` (por defecto `backend/data/dsar.sqlite3`), `DSAR_HANDOFF_DIR` (`backend/handoffs`),
  `DSAR_EXPORT_DIR` (`backend/exports`) y `DSAR_ENV` (`development`).
- `OLLAMA_URL` y `OLLAMA_MODEL`, `GEMINI_API_KEY` y `GEMINI_MODEL`, `CLAUDE_CODE_MODEL`.

## Ejemplos

```bash
# Registrar una solicitud (Perú, acceso + rectificación, identidad verificada)
curl -s -X POST http://127.0.0.1:8000/api/casos -H "Content-Type: application/json" -d '{
  "principal_id": "person-001", "request_types": ["access", "rectification"], "policy_id": "PE-LEY29733",
  "received_at": "2026-10-01", "identity_verification": {"status": "verified"},
  "request_text": "Solicito acceder a mis datos y corregir mi correo."}'
# → 201 {"case": {"case_id": "DSAR-API-…", "status": "APPROVAL_REQUIRED", …}, "draft": "# Borrador de respuesta DSAR …"}

# Decisión humana
curl -s -X POST http://127.0.0.1:8000/api/casos/DSAR-API-0123456789AB/decision -H "Content-Type: application/json" \
  -d '{"reviewer": "Oficial de Datos Personales", "decision": "APPROVED", "note": "Procede tras revisar conservación"}'
# → 200 {"case": {"status": "APPROVED", "human_decision": {…}, "handoffs": [...]}, "handoffs": [...]}

# Plazos sin expediente
curl -s "http://127.0.0.1:8000/api/plazos?derechos=access,rectification&recepcion=2026-10-01&perfil=PE-LEY29733"
```

## Tipos para el frontend

Las respuestas tienen modelos Pydantic (`CasePackage`, `CaseCreated`, `DecisionResponse`,
`ChatResponse`…) para que `openapi-typescript` genere los tipos del frontend en la fase 4. Las
respuestas reproducen el diccionario del servicio, sin añadir claves opcionales ausentes
(`response_model_exclude_unset`): el expediente que devuelve la API es el mismo que se guardó.

## Fechas y horas

- Los **instantes** (`generated_at`, `human_decision.at`, `decided_at_utc`, `now`) van siempre en **UTC** (`+00:00`). La
  conversión a la zona de quien mira (en Perú, UTC−5) la hace el navegador (`frontend/lib/time.ts`).
- El **«hoy»** con el que se cuentan los plazos y se decide una prórroga (`ServiceContext.today()`: fecha de la prórroga,
  «hoy» del chat y de la herramienta MCP de plazos) es el **día de trabajo**, no el de UTC: de noche en Lima, UTC ya marca
  el día siguiente y un plazo saldría un día corrido. Se fija con `DSAR_UTC_OFFSET_HOURS` (por defecto `-5`, Lima, sin
  horario de verano; entero entre −12 y 14).
- La fecha de recepción de una solicitud la envía quien la registra; la interfaz propone el día de su navegador.
