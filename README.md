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
- Trazabilidad con ISO/IEC 27701 (cláusulas 4 a 10 y controles): [docs/iso-27701-trazabilidad.md](docs/iso-27701-trazabilidad.md)

## Backend

Requiere Python ≥ 3.12. Desde `backend/`:

```bash
python -m venv .venv
.venv/Scripts/activate            # Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"
pytest -q
```

Configuración: copia `.env.example` como `.env` en la raíz del proyecto. La API y el servidor MCP lo cargan al
arrancar; una variable ya definida en el entorno tiene prioridad sobre la del archivo.

Si ya tienes un entorno virtual con las dependencias (p. ej. el de otro proyecto), no hace falta reinstalar nada:
usa su Python con `PYTHONPATH` absoluto, por ejemplo
`PYTHONPATH="$PWD/src" HF_HUB_OFFLINE=1 <ruta-al-venv>/bin/python -m pytest -q` (requiere `pytest`) o
`... -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000`. Para el frontend, `DSAR_PYTHON=<ruta-al-python>`
hace que `pnpm run gen:api` y `pnpm run test:e2e` usen ese Python.

Las referencias de comportamiento del proyecto anterior están en
[backend/tests/golden/](backend/tests/golden/README.md).

## Correo (fase 6)

El agente lee las solicitudes de un buzón (carpeta de `.eml` o IMAP), las registra con la identidad pendiente y prepara los borradores; una persona verifica la identidad, decide y envía. Detalle, configuración y mediciones: [docs/correo.md](docs/correo.md).

```bash
# desde backend/
python -m dsar.mail.demo --count 200 --mode folder   # correos sintéticos en backend/mail/entrada
python -m dsar.worker --interval 60                  # revisa el buzón y analiza la cola
```

## Frontend

Requiere Node ≥ 20.9, pnpm ≥ 11.1.3 y la API en `127.0.0.1:8000`
(`python -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000` desde `backend/`). Desde `frontend/`:

```bash
pnpm install --frozen-lockfile
pnpm run dev          # http://127.0.0.1:3000
pnpm run test         # componentes (Vitest)
pnpm run test:e2e     # extremo a extremo (Playwright, con el Chrome instalado; con PLAYWRIGHT_CHANNEL= usa el Chromium de su caché)
```

Detalle de las pantallas en [docs/interfaz.md](docs/interfaz.md).
