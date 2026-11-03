# Trazabilidad ISO/IEC 27701:2025 del Agente de Derechos

Matriz de trazabilidad que relaciona los requisitos de ISO/IEC 27701:2025 con lo que hace el agente y con la evidencia que deja. Sirve para auditar el agente; no reproduce la norma.

Este documento **no forma parte del corpus del RAG**: el asistente no lo cita. Los controles que el asistente sí conoce están en [`backend/knowledge/references/iso-control-map.md`](../backend/knowledge/references/iso-control-map.md), y los que muestra el panel del expediente se calculan en [`backend/src/dsar/services/controls.py`](../backend/src/dsar/services/controls.py).

> **Verificación (2026-10-28).** Los números y títulos de las cláusulas 4 a 11 y de los anexos se contrastaron con el índice oficial de ISO/IEC 27701:2025 (segunda edición, 2025-10), publicado como vista previa por VDE Verlag. Los números de control del Anexo A (A.1.2.x a A.1.5.x y A.3.9, A.3.14, A.3.25, A.3.31) se contrastaron con una fuente secundaria (ISMS.online), porque la vista previa no llega al Anexo A. Los resúmenes de «qué pide» son propios: para citar el texto exacto de un requisito, consulta la norma.

## 1. Estructura de la norma

Desde la edición 2025, ISO/IEC 27701 es una norma de sistema de gestión independiente: ya no se apoya en ISO/IEC 27001.

| Parte | Contenido | Relación con el agente |
|---|---|---|
| Cláusulas 4 a 10 | Requisitos del sistema de gestión de la privacidad (PIMS), con la estructura común de las normas ISO de sistemas de gestión | Obligan a la organización; el agente aporta evidencia |
| Anexo A, tabla A.1 | Controles para responsables del tratamiento (PII controllers) | Los aplica el agente, que actúa por cuenta del responsable |
| Anexo A, tabla A.2 | Controles para encargados del tratamiento (PII processors) | Fuera del alcance |
| Anexo A, tabla A.3 | Controles de seguridad comunes | Aplica una parte (acceso, registros, bitácora, datos de prueba) |
| Anexo B | Guía de implementación para responsables y encargados (normativo) | Fuente de la interpretación aplicada (B.1.3) |
| Anexos C a F | Correspondencias (informativos): C con ISO/IEC 29100, D con el RGPD, E con ISO/IEC 27018 e ISO/IEC 29151, F con la edición 2019 | No aplican directamente; el Anexo F sirve para traducir referencias antiguas (por ejemplo, 7.3.x de 2019) |

La cláusula 11 (*Further information on annexes*) solo explica cómo usar los anexos; no añade requisitos. Las cláusulas 1 a 3 son alcance, referencias normativas (ISO/IEC 29100) y definiciones.

## 2. Cláusulas del sistema de gestión

### Cláusula 4: contexto de la organización

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 4.1 | Entender el contexto y si la organización actúa como responsable, encargado o ambos | Trabaja solo como responsable; el perfil fija el marco legal | `backend/config/perfiles-jurisdiccion.json` |
| 4.2 | Partes interesadas y sus requisitos | Titulares y autoridad (en Perú, la ANPD) representados en el perfil y en el borrador | Perfil `PE-LEY29733`, plantilla de respuesta |
| 4.3 | Alcance del PIMS | Limitado a solicitudes de derechos; el control de alcance rechaza lo demás | `dsar.assistant.scope` |
| 4.4 | Establecer y mantener el PIMS | Componente del PIMS multiagente, junto a los agentes de Terceros e Inventario | Handoffs |

### Cláusula 5: liderazgo

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 5.1 | Compromiso de la dirección | No aplica: responsabilidad de la dirección | — |
| 5.2 | Política de privacidad | Política de la organización con plazos internos que nunca superan el legal | `backend/config/politica-organizacion.json` |
| 5.3 | Roles, responsabilidades y autoridades | Solo una persona aprueba o rechaza (HITL); el modelo nunca decide | Decisión humana en `audit_trail` |

### Cláusula 6: planificación

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 6.1 (6.1.1 a 6.1.3) | Acciones ante riesgos y oportunidades: valoración (6.1.2) y tratamiento (6.1.3) de riesgos de privacidad, con la selección de controles del Anexo A | Este documento e `iso-control-map.md` como base de la selección de controles para la atención de derechos | Este documento |
| 6.2 | Objetivos de privacidad medibles | Plazo legal por derecho; métricas del RAG, del filtro de evasión y del enrutador | `python -m dsar.rag.evaluate`, `python -m dsar.assistant.evaluate` |
| 6.3 | Planificación de los cambios | Una rama por fase y pruebas de referencia contra la versión anterior | `backend/tests/golden/`, `docs/historial.md` |

### Cláusula 7: soporte

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 7.1 | Recursos | No aplica | — |
| 7.2 y 7.3 | Competencia y concienciación | Guía de uso del asistente para la persona revisora | `backend/knowledge/guide/guia-de-uso.md` |
| 7.4 | Comunicación | Borrador con plantilla y lenguaje claro; solo una persona envía la respuesta desde la bandeja de salida (envío desactivado por defecto y limitado a la lista blanca) | `backend/knowledge/assets/response-template.md`, `POST /api/salida/{id}/enviar` |
| 7.5 (7.5.1 a 7.5.3) | Información documentada: creación, actualización y control | Expediente con hashes SHA-256, validador de invariantes y exportación | `dsar.core.validator`, exportación del caso |

### Cláusula 8: operación

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 8.1 | Planificación y control operacional | Flujo de estados determinista: entrada (formulario o correo), identidad, búsqueda, revisión y decisión humana | `dsar.core.engine`, `workflow-and-states.md`, `docs/correo.md` |
| 8.2 | Valoración de riesgos | Restricciones de conservación y datos de terceros marcados para revisión humana | Motivos HITL del expediente |
| 8.3 | Tratamiento de riesgos | Retiro de datos de terceros, identidad verificada por una persona antes de buscar registros (un correo nunca la verifica), acciones solo propuestas | `executed: false`, `discovered_records`, `POST /api/casos/{id}/identidad` |

### Cláusula 9: evaluación del desempeño

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 9.1 | Seguimiento y medición | Plazos y días transcurridos por expediente; métricas hit@k y MRR | `deadlines`, bandeja de casos |
| 9.2 (9.2.1 y 9.2.2) | Auditoría interna y programa de auditoría | Rastro de cada paso y decisión | `audit_trail`, pantalla de auditoría |
| 9.3 (9.3.1 a 9.3.3) | Revisión por la dirección: entradas y resultados | No aplica; los expedientes exportados sirven de entrada | Exportaciones |

### Cláusula 10: mejora

| Apartado | Qué pide | Aporte del agente | Evidencia |
|---|---|---|---|
| 10.1 | Mejora continua | Historial de versiones y mediciones que no pueden empeorar entre versiones | `docs/historial.md`, `tests/assistant/test_measurements.py` |
| 10.2 | No conformidades y acciones correctivas | Un expediente que no pasa el validador no se muestra ni se exporta | `dsar.core.validator` |

## 3. Controles del Anexo A

Los controles principales y complementarios (A.1.3.x, A.1.4.8/9, A.1.5.4/5, A.3.9, A.3.14, A.3.25, A.3.31) están descritos en [`iso-control-map.md`](../backend/knowledge/references/iso-control-map.md). Se añaden aquí dos que el mapa no recoge:

| Control | Título | Aplicación |
|---|---|---|
| A.1.2.9 | Records related to processing PII | El registro de actividades indica en qué sistemas buscar; si un sistema declarado no tiene registros del titular, se deriva al Agente de Inventario. El panel del expediente lo muestra (`controls.py`) |
| A.1.4.4 | Accuracy and quality | Fundamento de la rectificación: el titular pide corregir un dato inexacto y una persona aprueba el cambio. El panel del expediente lo muestra en los casos de rectificación |

## 4. Lo que muestra el panel del expediente

El panel «Controles ISO/IEC 27701 aplicados» del expediente (`GET /api/casos/{id}/controles`) lista los controles del Anexo A y, al final, las cláusulas que ese expediente evidencia. Los calcula `applied_controls` con una tabla fija según el estado del caso: el modelo de lenguaje no elige controles ni cláusulas.

| Cláusula | Cuándo aparece |
|---|---|
| 8.3 Tratamiento de riesgos | Identidad sin verificar (`IDENTITY_PENDING`): la búsqueda queda bloqueada |
| 8.1 Planificación y control operacional | Siempre: el motor fija el estado |
| 5.3 Roles y autoridades | Siempre: solo una persona decide; indica si hay aprobación humana requerida y cuántos motivos |
| 7.4 Comunicación | Siempre: el borrador sigue una plantilla y el envío lo decide una persona |
| 9.1 Seguimiento y medición | Siempre: vencimiento por derecho |
| 9.2 Auditoría interna | Siempre: rastro de auditoría y hashes |

Las demás cláusulas (4.x, 5.1, 5.2, 6.x, 7.1–7.3, 7.5, 8.2, 9.3 y 10.x) son obligaciones de la organización: el agente aporta evidencia, pero no dependen de un expediente concreto y no aparecen en el panel.

## 5. Evidencia por control

| Control o cláusula | Evidencia en el expediente | Prueba automatizada |
|---|---|---|
| A.1.3.7 | `status` y `audit_trail`: estados recorridos y decisión humana | `tests/core/test_invariants.py` |
| A.1.3.9 | `discovered_records` filtrados por titular, con procedencia y sin valores de terceros | `tests/core/test_invariants.py` |
| A.1.3.10 | `deadlines` y `deadline_at` calculados desde el perfil (`policy`) | `tests/core/test_calendar_profiles_policy.py` |
| A.1.3.8 | Handoff al Agente de Terceros al aprobar rectificación, supresión u oposición | `tests/api/test_api.py` (`test_applied_controls`, `test_decision_codes_and_handoffs`) |
| A.1.2.9 | Handoff al Agente de Inventario cuando faltan sistemas | `tests/api/test_api.py` (`test_applied_controls`) |
| A.1.4.8 / A.1.4.9 | Restricciones de conservación y supresión solo propuesta | `tests/services/test_services.py`, `tests/api/test_api.py` (`test_applied_controls`) |
| A.3.14 y 7.5 | Hashes SHA-256 de las entradas y resultado del validador | `tests/core/test_engine.py` |
| A.3.25 y 9.2 | Eventos del `audit_trail` | `tests/api/test_invariants_api.py` |
| A.1.4.4 | Propuesta de corrección en la rectificación | `tests/api/test_api.py` (`test_rectification_cites_accuracy_and_quality`) |
| Cláusulas del panel | 8.3 con identidad pendiente; 8.1, 5.3, 7.4, 9.1 y 9.2 en todo expediente | `tests/api/test_api.py` (`test_case_controls_include_the_clauses_the_case_evidences`) |

## 6. Fuera del alcance del agente

- Los controles de la tabla A.2 (encargados del tratamiento).
- Evaluaciones de impacto de privacidad, transferencias internacionales y contratos con encargados: los gestiona la organización o los otros agentes del PIMS.
- Las obligaciones de la dirección de las cláusulas 5.1, 7.1 y 9.3.
