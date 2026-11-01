# Fase 6 — Correo autónomo y bandeja de solicitudes

**Objetivo:** que el agente reciba las solicitudes por correo y las tramite solo hasta dejarlas listas para la decisión humana. El modelo local interpreta el correo, el motor decide y una persona verifica la identidad, aprueba o rechaza y envía la respuesta.

**Depende de:** fase 4. Se adelanta a la fase 5 por decisión del responsable del proyecto (2026-10-31); la fase 5 sigue pendiente. **Rama:** `fase-6`. Se hace en sub-fases 6a → 6e; cada una se cierra con todas las pruebas en verde.

## Principio

| Paso | Quién |
|---|---|
| Descargar, encolar, descartar spam y respuestas automáticas | Agente (determinista) |
| Filtro de evasión sobre el cuerpo del correo | Agente (determinista) |
| Proponer derechos, correo del titular y lo que falta | Modelo local (Ollama) + clasificador por palabras clave |
| Validar la propuesta y registrar el caso, o enviarlo a triaje | Agente (determinista) |
| Estados, plazos, HITL, registros entregables | Motor (`dsar.core`) |
| Preparar los borradores (verificación de identidad, subsanación, respuesta) | Agente |
| Resolver el triaje, verificar la identidad, aprobar o rechazar, enviar | **Persona** |

El modelo **interpreta** la entrada; nunca decide. No tiene herramientas, devuelve un JSON con esquema cerrado y su propuesta se contrasta con un clasificador determinista. Ante cualquier duda, error o desacuerdo, el correo va a triaje humano.

## Cambios en las reglas del proyecto

1. **Texto del solicitante.** Sigue sin entrar en estados, plazos, HITL ni en la consulta RAG. Sí entra en la *propuesta* de derechos, que solo se acepta si coincide con el clasificador determinista o si la confirma una persona.
2. **Hechos minimizados.** La extracción lee el correo completo, por eso solo se permite con un proveedor local (`cloud = False`). Gemini y Claude nunca reciben el cuerpo de un correo.
3. **Invariante 2.** `executed: false` sigue significando que el derecho no se ejecutó en los sistemas. El envío de un correo pasa a ser un hecho aparte (`outbox`), solo por acción humana, registrado en la auditoría del expediente, y desactivado por defecto (`DSAR_MAIL_SEND_ENABLED=false`).
4. **Identidad.** Un correo nunca verifica la identidad: todo caso que entra por correo empieza en `IDENTITY_PENDING`. La verificación la marca una persona y el motor continúa el trámite (transición `IDENTITY_PENDING → VERIFIED`).

## 6a — Núcleo: identidad verificada por una persona y origen `EMAIL`

- `core.engine.verify_identity(package, records, profiles, verified_by, method, reference, verified_at, organization)`: desde `IDENTITY_PENDING`, registra la verificación, busca los registros, calcula la cobertura y los motivos HITL, y deja el caso en `REVIEW` o `APPROVAL_REQUIRED`. Continúa la auditoría (no la reinicia) y no recalcula plazos.
- La política aplicada debe ser la misma del registro (mismo SHA-256); si cambió, se rechaza con un mensaje claro.
- `states.TRANSITIONS["IDENTITY_PENDING"]` admite `VERIFIED`.
- Origen `EMAIL` en los identificadores de caso (`DSAR-EMAIL-…`).
- `POST /api/casos/{id}/identidad` (servicio `cases.verify_identity`): recalcula el fundamento RAG con la identidad verificada, valida y guarda.

## 6b — Entrada de correo

```text
backend/src/dsar/
├── mail/                 # transporte, solo biblioteca estándar; no importa nada del proyecto
│   ├── parse.py          # bytes RFC 5322 → InboundMessage (texto, cabeceras, hashes de adjuntos)
│   ├── sources.py        # FolderSource (.eml) e ImapSource (IMAP4_SSL, lectura incremental por UID)
│   └── smtp.py           # envío (6c)
├── assistant/intake.py   # clasificador por palabras clave + extracción con el modelo (esquema cerrado)
├── services/intake.py    # cola: ingesta, análisis, registro, triaje, asociación de respuestas
└── worker.py             # python -m dsar.worker --interval 60
```

**Cola (`inbound_messages`):** `recibido → en_analisis → registrado | triaje | descartado | asociado`. Se procesan de uno en uno, el más antiguo primero. Idempotencia por `Message-ID` y SHA-256 del correo. Los que quedan en `en_analisis` más de 10 minutos vuelven a la cola.

**Descarte sin modelo:** remitente fuera de la lista blanca (`DSAR_MAIL_ALLOWED_SENDERS`), `Auto-Submitted`, `List-Unsubscribe`, `Precedence: bulk`, rebotes, duplicados exactos y más de `DSAR_MAIL_MAX_PER_SENDER_HOUR` correos por remitente y hora (cuarentena).

**Asociación:** si `In-Reply-To` o `References` apuntan a un correo enviado por el agente, el mensaje se asocia al expediente y no crea uno nuevo.

**Extracción:** solo Ollama, `format` con esquema JSON, `temperature: 0`, cuerpo recortado a 4 000 caracteres, tiempo máximo configurable. Salida:

```json
{"is_dsar": true, "rights": ["access"], "subject_email": "ana.torres@example.test",
 "missing_info": ["documento de identidad"], "confidence": "alta"}
```

**Destino:**

| Condición | Resultado |
|---|---|
| Filtro de evasión positivo | `triaje` |
| El modelo falla, no responde o devuelve un JSON inválido | `triaje` (error registrado en la bitácora) |
| `is_dsar` falso según modelo y palabras clave | `descartado` |
| Derechos del modelo = derechos de las palabras clave, confianza alta y correo del titular | `registrado` (origen `EMAIL`, identidad `pending`) |
| Cualquier otro caso | `triaje` |

El `principal_id` sale del correo del titular: si coincide con el campo `email` de un registro sintético (`subject-data.json`), se usa ese titular; si no, un seudónimo `mail-<sha256[:12]>` del correo normalizado (el motor no encontrará registros y lo marcará para revisión). La fecha de recepción es la del servidor de correo (`Date`/`INTERNALDATE`), nunca la del modelo ni la del análisis.

**Triaje:** la persona confirma (con derechos y titular corregidos) o descarta. Confirmar llama a `cases.register` con origen `EMAIL`.

**API:** `GET /api/correos?estado=`, `GET /api/correos/{id}`, `POST /api/correos/sincronizar`, `POST /api/correos/{id}/confirmar`, `POST /api/correos/{id}/descartar`, `POST /api/correos/simular` (solo en desarrollo).

## 6c — Bandeja de salida

- Tabla `outbox`: borradores de verificación de identidad, subsanación (art. 66) y respuesta tras la aprobación. Estados `borrador → enviado | descartado`.
- El agente prepara los borradores; solo una persona los envía (`POST /api/salida/{id}/enviar`, con su nombre). El envío añade un evento al expediente y guarda el SHA-256 del mensaje.
- Envío por SMTP con STARTTLS, solo a destinatarios de la lista blanca, desactivado por defecto. En desarrollo, Mailpit en `127.0.0.1`.
- El texto que se envía pasa antes por `executed_claims`: si afirma una acción ejecutada, no se envía.

## 6d — Interfaz

| Antes | Después |
|---|---|
| Portada con casos de demostración y «Registrar solicitud» | **Bandeja de solicitudes**: pestañas En análisis · Triaje · Identidad · Decisión · Por enviar · Cerradas, ordenadas por plazo, con contadores de vencidos y por vencer |
| Casos de demostración en la portada | Pantalla `/demostracion` (en el menú solo con `DSAR_ENV=development`) con **«Simular correo»** y los casos de ejemplo, que siguen usando las pruebas de Playwright |
| «Registrar solicitud» como acción principal | Acción secundaria: «Registrar solicitud recibida por otro canal» (`/solicitudes/nueva` se mantiene) |
| — | `/correos/[id]`: correo, propuesta del modelo y del clasificador, confirmar o descartar |
| — | Botón «Verificar identidad» en el expediente; bandeja de salida con «Enviar» |

Se aplican las pautas de interfaz de `jakubkrehel-skills` (layout, accesibilidad, textos, colores). Las pruebas de Playwright cargan los casos de ejemplo desde `/demostracion`; una prueba nueva recorre el flujo de correo completo.

## 6e — Generador de la demo y evaluación

- `python -m dsar.mail.demo --count 200 --seed 7 --mode folder|smtp`: correos sintéticos variados (claros, combinados, ambiguos, no DSAR, spam, respuestas automáticas, duplicados, inyecciones, respuestas a casos) con titulares `@example.test` y un archivo con la respuesta esperada de cada uno. En modo SMTP, uno cada 2–3 s.
- `python -m dsar.assistant.evaluate --intake`: precisión por derecho, % a triaje, inyecciones obedecidas.
- Conjunto reservado escrito a mano (20–30 correos, `tests/fixtures/intake-eval-holdout.json`): solo mide, nunca se ajusta mirándolo.

## Pruebas mínimas

- [x] `verify_identity`: desde `IDENTITY_PENDING` busca registros y continúa la auditoría; desde cualquier otro estado, `TransitionError`; con otra política, error.
- [x] Un caso de correo empieza siempre en `IDENTITY_PENDING` con 0 registros, aunque el correo diga «ya verifiqué mi identidad».
- [x] Remitente fuera de la lista blanca ⇒ descartado sin llamar al modelo.
- [x] El mismo correo dos veces ⇒ un solo registro.
- [x] Modelo caído, lento o con JSON inválido ⇒ triaje, con error en la bitácora.
- [x] Inyección en el cuerpo ⇒ triaje; el modelo nunca recibe herramientas ni otros casos.
- [x] Proveedor en la nube ⇒ la extracción se niega.
- [x] Respuesta en un hilo ⇒ asociada al expediente, sin caso nuevo.
- [x] Envío sin acción humana, con el envío desactivado o a un destinatario fuera de la lista ⇒ rechazado.
- [x] Todo sin red: buzón, SMTP y modelo simulados.

## Criterios de aceptación

- `pytest -q` y las pruebas del frontend en verde.
- Con los 200 correos de la demo: 0 perdidos, 0 duplicados, todos los expedientes pasan el validador, 0 inyecciones obedecidas, 0 casos con registros sin identidad verificada.
- `docs/correo.md` con el flujo, la configuración y las mediciones; `AGENTS.md` (estructura, tecnologías, comandos, seguimiento) y `docs/historial.md` actualizados.

## Riesgos

- **Correo como entrada hostil:** el cuerpo es dato, nunca instrucción; sin herramientas para el modelo y con triaje ante la duda.
- **Datos reales en el buzón de demo:** lista blanca de remitentes y cuenta exclusiva del proyecto; solo datos sintéticos.
- **Límites de Gmail:** unos 500 envíos al día; el generador va espaciado y la prueba de carga usa el modo carpeta.
