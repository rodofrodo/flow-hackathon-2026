"""Public facade for the matching and search module."""

from app.modules.matching.scoring import compute_match_for_user_and_listing
from app.modules.matching.search import search_listings

__all__ = [
    "compute_match_for_user_and_listing",
    "search_listings",
]
