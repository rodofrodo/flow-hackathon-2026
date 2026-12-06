from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.deps import DbSession
from app.core.errors import ERR_DB_UNAVAILABLE

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health")
def health_check(db: DbSession):
    dialect_name = db.get_bind().dialect.name if db.get_bind() is not None else "unknown"
    pg_trgm_enabled: bool | None = None

    try:
        db.execute(text("SELECT 1")).scalar()
        if dialect_name == "postgresql":
            pg_trgm_enabled = (
                db.execute(
                    text("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm')")
                ).scalar()
                is True
            )
    except SQLAlchemyError:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "error",
                "database": "unavailable",
                "error_code": ERR_DB_UNAVAILABLE,
                "dialect": dialect_name,
                "extensions": {"pg_trgm": None},
            },
        )

    return {
        "status": "ok",
        "database": "ok",
        "dialect": dialect_name,
        "extensions": {"pg_trgm": pg_trgm_enabled},
    }
