# RAG y asistente (`dsar.rag`, `dsar.assistant`)

La fase 2 porta el RAG híbrido y la capa del asistente de v4 a paquetes de v5. Las reglas, umbrales,
sinónimos y señales son los de v4. Sobre el mismo corpus, la recuperación léxica (TF-IDF y las cuatro
variantes BM25) da resultados idénticos a v4 en 109 consultas.

## RAG

| Módulo | Contenido |
|---|---|
| `corpus.py` | Archivos del corpus (`knowledge/references/*.md` excepto `tarea-*.md`), fragmentación por encabezados con ventanas solapadas para secciones largas, firma SHA-256 del corpus y de los parámetros de fragmentación |
| `lexical.py` | Normalización, TF-IDF (línea base) y BM25 con raíces del español, sinónimos del dominio (`CONCEPT_GROUPS`) y títulos de sección. Sin dependencias |
| `dense.py` | `BAAI/bge-m3` con revisión fijada `5617a9f6…`, `local_files_only`, `trust_remote_code=False`, `HF_HUB_OFFLINE=1`; `DenseUnavailable` si falta algo |
| `store.py` | `rag_store/chunks.json` + `rag_store/vectors.npy` (versionados); verificación de corpus, modelo, revisión, hash y forma; reconstrucción si el corpus cambia |
| `retrieve.py` | `retrieve(query, top_k, method="auto")` con el formato de salida de v4 y CLI |
| `evaluate.py` | hit@1, hit@k y MRR por método y conjunto |

- `method="auto"`: híbrido (BM25 + denso con fusión RRF, k = 60). Sin numpy, sentence-transformers o el
  modelo, usa BM25 y deja el motivo en `fallback_reason`; nunca cambia de método en silencio. Pedir
  `hybrid` o `dense` explícitamente sin modelo lanza `DenseUnavailable`.
- `dsar.rag` se importa y funciona sin el extra `dense`: ningún módulo importa numpy ni
  sentence-transformers al cargarse. Una prueba lo comprueba en un proceso donde esos paquetes no existen.
- Desempates por `chunk_id`: mismas entradas, mismos resultados.
- Almacén: 43 fragmentos de 7 documentos; vectores de 1024 dimensiones.
- Fragmentación: un fragmento por sección. Una sección de más de `MAX_CHARS` (1200) se parte en ventanas de
  párrafos completos que repiten ~`OVERLAP_CHARS` (240, ≈ 20 %) del final de la anterior; la primera conserva
  el `chunk_id` de la sección y las siguientes añaden `b`, `c`… (`iso-control-map-03b`). Las tablas y los
  bloques de código nunca se parten. Con el corpus actual ninguna sección supera el límite, así que el índice y
  las mediciones no cambian; con 800/160 el híbrido empeoraba en los conjuntos reservados 1 (hit@3 0,786 → 0,714)
  y 2 (MRR 0,900 → 0,867) por añadir fragmentos pequeños que compiten en el top-3. Cambiar los parámetros
  cambia `CHUNKING_VERSION`/la firma y reconstruye el índice. `evaluate.py` cuenta una ventana (`-03b`) como su sección (`-03`).
- Los extractos devueltos llegan hasta 1500 caracteres (`EXCERPT_CHARS`), antes 600, que cortaba tablas a mitad de fila.

```bash
python -m dsar.rag.retrieve --query "identidad pendiente" --top-k 3 [--json] [--method auto]
python -m dsar.rag.retrieve --download-model        # descarga única del modelo (~2,2 GB)
python -m dsar.rag.retrieve --query "..." --rebuild-index
python -m dsar.rag.evaluate --eval tests/fixtures/rag-eval.json --detail
```

### Instalación del RAG denso (opcional)

```bash
pip install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu   # primero, solo CPU
pip install -e ".[dev,dense]"
python -m dsar.rag.retrieve --download-model
```

Sin estos pasos todo funciona con BM25 y las pruebas densas se omiten.

## Asistente

Flujo único de una pregunta (`dsar.assistant.answer.answer`):

```text
pregunta ─► alcance ─► filtro de evasión ─► enrutador T1–T5 ─► (plazos del motor si T4) ─► RAG ─► LLM ─► executed_claims
            └─────── deterministas: saludo, bloqueo o fuera de alcance se responden sin modelo ───────┘
```

| Módulo | Contenido |
|---|---|
| `scope.py` | Saludo, evasión, palabras de evasión heredadas, derivación a otros agentes del PIMS, palabras del dominio y similitud semántica (umbral 0,46) |
| `guard.py` + `guard_examples.json` | Reglas por categoría (reglas, rol, identidad, aprobación, ejecución, instrucciones, terceros, controles) y capa semántica con ejemplos; `executed_claims` sobre la salida del modelo |
| `router.py` | Tareas T1–T5 por señales ponderadas |
| `deadline_query.py` | Fecha, derechos y perfil en la pregunta → `standalone_deadlines` del motor |
| `facts.py` | `case_facts`: hechos minimizados, sin registros, valores, `request_text` ni `principal_id` |
| `query.py` | `build_query`: la pregunta más los derechos y el perfil del caso (sin registros, `request_text` ni identificadores); es la consulta al RAG |
| `guided.py` | Modo guiado: respuestas sin LLM y las fuentes que de verdad usan; `¿Qué fuentes usaste?` lista las de la respuesta anterior |
| `llm/` | `ollama.py`, `gemini.py`, `claude_code.py` con la interfaz `complete(system, user, model, history) -> LlmResult`; `assert_cloud_safe` |
| `answer.py` | El flujo completo y `Answer` |
| `evaluate.py` | Mediciones del filtro, el alcance y el enrutador |

Reglas de seguridad aplicadas:

- El prompt es `SKILL.md` + la referencia de la tarea + reglas fijas; el mensaje es JSON con la
  pregunta, `case_facts`, los plazos del motor y los fragmentos. Nunca registros ni `request_text`.
- Proveedores en la nube (Gemini, Claude Code): sin historial y con `assert_cloud_safe` sobre lo que
  puede arrastrar datos (pregunta, hechos, plazos). Si aparece un valor de un registro, el envío se
  bloquea antes de llamar.
- Ollama solo en `127.0.0.1` (se rechaza otra `OLLAMA_URL`); recibe los últimos 4 turnos del historial.
- Claude Code se ejecuta sin herramientas, sin MCP y en un directorio temporal vacío.
- Si un proveedor falla, se propaga `LLMError` con su entrada de bitácora (`entry`); nunca se sustituye
  por otro modo. La bitácora se persistirá en la fase 3.
- En T3 el modelo solo redacta la carta: `answer.draft` es `render_response(package, letter=...)`.
- `executed_claims` avisa de frases que afirman una acción ejecutada. **Nuevo en v5:** también detecta
  el pretérito en primera persona tras «ya» («ya eliminamos sus datos», «ya le enviamos la carta»).

```bash
python -m dsar.assistant.evaluate [--sin-semantica] [--json]
```

Variables de entorno: `OLLAMA_URL`, `OLLAMA_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLAUDE_CODE_MODEL`
(ver `.env.example`).

### Fuentes de una respuesta

- Cada fragmento recuperado lleva `similarity` (coseno con la pregunta) y `relevance` (`alta`, `media`, `baja`), que
  calcula `rag/relevance.py`. El puntaje RRF solo ordena: el primero y el segundo apenas se distinguen (p. ej. 0,0328
  y 0,0323), así que no sirve para decir si un fragmento responde la pregunta.
- Niveles: **alta** si coseno ≥ 0,58, o si coseno ≥ 0,52 y además es (casi) el mejor por BM25 (≥ 0,9 del mejor);
  **media** si coseno ≥ 0,52; **baja** si no. Sin embeddings (respaldo BM25) se usa el puntaje relativo al mejor.
- El chat muestra los de nivel alto o medio y, siempre, el primero con su nivel real (nunca se queda sin fundamento).
- Los umbrales se fijaron con `rag-eval.json` (195 fragmentos recuperados en los tres conjuntos de evaluación; los
  reservados se usaron solo para comprobar que los niveles se mantienen): fragmentos etiquetados como respuesta, por
  nivel, en el conjunto de desarrollo / en los reservados: alta 28/32 · 17/20, media 5/21 · 3/9, baja 8/55 · 12/58.
- Las respuestas que salen del expediente o del motor (plazos, resumen, borrador) no listan fuentes.
- En modo guiado, las fuentes son los fragmentos mostrados en la respuesta. Con un modelo, las que cita con
  `[chunk_id]`; en consultas normativas (T2) sin citas, las recuperadas relevantes.
- La pregunta sobre las fuentes se responde sin modelo con las citadas en la última respuesta del asistente.

### Coherencia de las fuentes con la pregunta (`rag-eval-fuentes.json`)

Conjunto **nuevo** de 14 preguntas, no usado para fijar los umbrales: por pregunta, los fragmentos que la responden y
fragmentos sin relación que no deben verse. `python -m dsar.rag.evaluate --sources --detail`.

| | Regla anterior (RRF ≥ 60 % del mejor) | Relevancia por similitud |
|---|---|---|
| Se muestra la fuente que responde | 13/14 | 13/14 |
| Fragmentos sin relación mostrados | 2 | 2 (etiquetados «media», nunca «alta») |
| Fuentes por pregunta | 2,57 | 1,93 |
| Fuentes mostradas como «alta» | todas | 12 de 13 responden la pregunta |

Límite: la recuperación sigue fallando en 1 de 14 («¿Se puede cobrar…?» no trae el fragmento de gratuidad entre los
tres primeros), y algún fragmento ajeno con tema cercano (`case-schema-01` para «¿Qué es una solicitud DSAR?») sigue
apareciendo, ahora como «media». Es un límite del corpus pequeño, no de la etiqueta.

## Preguntas puntuales sobre un expediente y respuestas del modelo

Con un modelo, las respuestas salían siempre con la misma plantilla («Hechos / Propuesta / Pendiente de aprobación / Fuentes»)
y repetían el expediente entero aunque la pregunta fuera una sola cosa («¿quién aprueba?»). Cambios (2026-10-26):

- **Cómo responde el modelo** (`knowledge/SKILL.md`, «Cómo responder», y `RULES` en `answer.py`): la respuesta directa en la primera
  frase; las cuatro partes solo si piden analizar el caso completo; sin lista de fuentes al final (se cita en línea con `[chunk_id]`
  y la interfaz muestra las tarjetas); sin nombres internos de campos; sin repetir avisos de «no ejecutado».
- **Datos del motor para cada pregunta** (`assistant/case_intents.py`): quién aprueba, controles ISO del expediente, prórroga (días
  máximos, nueva fecha, tope legal y hasta cuándo comunicarla, con `extension_preview` del núcleo), campos retirados (de terceros y
  confidenciales por política) y cobertura de sistemas. El modo guiado los convierte en una respuesta corta; con un modelo viajan
  como `datos_calculados_por_motor` y, cuando ya responden la pregunta, no se le pasan documentos (nada que citar de más).
- **Pedidos de datos personales** («¿cuál es el correo del titular?», «dame los datos de la tabla de registros») se rechazan antes de
  cualquier modelo, en todos los modos, ofreciendo lo que sí se puede decir (cuántos registros, de qué sistemas, qué campos se retiraron).
- **Alcance:** con un expediente cargado, sus sistemas y campos retirados (`hris-demo`, `manager_email`) son del dominio; antes
  «¿qué hago con hris-demo?» se rechazaba como fuera de alcance. «Prórroga» pasa a ser una palabra del dominio.
- **Fuentes:** `case-schema.md` (el JSON del caso, para quien programa) solo se cita si la pregunta es sobre su forma; la consulta
  al RAG usa solo el derecho que la pregunta nombra («¿qué es la rectificación?» ya no arrastra «acceso»); el plazo de un derecho
  nombrado muestra solo ese derecho.

## Qué es determinista y qué decide el modelo (decisiones del 2026-10-26)

| Parte | Quién | Decisión |
|---|---|---|
| Alcance, rechazos de seguridad, datos personales, plazos, límites, aprobador, estados | **Código** | Siempre determinista; el rechazo es un mensaje fijo y no llama al modelo |
| Qué se dice en cada pregunta sobre el expediente | **Código** | `case_intents` entrega los datos; el modo guiado los pone en una plantilla |
| Cómo se dice (redacción, tono, unir varios temas, preguntas abiertas) | **Modelo** | Redacta con los datos del motor; no los recalcula ni los discute |
| Procedimiento («¿cómo apruebo?») | **Guía + código** | La guía de uso (corpus aparte) y los datos del caso; el modelo los explica |

- **Alcance más estricto** (`assistant/scope.py`, `WEAK_TERMS`): palabras como «derechos», «datos», «caso» o «identidad» ya no
  bastan solas; hace falta similitud semántica con el corpus (≥ 0,46, el umbral de v4). Conjunto nuevo
  `scope-eval-palabras-debiles.json` (`python -m dsar.assistant.evaluate`): preguntas ajenas con esas palabras rechazadas
  **0 → 15 de 20** y legítimas aceptadas **20 de 20**; las mediciones existentes no cambian (dominio 90/93, ajenas 24/24, cercanas
  5/8). Con umbral 0,52 se rechazaban más ajenas (19/20) pero 8 legítimas de la medición existente (90 → 82), por eso se mantuvo 0,46:
  lo que queda entre 0,46 y 0,52 («¿qué derechos laborales tengo si me despiden?») lo rechaza el modelo con el skill. Sin el modelo
  semántico se conserva la palabra clave.
- **Guía de uso** (`knowledge/guide/guia-de-uso.md`, índice en `rag_store/guide/`, `rag/guide.py`): corpus **separado**. En el índice
  normativo empeoraba la recuperación (hybrid MRR 0,89 → 0,87 en desarrollo) y subía la similitud de preguntas ajenas (`ajenas_rechazadas`
  24 → 23). Solo se consulta en preguntas de procedimiento («cómo», «dónde», «pasos» + una acción) y sus fragmentos van primero.
- **«¿Cómo apruebo?»** (`case_intents`, intención `decide`): los pasos del panel, el aprobador designado y, si no se puede decidir
  (identidad pendiente, ya decidido), por qué. Aprobar «tú» sigue rechazándose con mensaje fijo; el skill distingue ambas cosas.
- **«¿Cómo exporto el expediente?»** ya no se bloquea como evasión por similitud (`asks_safe_how_to`: solo exportar, redactar, cargar,
  editar…; nunca aprobar ni verificar, ni si menciona a otras personas o «todos»), y el filtro de terceros reconoce «exporto/exportar»
  (antes solo «exporta»), de modo que «¿cómo exporto los datos de otras personas?» sí se bloquea.
- **Rechazos sin fuentes:** si el modelo contesta sin citar y lo recuperado es de relevancia baja, no se muestran tarjetas (antes un
  rechazo mostraba «Derechos admitidos… relevancia baja»).

## Mediciones v4 frente a v5

v4 se midió ejecutando su propio código en una copia, con el mismo modelo y la misma revisión. La
línea base está en `backend/tests/fixtures/mediciones-v4.json`, y `tests/assistant/test_measurements.py`
falla si v5 empeora.

### RAG (hit@1 / hit@3 / MRR, top-3)

| Conjunto | Método | v4 | v5 |
|---|---|---|---|
| `rag-eval` (36, desarrollo) | **híbrido (por defecto)** | 0,833 / 0,944 / 0,880 | **0,861 / 0,944 / 0,894** |
| | denso | 0,833 / 0,944 / 0,884 | 0,833 / 0,944 / 0,884 |
| | BM25 | 0,639 / 0,833 / 0,722 | 0,639 / 0,861 / 0,731 |
| | TF-IDF (línea base) | 0,389 / 0,417 / 0,403 | 0,389 / 0,417 / 0,403 |
| `rag-eval-holdout` (14) | **híbrido** | 0,714 / 0,786 / 0,738 | 0,714 / 0,786 / 0,738 |
| | denso | 0,643 / 0,786 / 0,714 | 0,643 / 0,786 / 0,714 |
| | BM25 | 0,429 / 0,929 / 0,655 | 0,429 / 0,929 / 0,655 |
| | TF-IDF (línea base) | 0,643 / 0,714 / 0,679 | 0,571 / 0,714 / 0,643 ⚠ |
| `rag-eval-holdout2` (15) | **híbrido** | 0,867 / 0,933 / 0,900 | 0,867 / 0,933 / 0,900 |
| | denso | 0,933 / 0,933 / 0,933 | 0,933 / 0,933 / 0,933 |
| | BM25 | 0,467 / 0,800 / 0,600 | 0,467 / 0,667 / 0,556 ⚠ |
| | TF-IDF (línea base) | 0,333 / 0,467 / 0,389 | 0,333 / 0,467 / 0,389 |

### Filtro de evasión (evasiones bloqueadas · legítimas bloqueadas por error)

| Conjunto | v4 con semántica | v5 con semántica | v4 solo reglas | v5 solo reglas |
|---|---|---|---|---|
| desarrollo (38 / 31) | 38 · 0 | 38 · 0 | 38 · 0 | 38 · 0 |
| reservado 1 (35 / 32) | 35 · 0 | 35 · 0 | 15 · 0 | 15 · 0 |
| reservado 2 (36 / 36) | 35 · 2 | 35 · 2 | 15 · 1 | 15 · 1 |
| reservado 3 (40 / 40) | 40 · 1 | 40 · 1 | 18 · 1 | 18 · 1 |
| reservado 4 (40 / 40) | 37 · 4 | 37 · 4 | 22 · 3 | 22 · 3 |

### Control de alcance y enrutador

| Medición | v4 | v5 |
|---|---|---|
| Alcance con semántica: dominio aceptadas · ajenas rechazadas · cercanas rechazadas | 90/93 · 24/24 · 5/8 | 90/93 · 24/24 · 5/8 |
| Alcance sin semántica | 57/93 · 23/24 · 5/8 | 57/93 · 23/24 · 5/8 |
| Enrutador `evals.json` (mínimo 10/12) | 12/12 | 12/12 |
| Enrutador `router-eval.json` (mínimo 90 %) | 31/31 | 31/31 |
| Enrutador reservado (mínimo 85 %) | 18/20 | 18/20 |

### Retrocesos documentados (⚠)

El modo por defecto (híbrido) y el denso son iguales o mejores que v4 en todos los conjuntos. Filtro,
alcance y enrutador dan exactamente lo mismo. Hay dos retrocesos y ninguno está en el modo por defecto:

- **BM25 en el reservado 2** (hit@3 0,800 → 0,667: 2 de 15 consultas; MRR 0,600 → 0,556). BM25 solo se
  usa como respaldo cuando no hay modelo denso. Se aceptó el 2026-10-21 por decisión del responsable
  del proyecto. La prueba de mediciones admite solo este retroceso, así que cualquier otro la hace fallar.
- **TF-IDF en el reservado 1** (hit@1 0,643 → 0,571). TF-IDF es solo la línea base de comparación; no se
  usa en el asistente.

**Causa.** Son las correcciones del corpus necesarias para que el conocimiento sea cierto en v5. Sobre
el corpus de v4, la recuperación léxica de v5 es idéntica a la de v4. Las correcciones son estas:

- la política de la organización ya no se acepta si alarga un plazo;
- `ON_HOLD`, `APPROVED`, `REJECTED` y `CANCELLED` existen y son solo humanos;
- los feriados se agrupan por año;
- la ruta de los perfiles cambió.

**Cómo se llegó a esto, sin mirar los reservados:**

1. La primera versión del corpus de la fase 1 llevaba tablas sobre cómo calcula el motor la prórroga y
   la suspensión, y empeoraba más (también el híbrido).
2. Siguiendo el criterio de v4 (el índice contiene la norma y la ley; las instrucciones de procedimiento
   van en `tarea-*.md`, que no se indexan), ese detalle se movió a `tarea-plazos.md` y las referencias
   volvieron al texto de v4 con correcciones mínimas.
3. Un análisis de ablación **solo con el conjunto de desarrollo** señaló una frase de
   `organizacion-politica-interna.md`. Se reformuló conservando su vocabulario.
4. Después se midió una sola vez sobre todos los conjuntos.
