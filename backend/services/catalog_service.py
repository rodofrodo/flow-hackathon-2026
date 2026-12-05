from collections import defaultdict
from sqlalchemy.orm import Session

from core.exceptions import bad_request
from db import models
from schemas.catalog import CatalogItemResponse, UpdateSkillsRequest, UserSkillResponse


def catalog_to_response(item: models.CatalogItem) -> CatalogItemResponse:
    return CatalogItemResponse(
        id=item.id,
        name=item.name,
        kind=item.kind,
        type=item.type,
        defaultUnit=item.default_unit,
        base_market_points=item.base_market_points,
    )


def list_catalog_items(
    db: Session,
    item_type: str | None = None,
    query_text: str | None = None,
) -> list[CatalogItemResponse]:
    query = db.query(models.CatalogItem)
    if item_type:
        query = query.filter(models.CatalogItem.type == item_type.strip().upper())
    if query_text and query_text.strip():
        query = query.filter(models.CatalogItem.name.ilike(f"%{query_text.strip()}%"))
    items = query.order_by(models.CatalogItem.id.asc()).all()
    return [catalog_to_response(item) for item in items]


def validate_catalog_items_map(
    db: Session,
    item_ids: set[int],
) -> dict[int, models.CatalogItem]:
    if not item_ids:
        return {}
    found_items = (
        db.query(models.CatalogItem)
        .filter(models.CatalogItem.id.in_(item_ids))
        .all()
    )
    by_id = {row.id: row for row in found_items}
    missing = item_ids - set(by_id.keys())
    if missing:
        raise bad_request(f"Nieznane item_id w catalog_items: {sorted(missing)}")
    return by_id


def _skill_row_to_response(
    skill: models.UserSkill,
    cat: models.CatalogItem,
) -> UserSkillResponse:
    return UserSkillResponse(
        catalog_item_id=cat.id,
        name=cat.name,
        kind=cat.kind,
        type=cat.type,
        defaultUnit=cat.default_unit,
        base_market_points=cat.base_market_points,
        proficiency_level=skill.proficiency_level,
        is_active=skill.is_active,
    )


def get_user_skills_map(
    db: Session,
    user_ids: set[int],
) -> dict[int, list[UserSkillResponse]]:
    if not user_ids:
        return {}
    rows = (
        db.query(models.UserSkill, models.CatalogItem)
        .join(models.CatalogItem, models.UserSkill.item_id == models.CatalogItem.id)
        .filter(models.UserSkill.user_id.in_(user_ids))
        .all()
    )
    grouped: dict[int, list[UserSkillResponse]] = defaultdict(list)
    for skill, cat in rows:
        grouped[skill.user_id].append(_skill_row_to_response(skill, cat))
    return dict(grouped)


def get_user_skills_list(db: Session, user_id: int) -> list[UserSkillResponse]:
    return get_user_skills_map(db, {user_id}).get(user_id, [])


def update_user_skills(
    db: Session,
    user_id: int,
    data: UpdateSkillsRequest,
) -> list[UserSkillResponse]:
    normalized: dict[int, tuple[int, bool]] = {}
    if data.skills is not None:
        for entry in data.skills:
            normalized[entry.catalog_item_id] = (entry.proficiency_level, entry.is_active)
    elif data.item_ids is not None:
        for item_id in data.item_ids:
            normalized[item_id] = (3, True)

    validate_catalog_items_map(db, set(normalized.keys()))

    db.query(models.UserSkill).filter(models.UserSkill.user_id == user_id).delete()

    for item_id, (level, active) in normalized.items():
        db.add(
            models.UserSkill(
                user_id=user_id,
                item_id=item_id,
                proficiency_level=level,
                is_active=active,
            )
        )

    db.commit()
    return get_user_skills_list(db, user_id)
