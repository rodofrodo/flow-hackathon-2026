from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator


class BoostCreateRequest(BaseModel):
    item_id: int
    sponsor_name: str = Field(min_length=1)
    multiplier: float = Field(gt=0)
    starts_at: datetime
    ends_at: datetime

    @model_validator(mode="after")
    def validate_dates(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at musi być późniejsze niż starts_at.")
        return self


class BoostResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    sponsor_name: str
    multiplier: float
    starts_at: datetime
    ends_at: datetime
