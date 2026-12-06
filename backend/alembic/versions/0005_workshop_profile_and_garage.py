"""Add workshop business segments, part specializations, and private user garage vehicles.

Revision ID: 0005_workshop_profile_garage
Revises: 0004_media_content_in_db
Create Date: 2026-12-06 04:40:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005_workshop_profile_garage"
down_revision: str | Sequence[str] | None = "0004_media_content_in_db"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pk_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")

    op.create_table(
        "user_business_segments",
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("segment", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "segment"),
        sa.CheckConstraint(
            "segment IN ('REMANUFACTURING', 'MECHANICAL_SERVICE', "
            "'ELECTRONICS_DIAGNOSTICS', 'PARTS_DISMANTLING', 'PARTS_TRADE')",
            name="ck_user_business_segments_segment",
        ),
    )

    op.create_table(
        "user_part_specializations",
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("part_category", sa.String(length=32), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "part_category"),
        sa.CheckConstraint(
            "part_category IN ('TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', "
            "'STEERING_RACK', 'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', "
            "'GEARBOX', 'AC_COMPRESSOR', 'ENGINE_COMPONENT', 'BODY_LIGHTING')",
            name="ck_user_part_specializations_category",
        ),
    )

    op.create_table(
        "user_vehicles",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("vehicle_make_id", sa.Integer(), nullable=False),
        sa.Column("model_name", sa.String(length=80), nullable=False),
        sa.Column("year", sa.SmallInteger(), nullable=False),
        sa.Column("engine_spec", sa.String(length=80), nullable=True),
        sa.Column("fuel_type", sa.String(length=24), nullable=True),
        sa.Column("vin", sa.String(length=17), nullable=True),
        sa.Column("nickname", sa.String(length=60), nullable=True),
        sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.text("false")),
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
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["vehicle_make_id"], ["vehicle_makes.id"], ondelete="RESTRICT"),
        sa.CheckConstraint("year BETWEEN 1950 AND 2100", name="ck_user_vehicles_year"),
        sa.CheckConstraint(
            "fuel_type IS NULL OR fuel_type IN ('PETROL', 'DIESEL', 'HYBRID', "
            "'ELECTRIC', 'LPG', 'OTHER')",
            name="ck_user_vehicles_fuel_type",
        ),
    )
    op.create_index("idx_user_vehicles_user", "user_vehicles", ["user_id", "is_primary"])

    bind = op.get_bind()
    exists = bind.execute(
        sa.text("SELECT 1 FROM capabilities WHERE code = 'COMPUTER_DIAGNOSTICS'")
    ).first()
    if not exists:
        bind.execute(
            sa.text(
                "INSERT INTO capabilities (code, category, is_active) "
                "VALUES ('COMPUTER_DIAGNOSTICS', 'DIAGNOSTICS', true)"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(sa.text("DELETE FROM capabilities WHERE code = 'COMPUTER_DIAGNOSTICS'"))
    op.drop_index("idx_user_vehicles_user", table_name="user_vehicles")
    op.drop_table("user_vehicles")
    op.drop_table("user_part_specializations")
    op.drop_table("user_business_segments")
