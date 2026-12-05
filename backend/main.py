import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, text
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://admin:secretpassword@localhost:5432/hackathon_db"
)
engine = create_engine(DATABASE_URL)

@app.get("/api/test-all")
def test_all():
    try:
        with engine.connect() as conn:
            result = conn.execute(text("SELECT 1")).scalar()
        return {
            "backend": "OK",
            "database": "OK" if result == 1 else "BŁĄD",
            "message": "Połączenie Backend + PostgreSQL działa!"
        }
    except Exception as e:
        return {"backend": "OK", "database": "BŁĄD", "error": str(e)}

@app.get("/")
def root():
    return {"Marek - status": "ok", "message": "API działa! Wejdź na /docs lub /api/test-all"}
