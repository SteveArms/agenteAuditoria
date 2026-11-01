"""Estado del sistema, catálogo, política de la organización, auditoría y handoffs."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query

from dsar.api.deps import Ctx, strict_query
from dsar.api.schemas import (
    CatalogResponse,
    ErrorResponse,
    Handoff,
    HealthResponse,
    Indicators,
    LlmCall,
    ModelsResponse,
    OrgPolicyResponse,
    OrgPolicyUpdate,
    SkillResponse,
)
from dsar.services import catalog, metrics, org_policy, system
from dsar.services.errors import CASE_ID_PATTERN

ERRORS: dict[int | str, dict[str, Any]] = {422: {"model": ErrorResponse}}
router = APIRouter(prefix="/api", tags=["sistema"], responses=ERRORS)


@router.get("/indicadores", response_model=Indicators)
def indicators(ctx: Ctx) -> dict[str, Any]:
    return metrics.indicators(ctx)


@router.get("/sistema/salud", response_model=HealthResponse, response_model_exclude_unset=True)
def health(ctx: Ctx) -> dict[str, Any]:
    return system.health(ctx)


@router.get("/sistema/modelos", response_model=ModelsResponse, response_model_exclude_unset=True)
def models(ctx: Ctx) -> dict[str, Any]:
    return system.models(ctx)


@router.get("/catalogo", response_model=CatalogResponse, response_model_exclude_unset=True)
def get_catalog(ctx: Ctx) -> dict[str, Any]:
    return catalog.catalog(ctx.profiles)


@router.get("/organizacion/politica", response_model=OrgPolicyResponse, response_model_exclude_unset=True)
def get_policy(ctx: Ctx) -> dict[str, Any]:
    return org_policy.get(ctx)


@router.put("/organizacion/politica", response_model=OrgPolicyResponse, response_model_exclude_unset=True)
def save_policy(body: OrgPolicyUpdate, ctx: Ctx) -> dict[str, Any]:
    return org_policy.save(ctx, body.policy, body.text)


@router.get("/auditoria/llm", response_model=list[LlmCall], response_model_exclude_unset=True)
def llm_log(ctx: Ctx, limite: int = Query(default=50, ge=1, le=500)) -> list[dict[str, Any]]:
    return system.llm_log(ctx, limite)


@router.get("/auditoria/skill", response_model=SkillResponse, response_model_exclude_unset=True)
def skill() -> dict[str, Any]:
    return system.skill_fingerprint()


@router.get("/handoffs", response_model=list[Handoff], response_model_exclude_unset=True,
            dependencies=[strict_query("caso")])
def handoffs(ctx: Ctx, caso: str | None = Query(default=None, pattern=CASE_ID_PATTERN)) -> list[dict[str, Any]]:
    return system.handoffs(ctx, caso)
