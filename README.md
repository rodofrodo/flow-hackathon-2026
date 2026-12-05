# Lokalna Wymiana & Barter (`flow-hackathon-2026`)

Platforma lokalnej wymiany przedmiotów, plonów, usług oraz inicjatyw sąsiedzkich z automatycznym silnikiem dopasowań (`match_score`), który uwzględnia wbudowane umiejętności użytkownika, lokalizację, okna czasowe (`FLEXIBLE` / `STRICT`) oraz wsparcie partnerów.

---

## Architektura projektu

```text
flow-hackathon-2026/
├── docker-compose.yml              # PostgreSQL 16 dla środowiska produkcyjnego / Docker
├── backend/                        # API FastAPI + SQLAlchemy 2 + Pydantic 2
│   ├── main.py                     # Fabryka aplikacji create_app() i rejestracja routerów
│   ├── pyproject.toml              # Konfiguracja lintera/formatera (ruff)
│   ├── requirements.txt            # Zależności Pythona (UTF-8)
│   ├── core/
│   │   ├── config.py               # Centralna konfiguracja i stałe domenowe
│   │   ├── exceptions.py           # Spójne wyjątki HTTP
│   │   └── security.py             # Izolowana granica auth (do rozbudowy w etapie security)
│   ├── db/
│   │   ├── database.py             # Silnik DB (PostgreSQL + wsparcie lokalnego SQLite)
│   │   ├── models.py               # Modele ORM z UTCDateTime i relacjami CASCADE
│   │   └── seed.py                 # Idempotentny seed danych startowych
│   ├── schemas/                    # Kontrakty Pydantic (common, auth, catalog, listings, matches, boosts)
│   ├── services/                   # Logika biznesowa, batchowe ładowanie (brak N+1) i scoring
│   ├── routers/                    # Cienkie endpointy HTTP (/api/v1/*)
│   └── tests/                      # Testy integracyjne API (unittest + in-memory SQLite)
├── frontend/                       # React 19 + Vite 8 + oxlint
│   ├── .oxlintrc.json              # Reguły jakości kodu JS/JSX
│   ├── .env.example                # Przykładowa konfiguracja VITE_API_URL
│   └── src/
│       ├── main.jsx & App.jsx      # Podpięcie providerów i lekka powłoka aplikacji
│       ├── config/constants.js     # Centralne stałe domenowe
│       ├── services/               # httpClient.js + domenowe moduły API (auth, catalog, listings, matches)
│       ├── state/                  # CatalogProvider (cache słownika) + WorkspaceProvider
│       ├── shared/                 # Reużywalne prymitywy UI, hooki i narzędzia (utils + testy)
│       ├── features/               # Moduły domenowe: auth, layout, listings, matches, profile
│       └── styles/                 # Design System oparty na zmiennych :root (tokens, base, primitives, features, responsive)
└── prototypes/
    └── vdb_matching/               # Prototyp wektorowego dopasowywania ofert (referencja R&D)
```

---

## Wymagania i konfiguracja

- **Backend:** Python `3.12+` (zainstalowane pakiety z `backend/requirements.txt`)
- **Frontend:** Node.js `20+` / npm
- **Baza danych:** PostgreSQL `16` (Docker / produkcja) lub lokalnie plikowy **SQLite** do pracy deweloperskiej bez Dockera

### Pliki środowiskowe
- Backend (`backend/.env` na bazie `backend/.env.example`):
  ```env
  DATABASE_URL=postgresql://admin:secretpassword@localhost:5432/hackathon_db
  ```
- Frontend (`frontend/.env.local` na bazie `frontend/.env.example`):
  ```env
  VITE_API_URL=http://127.0.0.1:8000
  ```

---

## Uruchomienie aplikacji

### Opcja A: Produkcyjnie / Docker + PostgreSQL
1. Uruchom bazę danych:
   ```bash
   docker compose up -d
   ```
2. Zainstaluj zależności i uruchom backend:
   ```bash
   cd backend
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
3. Zainstaluj zależności i uruchom frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

### Opcja B: Lokalnie bez PostgreSQL i Dockera (tryb dev na SQLite)
1. Terminal 1 — Backend:
   ```powershell
   cd backend
   $env:DATABASE_URL = "sqlite:///./local_dev.db"
   python -m uvicorn main:app --reload --port 8000
   ```
   *(Pliki `*.db` są ignorowane przez `.gitignore` i nie trafiają do repozytorium.)*
2. Terminal 2 — Frontend:
   ```powershell
   cd frontend
   npm run dev
   ```

Aplikacja będzie dostępna pod adresem `http://localhost:5173`, a dokumentacja API pod `http://127.0.0.1:8000/docs`.

---

## Testy i kontrola jakości

### Backend
```powershell
$env:PYTHONPATH = "C:\Hackathon\flow-hackathon-2026\backend"
python -m unittest discover -s backend/tests -v
python -m compileall -q backend
```

### Frontend
```bash
cd frontend
npm run lint
node --test src/shared/utils/__tests__/utils.test.js
npm run build
```

---

## Konta demonstracyjne (seed startowy)

Wszystkie konta demo mają hasło `demo1234`:
- `marek@barter.local` (login: `marek_k`) — konto główne z aktywnymi umiejętnościami i wysłaną propozycją
- `kowalski@barter.local` (login: `marek_maliny`) — producent lokalny
- `anna@barter.local` (login: `anna_n`)
- `kacper@barter.local` (login: `kacper_dev`)
- `sasiedzi@barter.local` (login: `sasiedzi_gliwice`)

---

## Kolejny etap: Bezpieczeństwo (Security Phase)

Warstwa uwierzytelniania jest wyizolowana w [backend/core/security.py](backend/core/security.py) z zachowaniem obecnego kontraktu API. W kolejnym dedykowanym etapie bezpieczeństwa należy wdrożyć wyłącznie w tym obszarze:
- hashowanie haseł (`bcrypt` / `Argon2`) zamiast obecnego trybu dev,
- podpisywane tokeny JWT z czasem wygaśnięcia zamiast deterministycznego prefixu `user_token_{id}`,
- ochronę i autoryzację ról na endpointach administracyjnych (`/api/v1/admin/boosts`),
- restrykcyjną konfigurację `CORS_ORIGIN_REGEX` dla domen produkcyjnych.
