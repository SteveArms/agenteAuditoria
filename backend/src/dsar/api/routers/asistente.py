"""Chat del asistente, avisos sobre borradores, plazos sin expediente y consulta al RAG."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Query

from dsar.api.deps import Ctx, strict_query
from dsar.api.schemas import (
    ChatRequest,
    ChatResponse,
    DeadlinesResponse,
    ErrorResponse,
    SearchResponse,
    WarningsRequest,
    WarningsResponse,
)
from dsar.services import cases, chat, drafting, system

ERRORS: dict[int | str, dict[str, Any]] = {code: {"model": ErrorResponse} for code in (404, 422, 502)}
router = APIRouter(prefix="/api", tags=["asistente"], responses=ERRORS)


@router.post("/chat", response_model=ChatResponse, response_model_exclude_unset=True)
def ask(body: ChatRequest, ctx: Ctx) -> dict[str, Any]:
    history = [turn.model_dump() for turn in body.history]
    return chat.ask(ctx, body.question, body.case_id, body.mode, body.model, history)


@router.post("/borradores/avisos", response_model=WarningsResponse, response_model_exclude_unset=True)
def draft_warnings(body: WarningsRequest) -> dict[str, Any]:
    return drafting.warnings(body.text)


@router.get("/plazos", response_model=DeadlinesResponse, response_model_exclude_unset=True,
            dependencies=[strict_query("derechos", "recepcion", "perfil")])
def deadlines(ctx: Ctx, derechos: str = Query(min_length=1, max_length=200, description="Lista separada por comas"),
              recepcion: date = Query(), perfil: str | None = Query(default=None, max_length=50)) -> dict[str, Any]:
    return cases.deadlines(ctx, [item.strip() for item in derechos.split(",") if item.strip()], recepcion, perfil)


@router.get("/rag/buscar", response_model=SearchResponse, response_model_exclude_unset=True,
            dependencies=[strict_query("q", "top_k")])
def search(ctx: Ctx, q: str = Query(min_length=1, max_length=500), top_k: int = Query(default=3, ge=1, le=5)) -> dict[str, Any]:
    return system.search_knowledge(ctx, q, top_k)
