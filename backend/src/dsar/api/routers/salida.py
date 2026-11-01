"""Bandeja de salida: borradores al titular; el envío exige a una persona y está desactivado por defecto."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query, status

from dsar.api.deps import Ctx, strict_query
from dsar.api.schemas import ErrorResponse, OutboxCreate, OutboxEdit, OutboxItem, OutboxSend, TriageDiscard
from dsar.services import outbox

ERRORS: dict[int | str, dict[str, Any]] = {code: {"model": ErrorResponse} for code in (404, 409, 422, 502)}
router = APIRouter(prefix="/api/salida", tags=["salida"], responses=ERRORS)


@router.get("", response_model=list[OutboxItem], dependencies=[strict_query("estado", "caso")])
def list_outbox(ctx: Ctx, estado: str | None = Query(default=None, max_length=20),
                caso: str | None = Query(default=None, max_length=30)) -> list[dict[str, Any]]:
    return outbox.list_outbox(ctx, estado, caso)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=OutboxItem)
def prepare(body: OutboxCreate, ctx: Ctx) -> dict[str, Any]:
    return outbox.prepare(ctx, body.case_id, body.kind, body.to_address, missing=body.missing)


@router.get("/{outbox_id}", response_model=OutboxItem)
def get_outbox(outbox_id: int, ctx: Ctx) -> dict[str, Any]:
    return outbox.get(ctx, outbox_id)


@router.put("/{outbox_id}", response_model=OutboxItem)
def edit(outbox_id: int, body: OutboxEdit, ctx: Ctx) -> dict[str, Any]:
    return outbox.edit(ctx, outbox_id, body.reviewer, body.subject, body.body)


@router.post("/{outbox_id}/enviar", response_model=OutboxItem)
def send(outbox_id: int, body: OutboxSend, ctx: Ctx) -> dict[str, Any]:
    return outbox.send(ctx, outbox_id, body.reviewer)


@router.post("/{outbox_id}/descartar", response_model=OutboxItem)
def discard(outbox_id: int, body: TriageDiscard, ctx: Ctx) -> dict[str, Any]:
    return outbox.discard(ctx, outbox_id, body.reviewer, body.reason)
