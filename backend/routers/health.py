from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from db.database import get_db

router = APIRouter(tags=["health"])


@router.get("/")
def root():
    return {"status": "ok", "message": "API działa! Wejdź na /docs lub /api/test-all"}


@router.get("/api/test-all")
def test_all(db: Session = Depends(get_db)):
    try:
        result = db.execute(text("SELECT 1")).scalar()
        return {
            "backend": "OK",
            "database": "OK" if result == 1 else "BŁĄD",
            "message": "Połączenie Backend + Baza danych działa!",
        }
    except Exception as exc:
        return {"backend": "OK", "database": "BŁĄD", "error": str(exc)}
