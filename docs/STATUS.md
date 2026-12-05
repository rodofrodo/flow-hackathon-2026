# Status Projektu i Plan Realizacji MVP — Wymiana Części, Rdzeni i Usług Motoryzacyjnych

> **Dokument architektury i wizji:** [ARCHITECTURE.md](ARCHITECTURE.md)  
> **Aktualna gałąź robocza:** `mvp/stage-0-foundation` *(Zasada zespołu: nigdy nie pracujemy bezpośrednio na `main`)*  
> **Aktualny etap:** **Etap 0 ukończony (`DONE`) — gotowy do weryfikacji Docker/PostgreSQL po pushu oraz startu Etapu 1**  
> **Pozycjonowanie:** B2B-first (warsztaty i zakłady regeneracji w Polsce) + pełnoprawna furtka C2B / C2C dla osób prywatnych

---

## 1. Podział ról i workflow dwóch środowisk

| Rola / Środowisko | Zakres odpowiedzialności | Jak uruchamiać i weryfikować |
| :--- | :--- | :--- |
| **Programowanie lokalne (bez Dockera i Postgresa)** | Implementacja backendu i frontendu, pisanie migracji Alembic, utrzymanie zgodności modeli z dialektem SQLite i PostgreSQL | Backend: `python -m pytest -v` (in-memory SQLite) + `ruff check`; Frontend: `npm run lint` + `npm run build` |
| **Środowisko Docker / Baza / Produkcja (po `git push`)** | Utrzymanie kontenerów Docker Compose (`pgvector/pgvector:pg16`), wykonywanie migracji Alembic na prawdziwym PostgreSQL, weryfikacja na produkcji | `docker compose up -d db`, `alembic upgrade head`, `TEST_DATABASE_URL=postgresql://... pytest -v` |

> **Zasada równoległości:** zadania infrastrukturalne (Docker Compose, konfiguracja `.env` na serwerze, odpalenie `alembic upgrade head` i testów na Postgresie po pushu) mogą iść równolegle z rozwojem logiki domenowej i widoków frontendowych na gałęziach `mvp/stage-*`.

---

## 2. Przegląd etapów MVP

| Etap | Zakres | Status | Definition of Done |
| :--- | :--- | :--- | :--- |
| **Etap 0** | Dokumentacja, czyszczenie długu hackathonowego, Docker Compose + PostgreSQL + Alembic, szkielet Modular Monolith, Argon2id + JWT access/refresh + RBAC, minimalne przepięcie frontendu | `DONE` | Stare pliki C2C/XP usunięte, 13 testów `pytest` zielone, `ruff` zielony, `alembic upgrade/downgrade` zielone, `npm run lint` i `npm run build` zielone |
| **Etap 1** | Domena motoryzacyjna (`BUSINESS`/`PRIVATE`, polski `nip`, specjalizacje warsztatu, `PART_CORE`/`PART_WORKING`/`SERVICE`, OEM + zamienniki, checklista stanu, `URGENT`/`FLEXIBLE`) + moduł `media` (1–5 zdjęć, magic bytes, WebP) + realistyczny seed PL | `NOT_STARTED` | Pełny CRUD ogłoszeń z uploadem zdjęć i walidacją checklisty, filtr `Wszystkie` / `Tylko firmy B2B`, seed PL, testy API + UI |
| **Etap 2** | Wyszukiwanie po stronie backendu (`pg_trgm` po OEM, twarde filtry SQL, promień km / wysyłka, wygasanie `URGENT`, paginacja) + obustronny silnik dopasowań z bilansem PLN (`*_grosze`) i `ScoreBreakdown` w `%` | `NOT_STARTED` | Wyszukiwarka i matching działają na backendzie, bez logiki filtrowania po stronie przeglądarki, testy scenariuszy dopasowania |
| **Etap 3** | Transakcje (`proposals` z powiązaniem do własnego ogłoszenia i jawną dopłatą `cash_adjustment_grosze` + `cash_payer`, podsumowanie ustaleń w czacie) + oceny po obustronnym `COMPLETED` + deterministyczny kalkulator `trust_score` / `trust_tier` | `NOT_STARTED` | Pełny cykl `PENDING → ACCEPTED → obustronne COMPLETED → ocena → przeliczenie trust_score/trust_tier` + testy anty-farmingowe |

---

## 3. Szczegółowy plan i checklista — Etap 0 (Fundamenty i czyszczenie)

### A. Dokumentacja i higiena repozytorium
- [x] Utworzyć nową gałąź roboczą `mvp/stage-0-foundation` (poza `main`).
- [x] Utworzyć dokument architektury i wizji dla całego zespołu: `docs/ARCHITECTURE.md`.
- [x] Utworzyć dokument statusu i planu wdrożenia: `docs/STATUS.md`.
- [x] Usunąć nieaktualne, przestarzałe pliki dokumentacji spoza repozytorium (`projekt.md`, `PROJECT_STATUS.md`, `todo.md`).

### B. Czyszczenie długu hackathonowego
- [x] Usunąć gamifikację XP/poziomy: `backend/levels.py`.
- [x] Usunąć stary plik deweloperski bazy: `backend/local_dev.db`.
- [x] Usunąć niezabezpieczony moduł reklamowy, zamknięty słownik C2C, stare ogłoszenia/dopasowania i stare warstwy (`backend/core/`, `backend/db/`, `backend/routers/`, `backend/schemas/`, `backend/services/`).
- [x] Usunąć stare testy `unittest`: `backend/tests/test_helpers.py`, `test_auth_and_skills.py`, `test_listings.py`, `test_matches_and_scoring.py`.
- *(Zachowano `prototypes/vdb_matching/` jako referencję R&D do Etapu 2.)*

### C. Infrastruktura, Alembic i refaktoryzacja
- [x] `backend/main.py` — cienki entrypoint re-eksportujący `app = create_app()` z `app.main`.
- [x] `docker-compose.yml` — obraz `pgvector/pgvector:pg16`, `healthcheck`, zmienne przez `.env`, baza `autocore_db`.
- [x] `backend/requirements.txt`, `backend/.env.example`, `backend/pyproject.toml`, `README.md`.
- [x] `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/script.py.mako` oraz migracja `0001_stage0_identity_foundation.py` (`pg_trgm`, `users`, `refresh_tokens`).

### D. Szkielet Modular Monolith i moduł `identity`
- [x] `backend/app/main.py` (fabryka `create_app()`, jawny `CORSMiddleware`, spójne handlery błędów `{error_code, detail, fields}`).
- [x] `backend/app/core/` (`config.py`, `database.py`, `enums.py`, `errors.py`, `pagination.py`, `security.py` — Argon2id, JWT access + rotowany refresh token z `family_id`, walidacja NIP, RBAC `require_roles`).
- [x] `backend/app/routers/health.py` (`GET /api/v1/health`).
- [x] `backend/app/modules/identity/` (`models.py`, `schemas.py`, `service.py`, `router.py`, `admin_router.py`).
- [x] Granice pozostałych modułów: `app/modules/{listings,matching,transactions,reputation,media}/__init__.py`.
- [x] Minimalne przepięcie frontendu pod Etap 0 (`constants.js`, `httpClient.js` z tokenem w pamięci i single-flight refresh, `auth.js`, `WorkspaceProvider.jsx`, `AuthPanel.jsx`, `ProfileView.jsx`, `TopNav.jsx`, `App.jsx`, `formatters.js`).

### E. Testy `pytest` Etapu 0 (13/13 przechodzą lokalnie; do uruchomienia również przeciwko PG po pushu)
1. [x] `test_health_ok`
2. [x] `test_alembic_upgrade_downgrade_upgrade` *(lokalnie zweryfikowane na tymczasowym SQLite; po pushu uruchomić również z `TEST_DATABASE_URL=postgresql://...`)*
3. [x] `test_register_private_and_business_success`
4. [x] `test_password_stored_as_argon2id_hash`
5. [x] `test_register_duplicate_email_returns_err_code`
6. [x] `test_login_success_and_invalid_credentials`
7. [x] `test_me_requires_valid_jwt`
8. [x] `test_refresh_token_rotation_and_reuse_detection`
9. [x] `test_logout_revokes_refresh_token_and_clears_cookie`
10. [x] `test_admin_endpoints_enforce_rbac`
11. [x] `test_cors_explicit_origins`
12. [x] `test_legacy_endpoints_removed`
13. [x] `test_error_responses_format`

---

## 4. Roadmapa kolejnych etapów (Etapy 1–3)

### Etap 1 — Domena motoryzacyjna i zdjęcia (`NOT_STARTED`)
- [ ] Rozszerzenie profilu konta: specjalizacje (`capabilities`, `user_capabilities`), obsługiwane marki (`user_brand_specializations`), publiczny profil kontrahenta (`GET /api/v1/users/{id}`). *(Można rozwijać równolegle z wdrożeniem modułu `media`.)*
- [ ] Migracja Alembic `0002_stage1_listings_and_media`: tabele `vehicle_makes`, `capabilities`, `user_capabilities`, `user_brand_specializations`, `listings`, `listing_oem_refs`, `listing_wants`, `media_assets` + indeksy `pg_trgm`.
- [ ] CRUD ogłoszeń (`PART_CORE`, `PART_WORKING`, `SERVICE`), normalizacja numeru OEM, tabela zamienników, typowana walidacja `condition_checklist` w Pydantic, tryb `URGENT` z walidacją `available_until > now()`.
- [ ] Moduł `media`: abstrakcja `StorageBackend` (`LocalDiskStorage`), upload 1–5 zdjęć, weryfikacja magic bytes (JPEG/PNG/WebP), strip EXIF i konwersja do WebP przez `Pillow`.
- [ ] Realistyczny polski seed danych (warsztaty B2B z różnymi specjalizacjami + konta prywatne, popularne marki w PL, rdzenie turbin/wtryskiwaczy/alternatorów/DPF, usługi warsztatowe).
- [ ] Frontend Etapu 1: rejestracja/profil firmy (NIP, specjalizacje, marki), kreator i edycja ogłoszenia z checklistą stanu i uploadem 1–5 zdjęć, karty ogłoszeń z oznaczeniem `BUSINESS`/`PRIVATE`.

### Etap 2 — Wyszukiwarka i obustronny matching (`NOT_STARTED`)
- [ ] Automatyczne wygaszanie ogłoszeń `URGENT` (`available_until < now()` → `EXPIRED`).
- [ ] Endpoint `GET /api/v1/listings`: pełne filtrowanie SQL (`Tylko firmy B2B`, typ ogłoszenia, kategoria, stan, marka/rocznik, rozliczenie, dystans km z uwzględnieniem wysyłki), wyszukiwanie po OEM/zamiennikach/tytule, sortowanie (`MATCH`, `NEWEST`, `DISTANCE`, `URGENT_FIRST`) i paginacja.
- [ ] Obustronny silnik dopasowań (`matching/service.py`): wykorzystanie dorobku z `prototypes/vdb_matching/`, dopasowanie 0–100%, wyliczenie różnicy wartości `estimated_cash_delta_grosze` i szczegółowe `ScoreBreakdown`.
- [ ] Frontend Etapu 2: pasek filtrów z przełącznikiem jednym kliknięciem „Tylko firmy B2B”, wyszukiwarka OEM, paginacja, wyświetlanie wyniku `%` + `ScoreBreakdown`.

### Etap 3 — Transakcje, oceny i system zaufania (`NOT_STARTED`)
- [ ] Migracja Alembic `0003_stage3_transactions_reputation`: tabele `proposals`, `proposal_messages`, `reviews`, `trust_events`.
- [ ] Moduł `transactions`: składanie propozycji z powiązaniem do własnego ogłoszenia (`offered_listing_id`) lub specjalizacji (`offered_capability_id`), jawna dopłata (`cash_adjustment_grosze` + `cash_payer`), automatyczny wpis `TERMS_SUMMARY` w wątku, obustronne potwierdzanie zakończenia (`proposer_confirmed_at` + `author_confirmed_at` → `COMPLETED`).
- [ ] Moduł `reputation`: wystawianie ocen po `COMPLETED` (blokada wzajemnych ocen dla tego samego `nip`), pełna implementacja wzoru `trust_score` (0–100) i progów `trust_tier` + audyt `trust_events`.
- [ ] Frontend Etapu 3: modal propozycji z wyborem własnej części/usługi i polem dopłaty PLN, wątek ustaleń, karta zaufania i lista ocen na profilu kontrahenta.

---

## 5. Znane ryzyka i ustalenia środowiskowe

1. **Brak Dockera i PostgreSQL na maszynie deweloperskiej:** lokalnie testy `pytest` uruchamiane są przeciwko in-memory SQLite (`TEST_DATABASE_URL` domyślnie `:memory:`). Po pushu należy uruchomić `alembic upgrade head` i `TEST_DATABASE_URL=postgresql://... pytest -v` w środowisku z Dockerem/PostgreSQL.
2. **Python 3.14.8 na Windows:** wszystkie pakiety Etapu 0 (`argon2-cffi`, `alembic`, `PyJWT`, `pydantic-settings`, `httpx`, `ruff`) zainstalowały się poprawnie z gotowych wheeli. W Etapie 1 należy zweryfikować instalację `Pillow` pod Python 3.14.
3. **Weryfikacja NIP w Etapie 1:** w MVP planujemy walidację sumy kontrolnej NIP + zmianę statusu na `BUSINESS_VERIFIED` przez administratora (`RBAC: ADMIN`); ewentualne automatyczne odpytywanie Białej Listy VAT MF zostaje jako opcjonalne usprawnienie po MVP.
4. **Prototyp `prototypes/vdb_matching/`:** zostaje w repozytorium nietknięty do Etapu 2, gdzie jego logika obustronnego parowania, okien czasowych i promienia km zostanie włączona do `app/modules/matching/`.
