# Fase 1 — Núcleo determinista (`dsar.core`)

**Objetivo:** portar el motor y el validador al paquete `dsar.core`, divididos en módulos claros, con el **mismo comportamiento** que v4, y aprovechar la fase para implementar los cálculos legales que v4 dejaba pendientes.

**Depende de:** fase 0. **Rama:** `fase-1`.

## Por qué es la fase más importante

El núcleo es lo que hace confiable al agente frente a ISO/IEC 27701 (A.1.3.7, A.1.3.9, A.1.3.10): estados, plazos, búsqueda por titular, redacción de terceros y aprobación humana. Si el núcleo es correcto, la API y el frontend solo lo muestran. Lee [contexto-agente-derechos.md](../contexto-agente-derechos.md) secciones 3 a 6 antes de empezar.

## Alcance

- Portar `dsar_case.py` y `validate_case.py` del proyecto anterior a módulos de `dsar.core`.
- Mover los perfiles de jurisdicción a `backend/config/perfiles-jurisdiccion.json` y la política a `backend/config/politica-organizacion.json`.
- Copiar las fixtures de solicitudes y registros.
- CLI de demostración (`dsar.cli`), sucesora de `demo/dsar_simulator.py`.
- Mejoras legales: prórroga, requerimiento de información adicional y subsanación.

**Fuera de alcance:** RAG (el expediente lleva `rag.enabled = false` hasta la fase 2), LLM, persistencia, API.

## Módulos

| Módulo | Contenido (origen en v4) |
|---|---|
| `states.py` | `ALLOWED_STATES`, transiciones admitidas, estados finales del motor y estados solo humanos |
| `profiles.py` | Carga y validación de perfiles; derechos admitidos por perfil |
| `calendar.py` | Días hábiles/naturales, feriados, cómputo «desde el día siguiente a la recepción» |
| `policy.py` | Carga, validación y versión de la política de la organización; regla `days <= legal_days` |
| `engine.py` | `build_case`, `standalone_deadlines`, descubrimiento por `principal_id`, redacción de terceros, motivos HITL, acciones propuestas |
| `render.py` | `render_response` (misma estructura que `knowledge/assets/response-template.md`) |
| `validator.py` | Las reglas del validador; `validate(package) -> list[str]` |
| `hashing.py` | SHA‑256 de JSON y texto con orden estable |

Reglas: **solo biblioteca estándar**; funciones puras siempre que se pueda (sin leer la fecha del sistema dentro del motor: la fecha de recepción y «ahora» se reciben como parámetros).

## Mejoras legales (Ley 29733, Reglamento D.S. 016-2024-JUS)

En v4 se documentaban como HITL pero no se calculaban:

| Figura | Regla | Cómo se modela |
|---|---|---|
| Prórroga (art. 71) | Una sola vez, por un plazo igual como máximo; se comunica dentro del plazo original; no aplica a `information` | `extend_deadline(package, right, reason, decided_by)` → nuevo `deadlines[right]` con `extended: true`; exige decisión humana; error si se repite o si el derecho es `information` |
| Requerimiento de información adicional (art. 70) | Dentro de 7 días; el titular tiene 10; el plazo se suspende | Estado `ON_HOLD` con `suspended_from`/`suspended_until`; el plazo se recalcula al reanudar |
| Subsanación (art. 66.2) | Observación en 5 días; el titular tiene 5 para subsanar; si no, se tiene por no presentada | Fechas límite calculadas; si vence sin subsanar, propuesta `CANCELLED` sujeta a decisión humana |

Cada figura: regla en el motor, regla en el validador, prueba, y actualización de `knowledge/references/workflow-and-states.md` y `perfil-pe-ley29733.md`. Ninguna se aplica sola: el motor **propone** y una persona decide.

## Tareas

1. [ ] Copiar fixtures sintéticas (`request-*.json`, `subject-data.json`) a `backend/tests/fixtures/`.
2. [ ] Crear `config/perfiles-jurisdiccion.json` desde `tests/fixtures/policies.json` (v4) y `config/politica-organizacion.json`.
3. [ ] Copiar `knowledge/references/workflow-and-states.md`, `case-schema.md`, perfiles e `iso-control-map.md`, y `knowledge/assets/response-template.md`.
4. [ ] Portar módulo a módulo según la tabla, con sus pruebas en `tests/core/`.
5. [ ] Pruebas de referencia: para cada archivo de `tests/golden/`, el motor nuevo produce el mismo expediente (ignorando solo campos de fecha y hora de generación).
6. [ ] Una prueba por invariante (sección 6 de `contexto-agente-derechos.md`), tanto del motor (no la rompe) como del validador (la detecta si se fuerza).
7. [ ] Implementar las tres mejoras legales con sus pruebas.
8. [ ] `dsar.cli` con escenarios `access`, `pending`, `erasure`, `pe-combined` y salida a un directorio indicado.
9. [ ] `docs/motor.md`: estados, plazos, HITL, validador y las figuras nuevas.

## Pruebas mínimas

- [ ] Identidad `pending` ⇒ `discovered_records == []` y `IDENTITY_PENDING`.
- [ ] Ninguna acción con `executed: true` en ningún escenario.
- [ ] `rectification`/`erasure`/`objection` ⇒ `hitl.required`.
- [ ] Plazos de PE en días hábiles con feriados 2026; LAB en días naturales; desde el día siguiente.
- [ ] Política con un plazo mayor que el legal ⇒ error de carga.
- [ ] Campos de terceros fuera de `data` y presentes en `redacted_fields`.
- [ ] `audit_trail` continuo desde 1.
- [ ] Prórroga: correcta una vez; error la segunda; error en `information`.
- [ ] Suspensión por art. 70: el plazo se desplaza los días suspendidos.

## Criterios de aceptación

- `pytest -q` en verde, incluidas las referencias (o diferencias documentadas y justificadas en `docs/historial.md`).
- `dsar.core` no importa nada fuera de la biblioteca estándar (prueba que lo comprueba).
- La CLI produce expedientes que pasan `validate(...) == []`.

## Riesgos

- Cambiar el comportamiento sin darse cuenta al dividir el motor: las referencias lo detectan; no las regeneres para «hacer pasar» una prueba.
- Feriados solo de 2026: dejar el formato listo para añadir otros años y una prueba que falle si se pide un año sin feriados.
