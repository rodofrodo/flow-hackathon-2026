from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-secret-key-change-before-production-32chars"


class Settings(BaseSettings):
    """Centralna konfiguracja aplikacji wczytywana ze zmiennych środowiskowych / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = "postgresql://autocore:autocore_dev_password@127.0.0.1:5432/autocore_db"
    jwt_secret_key: str = Field(
        default=DEV_JWT_SECRET,
        min_length=32,
    )
    jwt_algorithm: str = "HS256"
    jwt_access_ttl_min: int = Field(default=15, ge=1, le=1440)
    jwt_refresh_ttl_days: int = Field(default=14, ge=1, le=90)

    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    refresh_cookie_name: str = "refresh_token"

    default_city: str = "Gliwice"
    default_lat: float = 50.2945
    default_lng: float = 18.6714

    media_storage_dir: str = "./storage/media"
    media_max_bytes: int = Field(default=8 * 1024 * 1024, ge=1024)
    media_max_per_listing: int = Field(default=5, ge=1, le=20)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            origins = [item.strip() for item in value.split(",") if item.strip()]
        elif isinstance(value, list):
            origins = [str(item).strip() for item in value if str(item).strip()]
        else:
            raise ValueError("CORS_ORIGINS musi być listą adresów lub ciągiem po przecinku.")

        if "*" in origins:
            raise ValueError("Wildcard '*' jest niedozwolony przy allow_credentials=True.")
        return origins

    @model_validator(mode="after")
    def validate_production_security(self):
        if self.app_env == "production":
            if self.jwt_secret_key == DEV_JWT_SECRET:
                raise ValueError(
                    "W trybie produkcyjnym musisz ustawić bezpieczny JWT_SECRET_KEY."
                )
            if not self.cookie_secure:
                raise ValueError(
                    "W trybie produkcyjnym wymagane jest ustawienie COOKIE_SECURE=true."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
