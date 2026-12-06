from sqlalchemy.orm import Session

from app.core.enums import FuelType
from app.core.errors import (
    ERR_VEHICLE_LIMIT_EXCEEDED,
    ERR_VEHICLE_MAKE_NOT_FOUND,
    ERR_VEHICLE_NOT_FOUND,
    not_found,
    unprocessable,
)
from app.core.time import utcnow
from app.modules.identity.models import User, UserVehicle
from app.modules.identity.schemas import (
    PublicUserVehicleResponse,
    UserVehicleCreateRequest,
    UserVehicleMakeSummary,
    UserVehicleResponse,
    UserVehicleUpdateRequest,
)
from app.modules.listings.models import VehicleMake

MAX_USER_VEHICLES = 5


def _validate_concrete_make(db: Session, vehicle_make_id: int) -> VehicleMake:
    make = db.query(VehicleMake).filter(VehicleMake.id == vehicle_make_id).first()
    if make is None or make.code == "UNIVERSAL":
        raise unprocessable(
            ERR_VEHICLE_MAKE_NOT_FOUND,
            "Wybierz konkretną markę pojazdu.",
            {"vehicle_make_id": "Nieprawidłowa lub nieobsługiwana marka pojazdu."},
        )
    return make


def _to_vehicle_response(vehicle: UserVehicle, make: VehicleMake) -> UserVehicleResponse:
    return UserVehicleResponse(
        id=vehicle.id,
        vehicle_make=UserVehicleMakeSummary(id=make.id, code=make.code, name=make.name),
        model_name=vehicle.model_name,
        year=vehicle.year,
        engine_spec=vehicle.engine_spec,
        fuel_type=FuelType(vehicle.fuel_type) if vehicle.fuel_type else None,
        vin=vehicle.vin,
        nickname=vehicle.nickname,
        is_primary=vehicle.is_primary,
        created_at=vehicle.created_at,
        updated_at=vehicle.updated_at,
    )


def _to_public_vehicle_response(
    vehicle: UserVehicle, make: VehicleMake
) -> PublicUserVehicleResponse:
    return PublicUserVehicleResponse(
        id=vehicle.id,
        vehicle_make=UserVehicleMakeSummary(id=make.id, code=make.code, name=make.name),
        model_name=vehicle.model_name,
        year=vehicle.year,
        engine_spec=vehicle.engine_spec,
        fuel_type=FuelType(vehicle.fuel_type) if vehicle.fuel_type else None,
        is_primary=vehicle.is_primary,
    )


def _query_user_vehicles(db: Session, user_id: int) -> list[tuple[UserVehicle, VehicleMake]]:
    return (
        db.query(UserVehicle, VehicleMake)
        .join(VehicleMake, VehicleMake.id == UserVehicle.vehicle_make_id)
        .filter(UserVehicle.user_id == user_id)
        .order_by(UserVehicle.is_primary.desc(), UserVehicle.created_at.asc(), UserVehicle.id.asc())
        .all()
    )


def list_user_vehicles(db: Session, user_id: int) -> list[UserVehicleResponse]:
    return [_to_vehicle_response(v, m) for v, m in _query_user_vehicles(db, user_id)]


def list_public_user_vehicles(db: Session, user_id: int) -> list[PublicUserVehicleResponse]:
    return [_to_public_vehicle_response(v, m) for v, m in _query_user_vehicles(db, user_id)]


def create_user_vehicle(
    db: Session,
    current_user: User,
    data: UserVehicleCreateRequest,
) -> UserVehicleResponse:
    existing_count = db.query(UserVehicle).filter(UserVehicle.user_id == current_user.id).count()
    if existing_count >= MAX_USER_VEHICLES:
        raise unprocessable(
            ERR_VEHICLE_LIMIT_EXCEEDED,
            f"Możesz dodać maksymalnie {MAX_USER_VEHICLES} pojazdów do swojego garażu.",
            {"vehicles": f"Osiągnięto limit {MAX_USER_VEHICLES} pojazdów."},
        )

    make = _validate_concrete_make(db, data.vehicle_make_id)
    make_primary = data.is_primary or existing_count == 0
    if make_primary and existing_count > 0:
        db.query(UserVehicle).filter(UserVehicle.user_id == current_user.id).update(
            {UserVehicle.is_primary: False}
        )

    now = utcnow()
    vehicle = UserVehicle(
        user_id=current_user.id,
        vehicle_make_id=make.id,
        model_name=data.model_name,
        year=data.year,
        engine_spec=data.engine_spec,
        fuel_type=data.fuel_type.value if data.fuel_type else None,
        vin=data.vin,
        nickname=data.nickname,
        is_primary=make_primary,
        created_at=now,
        updated_at=now,
    )
    db.add(vehicle)
    current_user.updated_at = now
    current_user.last_active_at = now
    db.commit()
    db.refresh(vehicle)
    return _to_vehicle_response(vehicle, make)


def update_user_vehicle(
    db: Session,
    current_user: User,
    vehicle_id: int,
    data: UserVehicleUpdateRequest,
) -> UserVehicleResponse:
    vehicle = (
        db.query(UserVehicle)
        .filter(UserVehicle.id == vehicle_id, UserVehicle.user_id == current_user.id)
        .first()
    )
    if vehicle is None:
        raise not_found(ERR_VEHICLE_NOT_FOUND, "Nie znaleziono pojazdu w garażu.")

    fields = data.model_fields_set
    if "vehicle_make_id" in fields and data.vehicle_make_id is not None:
        make = _validate_concrete_make(db, data.vehicle_make_id)
        vehicle.vehicle_make_id = make.id
    else:
        make = db.query(VehicleMake).filter(VehicleMake.id == vehicle.vehicle_make_id).one()

    if "model_name" in fields and data.model_name is not None:
        vehicle.model_name = data.model_name
    if "year" in fields and data.year is not None:
        vehicle.year = data.year
    if "engine_spec" in fields:
        vehicle.engine_spec = data.engine_spec
    if "fuel_type" in fields:
        vehicle.fuel_type = data.fuel_type.value if data.fuel_type else None
    if "vin" in fields:
        vehicle.vin = data.vin
    if "nickname" in fields:
        vehicle.nickname = data.nickname

    if "is_primary" in fields and data.is_primary is not None:
        if data.is_primary:
            db.query(UserVehicle).filter(
                UserVehicle.user_id == current_user.id,
                UserVehicle.id != vehicle.id,
            ).update({UserVehicle.is_primary: False})
            vehicle.is_primary = True
        else:
            other_oldest = (
                db.query(UserVehicle)
                .filter(UserVehicle.user_id == current_user.id, UserVehicle.id != vehicle.id)
                .order_by(UserVehicle.created_at.asc(), UserVehicle.id.asc())
                .first()
            )
            if other_oldest is None:
                vehicle.is_primary = True
            else:
                vehicle.is_primary = False
                has_other_primary = (
                    db.query(UserVehicle)
                    .filter(
                        UserVehicle.user_id == current_user.id,
                        UserVehicle.id != vehicle.id,
                        UserVehicle.is_primary.is_(True),
                    )
                    .first()
                    is not None
                )
                if not has_other_primary:
                    other_oldest.is_primary = True

    now = utcnow()
    vehicle.updated_at = now
    current_user.updated_at = now
    current_user.last_active_at = now
    db.commit()
    db.refresh(vehicle)
    return _to_vehicle_response(vehicle, make)


def delete_user_vehicle(
    db: Session,
    current_user: User,
    vehicle_id: int,
) -> dict[str, str | int]:
    vehicle = (
        db.query(UserVehicle)
        .filter(UserVehicle.id == vehicle_id, UserVehicle.user_id == current_user.id)
        .first()
    )
    if vehicle is None:
        raise not_found(ERR_VEHICLE_NOT_FOUND, "Nie znaleziono pojazdu w garażu.")

    was_primary = vehicle.is_primary
    db.delete(vehicle)
    db.flush()

    if was_primary:
        replacement = (
            db.query(UserVehicle)
            .filter(UserVehicle.user_id == current_user.id)
            .order_by(UserVehicle.created_at.asc(), UserVehicle.id.asc())
            .first()
        )
        if replacement is not None:
            replacement.is_primary = True

    now = utcnow()
    current_user.updated_at = now
    current_user.last_active_at = now
    db.commit()
    return {"status": "deleted", "id": vehicle_id}
