import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import Settings, get_settings
from app.core.errors import (
    ERR_AUTH_REQUIRED,
    ERR_FORBIDDEN,
    ERR_HTTP_ERROR,
    ERR_INTERNAL_ERROR,
    ERR_NOT_FOUND,
    ERR_VALIDATION_FAILED,
    AppError,
)
from app.modules.identity.admin_router import router as identity_admin_router
from app.modules.identity.router import router as identity_router
from app.modules.listings.router import router as listings_router
from app.modules.matching.router import router as matching_router
from app.modules.media.router import router as media_router
from app.modules.reputation.router import router as reputation_router
from app.modules.transactions.admin_router import router as transactions_admin_router
from app.modules.transactions.router import router as transactions_router
from app.routers.health import router as health_router
from app.routers.locations import router as locations_router

_logger = logging.getLogger(__name__)


def _status_to_error_code(status_code: int) -> str:
    if status_code == status.HTTP_401_UNAUTHORIZED:
        return ERR_AUTH_REQUIRED
    if status_code == status.HTTP_403_FORBIDDEN:
        return ERR_FORBIDDEN
    if status_code == status.HTTP_404_NOT_FOUND:
        return ERR_NOT_FOUND
    return ERR_HTTP_ERROR


def create_app(settings_override: Settings | None = None) -> FastAPI:
    cfg = settings_override or get_settings()

    application = FastAPI(
        title="AutoCore — Wymiana Części i Usług Motoryzacyjnych",
        version="0.1.0",
    )
    application.state.settings = cfg

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error_code": exc.error_code,
                "detail": exc.detail,
                "fields": exc.fields,
            },
        )

    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        fields: dict[str, str] = {}
        for err in exc.errors():
            loc_parts = [str(p) for p in err.get("loc", []) if p not in ("body", "query", "path")]
            key = ".".join(loc_parts) if loc_parts else "body"
            fields[key] = str(err.get("msg", "Niepoprawna wartość."))

        code = getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422)
        return JSONResponse(
            status_code=code,
            content={
                "error_code": ERR_VALIDATION_FAILED,
                "detail": "Niepoprawne dane wejściowe.",
                "fields": fields,
            },
        )

    @application.exception_handler(StarletteHTTPException)
    async def handle_http_exception(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "Błąd żądania HTTP."
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error_code": _status_to_error_code(exc.status_code),
                "detail": detail,
                "fields": {},
            },
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        _logger.exception(
            "Unhandled exception on %s %s", request.method, request.url.path, exc_info=exc
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "error_code": ERR_INTERNAL_ERROR,
                "detail": "Wewnętrzny błąd serwera.",
                "fields": {},
            },
        )

    application.include_router(health_router)
    application.include_router(locations_router)
    application.include_router(reputation_router)
    application.include_router(identity_router)
    application.include_router(identity_admin_router)
    application.include_router(media_router)
    application.include_router(listings_router)
    application.include_router(matching_router)
    application.include_router(transactions_router)
    application.include_router(transactions_admin_router)

    return application


app = create_app()
