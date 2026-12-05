from sqlalchemy.orm import Session

from core.exceptions import bad_request
from db import models
from schemas.boosts import BoostCreateRequest


def create_boost(db: Session, data: BoostCreateRequest) -> models.SponsoredBoost:
    item = db.query(models.CatalogItem).filter(models.CatalogItem.id == data.item_id).first()
    if not item:
        raise bad_request("Podany item_id nie istnieje w catalog_items.")

    boost = models.SponsoredBoost(
        item_id=data.item_id,
        sponsor_name=data.sponsor_name.strip(),
        multiplier=data.multiplier,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
    )
    db.add(boost)
    db.commit()
    db.refresh(boost)
    return boost
