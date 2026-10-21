# Flujo, estados y aprobacion humana

## Estados

| Estado | Significado |
|---|---|
| `RECEIVED` | Solicitud registrada. |
| `TRIAGED` | Derechos, perfil de jurisdiccion y plazos por derecho clasificados. |
| `IDENTITY_PENDING` | No se permite buscar PII hasta completar la verificacion. |
| `VERIFIED` | La verificacion externa fue confirmada. |
| `DISCOVERY` | Se localizaron fuentes y registros del titular. |
| `REVIEW` | El expediente y el borrador esperan revision humana ordinaria. |
| `APPROVAL_REQUIRED` | Existe una decision sensible o una accion que exige autorizacion. |
| `APPROVED` | La persona autorizada aprobo el plan. |
| `FULFILLED` | La accion fue ejecutada fuera del prototipo y existe evidencia. |
| `CLOSED` | El caso fue comunicado y cerrado. |
| `ON_HOLD` | El plazo o la actividad se encuentra suspendido conforme a una politica. |
| `REJECTED` | Se rechazo la solicitud con fundamento documentado. |
| `PARTIALLY_FULFILLED` | Solo una parte pudo atenderse y se explicaron los motivos. |
| `ESCALATED` | Requiere intervencion del DPO, responsable o asesoria competente. |
| `CANCELLED` | El titular retiro la solicitud o se aplico otra causa documentada. |

## Transiciones del prototipo

```text
RECEIVED -> TRIAGED
TRIAGED -> IDENTITY_PENDING
TRIAGED -> VERIFIED -> DISCOVERY
DISCOVERY -> REVIEW
DISCOVERY -> APPROVAL_REQUIRED
IDENTITY_PENDING | REVIEW | APPROVAL_REQUIRED -> ON_HOLD      (requerimiento art. 70 u observacion art. 66.2)
ON_HOLD -> estado previo                                       (reanudacion, con decision humana)
REVIEW | APPROVAL_REQUIRED -> APPROVED | REJECTED              (solo decision humana)
ON_HOLD -> CANCELLED                                           (solo decision humana sobre una cancelacion propuesta)
```

El motor deja el expediente en `IDENTITY_PENDING`, `REVIEW` o `APPROVAL_REQUIRED`. `ON_HOLD`, `APPROVED`, `REJECTED` y `CANCELLED` solo se alcanzan con una decision humana registrada (quien decide y por que). `FULFILLED`, `CLOSED`, `PARTIALLY_FULFILLED` y `ESCALATED` representan integraciones futuras: el agente no ejecuta derechos ni envia comunicaciones.

## Prorroga, suspension y subsanacion

El motor calcula las fechas; una persona decide aplicar cada figura. Ninguna se aplica sola.

| Figura | Que hace el motor | Que queda en el expediente |
|---|---|---|
| Prorroga (art. 71) | Amplia el plazo de un derecho, una sola vez y por un plazo igual como maximo, si se decide dentro del plazo original. No aplica a `information`. | `deadlines[derecho].extended = true` y `extension` (dias, plazo original, motivo, quien y cuando decidio) |
| Requerimiento de informacion adicional (art. 70) | Solo dentro de los 7 dias siguientes a la recepcion; el titular tiene 10. El caso pasa a `ON_HOLD`. Al reanudar, todos los plazos se desplazan los dias suspendidos (hasta el vencimiento de los 10 dias si el titular no responde). | `suspension` mientras dura; al reanudar, `suspensions[]` con `suspended_from`, `suspended_until`, `days_suspended`, y `deadlines[derecho].suspended_days` |
| Subsanacion (art. 66.2) | Observacion dentro de 5 dias; el titular tiene 5 para subsanar. Si subsana, se reanuda como en el art. 70. Si vence sin subsanar, el motor **propone** `CANCELLED` y anade un motivo HITL. | `suspension.cancellation_proposed = true`; `CANCELLED` solo con `human_decision` |

Los dias se cuentan con el tipo de dia del perfil (habiles en PE) y desde el dia siguiente. El desplazamiento por suspension es un modelo academico: no sustituye la revision legal del caso concreto.

## Casos que requieren HITL

- supresion, rectificacion, restriccion u oposicion que modifique el tratamiento;
- rechazo total o parcial;
- datos sensibles o de categorias especiales;
- datos de terceros o secretos que deban redactarse;
- conflicto con retencion, contrato, investigacion o mandato aplicable;
- identidad dudosa, representacion, menores o controversia;
- solicitud combinada (varios derechos en una misma solicitud);
- ampliacion/suspension del plazo (prorroga, requerimiento de informacion adicional);
- transferencia directa a otra organizacion;
- cualquier comunicacion externa definitiva.

## Invariantes

1. Una identidad distinta de `verified` produce cero registros descubiertos.
2. Ninguna accion (`proposed_action` ni `proposed_actions`) contiene `executed: true` en esta fase.
3. El plazo procede del perfil configurado, no del conocimiento del modelo. Cada derecho tiene su plazo en `deadlines` y `deadline_at` es el mas cercano.
4. Cada registro entregable conserva `source_system` y `record_id`.
5. Los campos listados en `third_party_fields` no aparecen en la vista preparada para el titular.
6. Si cualquiera de los derechos solicitados es `rectification`, `erasure` u `objection`, `hitl.required` es verdadero.
7. `APPROVED`, `REJECTED` y `CANCELLED` exigen una decision humana registrada; `ON_HOLD` exige una suspension activa decidida por una persona.
8. Una prorroga nunca supera el plazo original ni se aplica dos veces al mismo derecho.
