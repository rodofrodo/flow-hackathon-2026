"""Idempotent seed for Polish automotive reference catalogs and realistic B2B/C2C demo data."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.enums import (
    AccountType,
    BusinessSegment,
    CapabilityCategory,
    CashPayer,
    FuelType,
    FulfillmentMode,
    ListingStatus,
    ListingType,
    MessageType,
    OemRefType,
    PartCategory,
    PartCondition,
    ProposalStatus,
    SettlementMode,
    TrustEventType,
    UrgencyMode,
    UserRole,
    VerificationStatus,
    WantType,
)
from app.core.geo import normalize_oem
from app.core.security import hash_password
from app.modules.identity.models import (
    Capability,
    User,
    UserBrandSpecialization,
    UserBusinessSegment,
    UserCapability,
    UserPartSpecialization,
    UserVehicle,
)
from app.modules.listings.models import Listing, ListingOemRef, ListingWant, VehicleMake
from app.modules.reputation.models import Review
from app.modules.reputation.service import recompute_user_trust
from app.modules.transactions.models import Proposal, ProposalMessage

REFERENCE_MAKES = [
    ("VW", "Volkswagen", 10),
    ("AUDI", "Audi", 20),
    ("BMW", "BMW", 30),
    ("MERCEDES", "Mercedes-Benz", 40),
    ("SKODA", "Škoda", 50),
    ("OPEL", "Opel", 60),
    ("FORD", "Ford", 70),
    ("TOYOTA", "Toyota", 80),
    ("RENAULT", "Renault", 90),
    ("PEUGEOT", "Peugeot", 100),
    ("CITROEN", "Citroën", 110),
    ("VOLVO", "Volvo", 120),
    ("HYUNDAI", "Hyundai", 130),
    ("KIA", "Kia", 140),
    ("FIAT", "Fiat", 150),
    ("SEAT", "SEAT", 160),
    ("MAZDA", "Mazda", 170),
    ("HONDA", "Honda", 180),
    ("NISSAN", "Nissan", 190),
    ("UNIVERSAL", "Uniwersalne / Wiele marek", 999),
]

REFERENCE_CAPABILITIES = [
    ("REGEN_TURBO", CapabilityCategory.REGENERATION.value),
    ("REGEN_INJECTOR", CapabilityCategory.REGENERATION.value),
    ("REGEN_ALTERNATOR", CapabilityCategory.REGENERATION.value),
    ("REGEN_STEERING_RACK", CapabilityCategory.REGENERATION.value),
    ("DPF_CLEANING", CapabilityCategory.REGENERATION.value),
    ("ECU_CODING", CapabilityCategory.ELECTRONICS.value),
    ("COMPUTER_DIAGNOSTICS", CapabilityCategory.DIAGNOSTICS.value),
    ("VAG_DIAGNOSTICS", CapabilityCategory.DIAGNOSTICS.value),
    ("BMW_DIAGNOSTICS", CapabilityCategory.DIAGNOSTICS.value),
    ("GEARBOX_REPAIR", CapabilityCategory.MECHANICS.value),
    ("AC_SERVICE", CapabilityCategory.MECHANICS.value),
    ("OIL_SERVICE", CapabilityCategory.MECHANICS.value),
    ("WHEEL_ALIGNMENT", CapabilityCategory.MECHANICS.value),
    ("TOW_TRUCK", CapabilityCategory.LOGISTICS.value),
    ("ALUMINIUM_WELDING", CapabilityCategory.MACHINING.value),
]


def seed_reference_catalogs(db: Session) -> dict[str, dict[str, int]]:
    """Ensure vehicle_makes and capabilities exist idempotently (useful for SQLite tests & dev)."""
    existing_makes = {m.code: m for m in db.query(VehicleMake).all()}
    for code, name, sort_order in REFERENCE_MAKES:
        if code not in existing_makes:
            make = VehicleMake(code=code, name=name, sort_order=sort_order)
            db.add(make)
            db.flush()
            existing_makes[code] = make

    existing_caps = {c.code: c for c in db.query(Capability).all()}
    for code, category in REFERENCE_CAPABILITIES:
        if code not in existing_caps:
            cap = Capability(code=code, category=category, is_active=True)
            db.add(cap)
            db.flush()
            existing_caps[code] = cap

    db.commit()
    return {
        "makes": {k: v.id for k, v in existing_makes.items()},
        "capabilities": {k: v.id for k, v in existing_caps.items()},
    }


def _ensure_demo_stage4_profiles(
    db: Session, makes: dict[str, int], caps: dict[str, int]
) -> None:
    """Idempotently populate segments, part specializations, and demo garage on existing DBs."""
    turbo_silesia = db.query(User).filter(User.email == "biuro@turbosilesia.pl").first()
    vag_warsztat = db.query(User).filter(User.email == "serwis@vag-zabrze.pl").first()
    kierowca = db.query(User).filter(User.email == "piotr.zielinski@example.pl").first()
    now = datetime.now(UTC)

    if turbo_silesia is not None:
        existing_segs = {
            r.segment
            for r in db.query(UserBusinessSegment)
            .filter(UserBusinessSegment.user_id == turbo_silesia.id)
            .all()
        }
        if BusinessSegment.REMANUFACTURING.value not in existing_segs:
            db.add(
                UserBusinessSegment(
                    user_id=turbo_silesia.id,
                    segment=BusinessSegment.REMANUFACTURING.value,
                )
            )

        existing_parts = {
            r.part_category
            for r in db.query(UserPartSpecialization)
            .filter(UserPartSpecialization.user_id == turbo_silesia.id)
            .all()
        }
        for cat in (
            PartCategory.TURBOCHARGER.value,
            PartCategory.INJECTOR.value,
            PartCategory.DPF_FAP.value,
        ):
            if cat not in existing_parts:
                db.add(UserPartSpecialization(user_id=turbo_silesia.id, part_category=cat))

    if vag_warsztat is not None:
        existing_segs = {
            r.segment
            for r in db.query(UserBusinessSegment)
            .filter(UserBusinessSegment.user_id == vag_warsztat.id)
            .all()
        }
        for seg in (
            BusinessSegment.MECHANICAL_SERVICE.value,
            BusinessSegment.ELECTRONICS_DIAGNOSTICS.value,
        ):
            if seg not in existing_segs:
                db.add(UserBusinessSegment(user_id=vag_warsztat.id, segment=seg))

        existing_parts = {
            r.part_category
            for r in db.query(UserPartSpecialization)
            .filter(UserPartSpecialization.user_id == vag_warsztat.id)
            .all()
        }
        for cat in (
            PartCategory.TURBOCHARGER.value,
            PartCategory.ALTERNATOR.value,
            PartCategory.ECU_ELECTRONICS.value,
            PartCategory.ENGINE_COMPONENT.value,
        ):
            if cat not in existing_parts:
                db.add(UserPartSpecialization(user_id=vag_warsztat.id, part_category=cat))

        seat_id = makes.get("SEAT")
        if seat_id is not None:
            has_seat = (
                db.query(UserBrandSpecialization)
                .filter(
                    UserBrandSpecialization.user_id == vag_warsztat.id,
                    UserBrandSpecialization.vehicle_make_id == seat_id,
                )
                .first()
                is not None
            )
            if not has_seat:
                db.add(UserBrandSpecialization(user_id=vag_warsztat.id, vehicle_make_id=seat_id))

        comp_diag_id = caps.get("COMPUTER_DIAGNOSTICS")
        if comp_diag_id is not None:
            has_comp_diag = (
                db.query(UserCapability)
                .filter(
                    UserCapability.user_id == vag_warsztat.id,
                    UserCapability.capability_id == comp_diag_id,
                )
                .first()
                is not None
            )
            if not has_comp_diag:
                db.add(
                    UserCapability(
                        user_id=vag_warsztat.id,
                        capability_id=comp_diag_id,
                        proficiency_level=5,
                    )
                )

    if kierowca is not None:
        has_vehicles = (
            db.query(UserVehicle).filter(UserVehicle.user_id == kierowca.id).first() is not None
        )
        bmw_id = makes.get("BMW")
        if not has_vehicles and bmw_id is not None:
            db.add(
                UserVehicle(
                    user_id=kierowca.id,
                    vehicle_make_id=bmw_id,
                    model_name="Seria 3 E90",
                    year=2009,
                    engine_spec="2.0d N47D20",
                    fuel_type=FuelType.DIESEL.value,
                    nickname="Moje E90",
                    is_primary=True,
                    created_at=now - timedelta(days=14),
                    updated_at=now - timedelta(days=14),
                )
            )

    db.commit()


def seed_demo_data(db: Session, demo_password: str = "AutoCoreDemo123!") -> None:
    """Populate realistic Polish automotive B2B workshops, private users, and listings."""
    refs = seed_reference_catalogs(db)
    makes = refs["makes"]
    caps = refs["capabilities"]

    if db.query(User).filter(User.email == "biuro@turbosilesia.pl").first():
        _ensure_demo_stage4_profiles(db, makes, caps)
        return

    now = datetime.now(UTC)
    pw_hash = hash_password(demo_password)

    admin = User(
        email="admin@autocore.pl",
        password_hash=pw_hash,
        role=UserRole.ADMIN.value,
        account_type=AccountType.BUSINESS.value,
        display_name="Administrator AutoCore",
        company_name="AutoCore Polska Sp. z o.o.",
        nip="5250001003",
        city="Katowice",
        postal_code="40-001",
        location_lat=50.2649,
        location_lng=19.0238,
        verification_status=VerificationStatus.BUSINESS_VERIFIED.value,
        verified_at=now,
        created_at=now,
        updated_at=now,
        last_active_at=now,
    )

    turbo_silesia = User(
        email="biuro@turbosilesia.pl",
        password_hash=pw_hash,
        role=UserRole.USER.value,
        account_type=AccountType.BUSINESS.value,
        display_name="Marek Kowalczyk",
        company_name="TurboSilesia Regeneracja Sp. z o.o.",
        nip="6310200311",
        phone="+48 601 220 330",
        bio="Zakład regeneracji turbosprężarek, wtryskiwaczy CR i filtrów DPF/FAP w Gliwicach.",
        city="Gliwice",
        postal_code="44-100",
        location_lat=50.2945,
        location_lng=18.6714,
        service_radius_km=80,
        supports_shipping=True,
        verification_status=VerificationStatus.BUSINESS_VERIFIED.value,
        verified_at=now - timedelta(days=30),
        created_at=now - timedelta(days=45),
        updated_at=now,
        last_active_at=now,
    )

    vag_warsztat = User(
        email="serwis@vag-zabrze.pl",
        password_hash=pw_hash,
        role=UserRole.USER.value,
        account_type=AccountType.BUSINESS.value,
        display_name="Tomasz Nowak",
        company_name="VAG-Expert Serwis Mechaniczny",
        nip="6480001237",
        phone="+48 602 440 550",
        bio=(
            "Niezależny serwis VW/Audi/Skoda/Seat. Częste części z demontażu "
            "i nadwyżki magazynowe."
        ),
        city="Zabrze",
        postal_code="41-800",
        location_lat=50.3249,
        location_lng=18.7857,
        service_radius_km=60,
        supports_shipping=True,
        verification_status=VerificationStatus.BUSINESS_VERIFIED.value,
        verified_at=now - timedelta(days=20),
        created_at=now - timedelta(days=35),
        updated_at=now,
        last_active_at=now,
    )

    kierowca = User(
        email="piotr.zielinski@example.pl",
        password_hash=pw_hash,
        role=UserRole.USER.value,
        account_type=AccountType.PRIVATE.value,
        display_name="Piotr Zieliński",
        bio="Kierowca BMW E90 — mam sprawny alternator i zdemontowaną turbinę po wymianie.",
        city="Rybnik",
        postal_code="44-200",
        location_lat=50.0971,
        location_lng=18.5463,
        service_radius_km=40,
        supports_shipping=False,
        verification_status=VerificationStatus.CONTACT_VERIFIED.value,
        verified_at=now - timedelta(days=10),
        created_at=now - timedelta(days=15),
        updated_at=now,
        last_active_at=now,
    )

    db.add_all([admin, turbo_silesia, vag_warsztat, kierowca])
    db.flush()

    # Capabilities & brand specializations
    db.add_all(
        [
            UserCapability(
                user_id=turbo_silesia.id, capability_id=caps["REGEN_TURBO"], proficiency_level=5
            ),
            UserCapability(
                user_id=turbo_silesia.id, capability_id=caps["REGEN_INJECTOR"], proficiency_level=4
            ),
            UserCapability(
                user_id=turbo_silesia.id, capability_id=caps["DPF_CLEANING"], proficiency_level=5
            ),
            UserCapability(
                user_id=vag_warsztat.id, capability_id=caps["ECU_CODING"], proficiency_level=4
            ),
            UserCapability(
                user_id=vag_warsztat.id, capability_id=caps["OIL_SERVICE"], proficiency_level=5
            ),
            UserBrandSpecialization(user_id=turbo_silesia.id, vehicle_make_id=makes["VW"]),
            UserBrandSpecialization(user_id=turbo_silesia.id, vehicle_make_id=makes["AUDI"]),
            UserBrandSpecialization(user_id=turbo_silesia.id, vehicle_make_id=makes["BMW"]),
            UserBrandSpecialization(user_id=vag_warsztat.id, vehicle_make_id=makes["VW"]),
            UserBrandSpecialization(user_id=vag_warsztat.id, vehicle_make_id=makes["AUDI"]),
            UserBrandSpecialization(user_id=vag_warsztat.id, vehicle_make_id=makes["SKODA"]),
        ]
    )
    db.flush()
    _ensure_demo_stage4_profiles(db, makes, caps)

    # Listings
    l1 = Listing(
        author_id=turbo_silesia.id,
        listing_type=ListingType.PART_WORKING.value,
        part_category=PartCategory.TURBOCHARGER.value,
        condition=PartCondition.REMANUFACTURED.value,
        title="Turbosprężarka po regeneracji 2.0 TDI CFFB/CFGB z protokołem wyważenia",
        description=(
            "Po pełnej regeneracji na nowym zestawie naprawczym Melett, ustawiona geometria VNT."
        ),
        status=ListingStatus.ACTIVE.value,
        settlement_mode=SettlementMode.BARTER_WITH_CASH.value,
        estimated_value_grosze=135000,
        max_cash_adjustment_grosze=95000,
        oem_number="03L 253 010 G",
        oem_normalized=normalize_oem("03L 253 010 G"),
        vehicle_make_id=makes["VW"],
        model_name="Passat B7 / Golf VI",
        engine_spec="2.0 TDI CFFB",
        year_from=2010,
        year_to=2015,
        condition_checklist={
            "tested_on_bench": True,
            "warranty_days": 365,
            "original_packaging": False,
            "minor_cosmetic_wear": False,
        },
        urgency_mode=UrgencyMode.FLEXIBLE.value,
        fulfillment_mode=FulfillmentMode.BOTH.value,
        city=turbo_silesia.city,
        location_lat=turbo_silesia.location_lat,
        location_lng=turbo_silesia.location_lng,
        created_at=now - timedelta(hours=6),
        updated_at=now - timedelta(hours=6),
    )

    l2 = Listing(
        author_id=vag_warsztat.id,
        listing_type=ListingType.PART_CORE.value,
        part_category=PartCategory.TURBOCHARGER.value,
        condition=PartCondition.CORE_COMPLETE.value,
        title="Turbosprężarka 2.0 TDI 03L253010G do regeneracji — korpus cały, luz osiowy",
        description=(
            "Zdemontowana z jeżdżącego Passata B7 przy przebiegu 240 tys. km. "
            "Pilnie potrzebna regenerowana!"
        ),
        status=ListingStatus.ACTIVE.value,
        settlement_mode=SettlementMode.BARTER_WITH_CASH.value,
        estimated_value_grosze=40000,
        max_cash_adjustment_grosze=100000,
        oem_number="03L253010G",
        oem_normalized=normalize_oem("03L253010G"),
        vehicle_make_id=makes["VW"],
        model_name="Passat B7",
        engine_spec="2.0 TDI CFFB",
        year_from=2010,
        year_to=2014,
        condition_checklist={
            "housing_intact": True,
            "is_complete": True,
            "shaft_or_rotor_free": True,
            "removed_from_running_vehicle": True,
            "oil_or_water_contamination": False,
        },
        urgency_mode=UrgencyMode.URGENT.value,
        available_from=now - timedelta(hours=2),
        available_until=now + timedelta(days=3),
        fulfillment_mode=FulfillmentMode.BOTH.value,
        city=vag_warsztat.city,
        location_lat=vag_warsztat.location_lat,
        location_lng=vag_warsztat.location_lng,
        created_at=now - timedelta(hours=3),
        updated_at=now - timedelta(hours=3),
    )

    l3 = Listing(
        author_id=vag_warsztat.id,
        listing_type=ListingType.PART_WORKING.value,
        part_category=PartCategory.ALTERNATOR.value,
        condition=PartCondition.NEW_DEAD_STOCK.value,
        title="Nowy alternator Valeo 140A (dead stock) — błędne zamówienie warsztatu",
        description="Fabrycznie nowy w pudełku, zamienimy na usługę czyszczenia DPF lub sterownik.",
        status=ListingStatus.ACTIVE.value,
        settlement_mode=SettlementMode.BARTER_ONLY.value,
        estimated_value_grosze=65000,
        max_cash_adjustment_grosze=None,
        oem_number="06F 903 023 F",
        oem_normalized=normalize_oem("06F 903 023 F"),
        vehicle_make_id=makes["AUDI"],
        model_name="A4 B7 / A3 8P",
        engine_spec="2.0 TFSI",
        year_from=2005,
        year_to=2012,
        condition_checklist={
            "tested_on_bench": True,
            "warranty_days": 180,
            "original_packaging": True,
            "minor_cosmetic_wear": False,
        },
        urgency_mode=UrgencyMode.FLEXIBLE.value,
        fulfillment_mode=FulfillmentMode.SHIPPING.value,
        city=vag_warsztat.city,
        location_lat=vag_warsztat.location_lat,
        location_lng=vag_warsztat.location_lng,
        created_at=now - timedelta(days=1),
        updated_at=now - timedelta(days=1),
    )

    l4 = Listing(
        author_id=kierowca.id,
        listing_type=ListingType.PART_CORE.value,
        part_category=PartCategory.INJECTOR.value,
        condition=PartCondition.CORE_COMPLETE.value,
        title="Komplet 4 wtryskiwaczy Bosch Piezo BMW N47 po wymianie (do regeneracji)",
        description="Oddam w rozliczeniu za serwis olejowy lub diagnostykę z dopłatą.",
        status=ListingStatus.ACTIVE.value,
        settlement_mode=SettlementMode.BARTER_WITH_CASH.value,
        estimated_value_grosze=50000,
        max_cash_adjustment_grosze=60000,
        oem_number="0445116024",
        oem_normalized=normalize_oem("0445116024"),
        vehicle_make_id=makes["BMW"],
        model_name="Seria 3 E90",
        engine_spec="N47D20",
        year_from=2008,
        year_to=2011,
        condition_checklist={
            "housing_intact": True,
            "is_complete": True,
            "shaft_or_rotor_free": None,
            "removed_from_running_vehicle": True,
            "oil_or_water_contamination": False,
        },
        urgency_mode=UrgencyMode.FLEXIBLE.value,
        fulfillment_mode=FulfillmentMode.LOCAL_PICKUP.value,
        city=kierowca.city,
        location_lat=kierowca.location_lat,
        location_lng=kierowca.location_lng,
        created_at=now - timedelta(hours=12),
        updated_at=now - timedelta(hours=12),
    )

    db.add_all([l1, l2, l3, l4])
    db.flush()

    db.add_all(
        [
            ListingOemRef(
                listing_id=l1.id,
                oem_number="03L 253 016 F",
                oem_normalized=normalize_oem("03L 253 016 F") or "",
                ref_type=OemRefType.OEM_ALT.value,
            ),
            ListingOemRef(
                listing_id=l1.id,
                oem_number="785448-5005S",
                oem_normalized=normalize_oem("785448-5005S") or "",
                ref_type=OemRefType.SUPPLIER.value,
            ),
            ListingOemRef(
                listing_id=l2.id,
                oem_number="03L 253 016 F",
                oem_normalized=normalize_oem("03L 253 016 F") or "",
                ref_type=OemRefType.OEM_ALT.value,
            ),
            ListingWant(
                listing_id=l1.id,
                want_type=WantType.OEM.value,
                oem_normalized=normalize_oem("03L253010G"),
                desired_condition=PartCondition.CORE_COMPLETE.value,
                notes="Przyjmiemy kompletną turbinę 2.0 TDI do regeneracji w rozliczeniu",
                priority_weight=Decimal("1.50"),
            ),
            ListingWant(
                listing_id=l2.id,
                want_type=WantType.OEM.value,
                oem_normalized=normalize_oem("03L253010G"),
                desired_condition=PartCondition.REMANUFACTURED.value,
                notes="Szukamy zregenerowanej turbiny na wymianę z dopłatą",
                priority_weight=Decimal("1.50"),
            ),
            ListingWant(
                listing_id=l3.id,
                want_type=WantType.CAPABILITY.value,
                capability_id=caps["DPF_CLEANING"],
                notes="Chętnie wymienimy na hydrodynamiczne czyszczenie DPF",
                priority_weight=Decimal("1.20"),
            ),
            ListingWant(
                listing_id=l4.id,
                want_type=WantType.CAPABILITY.value,
                capability_id=caps["OIL_SERVICE"],
                notes="Wymiana za przegląd olejowo-filtrowy",
                priority_weight=Decimal("1.00"),
            ),
        ]
    )

    # Sample completed historical proposal & review so trust scores are realistic in demo
    completed_prop = Proposal(
        listing_id=l1.id,
        proposer_id=vag_warsztat.id,
        offered_listing_id=l2.id,
        offered_summary="Turbina 03L253010G do regeneracji + dopłata 950 zł",
        settlement_mode=SettlementMode.BARTER_WITH_CASH.value,
        cash_adjustment_grosze=95000,
        cash_payer=CashPayer.PROPOSER.value,
        computed_match_score=94,
        score_breakdown_snapshot={"oem_and_wants_score": 45, "symmetry_score": 20},
        status=ProposalStatus.COMPLETED.value,
        accepted_at=now - timedelta(days=5),
        proposer_confirmed_at=now - timedelta(days=3),
        author_confirmed_at=now - timedelta(days=3),
        completed_at=now - timedelta(days=3),
        created_at=now - timedelta(days=6),
        updated_at=now - timedelta(days=3),
    )
    db.add(completed_prop)
    db.flush()

    db.add(
        ProposalMessage(
            proposal_id=completed_prop.id,
            sender_id=vag_warsztat.id,
            message_type=MessageType.TERMS_SUMMARY.value,
            body=(
                "Wymiana turbiny 03L253010G do regeneracji na regenerowaną turbinę "
                "+ dopłata 950,00 zł."
            ),
            metadata_json={},
            created_at=now - timedelta(days=6),
        )
    )
    db.add(
        Review(
            proposal_id=completed_prop.id,
            reviewer_id=vag_warsztat.id,
            reviewee_id=turbo_silesia.id,
            rating=5,
            condition_as_described=True,
            timeliness_ok=True,
            comment="Ekspresowa wysyłka i wzorowy protokół wyważenia turbiny.",
            created_at=now - timedelta(days=2),
        )
    )
    db.flush()

    for uid in (turbo_silesia.id, vag_warsztat.id, kierowca.id):
        recompute_user_trust(db, uid, event_type=TrustEventType.RECOMPUTED.value, commit=False)

    db.commit()


if __name__ == "__main__":
    session = SessionLocal()
    try:
        seed_demo_data(session)
        print("Seed AutoCore zakończony pomyślnie.")
    finally:
        session.close()
