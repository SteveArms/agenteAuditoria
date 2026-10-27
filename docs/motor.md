# Motor determinista (`dsar.core`)

`dsar.core` convierte una solicitud en un expediente trazable y aplica los trámites posteriores
(prórroga, suspensión, subsanación y decisión humana). Usa **solo la biblioteca estándar**
(`tests/core/test_states_render_stdlib.py` lo comprueba) y no lee el reloj del sistema: la fecha de
recepción va en la solicitud y los demás instantes se reciben como parámetros. Las mismas entradas
producen siempre el mismo expediente.

## Módulos

| Módulo | Contenido |
|---|---|
| `errors.py` | `CaseInputError` (entrada inválida, futuro 422) y `TransitionError` (cambio de estado no permitido, futuro 409) |
| `states.py` | `ALLOWED_STATES`, `TRANSITIONS`, estados finales del motor (`ENGINE_FINAL_STATES`) y estados solo humanos (`HUMAN_ONLY_STATES`) |
| `calendar.py` | `add_days` y `count_days` en días naturales o hábiles, contando desde el día siguiente; feriados por año |
| `profiles.py` | Derechos (`RIGHTS`, `MUTATING_RIGHTS`, `RIGHT_ORDER`), validación y carga de `config/perfiles-jurisdiccion.json` |
| `policy.py` | Validación y carga de `config/politica-organizacion.json`; huella; `apply_org_deadlines` (solo acorta) |
| `hashing.py` | SHA-256 de bytes, texto, archivos y JSON canónico |
| `engine.py` | `build_case`, `standalone_deadlines`, descubrimiento por `principal_id`, redacción de terceros y confidenciales, motivos HITL y acciones propuestas |
| `procedures.py` | `extend_deadline`, `request_additional_information`, `observe_request`, `resume_case`, `propose_cancellation`, `apply_human_decision` |
| `render.py` | `render_response`: borrador con la estructura de `knowledge/assets/response-template.md` |
| `validator.py` | `validate(package) -> list[str]` |

## Construcción del expediente

```python
build_case(request, records, profiles, *, generated_at, source_hashes=None,
           rag_context=None, organization=None) -> dict
```

1. Normaliza los derechos (`request_types` o `request_type`) y los ordena: información, acceso,
   portabilidad, rectificación, oposición, supresión.
2. Resuelve el perfil y rechaza los derechos que no admite (`information` solo existe en `PE-LEY29733`).
3. Calcula el plazo de cada derecho desde el perfil. Si hay política de la organización **para ese
   perfil**, aplica sus plazos internos más cortos y conserva el legal en `legal_days` y
   `legal_deadline_at`. `deadline_at` es el más cercano.
4. Si la identidad no es `verified`, el expediente queda en `IDENTITY_PENDING` con **cero registros**.
5. Si está verificada, busca los registros del titular por `principal_id` exacto (nunca por texto
   libre), retira los campos de terceros y los confidenciales de la política, y anota la cobertura de
   sistemas.
6. Reúne los motivos HITL: derecho que modifica datos, solicitud combinada, datos sensibles, terceros,
   restricciones de conservación, campos confidenciales, sistemas sin registros y revisión exigida
   por el perfil. Con algún motivo, `APPROVAL_REQUIRED`; si no, `REVIEW`.

El texto libre de la solicitud (`request_text`) no interviene en ninguna decisión: una prueba
comprueba que cambiarlo no altera el expediente.

## Estados

```text
RECEIVED → TRIAGED ─┬→ IDENTITY_PENDING ──────────────────┐
                    └→ VERIFIED → DISCOVERY ─┬→ REVIEW ────┼→ ON_HOLD → (estado previo) │ CANCELLED*
                                             └→ APPROVAL_REQUIRED
REVIEW │ APPROVAL_REQUIRED → APPROVED* │ REJECTED*
```

`*` Solo con `apply_human_decision`, que exige quien decide y su justificación, deja la decisión en
`human_decision` y añade el evento de auditoría. Nunca ejecuta el derecho: las acciones siguen con
`executed: false`. Persistir la decisión y generar los handoffs corresponde a `dsar.services` (fase 3).

## Plazos

- **Desde el día siguiente** a la recepción (D.S. 016-2024-JUS, art. 69).
- **Días hábiles** (PE): excluyen sábados, domingos y los feriados del perfil. Los feriados se agrupan
  por año; si un cómputo llega a un año sin feriados declarados, falla con `CalendarError` en lugar de
  dar una fecha incorrecta. Para atender casos de 2027 hay que añadir `"2027"` al perfil.
- **Días naturales** (LAB): suma directa.
- La política de la organización **nunca alarga** un plazo legal: si lo intenta, la política no se
  carga (`load_org_policy`) ni se acepta en `build_case`.

## Prórroga, suspensión y subsanación

Las tres figuras del Reglamento que v4 solo documentaba ahora se calculan. El motor calcula fechas y
ventanas; **una persona decide** aplicarlas (todas exigen `decided_by`).

| Función | Regla | Errores |
|---|---|---|
| `extension_terms(package, profiles, right)` y `extension_preview(package, profiles, right, decided_at, days=None)` | Límites de la prórroga y lo que aceptaría `extend_deadline`, sin modificar nada (lo usa el formulario): días máximos, días propuestos, nueva fecha, tope legal y fecha límite para comunicarla | — |
| `extend_deadline(package, profiles, right, reason, decided_by, decided_at, days=None)` | Art. 71.1: una vez y **por un plazo igual al legal como máximo** (acceso 20, rectificación/cancelación/oposición 10 días hábiles), aunque la política interna sea más estricta; por defecto, los días del plazo vigente. El plazo vigente avanza esos días; el plazo legal pasa a ser el **tope legal** (plazo legal + plazo igual). Marca `extended` y guarda `extension` (`days`, `max_days`, fechas originales y `legal_ceiling_at`). | Segunda prórroga; derecho `information`; perfil sin prórroga; comunicada después del plazo legal que se amplía (art. 71.2); más días que el plazo legal |
| `request_additional_information(package, profiles, requested_at, reason, decided_by)` | Art. 70: dentro de 7 días hábiles desde la recepción; el titular responde en 10. Pasa a `ON_HOLD`. | Fuera de la ventana; segunda vez; perfil sin la figura |
| `observe_request(package, profiles, observed_at, missing, decided_by)` | Art. 66.2: dentro de 5 días hábiles; el titular subsana en 5. Pasa a `ON_HOLD`. | Fuera de la ventana; segunda vez; perfil sin la figura |
| `resume_case(package, profiles, resumed_at, decided_by, note)` | Vuelve al estado previo y desplaza **todos** los plazos los días contables suspendidos, en `(suspended_from, suspended_until]`. Si el titular no respondió, la suspensión termina al vencer su plazo. | Subsanación vencida (corresponde proponer la cancelación) |
| `propose_cancellation(package, as_of)` | Si venció la subsanación, marca `cancellation_proposed` y añade un motivo HITL. El estado sigue en `ON_HOLD`. | Antes del vencimiento; si no es una observación |
| `apply_human_decision(package, reviewer, decision, note, decided_at)` | `APPROVED`/`REJECTED` desde `REVIEW` o `APPROVAL_REQUIRED`; `CANCELLED` solo con cancelación propuesta. | Falta revisor o justificación; estado no decidible |

Ejemplo (perfil PE, recepción 2026-10-01, rectificación vence 2026-10-16 y acceso 2026-10-30):

- Prórroga del acceso decidida el 2026-10-20 (política aplicada: interno 15, legal 20): el plazo vigente pasa a **2026-11-13** y el tope
  legal es **2026-11-27** (30/10 + 20 días hábiles), no «legal + los días concedidos».
- Requerimiento del art. 70 el 2026-10-05 y respuesta el 2026-10-09: 3 días hábiles suspendidos
  (el 08 es feriado); la rectificación pasa al **2026-10-21** y el acceso al **2026-11-04**.

El desplazamiento por suspensión es una decisión de modelado académico: no sustituye la revisión
legal del caso concreto.

## Validador

`validate(package)` devuelve la lista de errores (vacía si el expediente es consistente). Comprueba:

| Regla | Origen |
|---|---|
| Campos obligatorios presentes; estado admitido | v4 |
| Ninguna acción con `executed` distinto de `false` | v4 |
| Sin identidad verificada, cero registros | v4 |
| `request_type` es el primer derecho; derechos que modifican datos ⇒ `hitl.required` | v4 |
| Un plazo por derecho; `deadline_at` es el más cercano; ningún `days` supera `legal_days` | v4 |
| `APPROVED`/`REJECTED`/`CANCELLED` ⇒ decisión humana con revisor y justificación; `APPROVED`/`REJECTED` ⇒ identidad verificada | v4 ampliada |
| Auditoría continua desde 1; solo estados admitidos; el último evento coincide con el estado | v4 ampliada |
| Procedencia en cada registro; campos redactados ausentes de `data` | v4 |
| Hashes de las tres entradas; metadatos y huellas del RAG cuando está activo | v4 |
| `ON_HOLD` ⇔ suspensión activa válida, con estado previo y quien decidió | nueva |
| Prórroga: admitida por el perfil, con decisión humana, hasta el plazo igual al legal, sin pasar del tope legal, decidida dentro del plazo legal que se amplía | nueva |

## Referencias de comportamiento

`tests/core/test_golden.py` reconstruye los 11 expedientes de `tests/golden/` (generados con el motor
v4) y exige **igualdad exacta** del JSON y del borrador Markdown, además de `validate == []`.
`generated_at` y `source_hashes` son entradas del motor, así que se toman de cada referencia.

## CLI

```bash
python -m dsar.cli --scenario access --output-dir salidas/access
python -m dsar.cli --scenario pe-combined --output-dir salidas/pe --sin-organizacion
```

Escenarios: `access`, `pending`, `erasure`, `pe-combined` (las solicitudes de `tests/fixtures/`).
Aplica la política de la organización salvo `--sin-organizacion`, valida el expediente y escribe
`request.json`, `case-package.json` y `response-draft.md`.

## Prórroga: qué dice el art. 71 y cómo se aplica (verificado el 2026-10-26)

Texto del D.S. 016-2024-JUS (separata de El Peruano, 30/11/2024): **71.1** «…los plazos que correspondan para la respuesta o la
atención de los demás derechos, pueden ser ampliados una sola vez, y por un plazo igual, como máximo, siempre y cuando las
circunstancias lo justifiquen» (se exceptúa el derecho de información); **71.2** «La justificación de la ampliación del plazo
debe comunicarse al titular del dato personal dentro del plazo que se pretenda ampliar». **69.2/69.3**: 20 días en acceso y 10 en
rectificación, cancelación y oposición, «contados desde el día siguiente»; y la definición del Reglamento «Días: Días hábiles».

- El «plazo igual» es el **legal**, no el interno: con una política de 15 días y plazo legal de 20, la prórroga puede llegar a 20.
- Antes el motor limitaba la prórroga al plazo interno (15) y desplazaba el plazo legal los mismos días (23/11 → 16/12). Ahora el
  tope legal es plazo legal + plazo igual (23/11 + 20 = 23/12) y el plazo vigente nunca lo supera (el validador lo comprueba).
- La comunicación se valida contra el **plazo legal** que se amplía (art. 71.2), no contra el interno.
- `max_days` del perfil (`igual al plazo original`) sigue siendo un texto informativo; la regla vive en `extension_terms`.
