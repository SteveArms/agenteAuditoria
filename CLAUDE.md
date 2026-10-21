# CLAUDE.md — Agente de Derechos DSAR v5

Las instrucciones del proyecto viven en **[AGENTS.md](AGENTS.md)**: qué es, arquitectura, estructura, tecnologías, fases y reglas. El contexto del dominio (DSAR, ISO/IEC 27701, Ley 29733) está en `docs/contexto-agente-derechos.md`. Léelos antes de cualquier cambio.

@AGENTS.md

## Recordatorios para Claude Code

- **Una fase a la vez.** Antes de empezar, lee `docs/fases/` de la fase activa y comprueba en la sección 9 de `AGENTS.md` que la anterior está cerrada. No adelantes trabajo de fases posteriores; si hace falta, dilo y pregunta.
- **El proyecto anterior es solo lectura** (`C:\Users\Admin\Documents\Auditoria-TIF\dsar-agente-entrega\PROYECTO`). Consúltalo para portar código y comparar comportamiento; nunca lo modifiques ni lo importes.
- **El LLM nunca decide.** Estados, plazos, HITL y registros entregables los decide `dsar.core`. La API es delgada y el frontend solo presenta.
- Nunca rompas las invariantes (sección 7.1): identidad ⇒ 0 registros, `executed: false`, HITL en derechos que modifican datos, plazos desde el perfil, `APPROVED`/`REJECTED` solo por decisión humana.
- `dsar.core` usa **solo la biblioteca estándar**.
- Antes de dar por terminada una tarea: `pytest -q` en `backend/` termina sin fallos (y, desde la fase 4, las pruebas de `frontend/`).
- Fija versiones exactas de toda dependencia nueva y anótalas en `AGENTS.md`.
- Al cerrar una fase: actualiza la sección 9 de `AGENTS.md`, los documentos de `docs/` que indique la fase y `docs/historial.md`.
- Solo datos sintéticos (`example.test`).
- Responde y documenta en español.
