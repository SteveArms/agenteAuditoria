# Fase 0 — Repositorio nuevo

**Objetivo:** crear el proyecto v5 en otra ubicación, vacío pero listo para trabajar: estructura de carpetas, git, entorno de Python, herramientas de prueba y la documentación de este plan en su lugar.

**Depende de:** nada. **Rama:** `main` (primer commit), luego `fase-1`.

## Alcance

- Carpeta y repositorio git nuevos.
- Esqueleto del backend como paquete Python instalable, con `pytest` funcionando.
- Copia de los documentos del plan.
- Referencias de comportamiento (*golden*) generadas con el proyecto anterior.

**Fuera de alcance:** portar código del motor, RAG o asistente; FastAPI; Next.js.

## Tareas

1. [x] Crear `C:\Users\Admin\Documents\Auditoria-TIF\dsar-agente-v5\` (o la ubicación que se elija; si cambia, actualizar `AGENTS.md` y `CLAUDE.md`). Se eligió `C:\Users\Admin\Documents\Auditoria-TIF\agDerechosAUD\Interfaz\Interfaz`.
2. [x] Copiar desde `PROYECTO/Interfaz/`:
   - `AGENTS.md` y `CLAUDE.md` → raíz;
   - `contexto-agente-derechos.md` → `docs/`;
   - `fases/` → `docs/fases/`.
3. [x] `git init`, `.gitignore` (`.venv/`, `__pycache__/`, `.pytest_cache/`, `.env`, `backend/data/`, `backend/handoffs/`, `backend/exports/`, `frontend/node_modules/`, `frontend/.next/`).
4. [x] `backend/pyproject.toml`:
   - nombre `dsar`, `requires-python = ">=3.12"`, paquete en `src/dsar/`;
   - sin dependencias de ejecución todavía;
   - extra `dev` con `pytest` en versión exacta;
   - extra `dense` vacío (se llena en la fase 2).
5. [x] Esqueleto vacío: `backend/src/dsar/__init__.py` y los subpaquetes `core`, `rag`, `assistant`, `services`, `storage`, `api`, `mcp` con `__init__.py`.
6. [x] `backend/tests/test_smoke.py`: importa `dsar` y comprueba la versión. `pytest -q` en verde.
7. [x] **Referencias de comportamiento.** En el proyecto anterior, sin modificarlo, ejecutar el motor para cada solicitud de `tests/fixtures/request-*.json` y para los 7 casos del catálogo, y guardar los `case-package.json` en `backend/tests/golden/`. Anotar el comando y la versión exacta en `backend/tests/golden/README.md`. Como el motor usa la fecha actual, generar las referencias con una **fecha de recepción fija** (pasada en la solicitud) para que sean reproducibles.
8. [x] Copiar el `.env.example` del proyecto anterior y añadir las variables nuevas que se vayan definiendo.
9. [x] `README.md` breve: qué es, cómo instalar el backend, cómo ejecutar las pruebas.
10. [x] `docs/historial.md` con la entrada «v5 — fase 0».
11. [x] Primer commit en `main`; crear la rama `fase-1`.

## Criterios de aceptación

- `pip install -e ".[dev]"` y `pytest -q` funcionan desde `backend/`.
- La estructura coincide con la sección 4 de `AGENTS.md` (carpetas vacías donde aún no hay código).
- `backend/tests/golden/` contiene las referencias y su `README.md`.
- El proyecto anterior no tiene ningún cambio.

## Riesgos

- Generar las referencias con la fecha del día: no serían reproducibles. Usar fecha fija.
- Copiar `data/`, `.venv/` o `.env` del proyecto anterior. Solo se copia lo que indica cada fase.
