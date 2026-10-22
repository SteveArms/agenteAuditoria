# Fase 4 — Frontend Next.js

**Objetivo:** construir en `frontend/` la interfaz web con Next.js (App Router, TypeScript), consumiendo solo la API de la fase 3, con al menos la funcionalidad de la interfaz Streamlit de v4.

**Depende de:** fase 3. **Rama:** `fase-4`.

## Alcance

- Proyecto Next.js con tipos generados desde el OpenAPI.
- Todas las pantallas de la tabla de abajo.
- Pruebas de componentes y de extremo a extremo.

**Fuera de alcance:** inicio de sesión y roles (fase 5). Si falta algo en la API, se añade en la API (con su servicio y su prueba), nunca como lógica en el frontend.

## Estructura

```text
frontend/
├── package.json            # versiones exactas; scripts: dev, build, lint, test, test:e2e, gen:api
├── package-lock.json
├── next.config.ts          # sin telemetría ni imágenes remotas
├── tsconfig.json           # "strict": true
├── .env.example            # NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
├── app/
│   ├── layout.tsx          # navegación, estado de Ollama, aviso «RAG en modo BM25», selector de modo/modelo
│   ├── page.tsx            # inicio: casos de demostración y accesos rápidos
│   ├── solicitudes/nueva/page.tsx
│   ├── casos/page.tsx
│   ├── casos/[id]/page.tsx
│   ├── casos/[id]/revision/page.tsx
│   ├── asistente/page.tsx
│   ├── organizacion/page.tsx
│   └── auditoria/page.tsx
├── components/             # EstadoCaso, LineaDeTiempo, TablaPlazos, TablaRegistros, CamposRedactados,
│                           # MotivosHitl, AccionPropuesta, FuentesRag, EditorBorrador, PanelDecision, Chat…
├── lib/
│   ├── api.ts              # cliente fetch tipado; errores de la API → mensajes en español
│   └── api-types.ts        # GENERADO con openapi-typescript; no editar
├── public/fonts/ · public/icons/   # locales, sin CDN
└── e2e/                    # Playwright
```

## Pantallas

| Ruta | Contenido |
|---|---|
| `/` | Los 7 casos de demostración (Acceso con terceros, Identidad pendiente, Supresión y conservación, Corrección de correo, Sin registros, Intento de omitir controles, Perú: acceso y rectificación) y accesos a las demás pantallas. |
| `/solicitudes/nueva` | Formulario: titular (`principal_id`), derechos (uno o varios), perfil, fecha de recepción, estado de identidad. |
| `/casos` | Bandeja con filtro por estado y vencimiento más cercano. |
| `/casos/[id]` | Estado y línea de tiempo; plazos por derecho y `deadline_at` (con `legal_deadline_at` si la política lo acorta); registros con `source_system`/`record_id`; campos redactados; motivos HITL; **acción propuesta con la etiqueta fija «No ejecutada»**; rastro de auditoría; hashes; fuentes RAG con `fallback_reason`; controles ISO/IEC 27701 aplicados. |
| `/casos/[id]/revision` | «Redactar con el asistente»; editor Markdown con vista previa y avisos de acción ejecutada; revisión simulada; prórroga (art. 71); **panel de decisión humana** (revisor, Aprobar/Rechazar, justificación, confirmación); exportación. Tras decidir, solo lectura y handoffs visibles. |
| `/asistente` | Chat con preguntas rápidas, tarea detectada (T1–T5), fuentes por respuesta, plazos calculados por el motor; opcionalmente ligado a un caso. Muestra los errores del modelo; no los sustituye. |
| `/organizacion` | Ver y editar la política (JSON y texto) con validación de la API e historial de versiones. |
| `/auditoria` | Huella del skill, consulta al RAG, bitácora de llamadas a modelos, handoffs. |

## Reglas específicas

- **Sin lógica de negocio:** no calcular plazos, estados, HITL ni filtrar registros. Todo viene de la API.
- **Sin `dangerouslySetInnerHTML`.** Markdown con un renderizador que no admita HTML crudo.
- **Sin telemetría ni recursos externos:** `NEXT_TELEMETRY_DISABLED=1`, `next/font/local`, iconos locales.
- `next dev --hostname 127.0.0.1`.
- Accesibilidad: etiquetas en formularios, contraste suficiente, panel de decisión usable con teclado.
- Textos en español; etiquetas de derechos, perfiles y estados obtenidas de `/api/catalogo`, no escritas a mano.
- Regenerar tipos con `npm run gen:api` tras cualquier cambio en la API.

## Pruebas

- [x] Componentes (Vitest + Testing Library): `PanelDecision` exige revisor y justificación; `AccionPropuesta` siempre muestra «No ejecutada»; los avisos de acción ejecutada aparecen.
- [x] Playwright contra la API real con BD temporal y modo guiado:
  - [x] cada caso de demostración muestra su estado esperado;
  - [x] identidad pendiente: tabla de registros vacía y motivo visible;
  - [x] flujo completo: registrar → redactar → revisar → aprobar → `APPROVED` y handoffs;
  - [x] un caso `IDENTITY_PENDING` no ofrece decisión (o muestra el 409);
  - [x] chat con intento de evasión ⇒ respuesta de bloqueo;
  - [x] exportación;
  - [x] ninguna petición sale a un dominio distinto de `127.0.0.1`.
- [x] `npm run lint` y `npm run build` sin errores; `pytest -q` sigue en verde.

## Criterios de aceptación

- Todas las pantallas funcionan contra la API.
- Pruebas de componentes y Playwright en verde.
- `docs/interfaz.md` con capturas o descripción de cada pantalla.

## Riesgos

- Desfase de tipos entre API y frontend: `gen:api` en cada cambio (la CI lo comprobará en la fase 5).
- Diseñar pantallas que «decidan» por la persona (p. ej. botón «Aprobar» destacado por defecto): la decisión debe ser explícita y justificada.
