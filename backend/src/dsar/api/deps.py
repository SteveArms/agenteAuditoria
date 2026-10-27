"""Dependencias de la API."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import Depends, Path, Request
from fastapi.exceptions import RequestValidationError

from dsar.services.context import ServiceContext
from dsar.services.errors import CASE_ID_PATTERN


def get_context(request: Request) -> ServiceContext:
    return request.app.state.ctx


Ctx = Annotated[ServiceContext, Depends(get_context)]
CaseId = Annotated[str, Path(pattern=CASE_ID_PATTERN, description="DSAR-API-XXXXXXXXXXXX o DSAR-MCP-XXXXXXXXXXXX")]


def strict_query(*allowed: str) -> Any:
    """Rechaza (422) los parámetros de consulta que la ruta no declara, en lugar de ignorarlos en silencio."""
    def check(request: Request) -> None:
        extra = sorted(set(request.query_params) - set(allowed))
        if extra:
            raise RequestValidationError([
                {"loc": ("query", name), "msg": f"Parámetro no admitido (admitidos: {', '.join(allowed) or 'ninguno'})",
                 "type": "extra_forbidden"} for name in extra])
    return Depends(check)
