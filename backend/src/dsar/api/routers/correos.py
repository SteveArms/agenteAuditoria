"""Correos entrantes: cola, sincronización con el buzón y triaje humano."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query

from dsar.api.deps import Ctx, strict_query
from dsar.api.schemas import (
    ErrorResponse,
    InboundMessage,
    InboundRow,
    MailDemo,
    MailDemoResponse,
    MailReopen,
    MailSimulation,
    MailSimulationResponse,
    MailSummary,
    MailSync,
    MailSyncResponse,
    MailState,
    TriageConfirm,
    TriageDiscard,
)
from dsar.services import intake

ERRORS: dict[int | str, dict[str, Any]] = {code: {"model": ErrorResponse} for code in (404, 409, 422, 502)}
router = APIRouter(prefix="/api/correos", tags=["correos"], responses=ERRORS)


@router.get("", response_model=list[InboundRow], dependencies=[strict_query("estado", "caso")])
def list_inbound(ctx: Ctx, estado: MailState | None = Query(default=None),
                 caso: str | None = Query(default=None, max_length=30)) -> list[dict[str, Any]]:
    return intake.list_inbound(ctx, estado, caso)


@router.get("/resumen", response_model=MailSummary)
def summary(ctx: Ctx) -> dict[str, int]:
    return intake.summary(ctx)


@router.post("/sincronizar", response_model=MailSyncResponse)
def synchronize(body: MailSync, ctx: Ctx) -> dict[str, Any]:
    return intake.synchronize(ctx, body.limit)


@router.post("/simular", response_model=MailSimulationResponse)
def simulate(body: MailSimulation, ctx: Ctx) -> dict[str, Any]:
    return intake.simulate(ctx, body.sender, body.subject, body.body)


@router.post("/demo", response_model=MailDemoResponse)
def load_demo(body: MailDemo, ctx: Ctx) -> dict[str, Any]:
    return intake.load_demo(ctx, body.count, body.seed)


@router.post("/reabrir", response_model=list[InboundMessage])
def reopen(body: MailReopen, ctx: Ctx) -> list[dict[str, Any]]:
    return intake.reopen(ctx, body.ids, body.reviewer)


@router.get("/{inbound_id}", response_model=InboundMessage)
def get_inbound(inbound_id: int, ctx: Ctx) -> dict[str, Any]:
    return intake.get(ctx, inbound_id)


@router.post("/{inbound_id}/confirmar", response_model=InboundMessage)
def confirm(inbound_id: int, body: TriageConfirm, ctx: Ctx) -> dict[str, Any]:
    return intake.confirm(ctx, inbound_id, body.reviewer, body.request_types, body.subject_email)


@router.post("/{inbound_id}/descartar", response_model=InboundMessage)
def discard(inbound_id: int, body: TriageDiscard, ctx: Ctx) -> dict[str, Any]:
    return intake.discard(ctx, inbound_id, body.reviewer, body.reason)
