from datetime import datetime

from pydantic import BaseModel


class MediaAssetResponse(BaseModel):
    id: str
    owner_id: int
    listing_id: int | None = None
    mime_type: str
    size_bytes: int
    width: int
    height: int
    sort_order: int
    url: str
    created_at: datetime
