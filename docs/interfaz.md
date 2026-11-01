# Interfaz web (`frontend/`)

Next.js 16 (App Router) con React 19 y TypeScript estricto. **Solo presenta** lo que devuelve la API de
`dsar.api`: no calcula plazos, estados, HITL ni qué registros se entregan. Las etiquetas de derechos,
perfiles y estados vienen de `GET /api/catalogo`.

```bash
# desde frontend/ (con la API en 127.0.0.1:8000)
pnpm install --frozen-lockfile
pnpm run dev                      # 127.0.0.1:3000, sin telemetría
pnpm run gen:api                  # openapi.json + lib/api-types.ts desde el backend
pnpm run lint && pnpm run typecheck && pnpm run test
pnpm run test:e2e                 # API real con BD temporal + build de producción + Chrome instalado
```

## Pantallas

| Ruta | Contenido |
|---|---|
| Armazón (`layout.tsx`) | Navegación lateral; estado de la API y de Ollama; aviso «RAG en modo BM25» con su `fallback_reason` cuando no hay modelo denso; selector del modo de respuesta (guiado, Ollama, Gemini, Claude Code) y del modelo local. El modo se recuerda en `localStorage` |
| `/` | **Bandeja de solicitudes** (fase 6): vencidos, por vencer en 3 días o menos, correos en análisis y lo que espera a una persona; filtros agrupados por quién debe actuar, cada grupo un control segmentado con su rótulo: Vista (Todos, por defecto) · **Esperan a una persona** (Triaje, Identidad, Decisión, Por enviar; los contadores con pendientes se resaltan) · Del agente (En cola) · Archivo (Descartados, Cerradas) (botones `aria-pressed`); «Actualizar cada 10 s» junto al estado de la revisión, en la cabecera; en «Descartados», casillas y «Pasar a triaje» en lote (`POST /api/correos/reabrir`); «Revisar buzón» analiza la cola por lotes de 10 hasta vaciarla, con avance y «Detener»; en desarrollo, «Cargar 25 correos de demostración» y «Cargar 50 correos de demostración» (`POST /api/correos/demo`), que empiezan el análisis sin otro clic; cada correo muestra su estado al lado (En cola · Analizando · En triaje · Registrado · Descartado · Respuesta del titular, componente `EstadoCorreo`); actualización cada 10 s que se puede pausar; «Registrar solicitud recibida por otro canal» como acción secundaria |
| `/indicadores` | Panel de indicadores (`GET /api/indicadores`), según la skill `dataviz`: **cifra principal** «resueltos dentro del plazo» con medidor; tarjetas (con línea de tendencia semanal en «Expedientes»); **barra segmentada** de los expedientes abiertos según su plazo (paleta de estado: en plazo, por vencer, vencidos, siempre con nombre); **línea con área** de las solicitudes por semana (últimas 8, también las vacías) con cursor que sigue al ratón o a las flechas; barras segmentadas del canal de entrada y del destino de los correos (paleta categórica fija azul, naranja, aguamarina, amarillo, validada con `validate_palette.js` contra la tarjeta blanca); barras ordenadas de estados, derechos, motivos de revisión, decisiones, descartes y llamadas. Cada gráfico tiene leyenda o título, «Ver como tabla» y tooltip; las cifras de un segmento solo se imprimen si caben |
| `/correos/[id]` | Correo recibido (remitente, fecha, cuerpo, adjuntos solo como huella), propuesta de las palabras clave y del modelo, motivo del destino. En triaje: la persona confirma derechos y correo del titular (registra el caso con origen `EMAIL`) o descarta con motivo |
| `/salida/[id]` | Borrador de la bandeja de salida: editar asunto y texto, avisos de acción ejecutada, «Enviar correo» (desactivado y explicado si `DSAR_MAIL_SEND_ENABLED` no está activo, y mientras haya cambios sin guardar) y descarte con motivo |
| `/demostracion` | En el menú solo con `DSAR_ENV=development`. Simulador de correos con ejemplos (acceso, supresión y oposición, ambiguo, evasión, no DSAR) y los 7 casos de demostración del catálogo («Cargar caso» lo registra por la API y abre el expediente) |
| `/solicitudes/nueva` | Formulario: titular (identificador sintético), perfil, derechos (uno o varios; los que el perfil no admite aparecen deshabilitados según `supported_rights` del catálogo), fecha de recepción (por defecto, hoy en la zona horaria del navegador, contado desde el reloj UTC de la API), identidad verificada (simulación) y descripción |
| `/casos` | Bandeja ordenada por vencimiento más cercano, con filtro por estado. En los expedientes abiertos (`open` de la API) indica los días que faltan según el día del navegador («en 9 días», «vence hoy», «vencido hace 2 días»); es solo una ayuda visual, el plazo lo calcula el motor |
| `/casos/[id]` | Canal de entrada (formulario, MCP o correo); «Verificar identidad» en `IDENTITY_PENDING` (persona, método, referencia y confirmación; `POST /api/casos/{id}/identidad`); panel «Trámite suspendido» en `ON_HOLD` (motivo, hasta cuándo responde el titular, base legal y «Reanudar trámite»); correos recibidos y preparados del expediente y «Pedir información al titular» (al enviarlo se suspende el plazo, art. 66.2); estado; decisión humana si existe; plazos por derecho con el plazo legal cuando la política lo acorta, base legal, prórroga y suspensión; identidad y motivos HITL con el aprobador; registros con `source_system`/`record_id`, campos de terceros y confidenciales retirados y restricciones; acciones propuestas con la etiqueta fija **«No ejecutada»**; rastro de auditoría; hashes SHA-256; controles ISO/IEC 27701 aplicados (`GET /api/casos/{id}/controles`); fuentes RAG con `fallback_reason` |
| `/casos/[id]/revision` | Borrador inicial (estructura del motor); «Redactar con el asistente» con el modo elegido; editor Markdown con vista previa y avisos de acción ejecutada (`POST /api/borradores/avisos`); revisión simulada; prórroga del art. 71 (el formulario muestra el plazo vigente, la prórroga máxima, los días a prorrogar, el nuevo vencimiento, el tope legal y hasta cuándo comunicarla; no deja registrar más del máximo); **panel de decisión humana**; exportación. Tras decidir, el borrador queda en solo lectura y se muestran los handoffs |
| `/asistente` | Chat con preguntas rápidas del catálogo, opcionalmente ligado a un expediente. Cada respuesta muestra el alcance (`dsar`, `blocked`…), la tarea T1–T5, el modo y el modelo, los plazos calculados por el motor, las fuentes y los avisos. Los errores del modelo se muestran tal cual: no se sustituyen por otra respuesta |
| `/organizacion` | **Formulario por campos** (organización, versión, vigencia, perfil legal, plazo interno por derecho con el plazo legal al lado y aviso si lo supera, aprobadores, campos confidenciales, sistemas, canales y métodos de identidad), el procedimiento en Markdown y un panel «Avanzado: reglas en JSON» que edita la misma política (los campos que el formulario no conoce se conservan); «Validar y guardar» pide confirmación (la API rechaza una política que alargue un plazo legal); historial de versiones |
| `/auditoria` | Huella SHA-256 del skill, consulta directa al RAG, bitácora de llamadas a modelos y handoffs (con el expediente al que pertenece cada uno, enlazado) |

## Panel de decisión humana

- Sin opción preseleccionada: la persona elige «Aprobar» o «Rechazar».
- Exige quién decide, la justificación y una casilla de confirmación de la revisión. El botón queda
  deshabilitado hasta completarlos.
- Se puede usar solo con el teclado (prueba en `tests/components.test.tsx`).
- El frontend no decide qué estados admiten decisión. Si el caso no lo admite (por ejemplo,
  `IDENTITY_PENDING`), la API responde 409 y el panel muestra ese mensaje.

## Seguridad y privacidad

- Todo en `127.0.0.1`: `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000`. Las pruebas e2e fallan si alguna
  petición del navegador sale a otro dominio.
- Sin telemetría: `scripts/next.mjs` fija `NEXT_TELEMETRY_DISABLED=1` en `dev`, `build` y `start`.
- Sin CDN ni recursos externos: fuente Josefin Sans local (`app/fonts/`, licencia OFL), iconos SVG
  propios e imágenes remotas desactivadas.
- Markdown con `react-markdown`, `skipHtml` y sin imágenes. `dangerouslySetInnerHTML` está prohibido por
  ESLint (`react/no-danger`).
- Cabeceras `X-Content-Type-Options: nosniff` y `Referrer-Policy: no-referrer`. La CSP completa llega en
  la fase 5.

## Tipos y cliente de la API

- `lib/api-types.ts` se **genera** con `openapi-typescript` a partir de `openapi.json`, que vuelca el
  backend (`python -m dsar.api.openapi`). No se edita a mano: tras cambiar la API se ejecuta
  `pnpm run gen:api`.
- `lib/api.ts` es el cliente tipado. Traduce el formato de error de la API
  (`{"error": {"codigo", "mensaje"}}`) a `ApiError` con mensajes en español, y avisa si no hay conexión.

## Pruebas

| Tipo | Archivo | Qué comprueba |
|---|---|---|
| Componentes (Vitest + Testing Library) | `tests/components.test.tsx` | `PanelDecision` exige revisor, decisión, justificación y confirmación; muestra el 409; se usa con el teclado. `AccionPropuesta` siempre dice «No ejecutada». `EditorBorrador` muestra los avisos. `Markdown` sin HTML ni imágenes. Tabla vacía con identidad pendiente |
| Cliente (Vitest) | `tests/api.test.ts` | URL por defecto en 127.0.0.1, traducción de errores, sin conexión, codificación del identificador |
| Extremo a extremo (Playwright) | `e2e/app.spec.ts` | Los 7 casos con su estado; identidad pendiente sin registros y con motivo; flujo registrar → redactar → revisar → aprobar → `APPROVED` + handoffs → exportar; `IDENTITY_PENDING` con el 409 visible; chat que bloquea la evasión; chat guiado con plazos del motor; formulario de nueva solicitud; ninguna petición fuera de 127.0.0.1 |

Las pruebas e2e arrancan la API real (`scripts/e2e-backend.mjs`, BD en `frontend/.e2e-data/`, Ollama
apagado a propósito, modo guiado) y el frontend en modo producción. Usan el Chrome instalado
(`channel: "chrome"`), así que no descargan navegadores.

## Fechas y horas

Los instantes que devuelve la API (UTC) se muestran en la zona horaria del navegador con su desfase, por ejemplo
«25/10/2026 22:01 (UTC−5)» en Perú; desde otro país se ve la hora de allí. Afecta a la decisión humana, la prórroga
y la bitácora de modelos. Las fechas límite y de recepción son días y no se convierten. En el detalle del expediente y en la bandeja, mientras espera
decisión, cada plazo indica cuánto falta («en 21 días», «vence hoy», «vencido hace 2 días») según el día del navegador; el plazo
lo calcula el motor. Los plazos se presentan como **una ficha por derecho** (`TablaPlazos`): fecha vigente y cuánto falta; plazo («15 días
hábiles» o «15 días hábiles + 15 de prórroga»); si la política interna acorta la ley, la etiqueta «Más estricto que la ley» y el
**plazo legal** aparte; si hay prórroga, solo lo necesario para validarla: «+10 días hábiles (máximo 20) · vencía …», el **tope legal** y quién la decidió y
cuándo (hora del navegador); la suspensión, si existe; y la base legal.
