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

## v5 — fase 1 (2026-10-21)

Núcleo determinista `dsar.core` portado desde `dsar_case.py` y `validate_case.py` de v4. Ver
[motor.md](motor.md).

- Módulos: `errors`, `states`, `calendar`, `profiles`, `policy`, `hashing`, `engine`, `procedures`,
  `render` y `validator`. Solo biblioteca estándar (con prueba). Sin lectura del reloj del sistema:
  `build_case` recibe `generated_at` como parámetro obligatorio.
- Configuración: `config/perfiles-jurisdiccion.json` (desde `tests/fixtures/policies.json` de v4) y
  `config/politica-organizacion.json` (copia exacta). Fixtures y referencias de `knowledge/` copiadas.
- **Referencias:** los 11 expedientes de `tests/golden/` se reproducen con igualdad exacta (JSON y
  borrador Markdown). No se regeneró ninguna referencia.
- **Mejoras legales calculadas** (antes solo documentadas): prórroga del art. 71, requerimiento de
  información adicional del art. 70 (estado `ON_HOLD` y desplazamiento de plazos al reanudar) y
  subsanación del art. 66.2 (propuesta de `CANCELLED` sujeta a decisión humana).
- **Decisión humana en el núcleo:** la regla de v4 (`app/service.py::decide_case`) pasa a
  `procedures.apply_human_decision`, ahora también para `CANCELLED`. Persistencia y handoffs quedan
  para la fase 3.
- CLI `python -m dsar.cli` con los escenarios `access`, `pending`, `erasure` y `pe-combined`. El modo
  interactivo de `demo/dsar_simulator.py` no se porta.
- 116 pruebas (`pytest -q`).

### Diferencias intencionales con v4

| Cambio | v4 | v5 | Motivo |
|---|---|---|---|
| Política con un plazo interno mayor que el legal | Se aceptaba con advertencia y motivo HITL «advertencias frente al perfil legal» | Error al cargar la política y en `build_case`; el motivo HITL desaparece | Criterio de la fase 1 e invariante 10 |
| Feriados | Lista plana en el perfil | Agrupados por año; un cómputo que llega a un año sin feriados falla con `CalendarError` | Evitar fechas incorrectas en 2027 sin calendario |
| Validador | — | Nuevas reglas: último evento = estado, estados de auditoría admitidos, `ON_HOLD` con suspensión, `CANCELLED` con decisión, prórroga válida; la decisión exige justificación | Cubrir las figuras nuevas |
| `source_hashes.policies` en la CLI | SHA-256 de `tests/fixtures/policies.json` | SHA-256 de `config/perfiles-jurisdiccion.json` | Nuevo archivo de perfiles |

Ninguna de estas diferencias afecta a las referencias: ninguna usa una política más larga que la ley
ni cruza de año.
