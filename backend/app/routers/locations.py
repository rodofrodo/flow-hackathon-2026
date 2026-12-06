from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.geo import (
    list_ambiguous_city_candidates,
    resolve_polish_city,
    search_polish_cities,
)

router = APIRouter(prefix="/api/v1/locations", tags=["locations"])


class PolishCitiesResponse(BaseModel):
    items: list[str]
    exact_match: bool
    ambiguous: bool = False
    canonical_city: str | None = None


@router.get("/cities", response_model=PolishCitiesResponse)
def list_polish_cities(
    q: str = Query(default="", max_length=100),
    postal_code: str | None = Query(default=None, max_length=16),
    limit: int = Query(default=10, ge=1, le=25),
):
    resolved = resolve_polish_city(q, postal_code=postal_code)
    ambiguous = resolved is None and len(list_ambiguous_city_candidates(q)) > 1
    return PolishCitiesResponse(
        items=search_polish_cities(q, limit=limit, postal_code=postal_code),
        exact_match=resolved is not None,
        ambiguous=ambiguous,
        canonical_city=resolved[0] if resolved is not None else None,
    )
