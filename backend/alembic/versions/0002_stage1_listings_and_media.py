"""Stage 1 automotive listings, vehicle makes, capabilities, and media assets.

Revision ID: 0002_stage1_listings_media
Revises: 0001_stage0_identity
Create Date: 2026-12-06 01:05:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002_stage1_listings_media"
down_revision: str | Sequence[str] | None = "0001_stage0_identity"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_VEHICLE_MAKES = [
    {"code": "VW", "name": "Volkswagen", "sort_order": 10},
    {"code": "AUDI", "name": "Audi", "sort_order": 20},
    {"code": "BMW", "name": "BMW", "sort_order": 30},
    {"code": "MERCEDES", "name": "Mercedes-Benz", "sort_order": 40},
    {"code": "SKODA", "name": "Škoda", "sort_order": 50},
    {"code": "OPEL", "name": "Opel", "sort_order": 60},
    {"code": "FORD", "name": "Ford", "sort_order": 70},
    {"code": "TOYOTA", "name": "Toyota", "sort_order": 80},
    {"code": "RENAULT", "name": "Renault", "sort_order": 90},
    {"code": "PEUGEOT", "name": "Peugeot", "sort_order": 100},
    {"code": "CITROEN", "name": "Citroën", "sort_order": 110},
    {"code": "VOLVO", "name": "Volvo", "sort_order": 120},
    {"code": "HYUNDAI", "name": "Hyundai", "sort_order": 130},
    {"code": "KIA", "name": "Kia", "sort_order": 140},
    {"code": "FIAT", "name": "Fiat", "sort_order": 150},
    {"code": "SEAT", "name": "SEAT", "sort_order": 160},
    {"code": "MAZDA", "name": "Mazda", "sort_order": 170},
    {"code": "HONDA", "name": "Honda", "sort_order": 180},
    {"code": "NISSAN", "name": "Nissan", "sort_order": 190},
    {"code": "UNIVERSAL", "name": "Uniwersalne / Wiele marek", "sort_order": 999},
]

_CAPABILITIES = [
    {"code": "REGEN_TURBO", "category": "REGENERATION", "is_active": True},
    {"code": "REGEN_INJECTOR", "category": "REGENERATION", "is_active": True},
    {"code": "REGEN_ALTERNATOR", "category": "REGENERATION", "is_active": True},
    {"code": "REGEN_STEERING_RACK", "category": "REGENERATION", "is_active": True},
    {"code": "DPF_CLEANING", "category": "REGENERATION", "is_active": True},
    {"code": "ECU_CODING", "category": "ELECTRONICS", "is_active": True},
    {"code": "VAG_DIAGNOSTICS", "category": "DIAGNOSTICS", "is_active": True},
    {"code": "BMW_DIAGNOSTICS", "category": "DIAGNOSTICS", "is_active": True},
    {"code": "GEARBOX_REPAIR", "category": "MECHANICS", "is_active": True},
    {"code": "AC_SERVICE", "category": "MECHANICS", "is_active": True},
    {"code": "OIL_SERVICE", "category": "MECHANICS", "is_active": True},
    {"code": "WHEEL_ALIGNMENT", "category": "MECHANICS", "is_active": True},
    {"code": "TOW_TRUCK", "category": "LOGISTICS", "is_active": True},
    {"code": "ALUMINIUM_WELDING", "category": "MACHINING", "is_active": True},
]


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"
    pk_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")
    json_type = postgresql.JSONB().with_variant(sa.JSON(), "sqlite")
    uuid_type = postgresql.UUID(as_uuid=False).with_variant(sa.String(length=36), "sqlite")

    vehicle_makes_tbl = op.create_table(
        "vehicle_makes",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=64), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False, server_default="100"),
        sa.UniqueConstraint("code", name="uq_vehicle_makes_code"),
    )
    op.bulk_insert(vehicle_makes_tbl, _VEHICLE_MAKES)

    capabilities_tbl = op.create_table(
        "capabilities",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.UniqueConstraint("code", name="uq_capabilities_code"),
        sa.CheckConstraint(
            "category IN ('REGENERATION', 'DIAGNOSTICS', 'MECHANICS', "
            "'ELECTRONICS', 'LOGISTICS', 'MACHINING')",
            name="ck_capabilities_category",
        ),
    )
    op.bulk_insert(capabilities_tbl, _CAPABILITIES)

    op.create_table(
        "user_capabilities",
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("capability_id", sa.Integer(), nullable=False),
        sa.Column("proficiency_level", sa.SmallInteger(), nullable=False, server_default="3"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.PrimaryKeyConstraint("user_id", "capability_id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["capability_id"], ["capabilities.id"], ondelete="CASCADE"),
        sa.CheckConstraint(
            "proficiency_level BETWEEN 1 AND 5", name="ck_user_capabilities_proficiency"
        ),
    )

    op.create_table(
        "user_brand_specializations",
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("vehicle_make_id", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("user_id", "vehicle_make_id"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["vehicle_make_id"], ["vehicle_makes.id"], ondelete="CASCADE"),
    )

    op.create_table(
        "listings",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("author_id", pk_type, nullable=False),
        sa.Column("listing_type", sa.String(length=16), nullable=False),
        sa.Column("part_category", sa.String(length=32), nullable=False),
        sa.Column("condition", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="ACTIVE"),
        sa.Column(
            "settlement_mode",
            sa.String(length=24),
            nullable=False,
            server_default="BARTER_WITH_CASH",
        ),
        sa.Column("estimated_value_grosze", sa.Integer(), nullable=False),
        sa.Column("max_cash_adjustment_grosze", sa.Integer(), nullable=True),
        sa.Column("oem_number", sa.String(length=64), nullable=True),
        sa.Column("oem_normalized", sa.String(length=64), nullable=True),
        sa.Column("vehicle_make_id", sa.Integer(), nullable=True),
        sa.Column("model_name", sa.String(length=80), nullable=True),
        sa.Column("engine_spec", sa.String(length=80), nullable=True),
        sa.Column("year_from", sa.SmallInteger(), nullable=True),
        sa.Column("year_to", sa.SmallInteger(), nullable=True),
        sa.Column("external_vehicle_id", sa.String(length=64), nullable=True),
        sa.Column("condition_checklist", json_type, nullable=False, server_default="{}"),
        sa.Column("urgency_mode", sa.String(length=16), nullable=False, server_default="FLEXIBLE"),
        sa.Column("available_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("available_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fulfillment_mode", sa.String(length=24), nullable=False, server_default="BOTH"),
        sa.Column("city", sa.String(length=100), nullable=False),
        sa.Column("location_lat", sa.Double(), nullable=False),
        sa.Column("location_lng", sa.Double(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["vehicle_make_id"], ["vehicle_makes.id"], ondelete="SET NULL"),
        sa.CheckConstraint(
            "listing_type IN ('PART_CORE', 'PART_WORKING', 'SERVICE')",
            name="ck_listings_type",
        ),
        sa.CheckConstraint(
            "part_category IN ('TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', "
            "'STEERING_RACK', 'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', "
            "'AC_COMPRESSOR', 'ENGINE_COMPONENT', 'BODY_LIGHTING', 'WORKSHOP_SERVICE', 'OTHER')",
            name="ck_listings_part_category",
        ),
        sa.CheckConstraint(
            "condition IN ('CORE_COMPLETE', 'CORE_DAMAGED_HOUSING', 'USED_WORKING', "
            "'REMANUFACTURED', 'NEW_DEAD_STOCK', 'NOT_APPLICABLE')",
            name="ck_listings_condition",
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'COMPLETED', 'ARCHIVED')",
            name="ck_listings_status",
        ),
        sa.CheckConstraint(
            "settlement_mode IN ('BARTER_ONLY', 'BARTER_WITH_CASH')",
            name="ck_listings_settlement_mode",
        ),
        sa.CheckConstraint("estimated_value_grosze >= 0", name="ck_listings_estimated_value"),
        sa.CheckConstraint(
            "max_cash_adjustment_grosze IS NULL OR max_cash_adjustment_grosze >= 0",
            name="ck_listings_max_cash_adjustment",
        ),
        sa.CheckConstraint(
            "year_from IS NULL OR (year_from BETWEEN 1950 AND 2100)",
            name="ck_listings_year_from",
        ),
        sa.CheckConstraint(
            "year_to IS NULL OR (year_to BETWEEN 1950 AND 2100)",
            name="ck_listings_year_to",
        ),
        sa.CheckConstraint(
            "year_from IS NULL OR year_to IS NULL OR year_to >= year_from",
            name="ck_listings_year_range",
        ),
        sa.CheckConstraint(
            "urgency_mode IN ('FLEXIBLE', 'URGENT')", name="ck_listings_urgency_mode"
        ),
        sa.CheckConstraint(
            "urgency_mode != 'URGENT' OR available_until IS NOT NULL",
            name="ck_listings_urgent_until",
        ),
        sa.CheckConstraint(
            "available_from IS NULL OR available_until IS NULL OR available_until > available_from",
            name="ck_listings_available_range",
        ),
        sa.CheckConstraint(
            "fulfillment_mode IN ('LOCAL_PICKUP', 'SHIPPING', 'BOTH', 'ON_SITE_SERVICE')",
            name="ck_listings_fulfillment_mode",
        ),
    )

    op.create_index(
        "idx_listings_active_feed",
        "listings",
        ["status", "listing_type", "part_category", "created_at"],
        unique=False,
        postgresql_where=sa.text("status = 'ACTIVE'"),
        sqlite_where=sa.text("status = 'ACTIVE'"),
    )
    op.create_index(
        "idx_listings_urgent_expiry",
        "listings",
        ["available_until"],
        unique=False,
        postgresql_where=sa.text("status = 'ACTIVE' AND urgency_mode = 'URGENT'"),
        sqlite_where=sa.text("status = 'ACTIVE' AND urgency_mode = 'URGENT'"),
    )
    op.create_index(
        "idx_listings_vehicle",
        "listings",
        ["vehicle_make_id", "year_from", "year_to"],
        unique=False,
    )
    op.create_index("idx_listings_author", "listings", ["author_id", "status"], unique=False)
    op.create_index("idx_listings_geo", "listings", ["location_lat", "location_lng"], unique=False)

    op.create_table(
        "listing_oem_refs",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("listing_id", pk_type, nullable=False),
        sa.Column("oem_number", sa.String(length=64), nullable=False),
        sa.Column("oem_normalized", sa.String(length=64), nullable=False),
        sa.Column("ref_type", sa.String(length=16), nullable=False, server_default="OEM_ALT"),
        sa.ForeignKeyConstraint(["listing_id"], ["listings.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("listing_id", "oem_normalized", name="uq_listing_oem_refs_pair"),
        sa.CheckConstraint(
            "ref_type IN ('OEM_ALT', 'AFTERMARKET', 'SUPPLIER')",
            name="ck_listing_oem_refs_type",
        ),
    )
    op.create_index("idx_oem_refs_norm", "listing_oem_refs", ["oem_normalized"], unique=False)

    if is_pg:
        op.execute(
            "CREATE INDEX idx_listings_oem_trgm ON listings USING GIN (oem_normalized gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX idx_listings_title_trgm ON listings USING GIN (title gin_trgm_ops)"
        )
        op.execute(
            "CREATE INDEX idx_oem_refs_trgm ON listing_oem_refs "
            "USING GIN (oem_normalized gin_trgm_ops)"
        )

    op.create_table(
        "listing_wants",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("listing_id", pk_type, nullable=False),
        sa.Column("want_type", sa.String(length=24), nullable=False),
        sa.Column("part_category", sa.String(length=32), nullable=True),
        sa.Column("capability_id", sa.Integer(), nullable=True),
        sa.Column("oem_normalized", sa.String(length=64), nullable=True),
        sa.Column("desired_condition", sa.String(length=32), nullable=True),
        sa.Column("notes", sa.String(length=200), nullable=False, server_default=""),
        sa.Column("priority_weight", sa.Numeric(3, 2), nullable=False, server_default="1.00"),
        sa.ForeignKeyConstraint(["listing_id"], ["listings.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["capability_id"], ["capabilities.id"], ondelete="SET NULL"),
        sa.CheckConstraint(
            "want_type IN ('PART_CATEGORY', 'OEM', 'CAPABILITY')",
            name="ck_listing_wants_type",
        ),
        sa.CheckConstraint(
            "part_category IS NULL OR part_category IN ('TURBOCHARGER', 'INJECTOR', "
            "'ALTERNATOR', 'STARTER', 'STEERING_RACK', 'DPF_FAP', 'ECU_ELECTRONICS', "
            "'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', 'ENGINE_COMPONENT', "
            "'BODY_LIGHTING', 'WORKSHOP_SERVICE', 'OTHER')",
            name="ck_listing_wants_part_category",
        ),
        sa.CheckConstraint(
            "desired_condition IS NULL OR desired_condition IN ('CORE_COMPLETE', "
            "'CORE_DAMAGED_HOUSING', 'USED_WORKING', 'REMANUFACTURED', 'NEW_DEAD_STOCK', "
            "'NOT_APPLICABLE')",
            name="ck_listing_wants_desired_condition",
        ),
        sa.CheckConstraint("priority_weight > 0", name="ck_listing_wants_priority"),
    )
    op.create_index("idx_listing_wants_listing", "listing_wants", ["listing_id"], unique=False)
    op.create_index("idx_listing_wants_cat", "listing_wants", ["part_category"], unique=False)
    op.create_index("idx_listing_wants_cap", "listing_wants", ["capability_id"], unique=False)
    op.create_index("idx_listing_wants_oem", "listing_wants", ["oem_normalized"], unique=False)

    op.create_table(
        "media_assets",
        sa.Column("id", uuid_type, primary_key=True),
        sa.Column("owner_id", pk_type, nullable=False),
        sa.Column("listing_id", pk_type, nullable=True),
        sa.Column("storage_key", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=32), nullable=False, server_default="image/webp"),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("width", sa.SmallInteger(), nullable=False),
        sa.Column("height", sa.SmallInteger(), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["listing_id"], ["listings.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("storage_key", name="uq_media_assets_storage_key"),
        sa.CheckConstraint("size_bytes > 0", name="ck_media_assets_size_bytes"),
    )
    op.create_index(
        "idx_media_listing_order", "media_assets", ["listing_id", "sort_order"], unique=False
    )
    op.create_index("idx_media_owner", "media_assets", ["owner_id"], unique=False)

    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("avatar_media_id", uuid_type, nullable=True))
        batch_op.create_foreign_key(
            "fk_users_avatar",
            "media_assets",
            ["avatar_media_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_constraint("fk_users_avatar", type_="foreignkey")
        batch_op.drop_column("avatar_media_id")

    op.drop_index("idx_media_owner", table_name="media_assets")
    op.drop_index("idx_media_listing_order", table_name="media_assets")
    op.drop_table("media_assets")

    op.drop_index("idx_listing_wants_oem", table_name="listing_wants")
    op.drop_index("idx_listing_wants_cap", table_name="listing_wants")
    op.drop_index("idx_listing_wants_cat", table_name="listing_wants")
    op.drop_index("idx_listing_wants_listing", table_name="listing_wants")
    op.drop_table("listing_wants")

    if is_pg:
        op.execute("DROP INDEX IF EXISTS idx_oem_refs_trgm")
        op.execute("DROP INDEX IF EXISTS idx_listings_title_trgm")
        op.execute("DROP INDEX IF EXISTS idx_listings_oem_trgm")

    op.drop_index("idx_oem_refs_norm", table_name="listing_oem_refs")
    op.drop_table("listing_oem_refs")

    op.drop_index("idx_listings_geo", table_name="listings")
    op.drop_index("idx_listings_author", table_name="listings")
    op.drop_index("idx_listings_vehicle", table_name="listings")
    op.drop_index("idx_listings_urgent_expiry", table_name="listings")
    op.drop_index("idx_listings_active_feed", table_name="listings")
    op.drop_table("listings")

    op.drop_table("user_brand_specializations")
    op.drop_table("user_capabilities")
    op.drop_table("capabilities")
    op.drop_table("vehicle_makes")
