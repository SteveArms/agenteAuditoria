# Integración: MCP y handoffs

El Agente DSAR es uno de los ocho agentes del PIMS. Se comunica con los demás de dos formas: un
**servidor MCP** que otros agentes (o Claude Code) pueden consultar, y **handoffs**, sobres JSON que
deja al registrarse una decisión humana. Ninguno de los dos aprueba, rechaza ni ejecuta nada.

## Servidor MCP (`dsar.mcp`)

```bash
# desde backend/
python -m dsar.mcp.server            # stdio (Claude Code, Claude Desktop)
python -m dsar.mcp.server --http     # streamable-http en 127.0.0.1:8001/mcp
```

Implementado con el SDK `mcp` 2.3.0 (`MCPServer`) sobre los mismos servicios que la API
(`dsar.services`): mismas reglas, misma base de datos (`DSAR_DB_PATH`) y mismos handoffs.

| Herramienta | Tarea | Qué devuelve |
|---|---|---|
| `dsar_crear_caso` | T1 | Registra y tramita una solicitud (ID `DSAR-MCP-…`). Devuelve el **resumen minimizado** (estado, derechos, plazos, número de registros, campos redactados, motivos HITL), nunca registros ni valores |
| `dsar_estado` | T5 | Resumen minimizado + aprobador, decisión humana, handoffs y cobertura |
| `dsar_plazos` | T4 | Plazos por derecho de un expediente |
| `dsar_calcular_plazos` | T4 | Plazos sin expediente (sin datos personales) |
| `dsar_listar` | — | Bandeja ordenada por plazo |
| `dsar_borrador` | T3 | Borrador con datos del titular **solo si el caso está `APPROVED`** por una persona; si no, error |
| `dsar_consultar_norma` | T2 | Fragmentos del RAG (1–5) con procedencia y `fallback_reason` |
| `dsar_handoffs` | — | Handoffs del caso o de todos |

- No existen herramientas para aprobar, rechazar, cancelar, ejecutar ni enviar. La decisión humana solo
  se registra por la API (`POST /api/casos/{id}/decision`), desde el panel. `tests/api/test_mcp.py`
  comprueba que la lista de herramientas es exactamente esta.
- Los errores esperados (entrada inválida, caso inexistente, borrador no aprobado) se devuelven como
  `ToolError`, con el mensaje y sin traza.
- Modo HTTP solo en `127.0.0.1` y **sin autenticación** hasta la fase 5 (token de portador). No lo
  expongas fuera del equipo.

Configuración de ejemplo para Claude Code (`.mcp.json` en la raíz; en Linux o macOS usa
`backend/.venv/bin/python`):

```json
{
  "mcpServers": {
    "dsar": {
      "command": "backend/.venv/Scripts/python",
      "args": ["-m", "dsar.mcp.server"],
      "env": {"DSAR_DB_PATH": "backend/data/dsar.sqlite3"}
    }
  }
}
```

## Handoffs (`dsar.storage.handoffs`)

Al registrar una decisión humana (`APPROVED`, `REJECTED` o `CANCELLED`), `decisions.decide` genera los
sobres. Cada uno se guarda en la tabla `handoffs` y en `DSAR_HANDOFF_DIR/<id-del-caso>/<agente>.json`;
el expediente recibe un resumen en `handoffs`.

```json
{
  "from_agent": "dsar",
  "to_agent": "evidencia",
  "case_ref": "DSAR-API-0123456789AB",
  "control_ref": "A.3.14",
  "action": "archivar_expediente",
  "payload": {"status": "APPROVED", "package_sha256": "…", "audit_events": 6, "decided_by": "…", "controls": ["A.1.3.7", "…"]},
  "requires_hitl": false,
  "created_at": "2026-10-20T15:00:00+00:00",
  "sha256": "…"
}
```

| Agente | Cuándo | Control | Contenido |
|---|---|---|---|
| Evidencia | Siempre que hay decisión humana | A.3.14 | Estado, derechos, perfil, SHA-256 del expediente, nº de eventos de auditoría, quién decidió |
| Terceros | `APPROVED` con rectificación, supresión u oposición y registros localizados | A.1.3.8 | Derechos, sistemas y **nombres** de campos afectados; requiere HITL |
| Inventario | Sistemas declarados sin registros del titular | A.1.2.9 | Sistemas faltantes y encontrados |

**Sin datos personales:** ningún handoff lleva valores de los registros, el `principal_id` ni el
texto del solicitante; solo referencias, sistemas, nombres de campos y hashes (prueba en
`tests/services/test_services.py`).

## Bitácora de llamadas a modelos

`chat.ask` y `drafting.draft` registran cada llamada al LLM en la tabla `llm_calls`, también las que
fallan: proveedor, modelo, SHA-256 del prompt, latencia, resultado y error. No se guarda el texto del
prompt ni el de la respuesta. Se consulta en `GET /api/auditoria/llm`.
