from dataclasses import dataclass
import os
from dotenv import load_dotenv

load_dotenv()

DEFAULT_DATABASE_URL = "postgresql://admin:secretpassword@localhost:5432/hackathon_db"


@dataclass(frozen=True)
class Settings:
    """Central runtime configuration loaded from environment variables."""

    database_url: str = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)
    cors_origin_regex: str = os.getenv("CORS_ORIGIN_REGEX", ".*")
    token_prefix: str = "user_token_"
    auth_cookie_name: str = "access_token"
    skill_weight_alpha: float = 0.22
    default_location_label: str = "Gliwice"
    default_location_lat: float = 50.2945
    default_location_lng: float = 18.6714
    default_reputation: float = 5.0
    max_bio_length: int = 280
    max_note_length: int = 300
    max_message_length: int = 500


settings = Settings()
