# Fase 5 — Producción: usuarios y roles, PostgreSQL, auditoría, Docker y CI

**Objetivo:** que la decisión humana quede ligada a una persona autenticada, que la evidencia no pueda alterarse sin detectarse, y que el sistema se instale y verifique con un comando. Refuerza los controles A.3.9 (derechos de acceso), A.3.14 (protección de registros) y A.3.25 (logging) de ISO/IEC 27701.

**Depende de:** fase 4. **Rama:** `fase-5`. Se puede hacer en sub-fases 5a → 5e; cada una se cierra con todas las pruebas en verde.

## 5a — Usuarios y roles

| Rol | Puede |
|---|---|
| `operador` | Registrar solicitudes, chatear, redactar borradores |
| `revisor` | Lo anterior + revisión, prórroga y decisión sobre casos cuyo aprobador sea `revisor` |
| `dpo` | Lo anterior + decisión sobre cualquier caso, decisiones automatizadas (A.1.3.11) y política de la organización |
| `auditor` | Solo lectura de expedientes, bitácora, handoffs y auditoría |

- Usuarios sintéticos (`*@example.test`), contraseñas con hash (argon2), sesión en cookie `HttpOnly`, `Secure` fuera de localhost, `SameSite=Strict`; protección CSRF en métodos que modifican datos.
- `current_user` en `dsar.api.deps`; permiso comprobado **en la API** (el frontend solo oculta botones).
- `/decision` y `/prorroga` toman el revisor **del usuario autenticado**, no del cuerpo; si `hitl.approver` exige un rol, se comprueba.
- Página `/login` y cierre de sesión en el frontend.

## 5b — PostgreSQL y auditoría solo-añadir

- Segunda implementación de `CaseRepository` para PostgreSQL, elegida por `DSAR_DB_URL`. SQLite sigue para pruebas y modo ligero.
- Migraciones versionadas (Alembic, versión fijada).
- Tabla `audit_events` **solo-añadir**: el usuario de la aplicación no tiene permisos de `UPDATE`/`DELETE`; cada fila guarda el hash de la anterior (cadena de hashes). Endpoint `GET /api/auditoria/verificar` que recorre la cadena.
- Se registran: alta de caso, borrador, revisión, prórroga, decisión, exportación, cambio de política, inicio y fin de sesión.

## 5c — Seguridad del MCP y de la API

- MCP en modo HTTP con token de portador (comparación en tiempo constante); sin token configurado, no arranca.
- Límite de peticiones en `/api/chat` y `/api/auth/*`.
- Cabeceras de seguridad en el frontend (CSP sin orígenes externos, `X-Content-Type-Options`, `Referrer-Policy`).

## 5d — Docker Compose

```text
docker-compose.yml
├── backend   (uvicorn; rag_store y caché del modelo como volúmenes de solo lectura; HF_HUB_OFFLINE=1)
├── frontend  (Next.js en modo producción)
├── db        (PostgreSQL, etiqueta exacta)
├── ollama    (perfil opcional "llm")
└── n8n       (perfil opcional "integracion": consume la API o los handoffs; nunca decide ni ejecuta)
```

Puertos publicados solo en `127.0.0.1`; secretos en `.env` (no versionado); sin descargas en tiempo de ejecución (sin modelo denso en caché ⇒ BM25 con aviso).

## 5e — Integración continua

`.github/workflows/ci.yml`:

- Backend: `pytest -q` sin el extra `dense` (pruebas densas omitidas) y con PostgreSQL como servicio para las pruebas del repositorio.
- Mediciones (RAG, filtro, alcance, enrutador) con umbrales: falla si alguna empeora.
- Prueba de que `dsar.core` solo usa la biblioteca estándar.
- Frontend: `pnpm install --frozen-lockfile`, `lint`, `build`, Vitest, Playwright y comprobación de que `api-types.ts` está al día.

## Pruebas mínimas

- [ ] Cada endpoint que modifica datos: sin sesión ⇒ 401; rol insuficiente ⇒ 403.
- [ ] La decisión registra al usuario autenticado aunque el cuerpo traiga otro nombre.
- [ ] Alterar una fila de `audit_events` ⇒ `/api/auditoria/verificar` lo detecta.
- [ ] MCP HTTP sin token ⇒ rechazado.
- [ ] `docker compose up --build` y el flujo completo de Playwright pasan contra los contenedores.

## Criterios de aceptación

- CI en verde.
- `docs/seguridad.md` actualizado con roles, autenticación, cadena de auditoría y su relación con A.3.9, A.3.14 y A.3.25.
- `README.md` con instalación por Docker y sin Docker.
- Sección 9 de `AGENTS.md` con todas las fases cerradas.

## Riesgos

- Perder la ejecución ligera: las pruebas deben seguir corriendo sin Docker, sin PostgreSQL y sin red.
- Ampliar el papel de n8n: solo orquesta (handoffs, avisos de plazos); nunca aprueba, ejecuta ni sustituye al motor.
