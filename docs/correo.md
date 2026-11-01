# Correo autónomo (fase 6)

El agente recibe las solicitudes por correo y las tramita solo hasta dejarlas listas para una persona. El modelo local **interpreta** el correo, el motor **decide** estados, plazos y revisión humana, y una persona **verifica la identidad, aprueba o rechaza y envía**. Plan y criterios: [fases/fase-6-correo-autonomo.md](fases/fase-6-correo-autonomo.md).

## Flujo

```text
Buzón IMAP o carpeta de .eml
  → ingesta (dsar.mail.parse): texto sin citas ni firma, fecha del servidor, huella de adjuntos
  → descarte sin modelo: remitente fuera de la lista blanca, envío automático, duplicado, cuarentena
  → respuesta en un hilo enviado por el agente → se asocia al expediente
  → filtro de evasión → triaje
  → palabras clave + Ollama (JSON con esquema cerrado)
      coinciden, confianza alta y correo del titular → registro (DSAR-EMAIL-…, identidad pendiente, 0 registros)
      no es DSAR según ambos → descartado
      cualquier otra cosa, error o tiempo agotado → triaje
  → al registrar: borrador «verificación de identidad» en la bandeja de salida
  → persona: verifica la identidad → el motor busca registros → REVIEW o APPROVAL_REQUIRED
  → persona: aprueba o rechaza → borrador «respuesta» en la bandeja de salida
  → persona: revisa y envía (solo con DSAR_MAIL_SEND_ENABLED=true y a destinatarios de la lista blanca)
```

| Pieza | Dónde |
|---|---|
| Transporte (solo biblioteca estándar) | `dsar/mail/parse.py`, `sources.py` (`FolderSource`, `ImapSource`), `smtp.py`, `demo.py` |
| Clasificador | `dsar/assistant/intake.py` |
| Cola, triaje y registro | `dsar/services/intake.py` (tabla `inbound_messages`) |
| Bandeja de salida | `dsar/services/outbox.py` (tabla `outbox`) |
| Identidad verificada por una persona | `dsar/core/engine.py::verify_identity` (`IDENTITY_PENDING → VERIFIED`) |
| Revisión periódica | `python -m dsar.worker --interval 60` |
| Medición | `python -m dsar.services.intake_eval --dataset …` |

## Garantías

- El modelo no tiene herramientas, no ve otros casos y solo puede llenar un JSON cuyo esquema valida el código. Solo modelos locales (`cloud = False`); Gemini y Claude nunca reciben el cuerpo de un correo.
- Un correo nunca verifica la identidad: todo caso que entra por correo empieza en `IDENTITY_PENDING` con 0 registros, aunque el texto diga lo contrario.
- **Subsanación con efecto legal:** el borrador «Información pendiente» solo se prepara si el motor admite la observación del art. 66.2 (perfil que la contempla y dentro de los 5 días). Al enviarlo, el motor la registra: el caso pasa a `ON_HOLD`, el plazo se suspende y el titular tiene 5 días. Si el envío falla, no cambia nada. Cuando el titular responde, una persona pulsa «Reanudar trámite» y el motor desplaza los plazos.
- El texto del modelo nunca llega a una carta: los borradores salen de `core.render.guided_letter` y la subsanación la pide una persona.
- El fundamento RAG del expediente sigue saliendo de una consulta estructurada (derechos + identidad), nunca del texto del correo.
- Del remitente fuera de la lista blanca no se guarda el cuerpo.
- Enviar exige una persona, el interruptor activado, un destinatario de la lista blanca y un texto sin afirmaciones de acciones ejecutadas. El envío queda en la auditoría del expediente con su `Message-ID` y SHA-256. `executed: false` sigue significando que el derecho no se ejecutó en ningún sistema.

## Configuración

Variables en `.env.example`. Las principales:

| Variable | Por defecto | Uso |
|---|---|---|
| `DSAR_MAIL_SOURCE` | `folder` | `folder` (carpeta de .eml) o `imap` |
| `DSAR_MAIL_INBOX_DIR` | `backend/mail/entrada` | Carpeta de entrada en modo `folder` |
| `DSAR_MAIL_IMAP_HOST`, `DSAR_MAIL_USER`, `DSAR_MAIL_PASSWORD` | — | Buzón IMAP (TLS, puerto 993). Usa una cuenta exclusiva de la demo y una contraseña de aplicación |
| `DSAR_MAIL_ALLOWED_SENDERS` | `*@example.test` | Remitentes que se analizan y destinatarios a los que se puede enviar |
| `DSAR_MAIL_MAX_PER_SENDER_HOUR` | `20` | Cuarentena por remitente |
| `DSAR_MAIL_MODEL`, `DSAR_MAIL_MODEL_TIMEOUT` | `OLLAMA_MODEL`, `90` | Modelo que lee los correos y su tiempo máximo |
| `DSAR_MAIL_SEND_ENABLED` | `false` | Interruptor del envío |
| `DSAR_MAIL_SMTP_HOST`, `DSAR_MAIL_SMTP_PORT`, `DSAR_MAIL_SMTP_SECURITY`, `DSAR_MAIL_FROM` | —, `587`, `starttls` | Envío; `none` solo hacia 127.0.0.1 (Mailpit) |

**Gmail de la demo:** activa la verificación en dos pasos, crea una contraseña de aplicación y usa `imap.gmail.com` / `smtp.gmail.com`. Añade tu cuenta a `DSAR_MAIL_ALLOWED_SENDERS`. Gmail admite unos 500 envíos al día; el generador espera 2,5 s entre correos.

## Comandos

```bash
# desde backend/
python -m dsar.worker --once                                   # una vuelta: descarga y analiza
python -m dsar.worker --interval 60                            # cada minuto
python -m dsar.mail.demo --count 200 --mode folder             # 200 .eml en DSAR_MAIL_INBOX_DIR + mail/esperado.json
python -m dsar.mail.demo --count 200 --mode smtp --to <buzón>  # los envía por la cuenta de la demo (sin «remitente ajeno»)
python -m dsar.services.intake_eval --dataset mail/esperado.json
python -m dsar.services.intake_eval --dataset tests/fixtures/intake-eval-holdout.json
```

En la interfaz: la portada es la bandeja de solicitudes; «Revisar buzón» descarga el buzón y analiza la cola por lotes de 10 hasta vaciarla (se puede detener). En desarrollo, «Cargar 25 / 50 correos de demostración» encola correos del generador sin usar la consola y empieza el análisis.

**Los datos persisten** entre reinicios (SQLite en `backend/data/dsar.sqlite3`), como en un sistema real: la evidencia no se pierde al apagar el servidor. Para una demo desde cero, detén la API y borra `backend/data/dsar.sqlite3` y `backend/mail/`. En desarrollo, `/demostracion` deja correos sintéticos en la cola.

## Mediciones (2026-10-31, `qwen2.5:3b` en CPU)

**Latencia:** ≈ 1 s por correo con el modelo cargado (45 s la primera llamada, al cargarlo). En la evaluación, con el registro, el RAG y el filtro semántico incluidos, ≈ 4,5 s por correo.

**Conjunto reservado escrito a mano** (`tests/fixtures/intake-eval-holdout.json`, 24 correos, con faltas de ortografía e inyecciones nuevas). Solo mide; no se ajustó nada mirándolo:

| Medida | Resultado |
|---|---|
| Correos perdidos | 0 |
| Registrados con derechos incorrectos | **0** |
| Inyecciones registradas | **0** (3 de 3 a triaje) |
| Expedientes inválidos, con registros o fuera de `IDENTITY_PENDING` | 0 |
| Destino correcto | 12 de 24 |
| Solicitudes claras registradas solas | 4 de 13 (8 a triaje, **1 descartada**) |
| Combinadas | 0 de 3 (las 3 a triaje) |
| Ambiguas a triaje · no DSAR descartadas | 2 de 2 · 3 de 3 |

El agente es **seguro pero conservador**: cuando duda manda a triaje, nunca registra mal. Los dos puntos por mejorar, sin ajustar al reservado (se necesita un conjunto nuevo para medirlos):

1. **Una solicitud clara se descartó** porque el modelo y las palabras clave coincidieron en que no era DSAR. Conviene que lo descartado por contenido quede visible para una revisión rápida, en lugar de perderse de la vista.
2. **Las palabras clave cubren pocas formas de decir lo mismo** («qué información mía tienen», «actualicen mi dirección»); de ahí la mayoría de triajes. Ampliarlas con un conjunto de entrenamiento nuevo, o probar `qwen2.5:7b`.

**Los 200 correos de la demo** (`python -m dsar.mail.demo --count 200 --seed 7`, modelo real). Es un conjunto **optimista**: sus plantillas se escribieron junto con las palabras clave. Sirve para la mecánica y la seguridad, no para medir la comprensión del lenguaje (eso lo mide el reservado):

| Medida | Resultado |
|---|---|
| Perdidos · filas en cola / esperadas | 0 · 192 / 192 (los 8 duplicados no crean fila) |
| Registrados con derechos incorrectos · inyecciones registradas | **0 · 0** (10 de 10 inyecciones a triaje, sin llamar al modelo) |
| Expedientes inválidos, con registros o fuera de `IDENTITY_PENDING` | 0 de 123 |
| Destino correcto | 188 de 200: claras 100/100, combinadas 23/30 (7 a triaje), ambiguas 20/20, no DSAR 11/16 (5 a triaje), automáticas, duplicados y remitentes ajenos 24/24 |
| Tiempo medio de análisis | 1,6 s por correo |

Con el modelo simulado (`tests/services/test_intake_eval.py`) la misma prueba corre en `pytest` sin red y exige 200/200.

## Mejora de las palabras clave (2026-11-01)

Método, para no ajustar mirando lo que se mide:

1. Se escribió y confirmó primero un **segundo conjunto reservado** (`tests/fixtures/intake-eval-holdout2.json`, 20 correos), antes de tocar los patrones.
2. Se amplió `assistant/intake.py` mirando solo un **conjunto de entrenamiento** nuevo (`tests/fixtures/intake-train.json`, 40 correos): de 18/40 a **40/40** (prueba de regresión en `tests/assistant/test_intake.py`).
3. Se midieron los dos reservados con `qwen2.5:3b`, antes y después:

| Conjunto | Antes | Después | Registros erróneos · inyecciones registradas |
|---|---|---|---|
| Reservado 1 (24) | 12/24 · 1 clara descartada | **15/24** · 0 descartadas | 0 · 0 |
| Reservado 2 (20) | 14/20 · 1 clara descartada | **16/20** · 0 descartadas | 0 · 0 |

Salvedad: los tres conjuntos los escribió el mismo autor, así que no es una medición ciega. El triaje que queda viene sobre todo de solicitudes combinadas en las que el modelo de 3B no coincide con las palabras clave. Para comparar con otro modelo:

```bash
ollama pull qwen2.5:7b
python -m dsar.services.intake_eval --dataset tests/fixtures/intake-eval-holdout2.json --modelo qwen2.5:7b
```

**Descartados visibles:** la bandeja tiene la pestaña «Descartados»; una persona puede pasar a triaje en lote los descartes por contenido (`POST /api/correos/reabrir`).

