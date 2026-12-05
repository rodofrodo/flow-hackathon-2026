# AutoCore — Platforma Wymiany Części, Rdzeni i Usług Motoryzacyjnych

Platforma B2B-first dla warsztatów mechanicznych, elektromechaników i zakładów regeneracji podzespołów w Polsce, z pełnoprawną furtką C2B / C2C dla osób prywatnych.

Szczegółowa wizja produktu, architektura Modular Monolith, docelowy schemat bazy danych oraz model zaufania znajdują się w [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), a bieżący plan i status prac w [docs/STATUS.md](docs/STATUS.md).

---

## Architektura projektu

```text
flow-hackathon-2026/
├── docs/
│   ├── ARCHITECTURE.md             # Wizja produktu, ERD, model zaufania, kontrakty API
│   └── STATUS.md                   # Plan etapów MVP i bieżący status prac
├── docker-compose.yml              # PostgreSQL 16 (pgvector/pgvector:pg16 z pg_trgm)
├── backend/                        # FastAPI + SQLAlchemy 2 + Pydantic 2 + Alembic
│   ├── main.py                     # Entrypoint Uvicorn re-eksportujący `app`
│   ├── alembic.ini & alembic/      # Migracje schematu PostgreSQL
│   ├── pyproject.toml              # Konfiguracja ruff i pytest
│   ├── requirements.txt            # Zależności Pythona
│   ├── app/
│   │   ├── main.py                 # Fabryka `create_app()`, CORS, handlery błędów
│   │   ├── core/                   # Konfiguracja, DB, enumy, błędy ERR_*, Argon2id + JWT + RBAC
│   │   ├── routers/                # Endpoint techniczny `health.py`
│   │   └── modules/                # Moduły domenowe: identity, listings, matching, transactions, reputation, media
│   └── tests/                      # Testy `pytest` (SQLite lokalnie / PostgreSQL po pushu)
├── frontend/                       # React 19 + Vite + JSX + oxlint
└── prototypes/
    └── vdb_matching/               # Prototyp wektorowego dopasowywania ofert (referencja R&D na Etap 2)
```

---

## Uruchomienie i testy

### 1. Środowisko deweloperskie lokalne (bez Dockera i PostgreSQL)

**Backend — testy i kontrola jakości:**
```powershell
cd backend
pip install -r requirements.txt
python -m pytest -v
python -m ruff check app tests main.py alembic
python -m compileall -q app main.py alembic tests
```

**Frontend:**
```powershell
cd frontend
npm install
npm run lint
node --test src/shared/utils/__tests__/utils.test.js
npm run build
npm run dev
```

### 2. Środowisko produkcyjne / Docker + PostgreSQL 16

1. Skopiuj `backend/.env.example` do `backend/.env` i ustaw docelowy `JWT_SECRET_KEY`.
2. Uruchom bazę PostgreSQL:
   ```bash
   docker compose up -d db
   ```
3. Wykonaj migracje Alembic i uruchom backend:
   ```bash
   cd backend
   alembic upgrade head
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
4. Uruchom pełny zestaw testów `pytest` przeciwko PostgreSQL:
   ```bash
   cd backend
   TEST_DATABASE_URL=postgresql://autocore:autocore_dev_password@localhost:5432/autocore_db pytest -v
   ```
