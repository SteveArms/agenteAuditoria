# Historial

## v5 — fase 0 (2026-10-21)

- Proyecto v5 creado en `agDerechosAUD/Interfaz/Interfaz` (en lugar de la ubicación sugerida
  `dsar-agente-v5`); rutas actualizadas en `AGENTS.md` y `CLAUDE.md`.
- Documentos del plan movidos a `docs/` (`contexto-agente-derechos.md`, `fases/`).
- Repositorio git, `.gitignore`, `.env.example` (heredado de v4) y `README.md`.
- Backend como paquete instalable `dsar` 5.0.0.dev0 (`backend/pyproject.toml`), subpaquetes vacíos
  `core`, `rag`, `assistant`, `services`, `storage`, `api`, `mcp` y prueba de humo.
- Referencias de comportamiento en `backend/tests/golden/`: 11 expedientes generados con el motor v4
  (4 solicitudes de `tests/fixtures/` y los 7 casos del catálogo) con fecha de recepción fija
  `2026-10-01`. Todas pasan el validador v4 y tienen el estado esperado.
- Proyecto anterior sin cambios (comprobado con SHA-256 de todos sus archivos antes y después).
