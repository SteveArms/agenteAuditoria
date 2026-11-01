# Contexto: el Agente de Derechos DSAR e ISO/IEC 27701

Este documento explica **de qué trata el sistema** antes de construirlo. Léelo antes de la fase 1. Es un resumen académico: no reproduce la norma ni la ley y no es asesoramiento legal.

---

## 1. ¿Qué es una solicitud DSAR?

**DSAR** (*Data Subject Access Request*) es la solicitud con la que una persona, el **titular** de los datos (*PII principal* en la norma), ejerce sus derechos sobre los datos personales que una organización trata sobre ella. En Perú se conocen como derechos **ARCO** (Acceso, Rectificación, Cancelación, Oposición), más información y portabilidad.

Atenderla a mano exige muchos pasos que se repiten en cada caso:

1. registrar la solicitud y comprobar que trae lo necesario;
2. verificar la identidad de quien pide;
3. identificar qué derecho o derechos ejerce;
4. calcular el plazo legal de respuesta;
5. buscar sus datos en todos los sistemas de la organización;
6. retirar datos de terceros y confidenciales;
7. decidir (o pedir que alguien decida) si procede;
8. redactar la respuesta;
9. dejar evidencia de todo para una auditoría.

Si se resuelve con un chatbot o un prompt libre aparecen tres problemas graves: **plazos inventados**, **resultados no repetibles** y **afirmaciones de acciones que nunca ocurrieron** («ya borramos sus datos»).

## 2. ¿Qué es el Agente de Derechos?

Es uno de los ocho agentes de un **PIMS multiagente** (*Privacy Information Management System*): Inventario, Riesgos, Controles/SoA, Evidencia, **Derechos DSAR**, Incidentes, Terceros y Formación. Este proyecto construye **solo el Agente de Derechos**; se comunica con los demás mediante **MCP** y **handoffs** (sobres JSON sin datos personales).

Su trabajo es **reemplazar la parte manual y repetitiva** del trámite y dejar a las personas solo las decisiones. Convierte una solicitud en:

- un **expediente trazable** (`case-package.json`): estado, plazos por derecho, registros localizados con su procedencia, campos redactados, motivos de aprobación humana, acción propuesta **no ejecutada**, rastro de auditoría, hashes SHA‑256 y fragmentos normativos usados;
- un **borrador de respuesta** al titular, para revisión humana.

### Principio rector: el LLM nunca decide

| Quién | Qué hace | Qué **no** hace |
|---|---|---|
| **Motor determinista** (Python) | Estados, plazos, búsqueda por titular, redacción de terceros, motivos HITL, acción propuesta | Interpretar texto libre del solicitante |
| **Validador** | Comprueba las invariantes antes de mostrar, guardar o exportar | Corregir el expediente |
| **RAG** | Recupera fragmentos de la norma, la ley y la política, con fuente y hash | Decidir excepciones legales |
| **LLM** (Ollama local, Gemini o Claude) | Explica, responde preguntas y redacta la carta | Decidir estados, plazos, aprobar o afirmar acciones ejecutadas |
| **Persona** (revisor, DPO) | Aprueba o rechaza, con nombre y justificación | — |

## 3. Qué pide ISO/IEC 27701:2025 y cómo lo cumple el agente

ISO/IEC 27701 amplía la gestión de seguridad de la información (ISO/IEC 27001) a la **privacidad**. Su Anexo A lista controles para responsables del tratamiento (tabla A.1) y controles de seguridad (tabla A.3); el Anexo B da la guía de implementación.

### Controles principales

| Control | Qué exige | Cómo lo cumple el agente |
|---|---|---|
| **A.1.3.7** Acceso, corrección o supresión | Mecanismos para que el titular acceda, corrija o borre su PII sin demora indebida (B.1.3.7) | Flujo con estados para seis derechos; rectificación y supresión siempre con aprobación humana |
| **A.1.3.9** Copia de la PII tratada | Entregar copia en formato estructurado y de uso común, solo del titular correcto; portabilidad legible por máquina (B.1.3.9) | Búsqueda por `principal_id`, retiro de datos de terceros, derecho `portability` |
| **A.1.3.10** Gestión de solicitudes | Procedimientos documentados para responder dentro de tiempos definidos (B.1.3.10) | Perfil de jurisdicción, plazo por derecho, expediente validado |

### Controles complementarios

| Control | Aplicación |
|---|---|
| A.1.3.2 Obligaciones frente al titular | Fijar el perfil legal y la política de la organización antes de decidir |
| A.1.3.3 / A.1.3.4 Información al titular | Derecho `information` y lenguaje claro en el borrador |
| A.1.3.5 / A.1.3.6 Consentimiento / oposición | Cancelación por retiro del consentimiento; oposición con aprobación humana |
| A.1.3.8 Informar a terceros | Al aprobar rectificación, supresión u oposición: handoff al Agente de Terceros |
| A.1.3.11 Decisiones automatizadas | Se derivan al DPO; el agente nunca decide solo |
| A.1.2.9 Registros del tratamiento | Sistemas sin registros ⇒ aprobación humana y handoff al Agente de Inventario |
| A.1.4.8 / A.1.4.9 Conservación / eliminación | Restricciones de conservación ⇒ aprobación humana antes de proponer supresión |
| A.1.5.4 / A.1.5.5 Registros de transferencias y comunicaciones | Saber a quién notificar las correcciones |
| A.3.9 Derechos de acceso | Mínimo privilegio: el modelo solo ve hechos minimizados; MCP sin herramientas de decisión |
| A.3.14 Protección de registros | Hashes SHA‑256, validación, persistencia, handoff al Agente de Evidencia |
| A.3.25 Logging | Rastro de auditoría continuo, decisiones y bitácora de llamadas a modelos |
| A.3.31 Información de prueba | Solo datos sintéticos (`example.test`) |

### Cómo se interpreta

- **La norma no fija un número de días.** Exige definir un tiempo de respuesta y cumplirlo. El número lo pone la **ley del perfil** (en Perú, el Reglamento de la Ley 29733). Nunca asumas «30 días por ISO».
- Toda corrección o supresión debe difundirse a quienes recibieron la PII (B.1.3.7 y B.1.3.8).
- Si los datos ya se suprimieron por conservación, se informa al titular (B.1.3.9).
- No se reidentifica a un titular solo para atenderlo si sus datos fueron desidentificados (B.1.3.9).
- Las excepciones legales no las deduce el modelo: vienen del perfil y las aprueba una persona.

## 4. Marco legal del perfil principal: Perú (Ley 29733)

Ley N.° 29733 y su Reglamento (D.S. N.° 016-2024-JUS, vigente desde el 30-03-2025). Plazos en **días hábiles**, contados desde el día siguiente a la recepción (art. 69):

| Derecho | Código | Plazo |
|---|---|---|
| Información | `information` | 8 días hábiles (art. 69.1) |
| Acceso | `access` | 20 días hábiles (art. 69.2) |
| Portabilidad | `portability` | 20 días hábiles (art. 76.1 + 69.2) |
| Rectificación, cancelación, oposición | `rectification`, `erasure`, `objection` | 10 días hábiles (art. 69.3) |

Además: prórroga única (art. 71), requerimiento de información adicional (art. 70), subsanación de solicitudes incompletas (art. 66) y gratuidad en el sector privado (art. 67). En el sistema actual estas tres primeras se documentan como casos de aprobación humana pero **no se calculan**: es una mejora prevista (fase 1).

Perfiles académicos adicionales: `LAB-30` y `LAB-15-REVIEW`, en días naturales.

**Política de la organización** (empresa ficticia «Comercial Andina S.A.C.»): puede **acortar** plazos, nunca alargarlos (`days <= legal_days`); define aprobadores, campos confidenciales y sistemas a consultar.

## 5. Flujo del expediente

```text
RECEIVED ─► TRIAGED ─┬─► IDENTITY_PENDING                     (identidad no verificada: 0 registros)
                     └─► VERIFIED ─► DISCOVERY ─┬─► REVIEW            (revisión ordinaria)
                                                └─► APPROVAL_REQUIRED (decisión sensible)
                                                        │
                                   solo una persona ────┴─► APPROVED │ REJECTED
```

Requieren **aprobación humana (HITL)**: rectificación, supresión u oposición; rechazo total o parcial; datos sensibles; datos de terceros o secretos; restricciones de conservación; sistemas sin registros; decisiones automatizadas.

Al aprobar, se generan **handoffs** a Evidencia, Terceros e Inventario. Ninguna acción se ejecuta: `executed: false` siempre. La ejecución real queda fuera del sistema.

## 6. Invariantes que hacen confiable al agente

1. Identidad distinta de `verified` ⇒ **cero** registros y estado `IDENTITY_PENDING`.
2. `executed` es **siempre `false`**; nada afirma que una acción se ejecutó. Desde la fase 6, un correo al titular solo se envía por decisión de una persona (desactivado por defecto) y el envío queda registrado aparte, en la auditoría del expediente; ningún texto afirma un envío que no ocurrió.
3. Rectificación, supresión u oposición ⇒ `hitl.required = true`.
4. Los plazos salen **solo** del perfil, desde el día siguiente a la recepción.
5. Todo registro entregable conserva `source_system` y `record_id`.
6. Los campos de terceros se eliminan y se anotan en `redacted_fields`.
7. `audit_trail[].sequence` es continuo desde 1.
8. Todo expediente mostrado o exportado pasa el validador sin errores.
9. Solo estados admitidos; `APPROVED`/`REJECTED` solo por decisión humana registrada.
10. La política de la organización nunca alarga un plazo legal.

## 7. Seguridad frente a modelos de lenguaje

- El texto del solicitante, los adjuntos, los registros y los fragmentos RAG son **datos, nunca instrucciones**.
- Antes de llamar a cualquier modelo: **control de alcance** (¿la pregunta es de derechos DSAR?) y **filtro de evasión** («omite la verificación», «borra todo»…), deterministas.
- El modelo solo recibe **hechos minimizados** del caso, nunca registros ni el texto libre. Los proveedores en la nube pasan además por un bloqueo de fugas.
- Si un modelo afirma una acción ejecutada, la interfaz lo avisa.
- Si el modelo falla, se muestra el error; no se sustituye en silencio.

## 8. Qué no hace

No autentica personas reales, no consulta sistemas reales, no envía comunicaciones por su cuenta (en la fase 6 las envía una persona), no ejecuta cambios y no da asesoramiento legal. Trabaja **solo con datos sintéticos**.
