# Architektura i Wizja Produktu — Platforma Wymiany Części i Usług Motoryzacyjnych

> **Zakres:** Dokument główny dla całego zespołu (Etapy 0–3 MVP)  
> **Rynek docelowy:** Wyłącznie Polska (PLN, 10-cyfrowy NIP, język polski)  
> **Powiązany dokument:** [STATUS.md](STATUS.md) — plan etapów, checklisty realizacyjne i bieżący postęp prac

---

## 1. Wizja produktu i pozycjonowanie (Rynek Polski)

Budujemy wyspecjalizowaną platformę wymiany **części samochodowych, podzespołów do regeneracji oraz usług motoryzacyjnych** na rynku polskim. Odchodzimy od ogólnej, anonimowej tablicy ogłoszeń na rzecz silnika dopasowującego podaż z popytem w branży motoryzacyjnej.

### Pozycjonowanie: B2B-first z czytelną furtką C2B / C2C
- **Główna grupa docelowa (B2B-first):** warsztaty mechaniczne, elektromechanicy, zakłady regeneracji podzespołów (turbiny, wtryskiwacze, alternatory, maglownice, DPF, sterowniki ECU), stacje demontażu pojazdów oraz serwisy wyspecjalizowane.
- **Furtka dla osób prywatnych (C2B i C2C):** osoby prywatne mogą zakładać pełnoprawne konta `PRIVATE` i wystawiać ogłoszenia na równi z firmami (np. zdemontowana turbina do regeneracji lub sprawna część w rozliczeniu za usługę warsztatową albo inną część, z opcją dopłaty w PLN).
- **Czytelne rozróżnienie:** każde konto, karta ogłoszenia i propozycja mają jawny znacznik `BUSINESS` (Firma / Warsztat) lub `PRIVATE` (Osoba prywatna), a lista ogłoszeń posiada filtr jednego kliknięcia: **„Wszystkie”** / **„Tylko firmy B2B”**.

### Główne scenariusze użycia
1. **B2B Core-for-Reman (Uszkodzona część za część po regeneracji):** Warsztat wystawia zdemontowaną turbosprężarkę lub wtryskiwacze do regeneracji po naprawie klienta i szuka zregenerowanej części na zamianę (z dopłatą w PLN) lub kolejnego podzespołu.
2. **B2B Dead Stock & Podwykonawstwo:** Warsztat ma nową część zamówioną omyłkowo (tzw. *dead stock*) i wymienia ją na usługę specjalistyczną innego zakładu (kodowanie ECU, czyszczenie DPF, geometria, spawanie aluminium, laweta).
3. **B2B Tryb pilny (`URGENT` — „Auto na podnośniku”):** Warsztat potrzebuje podzespołu lub diagnostyki w konkretnym, krótkim oknie czasowym, a ogłoszenie automatycznie wygasa po upływie terminu.
4. **C2B / C2C (Osoba prywatna ↔ Warsztat / Kierowca):** Kierowca oddaje sprawną część lub podzespół do regeneracji po wymianie w rozliczeniu za usługę serwisową (np. wymiana oleju, przegląd, regeneracja) lub inną część, dopłacając różnicę w PLN.

### Zatwierdzone reguły biznesowe MVP
- **Uprawnienia publikacji:** zarówno konta `BUSINESS`, jak i `PRIVATE` mogą wystawiać wszystkie trzy typy ogłoszeń (`PART_CORE`, `PART_WORKING`, `SERVICE`).
- **Rozliczenia w MVP:** obsługujemy wyłącznie wymianę barterową bezgotówkową (`BARTER_ONLY`) oraz wymianę z dopłatą w PLN (`BARTER_WITH_CASH`). Schemat bazy pozostaje otwarty na kolejne tryby rozliczeń w przyszłych wersjach.
- **Założenia pragmatyczne (Tylko Polska):**
  - Wyłącznie język polski w całym interfejsie i komunikatach użytkownika.
  - Wyłącznie polska waluta **PLN**, przechowywana w bazie jako liczba całkowita (`INTEGER`) w groszach (`*_grosze`, np. `25000` = 250,00 zł) — zero operacji zmiennoprzecinkowych na pieniądzach.
  - Wyłącznie polski 10-cyfrowy numer **`nip`** dla kont `BUSINESS` (z walidacją sumy kontrolnej).
  - Brak silników tłumaczeń i słowników wielojęzycznych na froncie — polskie etykiety i mapowania kodów domenowych trzymane są bezpośrednio w jednym pliku konfiguracyjnym `frontend/src/config/constants.js`.

---

## 2. Architektura systemu (Modular Monolith) i podział odpowiedzialności

Backend budujemy w architekturze **Modular Monolith** (FastAPI + SQLAlchemy 2 + Pydantic 2). Dzięki wyraźnym granicom modułów aplikacja zachowuje prostotę wdrożenia pojedynczego procesu, a jednocześnie pozwala rozwijać kolejne obszary bez splątanego kodu.

### Docelowa struktura katalogów (`backend/`)

```text
backend/
├── main.py                         # Cienki entrypoint dla Uvicorn (re-eksportuje `app`)
├── alembic.ini                     # Konfiguracja migracji Alembic
├── alembic/
│   ├── env.py                      # Rejestruje modele wszystkich modułów
│   └── versions/                   # Pliki migracji schematu PostgreSQL
├── app/
│   ├── __init__.py
│   ├── main.py                     # Fabryka `create_app()`, CORS, globalne handlery błędów, routery
│   ├── core/                       # Współdzielony rdzeń infrastrukturalny
│   │   ├── config.py               # Ustawienia z `.env` (Pydantic BaseSettings)
│   │   ├── database.py             # Silnik SQLAlchemy 2, `SessionLocal`, `Base`, `UTCDateTime`
│   │   ├── enums.py                # Wspólne `StrEnum` używane między modułami
│   │   ├── errors.py               # Wyjątki domenowe, kody `ERR_*`, jednolity format odpowiedzi
│   │   ├── pagination.py           # Wspólne parametry i obwiednia paginacji
│   │   ├── security.py             # Argon2id, PyJWT (access + refresh), zależności RBAC
│   │   └── storage.py              # Abstrakcja zapisu plików (LocalStorage / S3 w Etapie 1)
│   ├── routers/
│   │   └── health.py               # Endpoint techniczny `GET /api/v1/health`
│   └── modules/
│       ├── identity/               # Konta, sesje JWT/refresh, NIP, specjalizacje warsztatu, RBAC admina
│       ├── listings/               # Ogłoszenia, słownik marek, zamienniki OEM, lista oczekiwań (wants)
│       ├── matching/               # Wyszukiwarka (pg_trgm + filtry) i obustronny silnik dopasowań
│       ├── transactions/           # Propozycje wymiany, dopłaty w groszach, czat ustaleń, potwierdzenia
│       ├── reputation/             # Oceny po COMPLETED, kalkulator trust_score/trust_tier, trust_events
│       └── media/                  # Upload 1–5 zdjęć, walidacja magic bytes, konwersja WebP
└── tests/                          # Testy `pytest` (unit + integracyjne API)
```

### Granice między modułami
- Każdy moduł domenowy zawiera własne pliki: `models.py`, `schemas.py`, `service.py`, `router.py` (oraz opcjonalnie `admin_router.py`).
- **Zasada braku krzyżowych zapisów:** moduł A może modyfikować dane lub wywoływać logikę biznesową modułu B wyłącznie przez jego warstwę `service.py` (nigdy przez bezpośrednie `INSERT`/`UPDATE`/`DELETE` na tabelach innego modułu). W ramach Modular Monolith dopuszczalne są natomiast krzyżowe zapytania wyłącznie do odczytu (ORM joins / batch queries), aby unikać zapytań N+1.
- **Warstwa HTTP (thin routers):** routery parsują żądanie, wstrzykują zależności (`get_db`, `get_current_user`, `require_roles`) i delegują całość logiki biznesowej do `service.py`.

### Architektura frontendu (`frontend/`)
- Pozostajemy przy **React 19 + Vite + JSX** (bez przepisywania na TypeScript w MVP) oraz `oxlint` i czystym CSS opartym na tokenach (`src/styles/`).
- Warstwa komunikacji z API (`src/services/httpClient.js` i `src/services/api/*.js`) operuje na natywnym `fetch` z `credentials: "include"` oraz automatycznym odświeżaniem sesji przez `POST /api/v1/auth/refresh`.
- Wszystkie polskie etykiety statusów, typów części, kategorii, specjalizacji oraz tłumaczenia kodów błędów `ERR_*` z backendu znajdują się w jednym miejscu (`src/config/constants.js`).

### Kontrakt API i błędów
- Backend operuje wyłącznie na **stabilnych angielskich kodach domenowych** (`PART_CORE`, `TURBOCHARGER`, `BUSINESS`, `BARTER_WITH_CASH`) oraz **angielskich kodach błędów** (`ERR_INVALID_CREDENTIALS`, `ERR_AUTH_REQUIRED`, `ERR_NIP_INVALID`).
- Każda odpowiedź błędu z backendu ma spójny kształt JSON:
  ```json
  {
    "error_code": "ERR_INVALID_CREDENTIALS",
    "detail": "Nieprawidłowy adres e-mail lub hasło.",
    "fields": {}
  }
  ```
- Na polskim rynku backend może zwracać czytelne polskie `detail` jako wartość pomocniczą, ale logika frontendu i testy opierają się na stabilnym `error_code` oraz opcjonalnej mapie `fields` dla błędów walidacji `422`.

---

## 3. Workflow zespołu i dwa środowiska pracy

Praca w 2-osobowym zespole jest wyraźnie rozdzielona między lokalny development kodu a środowisko docelowe z Dockerem i PostgreSQL:

| Obszar | Środowisko lokalne (kodowanie + szybkie testy) | Środowisko kolegi / produkcja (po `git push`) |
| :--- | :--- | :--- |
| **Baza danych** | In-memory SQLite w testach (`sqlite:///:memory:`), bez wymogu Dockera i lokalnego Postgresa | PostgreSQL 16 w kontenerze Docker (`pgvector/pgvector:pg16`) |
| **Migracje** | Tworzone i weryfikowane składniowo w `backend/alembic/versions/` | Wykonywane przez `alembic upgrade head` |
| **Testy `pytest`** | Cały zestaw testów funkcjonalnych na in-memory SQLite (`TEST_DATABASE_URL` domyślnie `:memory:`) | Ten sam zestaw `pytest` uruchomiony przeciwko prawdziwemu PostgreSQL (`TEST_DATABASE_URL=postgresql://...`) + weryfikacja `pg_trgm`, `JSONB` i migracji Alembic |
| **Frontend** | `npm run lint` (`oxlint`), `npm run build`, dev server Vite z proxy `/api` | Build produkcyjny serwowany za reverse proxy / Dockerem |

### Kompatybilność SQLAlchemy między SQLite (testy lokalne) a PostgreSQL (produkcja)
- Typy modeli ORM muszą używać bezpiecznych wariantów dialektowych:
  - Daty: `UTCDateTime` (`DateTime(timezone=True)` wymuszające strefę UTC w obu bazach).
  - Kolumny JSON: `JSONB().with_variant(JSON(), "sqlite")`.
  - Indeksy specyficzne dla PostgreSQL (`GIN` z `gin_trgm_ops`, indeksy częściowe z `postgresql_where`) zarządzane w migracjach **Alembic** lub deklarowane z `postgresql_where` / `postgresql_using` tak, by `Base.metadata.create_all()` w testach SQLite nie rzucało błędów składniowych.
- Testy wymagające czystego PostgreSQL (np. dokładne zapytania `similarity()` z `pg_trgm` lub pełny cykl `alembic upgrade/downgrade` na Postgresie) są oznaczane markerem `@pytest.mark.postgres` i uruchamiane automatycznie, gdy ustawiona jest zmienna `TEST_DATABASE_URL=postgresql://...`.

### Zasady pracy z Git
- **Nigdy nie pracujemy i nie commitujemy bezpośrednio na `main`.**
- Każdy etap realizowany jest na dedykowanej gałęzi roboczej (obecnie `mvp/stage-0-foundation`).
- Po zakończeniu i przetestowaniu etapu zmiany trafiają przez `git push` do weryfikacji na środowisku Docker/PostgreSQL i Pull Requesta.

---

## 4. Bezpieczeństwo produkcyjne

1. **Hasła (`Argon2id`):** hashowane i weryfikowane algorytmem Argon2id (domyślnie `argon2-cffi`, z zachowaniem standardu `$argon2id$`). Hasła nigdy nie są logowane ani zwracane w żadnym schemacie.
2. **Tokeny sesyjne (`Access JWT` + `Refresh Cookie`):**
   - `access_token`: podpisany JWT (`HS256`, krótki czas życia np. `15` min), zawierający `sub` (ID użytkownika), `role`, `typ="access"`, `iat`, `exp`. Frontend przechowuje go wyłącznie w pamięci aplikacji (nigdy w `localStorage`).
   - `refresh_token`: losowy kryptograficznie token (`secrets.token_urlsafe(48)`), przesyłany w ciasteczku `HttpOnly; SameSite=Lax` (na produkcji z `Secure=True`), a w bazie zapisywany wyłącznie jako hash **SHA-256** w tabeli `refresh_tokens`.
   - **Rotacja i wykrywanie kradzieży (`family_id`):** każde odświeżenie sesji (`POST /api/v1/auth/refresh`) unieważnia użyty token i wydaje nowy w ramach tego samego `family_id`. Ponowne użycie już unieważnionego tokena traktowane jest jako atak replay — backend natychmiast unieważnia całą rodzinę sesji (`revoked_at`) i zwraca `401 ERR_REFRESH_REUSE_DETECTED`.
3. **RBAC (`USER`, `ADMIN`):**
   - Każda trasa pod `/api/v1/admin/*` wymaga zależności `require_roles(UserRole.ADMIN)`.
   - Zwykły użytkownik otrzymuje `403 ERR_FORBIDDEN`, niezalogowany `401 ERR_AUTH_REQUIRED`.
4. **CORS i konfiguracja sekretów:**
   - Jawna lista `CORS_ORIGINS` ładowana z `.env` (brak wildcardu `*` przy `allow_credentials=True`).
   - `JWT_SECRET_KEY` wymagany w środowiskach produkcyjnych (w środowisku testowym generowany bezpiecznie lub jawnie podawany w konfiguracji testów, nigdy zahardkodowany jako aktywny sekret produkcyjny).

---

## 5. Docelowy schemat bazy danych (Etapy 0–3)

### Diagram encji i relacji (ERD)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "posiada"
    users ||--o{ user_capabilities : "oferuje"
    capabilities ||--o{ user_capabilities : "przypisana_do"
    users ||--o{ user_brand_specializations : "serwisuje"
    vehicle_makes ||--o{ user_brand_specializations : "obslugiwana_przez"

    users ||--o{ listings : "wystawia"
    vehicle_makes ||--o{ listings : "dotyczy_marki"
    listings ||--o{ listing_oem_refs : "ma_zamienniki"
    listings ||--o{ listing_wants : "szuka_w_zamian"
    capabilities ||--o{ listing_wants : "szukana_usluga"

    users ||--o{ media_assets : "dodaje"
    listings ||--o{ media_assets : "ma_zdjecia"

    listings ||--o{ proposals : "otrzymuje"
    listings ||--o{ proposals : "oferowana_w"
    users ||--o{ proposals : "sklada"
    capabilities ||--o{ proposals : "oferowana_usluga"
    proposals ||--o{ proposal_messages : "ma_watek"
    users ||--o{ proposal_messages : "wysyla"

    proposals ||--o{ reviews : "oceniana_w"
    users ||--o{ reviews : "wystawia_ocene"
    users ||--o{ reviews : "otrzymuje_ocene"
    users ||--o{ trust_events : "historia_zaufania"
```

### Enumy domenowe (`VARCHAR` + `CHECK` + Python `StrEnum`)

Stosujemy kolumny `VARCHAR` z ograniczeniami `CHECK` zamiast natywnych typów `CREATE TYPE ... ENUM` PostgreSQL — ułatwia to bezbolesne dodawanie nowych wartości w kolejnych migracjach Alembic oraz zapewnia spójność w testach SQLite.

| Enum | Dozwolone wartości |
| :--- | :--- |
| `user_role` | `USER`, `ADMIN` |
| `account_type` | `BUSINESS`, `PRIVATE` |
| `verification_status` | `UNVERIFIED`, `CONTACT_VERIFIED`, `BUSINESS_VERIFIED` |
| `trust_tier` | `NEW`, `STANDARD`, `TRUSTED`, `VERIFIED_PARTNER`, `RESTRICTED` |
| `capability_category` | `REGENERATION`, `DIAGNOSTICS`, `MECHANICS`, `ELECTRONICS`, `LOGISTICS`, `MACHINING` |
| `listing_type` | `PART_CORE`, `PART_WORKING`, `SERVICE` |
| `part_category` | `TURBOCHARGER`, `INJECTOR`, `ALTERNATOR`, `STARTER`, `STEERING_RACK`, `DPF_FAP`, `ECU_ELECTRONICS`, `BRAKE_CALIPER`, `GEARBOX`, `AC_COMPRESSOR`, `ENGINE_COMPONENT`, `BODY_LIGHTING`, `WORKSHOP_SERVICE`, `OTHER` |
| `part_condition` | `CORE_COMPLETE`, `CORE_DAMAGED_HOUSING`, `USED_WORKING`, `REMANUFACTURED`, `NEW_DEAD_STOCK`, `NOT_APPLICABLE` |
| `settlement_mode` | `BARTER_ONLY`, `BARTER_WITH_CASH` |
| `urgency_mode` | `FLEXIBLE`, `URGENT` |
| `fulfillment_mode` | `LOCAL_PICKUP`, `SHIPPING`, `BOTH`, `ON_SITE_SERVICE` |
| `listing_status` | `DRAFT`, `ACTIVE`, `PAUSED`, `EXPIRED`, `COMPLETED`, `ARCHIVED` |
| `want_type` | `PART_CATEGORY`, `OEM`, `CAPABILITY` |
| `oem_ref_type` | `OEM_ALT`, `AFTERMARKET`, `SUPPLIER` |
| `proposal_status` | `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `COMPLETED`, `DISPUTED`, `CANCELLED` |
| `cash_payer` | `NONE`, `PROPOSER`, `LISTING_AUTHOR` |
| `message_type` | `TEXT`, `TERMS_SUMMARY`, `SYSTEM_EVENT` |

### Specyfikacja tabel, kluczy obcych i indeksów

#### Moduł `identity` (Etap 0: `users`, `refresh_tokens`; Etap 1: specjalizacje)
1. **`users`**
   - `id` (`BIGSERIAL PK`)
   - `email` (`VARCHAR(255) NOT NULL UNIQUE`, przechowywane małymi literami)
   - `password_hash` (`VARCHAR(255) NOT NULL` — Argon2id)
   - `role` (`VARCHAR(16) NOT NULL DEFAULT 'USER'`)
   - `account_type` (`VARCHAR(16) NOT NULL DEFAULT 'PRIVATE'`)
   - `display_name` (`VARCHAR(120) NOT NULL`)
   - `company_name` (`VARCHAR(180) NULL`)
   - `nip` (`VARCHAR(10) NULL` — wyłącznie cyfry, walidacja sumy kontrolnej w warstwie aplikacji)
   - `phone` (`VARCHAR(32) NULL`)
   - `bio` (`VARCHAR(500) NOT NULL DEFAULT ''`)
   - `avatar_media_id` (`UUID NULL` — FK do `media_assets.id ON DELETE SET NULL`, dodawane w Etapie 1)
   - `city` (`VARCHAR(100) NOT NULL DEFAULT ''`)
   - `postal_code` (`VARCHAR(16) NULL` — np. `44-100`)
   - `location_lat` (`DOUBLE PRECISION NULL`)
   - `location_lng` (`DOUBLE PRECISION NULL`)
   - `service_radius_km` (`SMALLINT NOT NULL DEFAULT 50 CHECK (service_radius_km BETWEEN 1 AND 500)`)
   - `supports_shipping` (`BOOLEAN NOT NULL DEFAULT TRUE`)
   - `verification_status` (`VARCHAR(24) NOT NULL DEFAULT 'UNVERIFIED'`)
   - `verified_at` (`TIMESTAMPTZ NULL`)
   - `trust_score` (`SMALLINT NOT NULL DEFAULT 39 CHECK (trust_score BETWEEN 0 AND 100)`)
   - `trust_tier` (`VARCHAR(24) NOT NULL DEFAULT 'NEW'`)
   - `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`)
   - `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - `last_active_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - **Indeksy i unikalność:**
     - `uq_users_email` (`email`)
     - `uq_users_nip` (`UNIQUE (nip) WHERE nip IS NOT NULL`)
     - `idx_users_account_verif` (`account_type, verification_status`)
     - `idx_users_trust` (`trust_tier, trust_score DESC`)
2. **`refresh_tokens`**
   - `id` (`BIGSERIAL PK`)
   - `user_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
   - `token_hash` (`CHAR(64) NOT NULL UNIQUE` — SHA-256)
   - `family_id` (`UUID NOT NULL`)
   - `expires_at` (`TIMESTAMPTZ NOT NULL`)
   - `revoked_at` (`TIMESTAMPTZ NULL`)
   - `user_agent` (`VARCHAR(255) NULL`)
   - `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - **Indeksy:** `idx_refresh_tokens_user` (`user_id`), `idx_refresh_tokens_family` (`family_id`), `idx_refresh_tokens_expires` (`expires_at`).
3. **`capabilities`** *(Etap 1 — słownik specjalizacji i usług warsztatowych)*
   - `id` (`SERIAL PK`), `code` (`VARCHAR(64) NOT NULL UNIQUE`, np. `REGEN_TURBO`, `REGEN_INJECTOR`, `REGEN_ALTERNATOR`, `DPF_CLEANING`, `ECU_CODING`, `VAG_DIAGNOSTICS`, `GEARBOX_REPAIR`, `OIL_SERVICE`, `TOW_TRUCK`), `category` (`VARCHAR(32) NOT NULL`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`).
4. **`user_capabilities`** *(Etap 1)*
   - `user_id` (`BIGINT REFERENCES users(id) ON DELETE CASCADE`), `capability_id` (`INT REFERENCES capabilities(id) ON DELETE CASCADE`), `proficiency_level` (`SMALLINT NOT NULL DEFAULT 3 CHECK (proficiency_level BETWEEN 1 AND 5)`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `PK (user_id, capability_id)`.
5. **`user_brand_specializations`** *(Etap 1)*
   - `user_id` (`BIGINT REFERENCES users(id) ON DELETE CASCADE`), `vehicle_make_id` (`INT REFERENCES vehicle_makes(id) ON DELETE CASCADE`), `PK (user_id, vehicle_make_id)`.

#### Moduł `listings` (Etap 1)
6. **`vehicle_makes`**
   - `id` (`SERIAL PK`), `code` (`VARCHAR(32) NOT NULL UNIQUE`: `VW`, `AUDI`, `BMW`, `MERCEDES`, `SKODA`, `OPEL`, `FORD`, `TOYOTA`, `RENAULT`, `PEUGEOT`, `CITROEN`, `VOLVO`, `HYUNDAI`, `KIA`, `FIAT`, `SEAT`, `MAZDA`, `HONDA`, `NISSAN`, `UNIVERSAL`), `name` (`VARCHAR(64) NOT NULL`), `sort_order` (`SMALLINT NOT NULL DEFAULT 100`).
7. **`listings`**
   - `id` (`BIGSERIAL PK`)
   - `author_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`)
   - `listing_type` (`VARCHAR(16) NOT NULL`)
   - `part_category` (`VARCHAR(32) NOT NULL`)
   - `condition` (`VARCHAR(32) NOT NULL`)
   - `title` (`VARCHAR(160) NOT NULL`)
   - `description` (`TEXT NOT NULL DEFAULT ''`)
   - `status` (`VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'`)
   - `settlement_mode` (`VARCHAR(24) NOT NULL DEFAULT 'BARTER_WITH_CASH'`)
   - `estimated_value_grosze` (`INTEGER NOT NULL CHECK (estimated_value_grosze >= 0)`)
   - `max_cash_adjustment_grosze` (`INTEGER NULL CHECK (max_cash_adjustment_grosze >= 0)`)
   - `oem_number` (`VARCHAR(64) NULL` — postać oryginalna wpisana przez użytkownika)
   - `oem_normalized` (`VARCHAR(64) NULL` — usunięte spacje/myślniki/znaki specjalne, uppercase)
   - `vehicle_make_id` (`INT NULL REFERENCES vehicle_makes(id) ON DELETE SET NULL`)
   - `model_name` (`VARCHAR(80) NULL`)
   - `engine_spec` (`VARCHAR(80) NULL` — np. `2.0 TDI CFFB`, `N47D20`)
   - `year_from` (`SMALLINT NULL CHECK (year_from BETWEEN 1950 AND 2100)`)
   - `year_to` (`SMALLINT NULL CHECK (year_to BETWEEN 1950 AND 2100)`)
   - `external_vehicle_id` (`VARCHAR(64) NULL` — pole przygotowane pod przyszłą integrację katalogów części typu TecDoc/KType)
   - `condition_checklist` (`JSONB NOT NULL DEFAULT '{}'::jsonb`)
   - `urgency_mode` (`VARCHAR(16) NOT NULL DEFAULT 'FLEXIBLE'`)
   - `available_from` (`TIMESTAMPTZ NULL`)
   - `available_until` (`TIMESTAMPTZ NULL`)
   - `fulfillment_mode` (`VARCHAR(24) NOT NULL DEFAULT 'BOTH'`)
   - `city` (`VARCHAR(100) NOT NULL`)
   - `location_lat` (`DOUBLE PRECISION NOT NULL`)
   - `location_lng` (`DOUBLE PRECISION NOT NULL`)
   - `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`)
   - **Ograniczenia `CHECK`:**
     - `year_from IS NULL OR year_to IS NULL OR year_to >= year_from`
     - `urgency_mode != 'URGENT' OR available_until IS NOT NULL`
     - `available_from IS NULL OR available_until IS NULL OR available_until > available_from`
   - **Indeksy PostgreSQL:**
     - `idx_listings_oem_trgm` (`GIN (oem_normalized gin_trgm_ops)`)
     - `idx_listings_title_trgm` (`GIN (title gin_trgm_ops)`)
     - `idx_listings_active_feed` (`BTREE (status, listing_type, part_category, created_at DESC) WHERE status = 'ACTIVE'`)
     - `idx_listings_urgent_expiry` (`BTREE (available_until) WHERE status = 'ACTIVE' AND urgency_mode = 'URGENT'`)
     - `idx_listings_vehicle` (`BTREE (vehicle_make_id, year_from, year_to)`)
     - `idx_listings_author` (`BTREE (author_id, status)`)
     - `idx_listings_geo` (`BTREE (location_lat, location_lng)`)
8. **`listing_oem_refs`** *(numery zamienników i numery dostawców)*
   - `id` (`BIGSERIAL PK`), `listing_id` (`BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE`), `oem_number` (`VARCHAR(64) NOT NULL`), `oem_normalized` (`VARCHAR(64) NOT NULL`), `ref_type` (`VARCHAR(16) NOT NULL DEFAULT 'OEM_ALT'`).
   - **Ograniczenia i indeksy:** `UNIQUE (listing_id, oem_normalized)`, `idx_oem_refs_trgm` (`GIN (oem_normalized gin_trgm_ops)`), `idx_oem_refs_norm` (`BTREE (oem_normalized)`).
9. **`listing_wants`** *(czego autor oczekuje w zamian)*
   - `id` (`BIGSERIAL PK`), `listing_id` (`BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE`), `want_type` (`VARCHAR(24) NOT NULL`), `part_category` (`VARCHAR(32) NULL`), `capability_id` (`INT NULL REFERENCES capabilities(id) ON DELETE SET NULL`), `oem_normalized` (`VARCHAR(64) NULL`), `desired_condition` (`VARCHAR(32) NULL`), `notes` (`VARCHAR(200) NOT NULL DEFAULT ''`), `priority_weight` (`NUMERIC(3,2) NOT NULL DEFAULT 1.00 CHECK (priority_weight > 0)`).
   - **Indeksy:** `idx_listing_wants_listing` (`listing_id`), `idx_listing_wants_cat` (`part_category`), `idx_listing_wants_cap` (`capability_id`), `idx_listing_wants_oem` (`oem_normalized`).

**Typowana checklista stanu (`condition_checklist` walidowana w Pydantic per `listing_type`):**
- `PART_CORE`: `housing_intact` (`bool`), `is_complete` (`bool`), `shaft_or_rotor_free` (`bool | None`), `removed_from_running_vehicle` (`bool | None`), `oil_or_water_contamination` (`bool | None`).
- `PART_WORKING`: `tested_on_bench` (`bool`), `warranty_days` (`int | None`, 0–730), `original_packaging` (`bool`), `minor_cosmetic_wear` (`bool`).
- `SERVICE`: `provides_invoice` (`bool`), `mobile_service` (`bool`), `estimated_lead_time_days` (`int | None`, 0–90), `warranty_months` (`int | None`, 0–36).

#### Moduł `media` (Etap 1 + migracja `0004`)
10. **`media_assets`**
    - `id` (`UUID PK`), `owner_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `listing_id` (`BIGINT NULL REFERENCES listings(id) ON DELETE CASCADE`), `storage_key` (`VARCHAR(255) NOT NULL UNIQUE`), `mime_type` (`VARCHAR(32) NOT NULL DEFAULT 'image/webp'`), `size_bytes` (`INTEGER NOT NULL CHECK (size_bytes > 0)`), `width` (`SMALLINT NOT NULL`), `height` (`SMALLINT NOT NULL`), `sort_order` (`SMALLINT NOT NULL DEFAULT 0`), `content` (`BYTEA NULL`, `deferred=True` — dodana w `0004_media_content_in_db` do przechowywania gotowych bajtów WebP w bazie), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
    - **Indeksy:** `idx_media_listing_order` (`listing_id, sort_order`), `idx_media_owner` (`owner_id`).

#### Moduł `transactions` (Etap 3)
11. **`proposals`** *(propozycja wymiany — oddzielona od samego wyliczenia dopasowania)*
    - `id` (`BIGSERIAL PK`), `listing_id` (`BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE`), `proposer_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `offered_listing_id` (`BIGINT NULL REFERENCES listings(id) ON DELETE SET NULL`), `offered_capability_id` (`INT NULL REFERENCES capabilities(id) ON DELETE SET NULL`), `offered_summary` (`VARCHAR(300) NOT NULL DEFAULT ''`), `settlement_mode` (`VARCHAR(24) NOT NULL`), `cash_adjustment_grosze` (`INTEGER NOT NULL DEFAULT 0 CHECK (cash_adjustment_grosze >= 0)`), `cash_payer` (`VARCHAR(16) NOT NULL DEFAULT 'NONE'`), `computed_match_score` (`SMALLINT NOT NULL DEFAULT 0 CHECK (computed_match_score BETWEEN 0 AND 100)`), `score_breakdown_snapshot` (`JSONB NOT NULL DEFAULT '{}'::jsonb`), `status` (`VARCHAR(16) NOT NULL DEFAULT 'PENDING'`), `accepted_at` (`TIMESTAMPTZ NULL`), `disputed_at` (`TIMESTAMPTZ NULL`), `fault_user_id` (`BIGINT NULL REFERENCES users(id) ON DELETE SET NULL`), `proposer_confirmed_at` (`TIMESTAMPTZ NULL`), `author_confirmed_at` (`TIMESTAMPTZ NULL`), `completed_at` (`TIMESTAMPTZ NULL`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`), `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
    - **Ograniczenia i indeksy:** `CHECK (cash_adjustment_grosze = 0 OR cash_payer != 'NONE')`, częściowy indeks unikalny `uq_active_proposal_pair` (`UNIQUE (listing_id, proposer_id) WHERE status IN ('PENDING', 'ACCEPTED')`), `idx_proposals_listing` (`listing_id, status`), `idx_proposals_proposer` (`proposer_id, status`).
12. **`proposal_messages`**
    - `id` (`BIGSERIAL PK`), `proposal_id` (`BIGINT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE`), `sender_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `message_type` (`VARCHAR(16) NOT NULL DEFAULT 'TEXT'`), `body` (`TEXT NOT NULL`), `metadata` (`JSONB NOT NULL DEFAULT '{}'::jsonb`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
    - **Indeks:** `idx_proposal_messages_thread` (`proposal_id, created_at ASC, id ASC`).

#### Moduł `reputation` (Etap 3)
13. **`reviews`**
    - `id` (`BIGSERIAL PK`), `proposal_id` (`BIGINT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE`), `reviewer_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `reviewee_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `rating` (`SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5)`), `condition_as_described` (`BOOLEAN NULL`), `timeliness_ok` (`BOOLEAN NULL`), `comment` (`VARCHAR(600) NOT NULL DEFAULT ''`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
    - **Ograniczenia i indeksy:** `UNIQUE (proposal_id, reviewer_id)`, `CHECK (reviewer_id != reviewee_id)`, `idx_reviews_reviewee` (`reviewee_id, created_at DESC`).
14. **`trust_events`** *(dziennik audytowy przeliczeń wiarygodności)*
    - `id` (`BIGSERIAL PK`), `user_id` (`BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE`), `event_type` (`VARCHAR(32) NOT NULL`), `ref_id` (`BIGINT NULL`), `score_after` (`SMALLINT NOT NULL`), `tier_after` (`VARCHAR(24) NOT NULL`), `details` (`JSONB NOT NULL DEFAULT '{}'::jsonb`), `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT now()`).
    - **Indeks:** `idx_trust_events_user` (`user_id, created_at DESC`).

---

## 6. Deterministyczny model zaufania (`trust_score` i `trust_tier`)

Zamiast hackathonowego XP/poziomów wiarygodność użytkownika opiera się na dwóch niezależnych osiach wyliczanych **wyłącznie po stronie backendu**:
1. **`verification_status`** — status weryfikacji tożsamości (`UNVERIFIED`, `CONTACT_VERIFIED`, `BUSINESS_VERIFIED` po zweryfikowanym NIP).
2. **`trust_score` (0–100) + `trust_tier`** — wynik jakości i historii współpracy.

### Zabezpieczenia przed sztucznym nabijaniem (anty-farming)
- Doświadczenie $U$ zlicza wyłącznie transakcje `COMPLETED` potwierdzone **obustronnie** (`proposer_confirmed_at IS NOT NULL AND author_confirmed_at IS NOT NULL`).
- Liczona jest liczba **unikalnych kontrahentów** $U$ (wielokrotne wymiany między tą samą parą kont nie zwiększają $U$).
- Wielokrotne oceny wystawione przez tego samego recenzenta są najpierw uśredniane w jeden głos $\bar{r}_k$, więc $n_u$ oznacza liczbę unikalnych recenzentów.
- Konta współdzielące ten sam `nip` są wykluczone z wzajemnego oceniania oraz naliczania unikalnych kontrahentów.

### Wzór na `trust_score`

$$\text{trust\_score} = \text{clamp}\big(0,\ 100,\ V + R + E + A - P\big)$$

1. **Weryfikacja tożsamości $V$ (0–20 pkt):**
   - `UNVERIFIED` = `0` pkt
   - `CONTACT_VERIFIED` = `8` pkt
   - `BUSINESS_VERIFIED` = `20` pkt
2. **Jakość ocen — średnia bayesowska $R$ (0–45 pkt):**
   Dla stałych $m = 3$ (waga bazowa) i $C = 3.8$ (punkt odniesienia):
   $$R_{\text{bayes}} = \frac{m \cdot C + \sum_{k=1}^{n_u} \bar{r}_k}{m + n_u}, \qquad R = \text{round}\!\left(45 \cdot \frac{\max(0,\, R_{\text{bayes}} - 1)}{4}\right)$$
   - Przy 0 ocenach daje neutralne `32` pkt (a pojedyncza ocena 5.0 daje `35` pkt i nie przebija warsztatu z kilkudziesięcioma ocenami `4.8`).
3. **Doświadczenie z unikalnymi kontrahentami $E$ (0–25 pkt):**
   $$E = \min\!\left(25,\ \text{round}\!\left(25 \cdot \frac{\ln(1 + U)}{\ln(1 + 20)}\right)\right)$$
   - Punkty kontrolne: $U=0 \to 0$, $U=1 \to 6$, $U=3 \to 11$, $U=8 \to 18$, $U \ge 20 \to 25$ pkt.
4. **Rzetelność operacyjna i aktywność $A$ (0–10 pkt):**
   - Zgodność stanu z opisem i terminowość (`condition_as_described` i `timeliness_ok` z ocen): do `+5` pkt proporcjonalnie do odsetka pozytywnych wskazań (przy 0 ocenach bazowo `+2` pkt).
   - Świeżość aktywności (`last_active_at`): `+5` pkt ($\le 60$ dni), `+2` pkt ($61$–$120$ dni), `0` pkt ($> 120$ dni).
   - *(Nowe niezweryfikowane konto startuje z wynikiem $0 + 32 + 0 + (2 + 5) = 39$ pkt i tierem `NEW`.)*
5. **Kary za naruszenia $P$ (odejmowane):**
   - Spór (`DISPUTED`) rozstrzygnięty z winy użytkownika w ostatnich 180 dniach: `-18` pkt za zdarzenie.
   - Anulowanie lub wycofanie **po** zaakceptowaniu propozycji (`ACCEPTED` → `WITHDRAWN`/`CANCELLED`) z winy użytkownika przy wskaźniku $> 10\%$: `-8` pkt za zdarzenie (okno 180 dni).

### Progi bramkowe `trust_tier` (sprawdzane od góry)

| `trust_tier` | Warunki wymagane (wszystkie muszą być spełnione) |
| :--- | :--- |
| `RESTRICTED` | `trust_score < 30` **LUB** $\ge 2$ spory z winy użytkownika w ostatnich 90 dniach |
| `VERIFIED_PARTNER` | `verification_status == BUSINESS_VERIFIED` **AND** `trust_score >= 82` **AND** $U \ge 8$ **AND** średnia ocen $\ge 4.5$ **AND** 0 otwartych sporów |
| `TRUSTED` | `verification_status IN (CONTACT_VERIFIED, BUSINESS_VERIFIED)` **AND** `trust_score >= 70` **AND** $U \ge 3$ **AND** średnia ocen $\ge 4.2$ |
| `STANDARD` | `trust_score >= 45` **AND** ($U \ge 1$ **OR** `verification_status != UNVERIFIED`) |
| `NEW` | Wszystkie pozostałe konta |

---

## 7. Wyszukiwarka, obustronny matching i obsługa zdjęć (Etapy 1–2)

### Wyszukiwanie po stronie backendu (Etap 2)
- Endpoint `GET /api/v1/listings` obsługuje twarde filtry SQL: `account_type` (`BUSINESS` / wszystkie), `listing_type`, `part_category`, `condition`, `settlement_mode`, `vehicle_make_id`, `year`, `urgency_mode`, `fulfillment_mode`, `max_distance_km` (oferty z wysyłką nie są odrzucane przez dystans), sortowanie (`MATCH`, `NEWEST`, `DISTANCE`, `URGENT_FIRST`) oraz paginację (`page`, `page_size`, `total`).
- **Normalizacja OEM i zamienniki:** wpisane zapytanie OEM jest normalizowane (`re.sub(r"[^A-Z0-9]", "", q.upper())`) i porównywane z `listings.oem_normalized` oraz `listing_oem_refs.oem_normalized` z wykorzystaniem indeksów `pg_trgm` (PostgreSQL) lub dopasowania prefiksowego/substringowego w testach SQLite.
- **Wygasanie pilnych ogłoszeń:** oferty `URGENT`, których `available_until < now()`, są wykluczane z aktywnego feedu i przechodzą do statusu `EXPIRED`.

### Obustronny silnik dopasowań (`0–100%` + `ScoreBreakdown`)
Dla zalogowanego użytkownika `U` (jego aktywnych ogłoszeń, `user_capabilities` i `user_brand_specializations`) oraz ogłoszenia `L`:
1. **Dopasowanie OEM / kategorii / potrzeb (do 45%):** dokładny match numeru OEM (lub zamiennika z `listing_oem_refs`), pokrycie kategorii z `listing_wants` przez aktywne ogłoszenia lub specjalizacje użytkownika.
2. **Symetria obustronna (do 20%):** premia, gdy ogłoszenie `L` odpowiada również oczekiwaniom (`listing_wants`) aktywnych ogłoszeń użytkownika `U`.
3. **Bilans wartości PLN (do 15%):** porównanie `estimated_value_grosze` i wyliczenie `estimated_cash_delta_grosze` (w `BARTER_ONLY` duża rozbieżność mocno obniża wynik; w `BARTER_WITH_CASH` sprawdza mieszczenie się w `max_cash_adjustment_grosze`).
4. **Logistyka i pilność (do 15%):** odległość w km przy odbiorze lokalnym lub pełne `100%` przy zgodnej wysyłce kurierskiej; zgodność okien w trybie `URGENT`.
5. **Wiarygodność kontrahenta (do 5%):** lekka premia za `trust_score` i `BUSINESS_VERIFIED`.

### Moduł zdjęć `media` (Etap 1)
- Każde ogłoszenie obsługuje **1–5 zdjęć** (rekomendowane minimum 1 zdjęcie do publikacji `ACTIVE` części).
- Walidacja plików po **magic bytes** (JPEG / PNG / WebP — nie po samym rozszerzeniu), limit rozmiaru (np. 8 MB przed konwersją), usuwanie metadanych EXIF, konwersja i skalowanie do formatu **WebP** przez `Pillow`.
- W MVP (od migracji `0004_media_content_in_db`) skonwertowane bajty WebP zapisywane są bezpośrednio w kolumnie `media_assets.content` (klucz z prefiksem `db:`), co pozwala uruchamiać aplikację bez współdzielonego wolumenu plikowego. Warstwa `StorageBackend` (`LocalDiskStorage`) pozostaje jako fallback odczytu starszych plików dyskowych oraz punkt rozszerzenia pod docelowy zapis obiektowy `S3Storage` po MVP.

---

## 8. Przegląd docelowych endpointów REST API (Etapy 0–3)

| Etap | Moduł | Endpointy |
| :--- | :--- | :--- |
| **Etap 0** | `health` | `GET /api/v1/health` |
| **Etap 0** | `identity` | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/users/me`, `PUT /api/v1/users/me` |
| **Etap 0** | `identity (admin)` | `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{user_id}/verification` |
| **Etap 1** | `identity` | `GET /api/v1/capabilities`, `GET/PUT /api/v1/users/me/capabilities`, `GET /api/v1/users/{user_id}` (profil publiczny) |
| **Etap 1** | `listings` | `GET /api/v1/vehicle-makes`, `POST /api/v1/listings`, `GET /api/v1/listings/mine`, `GET /api/v1/listings/{id}`, `PUT /api/v1/listings/{id}`, `DELETE /api/v1/listings/{id}` |
| **Etap 1** | `media` | `POST /api/v1/media/upload`, `GET /api/v1/media/{media_id}`, `DELETE /api/v1/media/{media_id}` |
| **Etap 2** | `matching` | `GET /api/v1/listings` (wyszukiwarka + filtry + scoring + paginacja) |
| **Etap 3** | `transactions` | `POST /api/v1/listings/{id}/proposals`, `GET /api/v1/proposals/sent`, `GET /api/v1/proposals/incoming`, `GET /api/v1/proposals/{id}`, `PATCH /api/v1/proposals/{id}`, `POST /api/v1/proposals/{id}/messages`, `POST /api/v1/proposals/{id}/respond`, `POST /api/v1/proposals/{id}/confirm-completion` |
| **Etap 3** | `transactions (admin)` | `POST /api/v1/admin/proposals/{id}/resolve-dispute` |
| **Etap 3** | `reputation` | `POST /api/v1/proposals/{id}/reviews`, `GET /api/v1/users/{user_id}/reviews`, `GET /api/v1/users/me/trust` |
