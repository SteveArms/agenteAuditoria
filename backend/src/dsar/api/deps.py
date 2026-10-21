"""Dependencias de la API."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Path, Request

from dsar.services.context import ServiceContext
from dsar.services.errors import CASE_ID_PATTERN


def get_context(request: Request) -> ServiceContext:
    return request.app.state.ctx


Ctx = Annotated[ServiceContext, Depends(get_context)]
CaseId = Annotated[str, Path(pattern=CASE_ID_PATTERN, description="DSAR-API-XXXXXXXXXXXX o DSAR-MCP-XXXXXXXXXXXX")]
