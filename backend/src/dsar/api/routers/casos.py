"""Expedientes: registro, consulta, borrador, revisión, decisión humana, prórroga y exportación."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query, status

from dsar.api.deps import CaseId, Ctx, strict_query
from dsar.api.schemas import (
    CaseCreate,
    CaseCreated,
    CasePackage,
    AppliedControl,
    CaseRow,
    DecisionRequest,
    DecisionResponse,
    DraftRequest,
    DraftResponse,
    ErrorResponse,
    ExportRequest,
    ExtensionOptions,
    Right,
    ExportResponse,
    ExtensionRequest,
    IdentityVerificationRequest,
    ResumeRequest,
    ReviewRequest,
)
from dsar.services import cases, controls, decisions, drafting, export

ERRORS: dict[int | str, dict[str, Any]] = {code: {"model": ErrorResponse} for code in (404, 409, 422, 502)}
router = APIRouter(prefix="/api/casos", tags=["casos"], responses=ERRORS)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=CaseCreated, response_model_exclude_unset=True)
def create_case(body: CaseCreate, ctx: Ctx) -> dict[str, Any]:
    return cases.register(ctx, body.model_dump(mode="json"))


@router.get("", response_model=list[CaseRow], response_model_exclude_unset=True,
            dependencies=[strict_query("estado")])
def list_cases(ctx: Ctx, estado: str | None = Query(default=None, max_length=30)) -> list[dict[str, Any]]:
    return cases.list_cases(ctx, estado)


@router.get("/{case_id}", response_model=CasePackage, response_model_exclude_unset=True)
def get_case(case_id: CaseId, ctx: Ctx) -> dict[str, Any]:
    return cases.get(ctx, case_id)


@router.get("/{case_id}/controles", response_model=list[AppliedControl], response_model_exclude_unset=True)
def case_controls(case_id: CaseId, ctx: Ctx) -> list[dict[str, Any]]:
    return controls.for_case(ctx, case_id)


@router.post("/{case_id}/identidad", response_model=CaseCreated, response_model_exclude_unset=True)
def verify_identity(case_id: CaseId, body: IdentityVerificationRequest, ctx: Ctx) -> dict[str, Any]:
    return cases.verify_identity(ctx, case_id, body.reviewer, body.method, body.reference)


@router.post("/{case_id}/borrador", response_model=DraftResponse, response_model_exclude_unset=True)
def draft(case_id: CaseId, body: DraftRequest, ctx: Ctx) -> dict[str, Any]:
    return drafting.draft(ctx, case_id, body.mode, body.model, body.letter)


@router.post("/{case_id}/revision", response_model=CasePackage, response_model_exclude_unset=True)
def review(case_id: CaseId, body: ReviewRequest, ctx: Ctx) -> dict[str, Any]:
    return decisions.review(ctx, case_id, body.reviewer, body.note, body.decision)


@router.post("/{case_id}/decision", response_model=DecisionResponse, response_model_exclude_unset=True)
def decide(case_id: CaseId, body: DecisionRequest, ctx: Ctx) -> dict[str, Any]:
    return decisions.decide(ctx, case_id, body.reviewer, body.decision, body.note)


@router.post("/{case_id}/prorroga", response_model=CasePackage, response_model_exclude_unset=True)
def extend(case_id: CaseId, body: ExtensionRequest, ctx: Ctx) -> dict[str, Any]:
    return decisions.extend(ctx, case_id, body.right, body.reason, body.reviewer, body.days)


@router.post("/{case_id}/reanudar", response_model=CasePackage, response_model_exclude_unset=True)
def resume(case_id: CaseId, body: ResumeRequest, ctx: Ctx) -> dict[str, Any]:
    return decisions.resume(ctx, case_id, body.reviewer, body.note)


@router.get("/{case_id}/prorroga/opciones", response_model=ExtensionOptions, response_model_exclude_unset=True,
            dependencies=[strict_query("derecho", "dias")])
def extension_options(case_id: CaseId, ctx: Ctx, derecho: Right = Query(), dias: int | None = Query(default=None, ge=1, le=60)) -> dict[str, Any]:
    return decisions.extension_options(ctx, case_id, derecho, dias)


@router.post("/{case_id}/exportar", response_model=ExportResponse, response_model_exclude_unset=True)
def export_case(case_id: CaseId, body: ExportRequest, ctx: Ctx) -> dict[str, Any]:
    return export.export_case(ctx, case_id, body.draft, body.conversation)
