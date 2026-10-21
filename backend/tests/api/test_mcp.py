"""Servidor MCP: mismas restricciones que v4, sobre los servicios de v5."""

from __future__ import annotations

import asyncio
import json

import pytest
from mcp.server.mcpserver.exceptions import ToolError

from dsar.mcp import tools
from dsar.mcp.server import create_server
from dsar.services import decisions

TOOL_NAMES = ["dsar_crear_caso", "dsar_estado", "dsar_plazos", "dsar_calcular_plazos", "dsar_listar",
              "dsar_borrador", "dsar_consultar_norma", "dsar_handoffs"]
RECORD_VALUES = ("persona@example.test", "Persona Demostracion", "B-ficticio", "tercero@example.test")


def create(ctx, **changes):
    args = {"principal_id": "person-001", "request_types": ["access"], "policy_id": "PE-LEY29733",
            "received_at": "2026-10-01", "identity_status": "verified"} | changes
    return tools.crear_caso(ctx, **args)


def test_server_exposes_only_the_eight_tools_and_none_decides(service_ctx):
    names = [tool.name for tool in asyncio.run(create_server(service_ctx).list_tools())]
    assert names == TOOL_NAMES
    forbidden = ("aprob", "approve", "rechaz", "reject", "decid", "ejecut", "execute", "enviar", "send", "cancel")
    assert not [name for name in names if any(word in name for word in forbidden)]


def test_create_returns_a_minimized_summary(service_ctx):
    summary = create(service_ctx)
    assert summary["case_id"].startswith("DSAR-MCP-") and summary["record_count"] == 2
    text = json.dumps(summary, ensure_ascii=False)
    for value in RECORD_VALUES + ("person-001",):
        assert value not in text


def test_pending_identity_blocks_discovery(service_ctx):
    summary = create(service_ctx, identity_status="pending")
    assert summary["status"] == "IDENTITY_PENDING" and summary["record_count"] == 0


def test_invalid_inputs_are_tool_errors(service_ctx):
    with pytest.raises(ToolError):
        create(service_ctx, identity_status="verificada")
    with pytest.raises(ToolError):
        create(service_ctx, request_types=["borrar_todo"])
    with pytest.raises(ToolError):
        tools.estado(service_ctx, "DSAR-MCP-000000000000")
    with pytest.raises(ToolError):
        tools.estado(service_ctx, "../../x")


def test_draft_only_after_human_approval(service_ctx):
    case_id = create(service_ctx, request_types=["erasure"])["case_id"]
    with pytest.raises(ToolError, match="aprobación humana"):
        tools.borrador(service_ctx, case_id)
    decisions.decide(service_ctx, case_id, "Oficial DPO", "APPROVED", "Procede")
    assert tools.borrador(service_ctx, case_id)["draft_markdown"].startswith("# Borrador de respuesta DSAR")
    assert tools.estado(service_ctx, case_id)["human_decision"]["decision"] == "APPROVED"
    assert {item["to_agent"] for item in tools.handoffs(service_ctx, case_id)} == {"evidencia", "terceros", "inventario"}


def test_deadlines_listing_and_norm(service_ctx):
    assert tools.calcular_plazos(service_ctx, ["access"], "2026-10-01")["deadlines"]["access"]["deadline_at"] == "2026-10-23"
    case_id = create(service_ctx)["case_id"]
    assert tools.plazos(service_ctx, case_id)["deadline_at"] == "2026-10-23"
    assert [row["case_id"] for row in tools.listar(service_ctx)] == [case_id]
    fragments = tools.consultar_norma(service_ctx, "portabilidad formato estructurado", 9)["fragments"]
    assert 1 <= len(fragments) <= 5 and all(item["chunk_id"] for item in fragments)


def test_tools_are_reachable_through_the_server(service_ctx):
    server = create_server(service_ctx)
    result = asyncio.run(server.call_tool("dsar_calcular_plazos", {"request_types": ["access"],
                                                                   "received_at": "2026-10-01"}))
    assert "2026-10-23" in json.dumps(result, default=str)
