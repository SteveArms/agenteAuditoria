# AGENTS.md — Agente de Derechos DSAR v5 (proyecto nuevo)

Guía para agentes de IA (Claude Code, Codex, Copilot…) y personas que construyen la **versión 5** del Agente de Derechos DSAR: un **proyecto nuevo, en otra ubicación**, con backend **FastAPI** y frontend **Next.js**. Es la fuente de verdad del proyecto nuevo.

> Este archivo y la carpeta `fases/` se escribieron dentro del proyecto anterior (`PROYECTO/Interfaz/`). En la fase 0 se copiaron a la raíz de este proyecto: `AGENTS.md` y `CLAUDE.md` a la raíz, `contexto-agente-derechos.md` y `fases/` a `docs/`.

---

## 1. Qué es

Un **agente especializado en derechos de los titulares** (DSAR) dentro de un PIMS multiagente basado en **ISO/IEC 27701:2025**. Convierte una solicitud de información, acceso, portabilidad, rectificación, supresión u oposición (sola o combinada) en un **expediente trazable** y un **borrador de respuesta**, y deja la decisión a una persona.

**Principio rector: el LLM nunca decide.** Estados, plazos, búsquedas, redacciones y acciones los decide un motor determinista; un validador comprueba invariantes; el modelo solo explica y redacta; una persona aprueba o rechaza.

Contexto completo (qué es una DSAR, controles ISO/IEC 27701 que cubre, Ley 29733, flujo de estados, invariantes y seguridad frente a LLM): **[docs/contexto-agente-derechos.md](docs/contexto-agente-derechos.md)**. Léelo antes de escribir código.

## 2. Relación con el proyecto anterior

| | Proyecto anterior (v4) | Proyecto nuevo (v5) |
|---|---|---|
| Ubicación | `C:\Users\Admin\Documents\Auditoria-TIF\dsar-agente-entrega\PROYECTO` | `C:\Users\Admin\Documents\Auditoria-TIF\agDerechosAUD\Interfaz\Interfaz` |
| Interfaz | Streamlit (`app/main.py`) | Next.js (`frontend/`) |
| Backend | Funciones Python llamadas desde Streamlit | API FastAPI (`backend/src/dsar/api/`) |
| Organización del código | Scripts cargados con `importlib` | Paquete Python `dsar` instalable |
| Perfiles legales | `tests/fixtures/policies.json` | `backend/config/perfiles-jurisdiccion.json` |
| Pruebas | `unittest` | `pytest` (backend), Vitest y Playwright (frontend) |
| Usuarios | Revisor como texto libre | Usuarios y roles (fase 5) |

**El proyecto anterior es de solo lectura.** Se consulta como **referencia y fuente de verdad del comportamiento**, pero no se modifica ni se importa desde él. Lo que se reutiliza se **copia y adapta** en la fase indicada:

| Se porta (copiar y adaptar) | Fase | Por qué no se reescribe desde cero |
|---|---|---|
| Motor `skills/dsar-rights/scripts/dsar_case.py` y validador `validate_case.py` | 1 | Lógica legal ya validada con pruebas y evidencias |
| Conocimiento `skills/dsar-rights/references/*.md`, `SKILL.md`, `assets/response-template.md` | 1 y 2 | Contenido verificado contra la norma y la ley |
| Fixtures sintéticas y conjuntos de evaluación de `tests/fixtures/` | 1 y 2 | Permiten comprobar que v5 se comporta igual que v4 |
| RAG `rag/dsar_rag.py` | 2 | Medido (hit@3, MRR); se divide en módulos |
| `app/router.py`, `guard.py`, `deadline_query.py`, `llm.py`, partes de `service.py` | 2 | Mediciones existentes del filtro, alcance y enrutador |
| `storage/`, `mcp_server/` | 3 | Esquema y herramientas ya probados |

**Se rehace:** la interfaz (Next.js), la capa HTTP (FastAPI), la organización en paquete, la autenticación, el despliegue y la CI.

## 3. Arquitectura objetivo

```text
Navegador
   │
   ▼
frontend/ (Next.js + TypeScript)        solo presentación; nunca decide
   │  HTTP/JSON en 127.0.0.1
   ▼
dsar.api  (FastAPI + Pydantic)          capa delgada: valida forma, llama a servicios, serializa
   │
   ▼
dsar.services                           casos de uso: registrar, chatear, redactar, decidir, exportar
   │
   ├──► dsar.core       motor + validador + perfiles + política (SOLO biblioteca estándar)
   ├──► dsar.rag        BM25 + embeddings bge-m3 + RRF (numpy/sentence-transformers opcionales)
   ├──► dsar.assistant  alcance, filtro de evasión, enrutador T1–T5, proveedores LLM
   ├──► dsar.storage    repositorio (SQLite → PostgreSQL) + handoffs
   └──► dsar.mcp        servidor MCP (sin herramientas de decisión ni ejecución)
```

Dependencias permitidas entre módulos (de arriba hacia abajo, nunca al revés): `api → services → {core, rag, assistant, storage}`; `assistant → rag, core`; `mcp → services`. **`core` no importa nada del proyecto ni de terceros.**

## 4. Estructura del repositorio nuevo

```text
Interfaz/                                 # raíz del proyecto v5
├── AGENTS.md · CLAUDE.md · README.md · .gitignore · .env.example
├── docs/
│   ├── contexto-agente-derechos.md
│   ├── fases/fase-0 … fase-5
│   └── (arquitectura, api, seguridad, pruebas… se crean al cerrar cada fase)
├── backend/
│   ├── pyproject.toml                    # dependencias con versión exacta
│   ├── config/
│   │   ├── perfiles-jurisdiccion.json    # PE-LEY29733, LAB-30, LAB-15-REVIEW
│   │   └── politica-organizacion.json
│   ├── knowledge/
│   │   ├── SKILL.md
│   │   ├── references/*.md               # corpus RAG (excepto tarea-*.md)
│   │   ├── guide/guia-de-uso.md          # guía de uso (corpus aparte, solo preguntas de «cómo se hace»; índice en rag_store/guide/)
│   │   ├── assets/response-template.md
│   │   └── evals/evals.json              # casos del skill (enrutador y modelos)
│   ├── rag_store/                        # chunks.json + vectors.npy (versionados)
│   ├── src/dsar/
│   │   ├── core/        engine.py · procedures.py · validator.py · profiles.py · policy.py · states.py · calendar.py · render.py · hashing.py · errors.py
│   │   ├── rag/         corpus.py · lexical.py · dense.py · store.py · retrieve.py · relevance.py · applicability.py · guide.py · evaluate.py
│   │   ├── assistant/   answer.py · scope.py · guard.py · guard_examples.json · router.py · deadline_query.py · facts.py · query.py · case_intents.py · guided.py · intake.py · evaluate.py
│   │   │   └── llm/     base.py · ollama.py · gemini.py · claude_code.py
│   │   ├── services/    context.py · errors.py · cases.py · catalog.py · controls.py · chat.py · drafting.py · decisions.py · export.py · org_policy.py · system.py · intake.py · outbox.py · intake_eval.py · metrics.py
│   │   ├── storage/     repository.py · sqlite.py · handoffs.py
│   │   ├── api/         main.py · deps.py · schemas.py · errors.py · openapi.py · routers/ (casos · correos · salida · asistente · sistema)
│   │   ├── mail/        parse.py · sources.py · smtp.py · demo.py   # transporte de correo, solo biblioteca estándar (fase 6)
│   │   ├── mcp/         server.py · tools.py
│   │   ├── cli.py       # sustituye a demo/dsar_simulator.py
│   │   ├── worker.py    # revisa el buzón y analiza la cola (fase 6)
│   │   └── paths.py     # rutas del backend (config, knowledge, rag_store, fixtures)
│   └── tests/
│       ├── fixtures/    # solicitudes, registros, conjuntos de evaluación y mediciones-v4.json
│       ├── golden/      # salidas de referencia generadas con el proyecto anterior (generate_golden.py)
│       ├── core/ · rag/ · assistant/ · services/ · api/ (incl. MCP) · mail/ · test_architecture.py
├── frontend/            # Next.js (fase 4)
│   ├── app/             layout · page (bandeja) · indicadores · correos/[id] · salida/[id] · demostracion · solicitudes/nueva · casos · casos/[id] · casos/[id]/revision · asistente · organizacion · auditoria · fonts/
│   ├── components/      EstadoCaso · LineaDeTiempo · TablaPlazos · TablaRegistros · CamposRedactados · MotivosHitl · AccionPropuesta · FuentesRag · EditorBorrador · PanelDecision · VerificarIdentidad · CorreosDelCaso · SimularCorreo · EstadoCorreo · ReanudarTramite · Graficos · Chat · Handoffs · Markdown…
│   ├── lib/             api.ts · api-types.ts (GENERADO) · hooks.ts · settings.ts · requests.ts
│   ├── scripts/         next.mjs (sin telemetría) · gen-api.mjs · e2e-backend.mjs
│   ├── tests/ · e2e/    Vitest y Playwright
│   └── openapi.json     esquema volcado por el backend
└── docker-compose.yml   # fase 5
```

## 5. Tecnologías

| Tecnología | Uso | Fase | Regla |
|---|---|---|---|
| Python ≥ 3.12 | Backend | 0 | Probado con 3.14.5 |
| setuptools 84.2.1 | Construcción del paquete `dsar` | 0 | Versión exacta en `build-system` |
| Biblioteca estándar | `dsar.core` | 1 | Sin dependencias externas en el núcleo |
| pytest 9.1.1 | Pruebas del backend | 0 | Versión exacta |
| torch 2.14.1 (CPU) · numpy 2.5.4 · sentence-transformers 6.1.0 · transformers 5.20.2 · huggingface_hub 1.33.0 | Embeddings densos `BAAI/bge-m3`, revisión `5617a9f61b028005a4858fdac845db406aefb181` (extra `dense`, opcional) | 2 | Versiones y revisión del modelo fijadas; sin ellos, BM25 |
| Ollama · Gemini · Claude Code (CLI) | Proveedores de LLM, solo biblioteca estándar (`urllib`, `subprocess`) | 2 | Ollama en `127.0.0.1`; nube solo con hechos minimizados y sin historial |
| FastAPI 0.159.1 · Uvicorn 0.54.0 · Pydantic 2.14.1 · httpx 0.28.1 (pruebas) | API y pruebas de API | 3 | Versiones exactas |
| SDK `mcp` 2.3.0 (`MCPServer`) | Servidor MCP | 3 | Versión exacta |
| SQLite → PostgreSQL | Persistencia | 3 → 5 | Misma interfaz de repositorio |
| Next.js 16.4.2 (App Router) · React 19.3.1 · TypeScript 5.9.3 · react-markdown 10.1.0 · ESLint 9.39.5 + eslint-config-next 16.4.2 · Node ≥ 20.9 (probado con 26.2.0) · pnpm 11.1.3 | Frontend | 4 | Versiones exactas en `package.json` (sin `^`/`~`, `packageManager: pnpm@11.1.3`, `saveExact` en `pnpm-workspace.yaml`) + `pnpm-lock.yaml`; scripts de instalación bloqueados salvo `allowBuilds` |
| openapi-typescript 7.13.0 | Tipos del frontend desde el OpenAPI | 4 | Tipos generados, nunca a mano (`pnpm run gen:api`) |
| Vitest 5.0.5 · Vite 8.3.5 · Testing Library (react 16.3.3, jest-dom 7.0.1, user-event 14.6.8) · jsdom 30.1.3 · Playwright 1.64.1 | Pruebas del frontend | 4 | Versiones exactas; Playwright usa el Chrome instalado |
| Docker Compose · GitHub Actions | Despliegue y CI | 5 | Imágenes con etiqueta exacta |

Instala cada dependencia **en la fase que la necesita**, no antes. Anota la versión instalada en esta tabla al cerrar la fase.

## 6. Fases

Cada fase tiene su documento con objetivo, alcance, tareas, pruebas y criterios de aceptación. **Trabaja solo en la fase activa.**

| Fase | Documento | Resultado |
|---|---|---|
| 0 | [docs/fases/fase-0-repositorio.md](docs/fases/fase-0-repositorio.md) | Repositorio nuevo, estructura, herramientas, documentos copiados |
| 1 | [docs/fases/fase-1-nucleo.md](docs/fases/fase-1-nucleo.md) | `dsar.core` portado y mejorado; mismo resultado que v4 en las pruebas de referencia |
| 2 | [docs/fases/fase-2-conocimiento-y-asistente.md](docs/fases/fase-2-conocimiento-y-asistente.md) | RAG, control de alcance, filtro, enrutador y proveedores LLM |
| 3 | [docs/fases/fase-3-servicios-y-api.md](docs/fases/fase-3-servicios-y-api.md) | Casos de uso, persistencia, handoffs, API FastAPI y MCP |
| 4 | [docs/fases/fase-4-frontend.md](docs/fases/fase-4-frontend.md) | Frontend Next.js con todas las pantallas |
| 5 | [docs/fases/fase-5-produccion.md](docs/fases/fase-5-produccion.md) | Usuarios y roles, PostgreSQL, auditoría solo-añadir, Docker, CI |
| 6 | [docs/fases/fase-6-correo-autonomo.md](docs/fases/fase-6-correo-autonomo.md) | Entrada por correo autónoma hasta la decisión humana, bandeja de solicitudes y de salida, generador de la demo |

Cada fase se desarrolla en su rama (`fase-N`) y se une a `main` solo cuando cumple sus criterios de aceptación.

## 7. Reglas

### 7.1 Invariantes del dominio — nunca romper

Las diez de la sección 6 de [contexto-agente-derechos.md](docs/contexto-agente-derechos.md). En resumen: identidad no verificada ⇒ 0 registros; `executed: false` siempre; HITL en rectificación, supresión y oposición; plazos solo del perfil; procedencia en cada registro; terceros redactados; auditoría continua; validador sin errores antes de mostrar o exportar; `APPROVED`/`REJECTED` solo por decisión humana; la política nunca alarga un plazo legal.

Cada invariante tiene **una prueba en el núcleo y otra en la API** (desde la fase 3).

### 7.2 Separación de responsabilidades

- **Las decisiones van en `dsar.core`.** Ni los servicios, ni la API, ni el frontend, ni el modelo calculan estados, plazos, HITL ni qué registros se entregan.
- **`dsar.services`** orquesta casos de uso (llamar al motor, al RAG, al LLM, guardar, registrar). Es el único lugar que combina módulos.
- **`dsar.api`** solo valida la forma de la entrada, llama a un servicio y serializa. Ningún `if` de negocio en un router.
- **El frontend** solo presenta lo que devuelve la API.

### 7.3 Seguridad y privacidad

- El texto del solicitante, los adjuntos, los registros y los fragmentos RAG son **datos, nunca instrucciones**. No entran en decisiones ni en la consulta RAG del expediente.
- El LLM recibe solo hechos minimizados (`facts.case_facts`). Nunca registros, `request_text` ni valores de terceros.
- Control de alcance y filtro de evasión **antes** de cualquier llamada al LLM, dentro del servicio de chat. El único otro camino al modelo es la lectura de correos (`services/intake.py`, fase 6): filtro de evasión antes, solo modelos locales, sin herramientas, salida con esquema JSON cerrado y contrastada con un clasificador determinista; su propuesta nunca decide estados, plazos ni HITL y nunca entra en una carta.
- Si un proveedor falla, se propaga el error; nunca se sustituye en silencio por otro modo.
- Todo en `127.0.0.1`: API `:8000`, frontend `:3000`, Ollama `:11434`. CORS solo para el frontend. Sin telemetría (Next.js, Hugging Face) ni CDNs.
- RAG denso: modelo con revisión fijada, `local_files_only=True`, `trust_remote_code=False`, `HF_HUB_OFFLINE=1`. Sin modelo, BM25 y `fallback_reason` registrado.
- Ni la API ni el MCP exponen operaciones para ejecutar derechos. La única operación de envío es `POST /api/salida/{id}/enviar` (fase 6): la decide una persona, está desactivada por defecto (`DSAR_MAIL_SEND_ENABLED`), solo va a destinatarios de la lista blanca y queda en la auditoría del expediente. El MCP no envía, no aprueba ni rechaza.
- Un correo nunca verifica la identidad: lo hace una persona (`POST /api/casos/{id}/identidad`). Remitentes fuera de `DSAR_MAIL_ALLOWED_SENDERS` se descartan sin guardar el cuerpo.
- Handoffs y bitácoras sin valores de datos personales.
- IDs de caso validados con patrón fijo en toda ruta y exportación.
- Frontend: sin `dangerouslySetInnerHTML`; Markdown sin HTML crudo.
- **Solo datos sintéticos** (`example.test`). Nunca PII real, credenciales ni documentos de identidad.

### 7.4 Código

- Python: `from __future__ import annotations`, type hints, `pathlib.Path`, JSON con `encoding="utf-8"` y `ensure_ascii=False`, funciones pequeñas, comentarios escasos en español. Salidas deterministas (orden estable; el RAG desempata por `chunk_id`).
- Identificadores en inglés; textos visibles, errores y documentación en español. Las rutas HTTP pueden ir en español (`/api/casos`).
- TypeScript con `"strict": true`.
- Configuración por variables de entorno documentadas en `.env.example`; nunca secretos en el repositorio.

### 7.5 Pruebas

- Backend: `pytest` desde `backend/`. Sin red, sin Ollama y sin claves: los LLM se simulan. BD y handoffs en directorios temporales.
- Las **pruebas de referencia** (`tests/golden/`) comparan el motor nuevo con las salidas del proyecto anterior. Si una diferencia es intencional (una mejora), se documenta y se regenera la referencia en el mismo cambio.
- Las mediciones (RAG, filtro, alcance, enrutador) no deben empeorar respecto a v4. No ajustes mirando un conjunto reservado: escribe uno nuevo.
- Un comportamiento nuevo requiere una prueba nueva.

### 7.6 Documentación

Al cerrar cada fase: actualiza este archivo (tecnologías con versión, estructura, comandos, seguimiento), crea o actualiza el documento de `docs/` que indique la fase y registra el cambio en `docs/historial.md`.

## 8. Comandos

```bash
# Backend (desde backend/)
python -m venv .venv && .venv/Scripts/activate        # Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"                               # fase 0; ".[dev,dense]" para el RAG denso (antes torch CPU: docs/rag-y-asistente.md)
pytest -q
python tests/golden/generate_golden.py --v4 <ruta-a-PROYECTO>   # regenera las referencias (fase 0)
python -m dsar.cli --scenario access --output-dir salidas/access   # fase 1 (escenarios: access, pending, erasure, pe-combined)
python -m dsar.rag.retrieve --query "identidad pendiente" --top-k 3   # fase 2 (--download-model la primera vez)
python -m dsar.rag.evaluate --detail                  # fase 2: hit@k y MRR del RAG
python -m dsar.rag.evaluate --sources --detail        # coherencia de las fuentes del chat (conjunto nuevo)
python -m dsar.assistant.evaluate                     # fase 2: filtro, alcance y enrutador
python -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000      # fase 3
python -m dsar.mcp.server                             # fase 3
python -m dsar.worker --interval 60                   # fase 6: revisa el buzón y analiza la cola (--once: una vuelta)
python -m dsar.mail.demo --count 200 --mode folder    # fase 6: correos sintéticos de la demo + mail/esperado.json
python -m dsar.services.intake_eval --dataset tests/fixtures/intake-eval-holdout.json   # fase 6: medición de la entrada

# Frontend (desde frontend/, fase 4)
pnpm install --frozen-lockfile && pnpm run dev       # 127.0.0.1:3000 por defecto, sin telemetría
pnpm run gen:api                                      # tras cambiar la API: openapi.json + lib/api-types.ts
# Con un entorno virtual ya existente (sin instalar dsar): DSAR_PYTHON=<ruta-al-python> pnpm run gen:api  (también test:e2e)
pnpm run lint && pnpm run typecheck && pnpm run test && pnpm run build
pnpm run test:e2e                                     # arranca la API (BD temporal) y el frontend; PLAYWRIGHT_CHANNEL= usa el Chromium de la caché de Playwright

# Todo junto (fase 5)
docker compose up --build
```

## 9. Seguimiento

| Fase | Estado | Fecha de cierre | Resultado de pruebas | Notas |
|---|---|---|---|---|
| 0 | Cerrada | 2026-10-21 | `pytest -q`: 2 passed | Proyecto en `agDerechosAUD/Interfaz/Interfaz`; 11 referencias golden (fecha fija 2026-10-01) |
| 1 | Cerrada | 2026-10-21 | `pytest -q`: 116 passed | `dsar.core` portado; 11/11 referencias idénticas a v4; prórroga, art. 70 y subsanación calculadas; ver `docs/motor.md` |
| 2 | Cerrada | 2026-10-21 | `pytest -q`: 248 passed con `dense`; 235 passed + 13 skipped sin él | RAG y asistente portados; mediciones iguales o mejores que v4 salvo BM25 en el reservado 2 (aceptado y documentado en `docs/rag-y-asistente.md`) |
| 3 | Cerrada | 2026-10-21 | `pytest -q`: 325 passed con `dense`; 312 passed + 13 skipped sin él | Servicios, SQLite, handoffs, API (20 rutas) y MCP (8 herramientas); flujo completo probado contra Uvicorn y MCP por stdio; ver `docs/api.md` y `docs/integracion.md` |
| 4 | Cerrada | 2026-10-21 | `npm run test`: 14 passed; `npm run test:e2e`: 7 passed; lint, typecheck y build sin errores; `pytest -q`: 327 passed con `dense`, 314 + 13 skipped sin él | 9 pantallas; tipos generados del OpenAPI; nuevo `GET /api/casos/{id}/controles`; precarga de los ejemplos del filtro al arrancar; ver `docs/interfaz.md`. **Mejoras posteriores al cierre** (rama `mejora-rag-contextual`, PR #5; detalle en `docs/historial.md`): RAG con relevancia por similitud y fundamento por perfil, prórroga conforme al art. 71, hora local en la interfaz, asistente con respuestas puntuales y guía de uso, formulario de la política, tildes en etiquetas; `pytest -q` 470 passed, `pnpm run test` 63 passed, Playwright 26 passed |
| 5 | Pendiente | — | — | — |
| 6 | Cerrada (pendiente de unir a `main`) | 2026-11-01 | `pytest -q`: 571 passed; `pnpm run test`: 74 passed; Playwright: 28 passed; lint, typecheck y build sin errores | Se adelanta a la 5. Núcleo `verify_identity` y origen `EMAIL`; entrada de correo (`dsar.mail`, cola, palabras clave + Ollama, triaje); bandeja de salida con envío humano; portada = bandeja de solicitudes; generador y evaluación. Demo 200: 0 perdidos, 0 duplicados, 0 registros erróneos, 0 inyecciones registradas; reservado 12/24 (seguro pero conservador). Ver `docs/correo.md` |
