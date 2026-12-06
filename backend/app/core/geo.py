import math
import re

_PL_TRANSLATION = str.maketrans("ąćęłńóśźż", "acelnoszz")

POLISH_CITY_COORDS: dict[str, tuple[float, float]] = {
    "bialystok": (53.1325, 23.1688),
    "bielsko-biala": (49.8224, 19.0584),
    "bydgoszcz": (53.1235, 18.0084),
    "bytom": (50.3484, 18.9158),
    "chorzow": (50.2975, 18.9546),
    "czestochowa": (50.8118, 19.1203),
    "elblag": (54.1522, 19.4088),
    "gdansk": (54.3520, 18.6466),
    "gdynia": (54.5189, 18.5305),
    "gliwice": (50.2945, 18.6714),
    "gorzow wielkopolski": (52.7325, 15.2369),
    "kalisz": (51.7611, 18.0910),
    "katowice": (50.2649, 19.0238),
    "kielce": (50.8661, 20.6286),
    "koszalin": (54.1944, 16.1722),
    "krakow": (50.0647, 19.9450),
    "legnica": (51.2070, 16.1553),
    "lodz": (51.7592, 19.4560),
    "lublin": (51.2465, 22.5684),
    "olsztyn": (53.7784, 20.4801),
    "opole": (50.6751, 17.9213),
    "plock": (52.5463, 19.7065),
    "poznan": (52.4064, 16.9252),
    "radom": (51.4027, 21.1471),
    "rybnik": (50.1022, 18.5463),
    "rzeszow": (50.0412, 21.9991),
    "sopot": (54.4416, 18.5601),
    "sosnowiec": (50.2863, 19.1041),
    "szczecin": (53.4285, 14.5528),
    "tarnow": (50.0121, 20.9858),
    "torun": (53.0138, 18.5984),
    "tychy": (50.1372, 18.9664),
    "walbrzych": (50.7714, 16.2843),
    "warszawa": (52.2297, 21.0122),
    "wroclaw": (51.1079, 17.0385),
    "zabrze": (50.3249, 18.7857),
    "zielona gora": (51.9356, 15.5062),
}


def normalize_city_key(city: str | None) -> str:
    """Normalize Polish city name for case- and diacritic-insensitive lookup."""
    if not city:
        return ""
    collapsed = " ".join(city.strip().lower().split())
    return collapsed.translate(_PL_TRANSLATION)


def lookup_city_coords(city: str | None) -> tuple[float, float] | None:
    """Return approximate WGS84 coordinates for major Polish cities when known."""
    return POLISH_CITY_COORDS.get(normalize_city_key(city))


def resolve_city_coords(
    city: str | None,
    lat: float | None,
    lng: float | None,
    *,
    fallback_lat: float,
    fallback_lng: float,
) -> tuple[float, float]:
    """Use explicit GPS coordinates when given, else city lookup, else fallback."""
    if lat is not None and lng is not None:
        return lat, lng
    city_coords = lookup_city_coords(city)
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
