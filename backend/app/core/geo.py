import gzip
import json
import math
import re
from functools import lru_cache
from pathlib import Path

_PL_TRANSLATION = str.maketrans("ąćęłńóśźż", "acelnoszz")
_CATALOG_PATH = Path(__file__).resolve().with_name("polish_cities.json.gz")

_POSTAL_PREFIX_TO_VOIVODESHIPS: dict[int, tuple[str, ...]] = {
    **{k: ("mazowieckie",) for k in range(0, 10)},
    **{k: ("warmińsko-mazurskie",) for k in range(10, 15)},
    **{k: ("podlaskie",) for k in range(15, 19)},
    19: ("podlaskie", "warmińsko-mazurskie"),
    **{k: ("lubelskie",) for k in range(20, 25)},
    25: ("świętokrzyskie",),
    26: ("mazowieckie", "świętokrzyskie"),
    **{k: ("świętokrzyskie",) for k in range(27, 30)},
    **{k: ("małopolskie",) for k in range(30, 35)},
    **{k: ("podkarpackie",) for k in range(35, 40)},
    **{k: ("śląskie",) for k in range(40, 45)},
    **{k: ("opolskie",) for k in range(45, 50)},
    **{k: ("dolnośląskie",) for k in range(50, 60)},
    **{k: ("wielkopolskie",) for k in range(60, 65)},
    **{k: ("lubuskie",) for k in range(65, 70)},
    **{k: ("zachodniopomorskie",) for k in range(70, 76)},
    76: ("pomorskie", "zachodniopomorskie"),
    **{k: ("zachodniopomorskie",) for k in range(77, 80)},
    **{k: ("pomorskie",) for k in range(80, 85)},
    **{k: ("kujawsko-pomorskie",) for k in range(85, 90)},
    **{k: ("łódzkie",) for k in range(90, 100)},
}


def normalize_city_key(city: str | None) -> str:
    """Normalize Polish city name ignoring case, hyphens, parens, and diacritics."""
    if not city:
        return ""
    cleaned = city.replace("-", " ").replace("(", " ").replace(")", " ")
    collapsed = " ".join(cleaned.strip().lower().split())
    return collapsed.translate(_PL_TRANSLATION)


def postal_code_voivodeships(postal_code: str | None) -> tuple[str, ...]:
    """Return likely Polish voivodeships for a XX-XXX postal code."""
    if not postal_code:
        return ()
    digits = re.sub(r"\D", "", postal_code)
    if len(digits) < 2:
        return ()
    prefix = int(digits[:2])
    return _POSTAL_PREFIX_TO_VOIVODESHIPS.get(prefix, ())


@lru_cache(maxsize=1)
def _load_polish_cities_catalog():
    with gzip.open(_CATALOG_PATH, "rt", encoding="utf-8") as handle:
        rows = json.load(handle)

    ordered: list[tuple[str, str, str, str, float, float, bool]] = []
    by_label_key: dict[str, tuple[str, float, float]] = {}
    by_base_key: dict[str, list[tuple[str, str, float, float, int]]] = {}

    for row in rows:
        base_key = str(row[0])
        label = str(row[1])
        voiv = str(row[2])
        lat = float(row[3])
        lng = float(row[4])
        pop = int(row[5])
        ambiguous = bool(row[6])
        label_key = normalize_city_key(label)

        ordered.append((base_key, label_key, label, voiv, lat, lng, ambiguous))
        by_base_key.setdefault(base_key, []).append((label, voiv, lat, lng, pop))
        if not ambiguous or label_key != base_key:
            by_label_key.setdefault(label_key, (label, lat, lng))

    return tuple(ordered), by_label_key, by_base_key


def resolve_polish_city(
    city: str | None, *, postal_code: str | None = None
) -> tuple[str, float, float] | None:
    """Return (canonical_name, lat, lng) if city unambiguously resolves in Poland."""
    key = normalize_city_key(city)
    if not key:
        return None
    _, by_label_key, by_base_key = _load_polish_cities_catalog()

    exact = by_label_key.get(key)
    if exact is not None:
        return exact

    candidates = by_base_key.get(key)
    if not candidates:
        return None
    if len(candidates) == 1:
        label, _, lat, lng, _ = candidates[0]
        return label, lat, lng

    voiv_hints = postal_code_voivodeships(postal_code)
    if voiv_hints:
        for preferred_voiv in voiv_hints:
            for label, voiv, lat, lng, _ in candidates:
                if voiv == preferred_voiv:
                    return label, lat, lng

    return None


def list_ambiguous_city_candidates(city: str | None) -> list[str]:
    """Return candidate labels with voivodeship when a bare city name exists in multiple regions."""
    key = normalize_city_key(city)
    if not key:
        return []
    _, _, by_base_key = _load_polish_cities_catalog()
    candidates = by_base_key.get(key) or []
    return [c[0] for c in candidates]


def require_polish_city(
    city: str | None,
    *,
    postal_code: str | None = None,
    field_name: str = "city",
) -> tuple[str, float, float]:
    """Validate that city is an unambiguous real Polish locality and return (name, lat, lng)."""
    from app.core.errors import ERR_VALIDATION_FAILED, unprocessable

    resolved = resolve_polish_city(city, postal_code=postal_code)
    if resolved is not None:
        return resolved

    candidates = list_ambiguous_city_candidates(city)
    if len(candidates) > 1:
        examples = ", ".join(candidates[:3])
        raise unprocessable(
            ERR_VALIDATION_FAILED,
            "W Polsce jest kilka miejscowości o tej nazwie — "
            f"wybierz z województwem (np. {examples}).",
            {field_name: f"Doprecyzuj województwo, np. {examples}."},
        )

    raise unprocessable(
        ERR_VALIDATION_FAILED,
        "Podaj istniejącą polską miejscowość (np. Warszawa, Kraków, Gliwice).",
        {field_name: "Nie znaleziono takiej miejscowości w Polsce."},
    )


def search_polish_cities(
    query: str = "",
    limit: int = 10,
    *,
    postal_code: str | None = None,
) -> list[str]:
    """Search Polish localities by prefix first, prioritizing population and postal voivodeship."""
    ordered, _, _ = _load_polish_cities_catalog()
    q_key = normalize_city_key(query)
    if not q_key:
        return [entry[2] for entry in ordered[:limit]]

    voiv_hints = set(postal_code_voivodeships(postal_code))
    prefixes_preferred: list[str] = []
    prefixes_other: list[str] = []
    contains_preferred: list[str] = []
    contains_other: list[str] = []

    for base_key, label_key, label, voiv, _, _, _ in ordered:
        is_pref = voiv in voiv_hints
        if label_key.startswith(q_key) or base_key.startswith(q_key):
            (prefixes_preferred if is_pref else prefixes_other).append(label)
        elif q_key in label_key:
            (contains_preferred if is_pref else contains_other).append(label)

    combined = prefixes_preferred + prefixes_other + contains_preferred + contains_other
    return combined[:limit]


def lookup_city_coords(
    city: str | None, *, postal_code: str | None = None
) -> tuple[float, float] | None:
    """Return WGS84 coordinates for a Polish locality when known."""
    resolved = resolve_polish_city(city, postal_code=postal_code)
    if resolved is None:
        return None
    return resolved[1], resolved[2]


def resolve_city_coords(
    city: str | None,
    lat: float | None,
    lng: float | None,
    *,
    fallback_lat: float,
    fallback_lng: float,
    postal_code: str | None = None,
) -> tuple[float, float]:
    """Use explicit GPS coordinates when given, else Polish city lookup, else fallback."""
    if lat is not None and lng is not None:
        return lat, lng
    city_coords = lookup_city_coords(city, postal_code=postal_code)
    base_lat, base_lng = city_coords if city_coords is not None else (fallback_lat, fallback_lng)
    return (lat if lat is not None else base_lat, lng if lng is not None else base_lng)


def normalize_oem(raw_oem: str | None) -> str | None:
    """Normalize OEM/supplier part numbers by stripping punctuation and uppercasing."""
    if not raw_oem:
        return None
    normalized = re.sub(r"[^A-Z0-9]", "", raw_oem.upper())
    return normalized or None


def haversine_km(
    lat1: float | None,
    lng1: float | None,
    lat2: float | None,
    lng2: float | None,
) -> float | None:
    """Calculate great-circle distance in kilometers between two WGS84 coordinates."""
    if lat1 is None or lng1 is None or lat2 is None or lng2 is None:
        return None
    r_earth_km = 6371.0
    phi1, lam1, phi2, lam2 = map(math.radians, (lat1, lng1, lat2, lng2))
    d_phi = phi2 - phi1
    d_lam = lam2 - lam1
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    clamped_a = min(1.0, max(0.0, a))
    return round(2 * r_earth_km * math.asin(math.sqrt(clamped_a)), 2)


def format_grosze_pln(grosze: int) -> str:
    """Format integer grosze into human-readable Polish PLN string."""
    sign = "-" if grosze < 0 else ""
    abs_g = abs(grosze)
    return f"{sign}{abs_g // 100},{abs_g % 100:02d} zł"
