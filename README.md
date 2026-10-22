# Agente de Derechos DSAR v5

Agente especializado en solicitudes de derechos de los titulares (información, acceso, portabilidad,
rectificación, supresión y oposición) dentro de un PIMS multiagente basado en ISO/IEC 27701:2025 y la
Ley 29733 (Perú). Convierte una solicitud en un expediente trazable y un borrador de respuesta; **la
decisión siempre la toma una persona** y el LLM nunca decide.

Demostración académica con **datos sintéticos** (`example.test`). No ejecuta cambios, no envía
comunicaciones y no constituye asesoramiento legal.

- Instrucciones del proyecto: [AGENTS.md](AGENTS.md)
- Contexto del dominio: [docs/contexto-agente-derechos.md](docs/contexto-agente-derechos.md)
- Plan por fases: [docs/fases/](docs/fases/)
- Historial: [docs/historial.md](docs/historial.md)

## Backend

Requiere Python ≥ 3.12. Desde `backend/`:

```bash
python -m venv .venv
.venv/Scripts/activate            # Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"
pytest -q
```

Las referencias de comportamiento del proyecto anterior están en
[backend/tests/golden/](backend/tests/golden/README.md).

## Frontend

Requiere Node ≥ 20.9, pnpm ≥ 11.1.3 y la API en `127.0.0.1:8000`
(`python -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000` desde `backend/`). Desde `frontend/`:

```bash
pnpm install --frozen-lockfile
pnpm run dev          # http://127.0.0.1:3000
pnpm run test         # componentes (Vitest)
pnpm run test:e2e     # extremo a extremo (Playwright, con el Chrome instalado)
```

Detalle de las pantallas en [docs/interfaz.md](docs/interfaz.md).
