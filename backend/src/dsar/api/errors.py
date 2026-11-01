"""Traducción de errores a respuestas HTTP con un formato único y mensajes en español.

`{"error": {"codigo": "...", "mensaje": "..."}}`: ValueError → 422, transición no permitida → 409,
caso inexistente → 404, fallo del proveedor LLM o del buzón → 502, cualquier otro → 500 genérico sin traza.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from dsar.services.errors import LLMError, MailboxError, NotFoundError, TransitionError

logger = logging.getLogger("dsar.api")
GENERIC_ERROR = "Error interno del servidor. El detalle quedó en el registro del servidor."
# Errores HTTP de Starlette (sus mensajes vienen en inglés).
HTTP_MESSAGES = {
    400: ("cuerpo_invalido", "El cuerpo de la solicitud no es JSON válido en UTF-8."),
    404: ("no_encontrado", "Ruta no encontrada."),
    405: ("metodo_no_permitido", "Método no permitido para esta ruta."),
}


def error_response(status: int, code: str, message: str, details: list[dict[str, Any]] | None = None) -> JSONResponse:
    body: dict[str, Any] = {"codigo": code, "mensaje": message}
    if details:
        body["detalles"] = details
    return JSONResponse(status_code=status, content={"error": body})


def _validation_details(exc: RequestValidationError) -> list[dict[str, Any]]:
    return [{"campo": ".".join(str(part) for part in item.get("loc", ())), "problema": item.get("msg", "")}
            for item in exc.errors()]


async def contain_unexpected(request: Request, call_next: Any) -> Any:
    """Middleware interno (queda dentro de CORS): el 500 genérico lleva las cabeceras CORS y el navegador lo lee.

    Sin esto, el manejador de `Exception` de Starlette responde fuera de CORSMiddleware y el navegador
    muestra un fallo de CORS en lugar del mensaje del servidor.
    """
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Error no controlado en %s", request.url.path)
        return error_response(500, "error_interno", GENERIC_ERROR)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        return error_response(422, "entrada_invalida", "La solicitud no tiene el formato esperado.",
                              _validation_details(exc))

    @app.exception_handler(TransitionError)
    async def transition(request: Request, exc: TransitionError) -> JSONResponse:
        return error_response(409, "transicion_no_permitida", str(exc))

    @app.exception_handler(NotFoundError)
    async def not_found(request: Request, exc: NotFoundError) -> JSONResponse:
        return error_response(404, "no_encontrado", str(exc))

    @app.exception_handler(LLMError)
    async def llm_failed(request: Request, exc: LLMError) -> JSONResponse:
        return error_response(502, "proveedor_llm", str(exc))

    @app.exception_handler(MailboxError)
    async def mailbox_failed(request: Request, exc: MailboxError) -> JSONResponse:
        return error_response(502, "buzon", str(exc))

    @app.exception_handler(ValueError)
    async def invalid_value(request: Request, exc: ValueError) -> JSONResponse:
        return error_response(422, "entrada_invalida", str(exc))

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code, message = HTTP_MESSAGES.get(exc.status_code, ("error_http", "La solicitud no se pudo procesar."))
        return error_response(exc.status_code, code, message)

    @app.exception_handler(Exception)
    async def unexpected(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Error no controlado en %s", request.url.path)
        return error_response(500, "error_interno", GENERIC_ERROR)
