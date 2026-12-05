from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1")).scalar()
    dialect_name = db.get_bind().dialect.name
    pg_trgm_enabled: bool | None = None

    if dialect_name == "postgresql":
        pg_trgm_enabled = (
            db.execute(
                text("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm')")
            ).scalar()
            is True
        )

    return {
        "status": "ok",
        "database": "ok",
        "dialect": dialect_name,
        "extensions": {"pg_trgm": pg_trgm_enabled},
    }
