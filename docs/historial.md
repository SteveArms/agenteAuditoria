# Historial

## v5 — fase 0 (2026-10-21)

- Proyecto v5 creado en `agDerechosAUD/Interfaz/Interfaz` (en lugar de la ubicación sugerida
  `dsar-agente-v5`); rutas actualizadas en `AGENTS.md` y `CLAUDE.md`.
- Documentos del plan movidos a `docs/` (`contexto-agente-derechos.md`, `fases/`).
- Repositorio git, `.gitignore`, `.env.example` (heredado de v4) y `README.md`.
- Backend como paquete instalable `dsar` 5.0.0.dev0 (`backend/pyproject.toml`), subpaquetes vacíos
  `core`, `rag`, `assistant`, `services`, `storage`, `api`, `mcp` y prueba de humo.
- Referencias de comportamiento en `backend/tests/golden/`: 11 expedientes generados con el motor v4
  (4 solicitudes de `tests/fixtures/` y los 7 casos del catálogo) con fecha de recepción fija
  `2026-10-01`. Todas pasan el validador v4 y tienen el estado esperado.
- Proyecto anterior sin cambios (comprobado con SHA-256 de todos sus archivos antes y después).

## v5 — fase 1 (2026-10-21)

Núcleo determinista `dsar.core` portado desde `dsar_case.py` y `validate_case.py` de v4. Ver
[motor.md](motor.md).

- Módulos: `errors`, `states`, `calendar`, `profiles`, `policy`, `hashing`, `engine`, `procedures`,
  `render` y `validator`. Solo biblioteca estándar (con prueba). Sin lectura del reloj del sistema:
  `build_case` recibe `generated_at` como parámetro obligatorio.
- Configuración: `config/perfiles-jurisdiccion.json` (desde `tests/fixtures/policies.json` de v4) y
  `config/politica-organizacion.json` (copia exacta). Fixtures y referencias de `knowledge/` copiadas.
- **Referencias:** los 11 expedientes de `tests/golden/` se reproducen con igualdad exacta (JSON y
  borrador Markdown). No se regeneró ninguna referencia.
- **Mejoras legales calculadas** (antes solo documentadas): prórroga del art. 71, requerimiento de
  información adicional del art. 70 (estado `ON_HOLD` y desplazamiento de plazos al reanudar) y
  subsanación del art. 66.2 (propuesta de `CANCELLED` sujeta a decisión humana).
- **Decisión humana en el núcleo:** la regla de v4 (`app/service.py::decide_case`) pasa a
  `procedures.apply_human_decision`, ahora también para `CANCELLED`. Persistencia y handoffs quedan
  para la fase 3.
- CLI `python -m dsar.cli` con los escenarios `access`, `pending`, `erasure` y `pe-combined`. El modo
  interactivo de `demo/dsar_simulator.py` no se porta.
- 116 pruebas (`pytest -q`).

### Diferencias intencionales con v4

| Cambio | v4 | v5 | Motivo |
|---|---|---|---|
| Política con un plazo interno mayor que el legal | Se aceptaba con advertencia y motivo HITL «advertencias frente al perfil legal» | Error al cargar la política y en `build_case`; el motivo HITL desaparece | Criterio de la fase 1 e invariante 10 |
| Feriados | Lista plana en el perfil | Agrupados por año; un cómputo que llega a un año sin feriados falla con `CalendarError` | Evitar fechas incorrectas en 2027 sin calendario |
| Validador | — | Nuevas reglas: último evento = estado, estados de auditoría admitidos, `ON_HOLD` con suspensión, `CANCELLED` con decisión, prórroga válida; la decisión exige justificación | Cubrir las figuras nuevas |
| `source_hashes.policies` en la CLI | SHA-256 de `tests/fixtures/policies.json` | SHA-256 de `config/perfiles-jurisdiccion.json` | Nuevo archivo de perfiles |

Ninguna de estas diferencias afecta a las referencias: ninguna usa una política más larga que la ley
ni cruza de año.

## v5 — fase 2 (2026-10-21)

RAG híbrido y asistente portados de v4. Ver [rag-y-asistente.md](rag-y-asistente.md).

- `dsar.rag` en módulos (`corpus`, `lexical`, `dense`, `store`, `retrieve`, `evaluate`). Funciona sin
  el extra `dense` (BM25 con `fallback_reason`). Sobre el corpus de v4, TF-IDF y BM25 dan resultados
  idénticos a v4 en 109 consultas.
- `rag_store/` regenerado con `BAAI/bge-m3` (revisión `5617a9f6…`): 43 fragmentos, 1024 dimensiones.
- `dsar.assistant`:
  - alcance, filtro de evasión (reglas sin cambios), enrutador T1–T5, plazos sin expediente y hechos minimizados;
  - proveedores Ollama, Gemini y Claude Code con la interfaz `complete(...) -> LlmResult`;
  - `answer()` con el flujo completo. En T3, `draft` es la carta insertada en la estructura fija.
- Extra `dense` en `pyproject.toml` con versiones exactas. `.env.example` añade `OLLAMA_URL` y `OLLAMA_MODEL`.
- `SKILL.md`, las `tarea-*.md`, `demo-questions.md`, `organizacion-politica-interna.md` y
  `evals/evals.json` copiados. Los comandos de v4 se sustituyeron por los de v5.
- Mediciones de v4 tomadas ejecutando su código en una copia (`tests/fixtures/mediciones-v4.json`);
  `tests/assistant/test_measurements.py` impide retroceder.
- 248 pruebas con el extra `dense`; 235 + 13 omitidas sin él.

### Cambios respecto a la fase 1

- **Referencias del corpus RAG.** En la fase 1 se añadieron a `workflow-and-states.md` y
  `perfil-pe-ley29733.md` tablas sobre cómo calcula el motor la prórroga y la suspensión. Ese texto
  procedimental empeoraba la recuperación. Se movió a `tarea-plazos.md` (no indexada, como todas las
  `tarea-*.md`). Las referencias del corpus vuelven al texto de v4 con correcciones mínimas: estados
  humanos, feriados por año, ruta de los perfiles y rechazo de la política que alarga plazos.
- La sección «Prórroga, suspensión y subsanación» de `workflow-and-states.md` ya no existe; su
  contenido está en `tarea-plazos.md` y en `docs/motor.md`.

### Diferencias intencionales con v4

| Cambio | v4 | v5 |
|---|---|---|
| `executed_claims` | No detectaba el pretérito en primera persona | Detecta «ya eliminamos / ya le enviamos / ya corregimos…» con las mismas excepciones de negación y condición |
| `OLLAMA_URL` | Fija | Configurable, pero solo `127.0.0.1`, `localhost` o `::1` |
| Errores del proveedor | `LLMError` (en la nube con `entry`) | `LLMError` siempre con `entry`, también en Ollama y en el bloqueo de fugas |
| RAG BM25, reservado 2 | hit@3 0,800 | 0,667 (aceptado; ver `rag-y-asistente.md`) |
