from pydantic import BaseModel, Field


class CatalogItemResponse(BaseModel):
    id: int
    name: str
    kind: str
    type: str
    defaultUnit: str
    base_market_points: int


class UserSkillResponse(BaseModel):
    catalog_item_id: int
    name: str
    kind: str
    type: str
    defaultUnit: str
    base_market_points: int
    proficiency_level: int
    is_active: bool


class UserSkillInput(BaseModel):
    catalog_item_id: int
    proficiency_level: int = Field(default=3, ge=1, le=5)
    is_active: bool = True


class UpdateSkillsRequest(BaseModel):
    skills: list[UserSkillInput] | None = None
    item_ids: list[int] | None = None
