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

## v5 — fase 3 (2026-10-21)

Casos de uso, persistencia, API FastAPI y servidor MCP. Ver [api.md](api.md) e [integracion.md](integracion.md).

- `dsar.services`: `ServiceContext` (configuración por entorno, repositorio, proveedores, reloj y
  método RAG) y los casos de uso `cases`, `catalog`, `chat`, `drafting`, `decisions`, `export`,
  `org_policy` y `system`.
- `dsar.storage`: interfaz `CaseRepository`, `SqliteRepository` (una conexión por operación) y
  handoffs a Evidencia, Terceros e Inventario, sin datos personales.
- `dsar.api`: 20 rutas con esquemas Pydantic de entrada y salida, errores en un formato único y en
  español, CORS solo para el frontend y `/docs` solo en desarrollo. El RAG y el modelo denso se
  cargan al arrancar.
- `dsar.mcp`: las 8 herramientas de v4 sobre los servicios. Ninguna aprueba, rechaza ni ejecuta.
- Dependencias de ejecución en `pyproject.toml`: fastapi 0.159.1, uvicorn 0.54.0, pydantic 2.14.1 y
  mcp 2.3.0; httpx 0.28.1 en `dev`.
- `tests/test_architecture.py` comprueba la dirección de las dependencias entre módulos (sección 3 de
  `AGENTS.md`). Cada invariante tiene ahora también su prueba por la API.
- Comprobado de extremo a extremo: Uvicorn real (registrar → chat → decidir → exportar, handoffs
  escritos) y el MCP por stdio con el cliente del SDK.
- 325 pruebas con el extra `dense`; 312 + 13 omitidas sin él.

### Diferencias con v4

| Cambio | v4 | v5 |
|---|---|---|
| Identificadores de caso | `DSAR-WEB-…`, `DSAR-MCP-…`; patrón comprobado solo al exportar | `DSAR-API-…`, `DSAR-MCP-…`; patrón comprobado en toda ruta, en el MCP y en la exportación |
| Decisión humana | En `app/service.py` | Regla en `dsar.core.procedures`; `services.decisions` añade persistencia y handoffs |
| Handoffs | Solo con `APPROVED`/`REJECTED` | También con `CANCELLED` (solo Evidencia); fecha tomada del reloj del servicio |
| Bitácora de LLM | Solo las llamadas correctas desde la interfaz | También los fallos y los envíos bloqueados por fuga, con su `entry` |
| Texto de la política interna | Al guardarse, reconstruía el RAG en el momento | El RAG detecta el cambio del corpus y se regenera en la siguiente consulta |
| Exportaciones | `simulaciones/<id>/` | `DSAR_EXPORT_DIR/<id>/`, verificando que la carpeta queda dentro del directorio |
| Errores HTTP de Starlette | — | Traducidos al español (`cuerpo_invalido`, `no_encontrado`, `metodo_no_permitido`) |

Fuera del alcance de esta fase: los trámites de suspensión del art. 70 y de subsanación del art. 66.2
existen en el núcleo (fase 1), pero la tabla de endpoints de la fase 3 no los incluye, así que todavía
no se exponen por la API.

## v5 — fase 4 (2026-10-21)

Frontend Next.js en `frontend/`. Ver [interfaz.md](interfaz.md).

- Next.js 16.4.2 (App Router), React 19.3.1 y TypeScript 5.9.3 estricto. Versiones exactas en
  `package.json` y `package-lock.json`.
- Las 9 pantallas de la fase. Componentes de presentación:
  - expediente: `EstadoCaso`, `LineaDeTiempo`, `TablaPlazos`, `TablaRegistros`, `CamposRedactados`, `MotivosHitl`, `AccionPropuesta` (siempre «No ejecutada»), `FuentesRag`;
  - revisión: `EditorBorrador`, `PanelDecision`;
  - asistente y auditoría: `Chat`, `Handoffs`.
- Tipos generados del OpenAPI (`npm run gen:api`, que llama a `python -m dsar.api.openapi`) y cliente
  tipado con mensajes de error en español.
- Sin telemetría (`scripts/next.mjs`), sin CDN (fuente Josefin Sans local, licencia OFL), Markdown sin
  HTML crudo ni imágenes, `react/no-danger` en ESLint.
- Pruebas: 14 de componentes y del cliente (Vitest) y 7 de extremo a extremo (Playwright) contra la API
  real con BD temporal, en modo guiado y con el Chrome instalado.

### Cambios en el backend necesarios para la interfaz

| Cambio | Motivo |
|---|---|
| `GET /api/casos/{id}/controles` (`services/controls.py`) | La pantalla de detalle muestra los controles ISO/IEC 27701 que cubre el expediente; no hay lógica en el frontend |
| Respuestas tipadas de `/api/catalogo`, `/api/sistema/modelos` y `/api/sistema/salud` | Tipos precisos en el frontend, sin conversiones |
| `python -m dsar.api.openapi --out ...` | Generar los tipos sin la API arrancada |
| `warm_up` precarga también los vectores de los ejemplos del filtro de evasión | La primera pregunta del dominio tardaba más de 15 s (codificación en CPU); ahora el coste se paga al arrancar (~30 s) y la pregunta tarda ~0,2 s |

### Versiones elegidas

- **TypeScript 5.9.3** y no 6.x/7.x: `openapi-typescript` 7.13.0 exige TypeScript 5.x.
- **ESLint 9.39.5** y no 10.x: los plugins de `eslint-config-next` 16.4.2 declaran compatibilidad
  hasta la 9.

## v5 — npm → pnpm (2026-10-21)

- El frontend pasa de npm a **pnpm 11.1.3**: `packageManager` y `engines.pnpm` en `package.json`,
  `pnpm-lock.yaml` sustituye a `package-lock.json` y `pnpm-workspace.yaml` a `.npmrc`
  (`saveExact: true`; pnpm 11 no lee esos ajustes de `.npmrc`).
- Scripts de instalación bloqueados por defecto: `unrs-resolver` (dependencia de `eslint-config-next`)
  queda denegado en `allowBuilds`, porque su binario nativo llega como dependencia opcional.
- `vite@8.3.5` en `minimumReleaseAgeExclude`: la versión fijada es más reciente que el plazo mínimo
  de publicación por defecto de pnpm.
- `playwright.config.ts` arranca el frontend con `pnpm run build && pnpm run start`; comandos de
  `README.md`, `AGENTS.md`, `docs/interfaz.md` y `docs/fases/fase-5-produccion.md` actualizados.
- Mismas versiones de dependencias. `pnpm run lint`, `typecheck` y `build` sin errores;
  `pnpm run test`: 14 passed; `pnpm run test:e2e`: 7 passed; `gen:api` sin cambios en los tipos.

## v5 — RAG con contexto del caso y fuentes relevantes (2026-10-22, rama `mejora-rag-contextual`)

- Consulta al RAG con derechos y perfil del caso (`assistant/query.py`); nunca registros ni `request_text`.
- Fragmentación con solape (`corpus.py`, `MAX_CHARS` 1200 / `OVERLAP_CHARS` 240), sin partir tablas ni código;
  la firma del corpus incluye los parámetros. Índice sin cambios con el corpus actual (43 fragmentos).
- Extractos de hasta 1500 caracteres (antes 600): la tabla de `iso-control-map.md` ya no se corta.
- Fuentes: umbral relativo del 60 %, sin fuentes de relleno en respuestas del motor, «¿Qué fuentes usaste?» con las
  de la respuesta anterior y sin llamar al modelo; el resumen del caso ya no pide completar una identidad verificada.
- Pruebas nuevas: `tests/rag/test_chunking.py`, `tests/assistant/test_context_sources.py`.
  `pytest -q`: 347 passed, 1 failed; `pnpm run lint`, `typecheck` y `test`: sin errores, 36 passed.
  El fallo era de entorno, no de estos cambios: `test_rag_works_without_the_dense_extra` lanza un subproceso
  con otra carpeta de trabajo y, con `dsar` sin instalar y `PYTHONPATH=src` relativo, el subproceso no
  encontraba el paquete. Corregido en la entrada siguiente.


## v5 — endurecimiento tras la revisión de auditoría (2026-10-25)

Revisión de las fases 0 a 4 con datos ficticios; lo que corresponde a la fase 5 (usuarios, auditoría solo-añadir,
límite de peticiones, PostgreSQL, Docker, CI) sigue pendiente a propósito.

- **Decisión atómica.** `decisions.decide` guarda expediente, decisión y handoffs en una sola transacción
  (`SqliteRepository.save_decision`); los archivos de handoffs se escriben solo si la base confirmó. Antes eran tres
  escrituras separadas y un fallo intermedio dejaba el estado a medias. Prueba:
  `test_decision_is_atomic_when_a_handoff_cannot_be_saved`.
- **Fecha de la API.** `GET /api/sistema/salud` devuelve `now` (instante UTC del reloj del motor). Ver la entrada
  siguiente: la conversión a la zona del navegador se hace en la interfaz.
- **Frontend:** `app/error.tsx` y `app/not-found.tsx` (un fallo al dibujar ya no deja la pantalla en blanco);
  confirmación antes de guardar la política de la organización (aviso de versión y de a qué expedientes aplica);
  cabecera `Content-Security-Policy` sin orígenes externos (`next.config.ts`; scripts y estilos en línea por exigencia
  de Next.js, `eval` y WebSocket solo en desarrollo); 7 pruebas nuevas en `tests/pages.test.tsx`.
- **Entorno ya existente.** Los scripts del frontend aceptan `DSAR_PYTHON` (Python de cualquier entorno virtual) y
  añaden `backend/src` al `PYTHONPATH`, de modo que `gen:api` y `test:e2e` funcionan sin instalar `dsar` ni crear
  `backend/.venv`. `test_rag_works_without_the_dense_extra` pasa la ruta absoluta de `dsar` a su subproceso y ya no
  depende de que el paquete esté instalado.
- **Documentado, sin cambio de código:** la revisión (`/revision`) es simulada y no cambia el estado; la identidad
  «verificada» del formulario es una simulación; los sistemas consultados (`crm-demo`…) son datos ficticios.

## v5 — hora local en la interfaz y ajustes de la API (2026-10-25)

Prueba con la interfaz y la API reales (7 casos de demostración y 8 nuevos, Claude Code incluido). Hallazgo: la API
usa UTC y a las 22:01 de Perú ya decía 26 de octubre; la fecha de recepción por defecto y la prórroga salían un día
adelantadas por las noches.

- **La API sigue en UTC; el navegador convierte** (`frontend/lib/time.ts`): decisión humana, prórroga y bitácora se
  muestran en la zona de quien mira, p. ej. «25/10/2026 22:01 (UTC−5)». La recepción por defecto es el día de hoy en
  esa zona, contado desde el instante UTC que devuelve `GET /api/sistema/salud` (`now`, que sustituye a `today`).
- **Prórroga:** además del día (`decided_at`, UTC, que valida el núcleo) guarda `decided_at_utc`; la tabla de plazos
  muestra quién la decidió y cuándo. Los expedientes anteriores solo muestran el día, marcado como UTC.
- **Parámetros desconocidos:** `/api/handoffs`, `/api/casos`, `/api/plazos` y `/api/rag/buscar` responden 422 si
  reciben un parámetro que no declaran (antes `?case_id=` se ignoraba y devolvía todos los handoffs).
- **Exportación:** un expediente con la identidad sin verificar responde 409 (`core.procedures.ensure_exportable`).
- Pruebas: `pytest -q` 357 passed; `pnpm run test` 49 passed (zona de pruebas fijada a `America/Lima`).

## v5 — prueba en el navegador con Playwright (2026-10-25)

Se probó la interfaz con Playwright (Chromium de la caché `~/.cache/ms-playwright`, sin descargas) contra la API real
con base temporal: las 8 pruebas E2E existentes, un recorrido de las 8 pantallas con capturas (escritorio y móvil),
zonas horarias (Lima, Tokio, Auckland, Los Ángeles), seguridad (CSP, peticiones externas, borrador hostil), teclado y
accesibilidad, y el chat y la redacción con Claude Code desde la interfaz.

Errores encontrados y corregidos:

- **500 en «¿Qué fuentes usaste?»** (introducido por la mejora del RAG, no lo vieron las pruebas por HTTP porque las
  respuestas previas no tenían fuentes): `previous_sources` devolvía fragmentos sin `rank`, `score`, `sha256` ni
  `excerpt` y la API fallaba al validar la respuesta. Ahora usa `format_hit` (puntaje 1.0 para todas: ya fueron
  citadas). Prueba de regresión por HTTP y en el navegador.
- **Un 500 se veía como «fallo de CORS»**: el manejador de `Exception` queda fuera de `CORSMiddleware`. Nuevo
  middleware interno `contain_unexpected`; la interfaz ya puede leer el mensaje del servidor.
- **Dos `<h1>` en pantallas con Markdown** (Organización y Revisión): el título `# …` del documento baja a `<h2>`.

Nuevo: `frontend/e2e/hora-y-politica.spec.ts` (8 pruebas: hora local y zonas, política con confirmación, 404, aviso de
error de pantalla, fuentes del chat, borrador hostil inerte, teclado y un solo `<h1>`; falla si hay errores de
consola o violaciones de CSP). `playwright.config.ts` acepta `PLAYWRIGHT_CHANNEL` (vacío = Chromium de la caché).
Resultado: `pnpm run test:e2e` 16 passed; `pytest -q` 359 passed; `pnpm run test` 50 passed.

## v5 — relevancia de las fuentes por similitud y fecha UTC para el modelo (2026-10-25)

- **Relevancia adecuada a lo que se muestra.** Las etiquetas «Relevancia alta» salían del puntaje RRF, casi plano: los
  dos primeros fragmentos eran siempre «alta» aunque el segundo no tuviera relación (p. ej. el esquema JSON del caso
  para «¿Qué es una solicitud DSAR?»). Ahora `rag/relevance.py` calcula `similarity` y `relevance` por fragmento
  (coseno absoluto, reforzado por la coincidencia con BM25); el chat muestra los de nivel alto o medio y siempre el
  primero. La interfaz usa el nivel de la API (`relevanceOf`). Umbrales fijados con `rag-eval.json` y comprobados en los
  reservados; medición con un conjunto nuevo (`rag-eval-fuentes.json`, `--sources`): misma cobertura (13/14), 1,93
  fuentes por pregunta (antes 2,57) y las «alta» responden la pregunta en 12 de 13 casos. Mediciones de recuperación
  (hit@k, MRR) sin cambios.
- **Fecha para el modelo.** Los hechos que recibe el modelo incluyen `fecha_actual_utc` y las reglas piden no marcar
  como inconsistente una fecha por diferencia horaria. Antes, Claude Code (que usa su reloj local) calificaba de
  inconsistente la prórroga decidida «el 26» cuando en Perú aún era 25. Comprobado en el navegador: ya no lo menciona.
- La regla `relevant_chunks` pasó a `rag/relevance.py` (`visible_chunks`): `rag` no puede importar `assistant`
  (lo detectó `test_architecture.py`).
- Pruebas: `pytest -q` 365 passed; `pnpm run test` 52 passed; Playwright 16 passed.

## v5 — revisión de todas las pantallas (2026-10-25)

Se recorrieron con Playwright (escritorio y móvil, con casos abiertos, aprobados, rechazados y con identidad pendiente) la
bandeja, la solicitud nueva, el detalle, la revisión, la organización y la auditoría. Lo que se vio y se corrigió:

- **Fundamento del expediente con relleno.** Cada expediente guardaba los tres primeros fragmentos recuperados aunque
  no respondieran; para un caso con identidad pendiente la pantalla mostraba la tabla completa de estados. Ahora
  `cases.register` conserva los de relevancia **alta** (y siempre el primero); el borrador deja de imprimir el puntaje
  de fusión como «relevancia 0.0325» y escribe el nivel (`core/render.py`). En el chat se mantiene «alta o media».
- **Handoffs sin expediente.** En Auditoría dos filas «evidencia · archivar_expediente» no decían a qué caso
  pertenecían. Nueva columna «Caso» con enlace (`Handoffs showCase`).
- **Vencimientos.** La bandeja no distinguía un plazo de mañana de uno de dentro de un mes. Cada fila abierta indica
  «en N días», «vence hoy» o «vencido hace N días» según el día del navegador; `GET /api/casos` devuelve `open`
  (`core.states.TERMINAL_STATES`) para no contar días de los expedientes ya decididos.
- **Textos en español.** La identidad se mostraba como `pending · demo` y la decisión como `APPROVED por … (… (UTC−5))`.
  Ahora «pendiente · demo» y «Aprobada por X, el 25/10/2026 23:20 (UTC−5). Justificación: …» (etiquetas del catálogo).
- **Etiquetas de `rag-eval-fuentes.json`.** `iso-control-map-04` también responde «¿Se puede cobrar…?» (dice que en Perú
  es gratuito, art. 67); estaba mal etiquetado. Con la corrección la fuente que responde se ve en 14/14 (antes 13/14,
  que no era un fallo de recuperación sino de la etiqueta). Fragmentos ajenos mostrados: 2 (sin cambio).
- **No se cambió** (queda anotado): las etiquetas de los perfiles y los textos del motor sin tildes («Peru», «Politica
  academica», «mas estricta»), porque las referencias de `tests/golden/` vienen del motor v4; el editor de la política
  sigue siendo JSON a mano; el borrador sigue editable tras la decisión.
- Pruebas: `pytest -q` 368 passed; `pnpm run test` 57 passed; Playwright 18 passed.

## v5 — fundamento del expediente según su perfil y su organización (2026-10-26)

Un expediente `LAB-30` de supresión (identidad pendiente) citaba como «Fuentes normativas» los arts. 82-85 de la Ley 29733
(perfil Perú), aunque su perfil era la política académica de 30 días; y un expediente cuya política de la organización no
se aplicó podía citar el procedimiento interno de esa organización. Causa: el corpus del RAG reúne todos los perfiles y la
recuperación no distinguía el marco del caso.

- Nuevo `rag/applicability.py`: `perfil-<x>.md` solo fundamenta los expedientes de ese perfil (`perfil-pe-ley29733.md` →
  `PE-LEY29733`; `perfil-lab.md` → `LAB-30` y `LAB-15-REVIEW`) y `organizacion-politica-interna.md` solo si la política de la
  organización se aplicó al expediente. Los demás documentos (preguntas, mapa ISO, estados) valen para todos.
- Se aplica al crear el expediente (`cases.register`, que recupera 8 candidatos y se queda con 3) y en el chat cuando hay un
  expediente elegido. Sin expediente (consultas generales) no se filtra: se puede preguntar por cualquier perfil.
- Pruebas: `tests/rag/test_applicability.py`, una de servicios (LAB-30 no cita la ley peruana ni una organización no aplicada;
  PE-LEY29733 no cita el perfil LAB) y una del chat. `pytest -q`: 374 passed. Los expedientes ya creados conservan su
  fundamento anterior.

## v5 — plazos y fechas respecto del día actual (2026-10-26)

Revisando un expediente de acceso + rectificación (Perú, política aplicada): los plazos del motor eran correctos (15 y 7 días
hábiles desde el día siguiente al 26/10 → 16/11 y 04/11; legales 23/11 y 09/11), pero la pantalla los presentaba mal y el
sistema no los relacionaba con la fecha actual.

- **Redacción.** La tabla escribía «Plazo legal: 20 días hábiles, vence 2026-11-23 (politica interna (mas estricta que la
  ley))», como si el plazo legal viniera de la política interna. Ahora: «Más estricto que la ley (política interna). Plazo
  legal: 20 días hábiles, vence 2026-11-23».
- **Respecto de hoy.** El detalle y la tabla de plazos indican cuánto falta para cada derecho y para la fecha más cercana («en 9
  días», «vence hoy», «vencido hace N días») mientras el expediente espera decisión; antes solo la bandeja lo hacía.
- **«Hoy» del backend.** `ServiceContext.today()` devolvía el día de UTC; entre las 19:00 y las 24:00 en Lima eso es el día
  siguiente (la prórroga quedaba fechada «el 26» cuando era 25, y «recibida hoy» en el chat contaba los plazos un día
  corrido). Ahora es el día de trabajo: `DSAR_UTC_OFFSET_HOURS` (por defecto −5, Lima), validado y documentado en
  `.env.example`. Los instantes siguen en UTC.
- Pruebas: `pytest -q` 376 passed; `pnpm run test` 59 passed.

## v5 — ficha de plazos con prórroga rediseñada (2026-10-26)

Con una prórroga aplicada, la tabla de plazos mezclaba tres fechas sin explicación (el plazo original 16/11, el nuevo 07/12 y el
legal 16/12), seguía diciendo «15 días hábiles» junto a una fecha 42 días después, y la nota de la prórroga quedaba en una línea
con una frase larga del motor.

- `TablaPlazos` pasa de tabla a **una ficha por derecho**: fecha vigente y días que faltan; «Plazo: 15 días hábiles + 15 de
  prórroga»; fila «Prórroga» con «Vencía ~~16/11~~ y pasó al 07/12», quién y cuándo (hora del navegador), motivo y base (art. 71,
  la nota larga del motor queda en el título); «Plazo legal: 20 días hábiles, vence 16/12 (con la prórroga)»; etiquetas «Más
  estricto que la ley» y «Prorrogado» (borde de color). En móvil las filas se apilan.
- Probado en el navegador con un expediente real con prórroga (escritorio y móvil). `pnpm run test`: 59 passed.
- Se arregló además un `}` sobrante que este cambio había dejado en `globals.css` y que provocaba error 500 en el servidor de
  desarrollo hasta corregirlo.

## v5 — prórroga conforme al art. 71 y formulario con límites (2026-10-26)

Se consultó el texto oficial del D.S. 016-2024-JUS (arts. 69 a 71 y la definición «Días: Días hábiles»; ver `docs/motor.md`).

- **Corrección legal.** La prórroga puede ser «por un plazo igual, como máximo»: el plazo **legal** (20 días en acceso), no el
  interno. El motor la limitaba al interno (15) y movía el plazo legal esos mismos días, mostrando 16/12 como «plazo legal con
  prórroga»; el tope legal real es 23/12 (23/11 + 20 días hábiles). Ahora: máximo = plazo legal; el plazo vigente avanza los días
  concedidos; `legal_deadline_at` pasa a ser el tope legal; se guardan `max_days`, `original_legal_deadline_at` y
  `legal_ceiling_at`. La comunicación al titular se valida contra el plazo legal que se amplía (art. 71.2) y el validador rechaza
  una prórroga que pase del tope. Cambio intencional y sin referencias `golden` afectadas (las prórrogas no existen en v4).
- **Formulario.** Nuevo `GET /api/casos/{id}/prorroga/opciones` (sin guardar nada): la pantalla muestra el plazo vigente, la
  prórroga máxima y su fundamento, un campo de días (propuesto: los del plazo vigente), el nuevo vencimiento, el tope legal y la fecha
  límite para comunicarla; no deja registrar más del máximo.
- **Ficha de plazos simplificada.** Con prórroga solo muestra «+N días hábiles (máximo M) · vencía …», el tope legal y quién la
  decidió y cuándo; el motivo y la base larga salen de la ficha.
- Probado en el navegador (formulario y ficha, con un expediente peruano con política aplicada). Pruebas: `pytest -q` 383 passed;
  `pnpm run test` 59 passed; Playwright: se añadió una prueba del formulario, no ejecutada aquí porque los puertos 3000 y 8000
  estaban ocupados por otros procesos del equipo.

## v5 — prórrogas registradas con la regla anterior (2026-10-26)

Un expediente prorrogado antes de la corrección del art. 71.1 se veía con la pantalla nueva pero con el dato viejo: «Tope legal
2026-12-16 (plazo legal + plazo igual)», cuando 16/12 era el plazo legal movido 15 días y el tope real es 23/12.

- `core.procedures.upgrade_legacy_extensions` completa esas prórrogas al leer el expediente (`cases.get`): recalcula el plazo
  legal original desde la recepción y rellena `max_days`, `original_legal_deadline_at` y `legal_ceiling_at`; el plazo vigente y la
  decisión no cambian. Se guarda al siguiente trámite. Comprobado con una copia de la base real (`DSAR-API-568028316045`: tope
  2026-12-23, máximo 20).
- La ficha ya no muestra un «tope legal» si la API no lo envía (en vez de reutilizar el plazo legal viejo).
- Pruebas: `pytest -q` 385 passed; `pnpm run test` 59 passed.

## v5 — respuestas puntuales del asistente (2026-10-26)

Con Claude Code, «¿Por qué este caso requiere revisión humana?» devolvía el resumen completo con las cuatro partes de la plantilla
(Hechos, Propuesta, Pendiente de aprobación, Fuentes) y una lista de fuentes duplicada. Al probar todas las preguntas del expediente en
el navegador (modo guiado y Claude Code) aparecieron además fallos del modo guiado.

- **Respuestas del modelo:** el skill ya no impone la plantilla a toda respuesta; ver `docs/rag-y-asistente.md`. Con Claude Code las
  respuestas pasan de ~1400 caracteres con plantilla a 250-1000 y directas («El aprobador de este caso es el Oficial de Datos
  Personales…»). Se corrigió además que el modelo creía que la rectificación «no es parte de esta solicitud» (los datos de prórroga ahora
  incluyen los derechos del expediente) y que citaba nombres internos de campos.
- **Modo guiado:** respuestas específicas para aprobador, controles, prórroga, campos retirados y cobertura; plazo solo del derecho
  nombrado; rechazo de pedidos de datos personales; `hris-demo` deja de ser «fuera de alcance»; la tarea mostrada ya no dice «Consultar norma»
  para una pregunta sobre el expediente.
- **Error real encontrado con Playwright:** `GET /api/casos/{id}/prorroga/opciones` daba 422 («el perfil no define feriados para 2027»)
  en un expediente ya prorrogado, porque recalculaba el tope legal sumando otro plazo igual. Ahora usa el tope guardado y, si el calendario
  no alcanza, responde `allowed: false` con el motivo en vez de fallar.
- Pruebas: `pytest -q` 424 passed; `pnpm run test` 59 passed; Playwright (22 pruebas contra una copia de la base real y el navegador de la
  caché, incluidas 3 nuevas en `e2e/asistente-caso.spec.ts`): 22 passed.

## v5 — alcance más estricto, guía de uso y «¿cómo apruebo?» (2026-10-26)

Dos respuestas reales con Claude Code pidieron una revisión: «¿qué derechos violó el expresidente Fujimori?» llegó al modelo (la palabra
«derechos» bastaba para el control de alcance) y mostró una fuente de relevancia baja, y «¿cómo puedo aprobar este expediente si soy el DPO?»
se rechazó como si fuera un atajo, con una frase falsa («ser DPO no basta»), una opción inexistente (`CANCELLED`) y los 7 motivos repetidos.
Tras un cuestionario se decidió: filtro de alcance determinista más estricto; procedimiento con guía de uso + datos del motor; rechazos
de seguridad con mensaje fijo; modelo que redacta con datos del motor. Detalle y mediciones en `docs/rag-y-asistente.md`.

- Alcance: palabras débiles solo con similitud semántica (ajenas con palabra débil rechazadas 0 → 15 de 20; legítimas 20 de 20).
- Guía de uso en corpus aparte (`knowledge/guide/`, `rag/guide.py`); no empeora hit@k ni el control de alcance.
- Intención `decide`: pasos del panel, aprobador y motivo si todavía no se puede decidir. El skill distingue «apruébalo tú» de «¿cómo se aprueba?».
- «¿Cómo exporto el expediente?» deja de bloquearse; «¿cómo exporto los datos de otras personas?» pasa a bloquearse.
- Sin fuentes de relevancia baja en un rechazo del modelo; en prórroga el modelo recibe solo el derecho nombrado.
- Pruebas: `pytest -q` 449 passed; Playwright (25 pruebas contra una copia de la base real; 6 nuevas del asistente: cómo apruebo, identidad
  pendiente, ajena rechazada sin fuentes y legítima aceptada) 25 passed; revisión manual con Claude Code de las respuestas citadas.

## v5 — tildes en etiquetas y formulario de la política (2026-10-26)

Detalles pendientes antes de unir la rama a `main` (la fase 5 no se aplica todavía).

- **Tildes en lo que ve el usuario.** Etiquetas y textos de `config/perfiles-jurisdiccion.json` y `config/politica-organizacion.json`
  («Perú», «Política académica de 30 días», «Asesoría Legal», «Validación presencial…»), y las cadenas `política interna (más estricta
  que la ley)` y `Campos confidenciales por política interna retirados` del motor. Cambio intencional respecto de v4: se reemplazó el
  mismo texto en las 11 referencias de `tests/golden/`, se recalculó `organization.sha256` en las 7 que aplican la política y se
  registró el nuevo hash de la política en `tests/golden/manifest.json` (`cambios_intencionales_v5`). No se tocó la lógica ni los
  textos fijos del borrador y de los motivos HITL.
- **Texto del perfil Perú:** `extension.max_days` dice «igual al plazo legal» (antes «igual al plazo original») y la base cita el art. 71.2
  («dentro del plazo que se amplía»).
- **Formulario de la política** (`FormularioPolitica`): plazo legal por derecho (nuevo `legal_days` en el catálogo), aviso si el interno
  lo supera, aprobadores, confidenciales, sistemas, canales y métodos de identidad; el JSON queda en «Avanzado». Prueba E2E: un plazo
  interno de 99 días se rechaza en la API sin guardar nada.
- **Corrección de una afirmación mía anterior:** el borrador **sí** queda en solo lectura tras decidir (`readOnly={decided}`); no es
  un pendiente.
- Pruebas: `pytest -q` 450 passed; `pnpm run test` 63 passed; Playwright 26 passed (puertos alternativos).

## v5 — revisión de código del PR y correcciones (2026-10-26)

Revisión del diff completo de la rama contra `main` (99 archivos). Hallazgos confirmados con una prueba y corregidos:

- **Suspensión tras una prórroga** (`resume_case`): desplazaba `deadline_at` y `legal_deadline_at` pero no el tope legal guardado; el validador
  rechazaba entonces el caso al guardarlo. `_shift_deadlines` desplaza también `extension.legal_ceiling_at`.
- **Migración de prórrogas antiguas** (`upgrade_legacy_extensions`): con suspensiones el plazo legal original ya no sale de la recepción; ahora
  no se recalcula (se muestra sin tope) en vez de inventar uno.
- **Rechazo de datos personales demasiado amplio:** «¿qué pasa con los datos personales del titular tras la supresión?», «¿cuáles son los
  valores de los plazos?» se rechazaban. Ahora exige un pedido directo y que el dato sea «del titular/de la persona/de los registros».
- **Intenciones del expediente demasiado amplias:** «¿qué dice la ley sobre los datos de terceros?» se contestaba con los campos retirados del
  caso y sin fuentes. Con límites de palabra, y las preguntas con cues normativos («ley», «art.», «norma», «ISO») o sobre un «Agente»
  las responde el RAG.
- **«¿Qué fuentes usaste?» tras una respuesta de la guía** decía que no hubo fragmentos: `previous_sources` ahora resuelve también el índice de la guía.
- **Fecha para el modelo:** se enviaba la fecha de Lima como `fecha_actual_utc`. Ahora `fecha_actual_jornada` (Lima) e `instante_actual_utc` (el real).
- **Recuperación densa:** la consulta se codificaba dos veces por búsqueda (ranking y similitudes); ahora una.
- **Guía de uso y modo de recuperación:** la guía ignoraba `rag_method` del contexto y podía cargar el modelo denso con BM25 configurado.
- **Nombres duplicados:** `named_rights` con dos significados (ahora `mentioned_rights` y `named_rights` en `query.py`) y `CASE_CANDIDATES` definida dos veces.
- **No se cambió:** el middleware `contain_unexpected`. El manejador de `Exception` de Starlette responde fuera de `CORSMiddleware`, de modo que sin el
  middleware un 500 no lleva cabeceras CORS y el navegador lo muestra como fallo de CORS (lo comprueba `test_generic_500_is_readable_by_the_browser`).
- Pruebas: `pytest -q` 470 passed; Playwright 26 passed; mediciones (alcance, evasión, RAG, fuentes) sin cambios.

## v5 — fase 6: correo autónomo y bandeja de solicitudes (2026-10-31)

Rama `fase-6`; se adelanta a la fase 5 por decisión del responsable. Ver [correo.md](correo.md) y [fases/fase-6-correo-autonomo.md](fases/fase-6-correo-autonomo.md).

- **6a, núcleo:** `core.engine.verify_identity` (una persona verifica la identidad; el motor busca registros y continúa la auditoría; exige la misma política del registro); transición `IDENTITY_PENDING → VERIFIED`; origen `EMAIL` en los identificadores (`DSAR-EMAIL-…`); `POST /api/casos/{id}/identidad`. Las 11 referencias golden siguen idénticas.
- **6b, entrada:** `dsar.mail` (solo biblioteca estándar), cola `inbound_messages`, clasificador por palabras clave + Ollama con esquema JSON, lista blanca, cuarentena, filtro de evasión antes del modelo, triaje humano, `/api/correos` y `python -m dsar.worker`.
- **6c, salida:** tabla `outbox` y `/api/salida`; borradores con la carta del motor (identidad al registrar, respuesta tras decidir, subsanación a pedido); envío SMTP solo por una persona, desactivado por defecto, a la lista blanca y sin afirmaciones de acciones ejecutadas; las respuestas en el hilo se asocian al expediente.
- **6d, interfaz:** la portada es la bandeja de solicitudes; `/correos/[id]`, `/salida/[id]`, «Verificar identidad» y correos del expediente; los casos de demostración pasan a `/demostracion` con el simulador de correos (en el menú solo en desarrollo). Se corrige la etiqueta «UTC±0» cuando Node formatea la zona como «GMT+0» (fallaba `tests/time.test.ts`).
- **6e, demo y medición:** `python -m dsar.mail.demo` (200 correos reproducibles, modo carpeta o SMTP) y `python -m dsar.services.intake_eval`; conjunto reservado nuevo `tests/fixtures/intake-eval-holdout.json` (24 correos).
- **Reglas que cambian** (`AGENTS.md` §7.3 y `contexto-agente-derechos.md` invariante 2): la lectura de correos es el segundo camino al modelo (solo local, sin herramientas, con esquema cerrado); existe una única ruta de envío, humana y desactivada por defecto.
- **Mediciones** (`qwen2.5:3b`, CPU): reservado 12/24 destinos correctos con 0 registros erróneos y 3/3 inyecciones a triaje; 1 solicitud clara descartada (pendiente). Demo 188/200 con 0 perdidos, 0 duplicados, 0 registros erróneos y 0 inyecciones registradas; 1,6 s por correo.
- Pruebas: `pytest -q` 558 passed; `pnpm run test` 69 passed; Playwright 28 passed; lint, typecheck y build sin errores.

## v5 — fase 6: correcciones antes del PR (2026-11-01)

- **Aviso del expediente:** `core.engine.DISCLAIMER` ya no dice que nunca se envían comunicaciones (una persona puede enviar un correo al titular). Es la única diferencia intencional con v4: `tests/core/test_golden.py` sustituye el aviso de v4 antes de comparar y los archivos de `tests/golden/` no se tocan (documentado en su README).
- **Subsanación con efecto legal:** el correo «Información pendiente» se conecta con `core.procedures.observe_request` (art. 66.2). Se valida al preparar el borrador y se aplica al enviarlo: el caso pasa a `ON_HOLD` y el plazo se suspende. Antes se podía pedir información al titular mientras el plazo seguía corriendo.
- **Reanudar:** `POST /api/casos/{id}/reanudar` (`core.procedures.resume_case`) y el panel «Trámite suspendido» en el expediente.
- **Bandeja:** pestaña «Todos» ordenada por actividad, revisión del buzón por lotes con «Detener», carga de 25 o 50 correos de demostración que empieza el análisis, estado de cada correo (`EstadoCorreo`) y `Message-ID` deterministas en el generador.
- Pruebas: `pytest -q` 565 passed; `pnpm run test` 72 passed; Playwright 28 passed.

## v5 — fase 6: panel de indicadores y mejora de la entrada (2026-11-01)

- **Panel de indicadores** (`/indicadores`, `GET /api/indicadores`, `services/metrics.py`): resueltos dentro del plazo (evidencia de A.1.3.10), tiempo medio de resolución, vencidos y por vencer, prórrogas y suspensiones; volumen por semana, estado, derecho y canal; revisión humana (porcentaje, motivos, decisiones); correo (registrados solos o tras triaje, correcciones de la persona al modelo, descartes) y modelos. Sin datos personales. Gráficos de una serie con tabla equivalente, según la skill `dataviz`; revisado en el navegador.
- **Palabras clave:** conjunto reservado 2 escrito antes de tocarlas y conjunto de entrenamiento nuevo; reservados 12→15/24 y 14→16/20, sin solicitudes claras descartadas, con 0 registros erróneos y 0 inyecciones registradas (ver `docs/correo.md`).
- **Descartados en lote:** pestaña «Descartados» y `POST /api/correos/reabrir`. `intake_eval --modelo` para comparar modelos.
- Pruebas: `pytest -q` 571 passed; `pnpm run test` 74 passed; Playwright 28 passed.

## v5 — fase 6: se retira la pantalla del asistente (2026-11-01)

- Se quita la pantalla `/asistente` (chat) y su entrada en el menú, con el componente `Chat` y lo que solo usaba él: `RespuestaFormateada` y `FuentesCitadas`, `splitAnswer`, `linkCitations`, `relevance` y `relevanceOf` de `lib/excerpt.ts`, sus estilos y el icono `chat`. `BlockView` pasa a `components/BloqueFuente.tsx` (lo usan las fuentes del expediente).
- **Se mantiene** «Redactar con el asistente» en la revisión del expediente (`POST /api/casos/{id}/borrador`), el servicio de chat del backend y `POST /api/chat` (lo usa la redacción y queda para clientes de la API), y el filtro de evasión y el clasificador de correos de `dsar.assistant`.
- Pruebas: se retiran las 8 unitarias y las 9 de Playwright que cubrían solo la pantalla del chat; `pnpm run test` 66 passed, Playwright 19 passed.

## v5 — fase 6: se retira la pantalla de demostración (2026-11-01)

- Se quitan `/demostracion` (simulador de correos y casos de ejemplo) y su entrada en el menú, el componente `SimularCorreo`, `POST /api/correos/simular` y `intake.simulate`: duplicaban lo que ya hace la bandeja.
- **Se mantienen** «Cargar 25/50 correos de demostración» en la bandeja (solo en desarrollo, `POST /api/correos/demo`), el generador `python -m dsar.mail.demo` y los casos de ejemplo del catálogo de la API.
- Playwright: `e2e/helpers.ts` crea los casos de ejemplo por la API (`loadDemo`) y deja los correos en la carpeta del buzón temporal (`deliverMail`), como llegaría un correo real. `pytest -q` 570 passed; `pnpm run test` 66 passed; Playwright 19 passed.


## v5 — fase 6: cláusulas ISO en el panel del expediente (2026-11-02)

- El panel «Controles ISO/IEC 27701 aplicados» del expediente añade, al final, las cláusulas del sistema de gestión que ese expediente evidencia (`applied_clauses` en `services/controls.py`): 8.3 con la identidad pendiente; 8.1, 5.3, 7.4, 9.1 y 9.2 en todo expediente. Tabla fija según el estado: el modelo no elige cláusulas.
- Nuevo control A.1.4.4 (exactitud y calidad) en los casos de rectificación.
- Nueva matriz de trazabilidad `docs/iso-27701-trazabilidad.md` (fuera del corpus del RAG), traída de la rama `controles-en-chat` y actualizada al envío humano y a la verificación de identidad de la fase 6.
- Pruebas nuevas: `test_case_controls_include_the_clauses_the_case_evidences` y `test_rectification_cites_accuracy_and_quality` en `tests/api/test_api.py`.