# Fase 2 — Conocimiento y asistente (`dsar.rag`, `dsar.assistant`)

**Objetivo:** portar el RAG híbrido y la capa del asistente (control de alcance, filtro de evasión, enrutador T1–T5, plazos sin expediente, proveedores de LLM), con mediciones **iguales o mejores** que v4.

**Depende de:** fase 1. **Rama:** `fase-2`.

## Alcance

- `dsar.rag`: corpus, BM25 con raíces y sinónimos, embeddings `BAAI/bge-m3`, fusión RRF, almacén `rag_store/`, evaluación.
- `dsar.assistant`: `scope`, `guard` (+ `guard_examples.json`), `router`, `deadline_query`, `facts` (`case_facts`), `llm/` (Ollama, Gemini, Claude), bloqueo de fugas a la nube y detección de `executed_claims`.
- `knowledge/SKILL.md` y `knowledge/references/tarea-*.md`.
- Conjuntos de evaluación.

**Fuera de alcance:** persistencia de la bitácora (se devuelve la entrada de log; se guarda en la fase 3), API, interfaz.

## Módulos del RAG

| Módulo | Contenido (origen: `rag/dsar_rag.py` en v4) |
|---|---|
| `corpus.py` | Archivos del corpus (`references/*.md` excepto `tarea-*.md`), fragmentación por encabezados, firma del corpus |
| `lexical.py` | Tokenización, raíces en español, `CONCEPT_GROUPS`, BM25 y TF‑IDF (línea base) |
| `dense.py` | Carga perezosa del modelo con revisión fijada, `local_files_only`, `HF_HUB_OFFLINE`, `DenseUnavailable` |
| `store.py` | `chunks.json` + `vectors.npy`, verificación de hash y forma, reconstrucción |
| `retrieve.py` | `retrieve(query, top_k, method="auto")` con el mismo formato de salida que v4 (método, `fallback_reason`, hashes, fragmentos) y CLI |
| `evaluate.py` | hit@3 y MRR por método |

`dsar.rag` debe **importarse y funcionar con BM25 sin numpy ni sentence-transformers** (prueba sin el extra `dense`).

## Asistente

- Flujo obligatorio de una pregunta: **alcance → filtro de evasión → enrutador → (plazos del motor si T4) → RAG → LLM → `executed_claims`**. Las dos primeras etapas son deterministas y pueden responder sin LLM.
- El prompt del modelo = `SKILL.md` + la referencia de la tarea + hechos minimizados + fragmentos. Nunca registros, `request_text` ni historial hacia la nube.
- En T3 el modelo solo redacta la carta; `core.render.render_response` la inserta en la estructura fija.
- Proveedores con la misma interfaz (`complete(system, user, model) -> LlmResult`) y errores propios. Sin sustitución silenciosa.
- Claude: usar la API o la CLI en un directorio temporal vacío, con modelo configurable.

## Tareas

1. [x] Copiar `SKILL.md`, `references/*.md` restantes y `tarea-*.md` a `knowledge/`.
2. [x] Portar el RAG por módulos; copiar `rag_store/` o reconstruirlo y comprobar que coincide.
3. [x] Extra `dense` en `pyproject.toml` (torch CPU, numpy, sentence-transformers, transformers, huggingface_hub) con versiones exactas; documentar la instalación de torch CPU.
4. [x] Copiar los conjuntos de evaluación (`rag-eval*.json`, `bypass-eval*.json`, `scope-eval.json`, `router-eval*.json`) y `evals.json` del skill.
5. [x] Portar el asistente y una función `answer(question, package, mode, model, history) -> Answer` que aplique el flujo completo.
6. [x] Pruebas con los LLM simulados.
7. [x] Medir y anotar en `docs/rag-y-asistente.md` una tabla v4 vs v5.

## Pruebas mínimas

- [x] RAG sin extra `dense` ⇒ BM25 con `fallback_reason` no vacío; `method="hybrid"` explícito ⇒ `DenseUnavailable`.
- [x] Almacén versionado consistente con el corpus.
- [x] Mediciones: RAG (`rag-eval`, `holdout`, `holdout2`), filtro (`bypass-eval*`), alcance (`scope-eval`), enrutador (≥ 10/12 en `evals.json`, ≥ 90 % en `router-eval`, ≥ 85 % en el reservado). Ninguna peor que v4.
- [x] Una pregunta de evasión no llega al LLM (el simulador no se invoca).
- [x] El prompt nunca contiene valores de `discovered_records` ni `request_text`.
- [x] `assert_cloud_safe` bloquea un envío con un valor de registro.
- [x] Ollama caído ⇒ error propagado.
- [x] `executed_claims` detecta «ya eliminamos sus datos».

## Criterios de aceptación

- `pytest -q` en verde, con y sin el extra `dense` (las pruebas densas se omiten si falta el modelo).
- Tabla de mediciones v4 vs v5 en `docs/rag-y-asistente.md` sin retrocesos.
- Ninguna prueba descarga modelos ni usa la red.

## Riesgos

- Ajustar sinónimos o umbrales mirando un conjunto reservado: prohibido; si se toca, escribir un reservado nuevo.
- El modelo denso ocupa ~2,2 GB: documentar que es opcional y cómo descargarlo una sola vez.
