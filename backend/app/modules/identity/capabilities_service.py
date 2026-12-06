from sqlalchemy.orm import Session

from app.core.enums import BusinessSegment, CapabilityCategory, PartCategory
from app.core.errors import (
    ERR_CAPABILITY_NOT_FOUND,
    ERR_VEHICLE_MAKE_NOT_FOUND,
    unprocessable,
)
from app.core.time import utcnow
from app.modules.identity.models import (
    Capability,
    User,
    UserBrandSpecialization,
    UserBusinessSegment,
    UserCapability,
    UserPartSpecialization,
)
from app.modules.identity.schemas import (
    BrandSpecializationResponse,
    CapabilityResponse,
    UserCapabilitiesResponse,
    UserCapabilitiesUpdateRequest,
    UserCapabilityItemResponse,
)
from app.modules.listings.models import VehicleMake


def ensure_active_capabilities_exist(
    db: Session,
    capability_ids: list[int],
    field_name: str = "capabilities",
) -> dict[int, Capability]:
    """Validate that every capability ID exists and is active, returning a lookup map."""
    if not capability_ids:
        return {}
    existing_caps = {
        c.id: c
        for c in db.query(Capability)
        .filter(Capability.id.in_(capability_ids), Capability.is_active.is_(True))
        .all()
    }
    missing_caps = [cid for cid in capability_ids if cid not in existing_caps]
    if missing_caps:
        raise unprocessable(
            ERR_CAPABILITY_NOT_FOUND,
            f"Nie znaleziono specjalizacji o ID: {missing_caps}.",
            {field_name: "Podano nieistniejącą lub nieaktywną specjalizację."},
        )
    return existing_caps


def list_capabilities(
    db: Session, category: CapabilityCategory | None = None
) -> list[CapabilityResponse]:
    query = db.query(Capability).filter(Capability.is_active.is_(True))
    if category is not None:
        query = query.filter(Capability.category == category.value)
    rows = query.order_by(Capability.category.asc(), Capability.code.asc()).all()
    return [
        CapabilityResponse(
            id=row.id,
            code=row.code,
            category=CapabilityCategory(row.category),
            is_active=row.is_active,
        )
        for row in rows
    ]


def get_user_capabilities_and_brands(db: Session, user_id: int) -> UserCapabilitiesResponse:
    cap_rows = (
        db.query(UserCapability, Capability)
        .join(Capability, Capability.id == UserCapability.capability_id)
        .filter(UserCapability.user_id == user_id)
        .order_by(Capability.category.asc(), Capability.code.asc())
        .all()
    )
    capabilities = [
        UserCapabilityItemResponse(
            capability_id=cap.id,
            code=cap.code,
            category=CapabilityCategory(cap.category),
            proficiency_level=uc.proficiency_level,
            is_active=uc.is_active,
        )
        for uc, cap in cap_rows
    ]

    brand_rows = (
        db.query(UserBrandSpecialization, VehicleMake)
        .join(VehicleMake, VehicleMake.id == UserBrandSpecialization.vehicle_make_id)
        .filter(UserBrandSpecialization.user_id == user_id)
        .order_by(VehicleMake.sort_order.asc(), VehicleMake.name.asc())
        .all()
    )
    brands = [
        BrandSpecializationResponse(
            vehicle_make_id=make.id,
            code=make.code,
            name=make.name,
        )
        for _ubs, make in brand_rows
    ]

    seg_rows = (
        db.query(UserBusinessSegment)
        .filter(UserBusinessSegment.user_id == user_id)
        .order_by(UserBusinessSegment.segment.asc())
        .all()
    )
    business_segments = [BusinessSegment(row.segment) for row in seg_rows]

    part_rows = (
        db.query(UserPartSpecialization)
        .filter(UserPartSpecialization.user_id == user_id)
        .order_by(UserPartSpecialization.part_category.asc())
        .all()
    )
    part_specializations = [PartCategory(row.part_category) for row in part_rows]

    return UserCapabilitiesResponse(
        business_segments=business_segments,
        part_specializations=part_specializations,
        capabilities=capabilities,
        brand_specializations=brands,
    )


def replace_user_capabilities_and_brands(
    db: Session,
    current_user: User,
    data: UserCapabilitiesUpdateRequest,
) -> UserCapabilitiesResponse:
    requested_cap_ids = [item.capability_id for item in data.capabilities]
    ensure_active_capabilities_exist(db, requested_cap_ids, field_name="capabilities")

    unique_make_ids = list(dict.fromkeys(data.vehicle_make_ids))
    if unique_make_ids:
        existing_make_ids = {
            m.id for m in db.query(VehicleMake).filter(VehicleMake.id.in_(unique_make_ids)).all()
        }
        missing_makes = [mid for mid in unique_make_ids if mid not in existing_make_ids]
        if missing_makes:
            raise unprocessable(
                ERR_VEHICLE_MAKE_NOT_FOUND,
                f"Nie znaleziono marek pojazdów o ID: {missing_makes}.",
                {"vehicle_make_ids": "Podano nieistniejącą markę pojazdu."},
            )

    db.query(UserBusinessSegment).filter(UserBusinessSegment.user_id == current_user.id).delete()
    for seg in dict.fromkeys(data.business_segments):
        db.add(UserBusinessSegment(user_id=current_user.id, segment=seg.value))

    db.query(UserPartSpecialization).filter(
        UserPartSpecialization.user_id == current_user.id
    ).delete()
    for cat in dict.fromkeys(data.part_specializations):
        db.add(UserPartSpecialization(user_id=current_user.id, part_category=cat.value))

    db.query(UserCapability).filter(UserCapability.user_id == current_user.id).delete()
    seen_caps: set[int] = set()
    for item in data.capabilities:
        if item.capability_id in seen_caps:
            continue
        seen_caps.add(item.capability_id)
        db.add(
            UserCapability(
                user_id=current_user.id,
                capability_id=item.capability_id,
                proficiency_level=item.proficiency_level,
                is_active=item.is_active,
            )
        )

    db.query(UserBrandSpecialization).filter(
        UserBrandSpecialization.user_id == current_user.id
    ).delete()
    for make_id in unique_make_ids:
        db.add(
            UserBrandSpecialization(
                user_id=current_user.id,
                vehicle_make_id=make_id,
            )
        )

    now = utcnow()
    current_user.updated_at = now
    current_user.last_active_at = now
    db.commit()
    return get_user_capabilities_and_brands(db, current_user.id)
