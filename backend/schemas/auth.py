from pydantic import BaseModel, Field, model_validator

from core.config import settings
from schemas.common import LocationPayload


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=6)
    name: str | None = None
    full_name: str | None = None
    username: str | None = None
    community: str | None = None
    location: LocationPayload | None = None
    is_producer: bool = False
    skill_ids: list[int] = Field(default_factory=list)


class LoginRequest(BaseModel):
    email: str | None = None
    username: str | None = None
    password: str

    @model_validator(mode="after")
    def validate_identifier(self):
        if not (self.email and self.email.strip()) and not (
            self.username and self.username.strip()
        ):
            raise ValueError("Podaj e-mail lub nazwę użytkownika.")
        return self


class UserUpdateRequest(BaseModel):
    name: str | None = None
    username: str | None = None
    bio: str | None = None
    avatar_url: str | None = None
    location: LocationPayload | None = None


class UserResponse(BaseModel):
    id: int
    email: str
    name: str | None
    username: str | None = None
    bio: str = ""
    avatar_url: str = ""
    community: str
    is_producer: bool
    location: LocationPayload
    reputation_score: float = settings.default_reputation
    xp: int = 0
    points: int = 0
    level: int = 1
    level_xp_start: int = 0
    next_level_xp: int = 100
    xp_in_level: int = 0
    xp_needed_for_next: int = 100
    level_progress_percent: int = 0


class AuthResponse(UserResponse):
    access_token: str
    token_type: str = "bearer"
    user_id: int
