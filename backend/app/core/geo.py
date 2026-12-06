import math
import re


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
