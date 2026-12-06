export const DEFAULT_LOCATION = {
  city: "Gliwice",
  lat: 50.2945,
  lng: 18.6714,
};

export const MAX_BIO_LENGTH = 500;
export const MAX_DESCRIPTION_LENGTH = 4000;
export const MAX_LISTING_PHOTOS = 5;
export const MAX_USER_VEHICLES = 5;
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
export const DEFAULT_TRUST_SCORE = 39;
export const AUTH_QUICK_CITIES = ["Gliwice", "Katowice", "Zabrze", "Wrocław", "Kraków"];

export const ACCOUNT_TYPE_LABELS = {
  BUSINESS: "Firma / Warsztat (B2B)",
  PRIVATE: "Osoba prywatna",
};

export const ACCOUNT_TYPE_SHORT_LABELS = {
  BUSINESS: "Firma B2B",
  PRIVATE: "Prywatne",
};

export const VERIFICATION_STATUS_LABELS = {
  UNVERIFIED: "Niezweryfikowane",
  CONTACT_VERIFIED: "Zweryfikowany kontakt",
  BUSINESS_VERIFIED: "Zweryfikowana firma (NIP)",
};

export const TRUST_TIER_LABELS = {
  NEW: "Nowe konto",
  STANDARD: "Standardowe zaufanie",
  TRUSTED: "Zaufany kontrahent",
  VERIFIED_PARTNER: "Zweryfikowany partner",
  RESTRICTED: "Ograniczone zaufanie",
};

export const LISTING_TYPE_LABELS = {
  PART_CORE: "Część do regeneracji",
  PART_WORKING: "Część sprawna / nowa",
  SERVICE: "Usługa warsztatowa",
};

export const PART_CATEGORY_LABELS = {
  TURBOCHARGER: "Turbosprężarki",
  INJECTOR: "Wtryskiwacze i pompy",
  DPF_FAP: "Filtry DPF / FAP i wydech",
  ENGINE_COMPONENT: "Silnik i osprzęt",
  ALTERNATOR: "Alternatory",
  STARTER: "Rozruszniki",
  ECU_ELECTRONICS: "Sterowniki ECU i elektronika",
  GEARBOX: "Skrzynie biegów i napęd",
  STEERING_RACK: "Układ kierowniczy (maglownice)",
  BRAKE_CALIPER: "Układ hamulcowy i zaciski",
  SUSPENSION: "Zawieszenie i półosie",
  AC_COMPRESSOR: "Klimatyzacja i chłodzenie",
  BODY_LIGHTING: "Karoseria i oświetlenie",
  WHEELS_TIRES: "Koła, felgi i opony",
  INTERIOR: "Wnętrze i wyposażenie",
  WORKSHOP_SERVICE: "Usługi warsztatowe i diagnostyka",
  OTHER: "Inne części",
};

export const PART_CONDITION_LABELS = {
  NEW_DEAD_STOCK: "Nowy",
  USED_WORKING: "Używany",
  REMANUFACTURED: "Po regeneracji",
  CORE_COMPLETE: "Uszkodzony",
  CORE_DAMAGED_HOUSING: "Uszkodzony (obudowa)",
  NOT_APPLICABLE: "Usługa",
};

export const ALLOWED_CONDITIONS_BY_TYPE = {
  PART_CORE: ["CORE_COMPLETE", "CORE_DAMAGED_HOUSING"],
  PART_WORKING: ["USED_WORKING", "REMANUFACTURED", "NEW_DEAD_STOCK"],
  SERVICE: ["NOT_APPLICABLE"],
};

export const SETTLEMENT_MODE_LABELS = {
  BARTER_WITH_CASH: "Wymiana z opcją dopłaty w PLN",
  BARTER_ONLY: "Tylko czysta wymiana (bez dopłat)",
  CASH_ONLY: "Tylko gotówka (PLN)",
};

export const URGENCY_MODE_LABELS = {
  FLEXIBLE: "Elastyczny termin",
  URGENT: "Pilne (auto na podnośniku)",
};

export const FULFILLMENT_MODE_LABELS = {
  BOTH: "Odbiór osobisty lub wysyłka",
  LOCAL_PICKUP: "Wyłącznie odbiór osobisty",
  SHIPPING: "Wyłącznie wysyłka kurierem",
  ON_SITE_SERVICE: "Realizacja w warsztacie / u klienta",
};

export const LISTING_STATUS_META = {
  ACTIVE: { label: "Aktywne", className: "pill-green" },
  DRAFT: { label: "Szkic", className: "pill-gray" },
  PAUSED: { label: "Wstrzymane", className: "pill-amber" },
  EXPIRED: { label: "Wygasłe", className: "pill-red" },
  COMPLETED: { label: "Zakończone", className: "pill-blue" },
  ARCHIVED: { label: "Zarchiwizowane", className: "pill-gray" },
};

export const LISTING_SORT_LABELS = {
  MATCH: "Najlepsze dopasowanie (%)",
  NEWEST: "Najnowsze",
  URGENT_FIRST: "Pilne najpierw",
  DISTANCE: "Najbliżej (km)",
};

export const DISTANCE_RADIUS_OPTIONS = [25, 50, 100, 200, 350];

export const SCORE_BREAKDOWN_METRICS = [
  { key: "oem_and_wants_score", label: "OEM, kategoria i oczekiwania", max: 45 },
  { key: "symmetry_score", label: "Dopasowanie obustronne", max: 20 },
  { key: "value_balance_score", label: "Bilans wartości PLN", max: 15 },
  { key: "logistics_urgency_score", label: "Logistyka i pilność", max: 15 },
  { key: "trust_score_component", label: "Zaufanie kontrahenta", max: 5 },
];

export const WANT_TYPE_LABELS = {
  PART_CATEGORY: "Kategoria części",
  OEM: "Konkretny numer OEM",
  CAPABILITY: "Usługa / specjalizacja",
};

export const OEM_REF_TYPE_LABELS = {
  OEM_ALT: "Zamiennik OEM",
  AFTERMARKET: "Zamiennik aftermarket",
  SUPPLIER: "Numer dostawcy",
};

export const CAPABILITY_CATEGORY_LABELS = {
  REGENERATION: "Regeneracja podzespołów",
  DIAGNOSTICS: "Diagnostyka",
  MECHANICS: "Mechanika i serwis",
  ELECTRONICS: "Elektronika i kodowanie",
  LOGISTICS: "Transport i pomoc drogowa",
  MACHINING: "Obróbka i spawanie",
};

export const CAPABILITY_CODE_LABELS = {
  REGEN_TURBO: "Regeneracja turbosprężarek",
  REGEN_INJECTOR: "Regeneracja wtryskiwaczy i pomp",
  REGEN_ALTERNATOR: "Regeneracja alternatorów i rozruszników",
  REGEN_STEERING_RACK: "Regeneracja przekładni kierowniczych",
  DPF_CLEANING: "Czyszczenie i regeneracja DPF/FAP",
  ECU_CODING: "Kodowanie i naprawa sterowników ECU",
  COMPUTER_DIAGNOSTICS: "Diagnostyka komputerowa OBD / OEM",
  VAG_DIAGNOSTICS: "Diagnostyka komputerowa VAG",
  BMW_DIAGNOSTICS: "Diagnostyka komputerowa BMW",
  GEARBOX_REPAIR: "Naprawa skrzyń biegów",
  AC_SERVICE: "Serwis klimatyzacji",
  OIL_SERVICE: "Przeglądy i serwis olejowy",
  WHEEL_ALIGNMENT: "Geometria i zbieżność kół",
  TOW_TRUCK: "Transport / autolaweta",
  ALUMINIUM_WELDING: "Spawanie aluminium i obróbka",
};

export const LEGACY_HIDDEN_CAPABILITY_CODES = ["VAG_DIAGNOSTICS", "BMW_DIAGNOSTICS"];

export const BUSINESS_SEGMENT_OPTIONS = [
  {
    code: "REMANUFACTURING",
    label: "Zakład regeneracji",
    description: "Regeneracja podzespołów (turbiny, wtryski, DPF, przekładnie, alternatory).",
  },
  {
    code: "MECHANICAL_SERVICE",
    label: "Warsztat mechaniczny",
    description: "Naprawy bieżące, demontaż i wymiana podzespołów oraz nadwyżki magazynowe.",
  },
  {
    code: "ELECTRONICS_DIAGNOSTICS",
    label: "Elektromechanika i diagnostyka",
    description: "Kodowanie ECU, wiązki, diagnostyka komputerowa i osprzęt elektryczny.",
  },
  {
    code: "PARTS_DISMANTLING",
    label: "Stacja demontażu / używane części",
    description: "Pozyskiwanie sprawdzonych części używanych i podzespołów z demontażu.",
  },
  {
    code: "PARTS_TRADE",
    label: "Sklep / hurtownia / dead stock",
    description: "Obrót nowymi częściami, zamiennikami OEM i nadwyżkami magazynowymi.",
  },
];

export const BUSINESS_SEGMENT_LABELS = Object.fromEntries(
  BUSINESS_SEGMENT_OPTIONS.map((item) => [item.code, item.label]),
);

export const PART_SPECIALIZATION_GROUPS = [
  {
    id: "powertrain_exhaust",
    label: "Układ doładowania, paliwowy i wydechowy",
    categories: ["TURBOCHARGER", "INJECTOR", "DPF_FAP", "ENGINE_COMPONENT"],
  },
  {
    id: "electrics_ecu",
    label: "Elektryka i elektronika pojazdu",
    categories: ["ALTERNATOR", "STARTER", "ECU_ELECTRONICS"],
  },
  {
    id: "drivetrain_chassis",
    label: "Napęd, podwozie i hamulce",
    categories: ["GEARBOX", "STEERING_RACK", "BRAKE_CALIPER", "SUSPENSION"],
  },
  {
    id: "engine_body_ac",
    label: "Klimatyzacja, nadwozie i wnętrze",
    categories: ["AC_COMPRESSOR", "BODY_LIGHTING", "WHEELS_TIRES", "INTERIOR"],
  },
];

export const LISTING_PART_CATEGORY_GROUPS = [
  ...PART_SPECIALIZATION_GROUPS,
  {
    id: "other",
    label: "Pozostałe",
    categories: ["OTHER"],
  },
];

export const ROTATING_PART_CATEGORIES = [
  "TURBOCHARGER",
  "ALTERNATOR",
  "STARTER",
  "AC_COMPRESSOR",
];

export const BRAND_GROUPS = [
  {
    id: "vag",
    label: "Grupa VAG",
    codes: ["VW", "AUDI", "SKODA", "SEAT"],
  },
  {
    id: "german_other",
    label: "Niemieckie (pozostałe)",
    codes: ["BMW", "MERCEDES", "OPEL"],
  },
  {
    id: "french",
    label: "Francuskie (PSA / Renault)",
    codes: ["RENAULT", "PEUGEOT", "CITROEN"],
  },
  {
    id: "asian",
    label: "Azjatyckie",
    codes: ["TOYOTA", "HONDA", "MAZDA", "HYUNDAI", "KIA", "NISSAN"],
  },
  {
    id: "other_eu_us",
    label: "Inne europejskie i USA",
    codes: ["FORD", "VOLVO", "FIAT"],
  },
];

export const FUEL_TYPE_LABELS = {
  PETROL: "Benzyna",
  DIESEL: "Diesel",
  HYBRID: "Hybryda",
  ELECTRIC: "Elektryczny",
  LPG: "Benzyna + LPG",
  OTHER: "Inne",
};

export const PROFICIENCY_LEVEL_LABELS = {
  1: "1 — Podstawy",
  2: "2 — Standardowe zlecenia",
  3: "3 — Samodzielna realizacja",
  4: "4 — Zaawansowane przypadki",
  5: "5 — Ekspert / pełne zaplecze",
};

export const DEFAULT_CHECKLIST_BY_TYPE = {
  PART_CORE: {
    housing_intact: true,
    is_complete: true,
    shaft_or_rotor_free: null,
    removed_from_running_vehicle: null,
    oil_or_water_contamination: null,
    condition_notes: null,
  },
  PART_WORKING: {
    tested_on_bench: false,
    warranty_days: null,
    original_packaging: false,
    minor_cosmetic_wear: false,
    condition_notes: null,
  },
  SERVICE: {
    service_type: "",
    provides_invoice: true,
    mobile_service: false,
    estimated_lead_time_days: 2,
    warranty_months: 6,
  },
};

export const CHECKLIST_FIELD_LABELS = {
  housing_intact: "Korpus / obudowa bez pęknięć",
  is_complete: "Część kompletna (wszystkie elementy)",
  shaft_or_rotor_free: "Wałek / wirnik obraca się swobodnie",
  removed_from_running_vehicle: "Zdemontowana ze sprawnego auta",
  oil_or_water_contamination: "Ślady oleju lub wody",
  tested_on_bench: "Sprawdzona na stanowisku",
  warranty_days: "Gwarancja rozruchowa (dni)",
  original_packaging: "Oryginalne opakowanie producenta",
  minor_cosmetic_wear: "Drobne ślady użytkowania",
  condition_notes: "Opis stanu",
  service_type: "Rodzaj usługi",
  provides_invoice: "Wystawiamy fakturę VAT",
  mobile_service: "Możliwy dojazd do klienta / warsztatu",
  estimated_lead_time_days: "Szacowany czas realizacji (dni)",
  warranty_months: "Gwarancja na usługę (miesiące)",
};

export const PROPOSAL_STATUS_META = {
  PENDING: { label: "Oczekuje na decyzję", className: "pill-amber" },
  ACCEPTED: { label: "Zaakceptowana (w realizacji)", className: "pill-blue" },
  REJECTED: { label: "Odrzucona", className: "pill-red" },
  WITHDRAWN: { label: "Wycofana", className: "pill-gray" },
  COMPLETED: { label: "Zakończona", className: "pill-green" },
  DISPUTED: { label: "Spór", className: "pill-red" },
  CANCELLED: { label: "Anulowana", className: "pill-gray" },
};

export const CASH_PAYER_LABELS = {
  NONE: "Brak dopłaty",
  PROPOSER: "Dopłaca składający propozycję",
  LISTING_AUTHOR: "Dopłaca autor ogłoszenia",
};

export const TRUST_EVENT_LABELS = {
  RECOMPUTED: "Przeliczenie wskaźnika zaufania",
  REVIEW_RECEIVED: "Otrzymana ocena po transakcji",
  PROPOSAL_COMPLETED: "Obustronnie zakończona wymiana",
  DISPUTE_RESOLVED: "Rozstrzygnięcie sporu",
  LATE_WITHDRAWAL: "Wycofanie / anulowanie po akceptacji",
  VERIFICATION_CHANGED: "Zmiana statusu weryfikacji",
};

export const TRUST_BREAKDOWN_METRICS = [
  { key: "verification_points", label: "Weryfikacja tożsamości / NIP", max: 20 },
  { key: "rating_points", label: "Jakość ocen (średnia bayesowska)", max: 45 },
  { key: "experience_points", label: "Doświadczenie (unikalni kontrahenci)", max: 25 },
  { key: "activity_reliability_points", label: "Rzetelność i aktywność", max: 10 },
];

export const ERROR_MESSAGES = {
  ERR_VALIDATION_FAILED: "Sprawdź poprawność wypełnionych pól formularza.",
  ERR_AUTH_REQUIRED: "Wymagane jest zalogowanie do konta.",
  ERR_INVALID_CREDENTIALS: "Nieprawidłowy adres e-mail lub hasło.",
  ERR_TOKEN_INVALID: "Sesja jest nieprawidłowa. Zaloguj się ponownie.",
  ERR_TOKEN_EXPIRED: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_MISSING: "Brak aktywnej sesji. Zaloguj się.",
  ERR_REFRESH_INVALID: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_EXPIRED: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_REUSE_DETECTED: "Sesja została unieważniona ze względów bezpieczeństwa.",
  ERR_USER_INACTIVE: "Konto użytkownika jest nieaktywne.",
  ERR_FORBIDDEN: "Brak uprawnień do wykonania tej operacji.",
  ERR_NOT_FOUND: "Nie znaleziono żądanego zasobu.",
  ERR_EMAIL_ALREADY_EXISTS: "Konto z takim adresem e-mail już istnieje.",
  ERR_NIP_INVALID: "Podany numer NIP ma nieprawidłową sumę kontrolną lub format.",
  ERR_NIP_ALREADY_EXISTS: "Konto z takim numerem NIP jest już zarejestrowane.",
  ERR_CAPABILITY_NOT_FOUND: "Wybrana specjalizacja nie istnieje lub jest nieaktywna.",
  ERR_VEHICLE_MAKE_NOT_FOUND: "Wybrana marka pojazdu nie istnieje.",
  ERR_VEHICLE_NOT_FOUND: "Nie znaleziono pojazdu w garażu.",
  ERR_VEHICLE_LIMIT_EXCEEDED: "Osiągnięto limit maksymalnie 5 pojazdów w garażu.",
  ERR_LISTING_NOT_ACTIVE: "Ogłoszenie nie jest już aktywne.",
  ERR_LISTING_LOCKED: "Zakończonego ogłoszenia nie można już edytować.",
  ERR_MEDIA_INVALID_TYPE: "Dozwolone są wyłącznie zdjęcia JPEG, PNG lub WebP.",
  ERR_MEDIA_TOO_LARGE: "Plik jest za duży (maksymalnie 8 MB na zdjęcie).",
  ERR_MEDIA_LIMIT_EXCEEDED: "Przekroczono limit maksymalnie 5 zdjęć w ogłoszeniu.",
  ERR_INVALID_TRANSITION: "Nie można wykonać tej zmiany statusu w bieżącym stanie.",
  ERR_PROPOSAL_ALREADY_EXISTS: "Aktywna propozycja dla tego ogłoszenia już istnieje.",
  ERR_PROPOSAL_SELF_TARGET: "Nie możesz wysłać propozycji do własnego ogłoszenia.",
  ERR_PROPOSAL_INVALID_SETTLEMENT: "Nieprawidłowe warunki rozliczenia lub dopłaty PLN.",
  ERR_REVIEW_NOT_ALLOWED: "Ocenę można wystawić dopiero po zakończeniu wymiany.",
  ERR_REVIEW_ALREADY_EXISTS: "Ocena dla tej transakcji została już wystawiona.",
  ERR_REVIEW_SAME_NIP: "Konta powiązane tym samym numerem NIP nie mogą się oceniać.",
};
