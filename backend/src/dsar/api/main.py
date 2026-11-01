"""Aplicación FastAPI del Agente DSAR.

Uso (desde backend/):
    python -m uvicorn dsar.api.main:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from dsar import __version__
from dsar.api.errors import contain_unexpected, register_error_handlers
from dsar.api.routers import asistente, casos, correos, salida, sistema
from dsar.services.context import ServiceContext, build_context, load_env_file
from dsar.services.system import warm_up

ALLOWED_ORIGINS = ["http://127.0.0.1:3000", "http://localhost:3000"]
DESCRIPTION = (
    "API del Agente de Derechos DSAR (ISO/IEC 27701:2025, Ley 29733). Prepara expedientes y borradores; "
    "no ejecuta derechos ni envía comunicaciones. APPROVED, REJECTED y CANCELLED solo por decisión humana."
)


def create_app(ctx: ServiceContext | None = None) -> FastAPI:
    context = ctx or build_context()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if context.settings.warmup:
            warm_up(context)  # el RAG y el modelo denso se cargan al arrancar
        yield

    development = context.settings.is_development
    app = FastAPI(title="Agente de Derechos DSAR", version=__version__, description=DESCRIPTION, lifespan=lifespan,
                  docs_url="/docs" if development else None, redoc_url=None,
                  openapi_url="/openapi.json" if development else None)
    app.state.ctx = context
    app.middleware("http")(contain_unexpected)  # antes que CORS: queda dentro y sus respuestas llevan cabeceras CORS
    app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS, allow_credentials=False,
                       allow_methods=["GET", "POST", "PUT"], allow_headers=["Content-Type"])
    register_error_handlers(app)
    for module in (sistema, casos, correos, salida, asistente):
        app.include_router(module.router)
    return app


def __getattr__(name: str) -> FastAPI:
    # `app` se crea al pedirlo (uvicorn dsar.api.main:app), no al importar el módulo en las pruebas.
    if name == "app":
        load_env_file()
        globals()["app"] = application = create_app()
        return application
    raise AttributeError(name)
