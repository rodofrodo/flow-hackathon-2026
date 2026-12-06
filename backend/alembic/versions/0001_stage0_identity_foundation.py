"""Stage 0 identity foundation and pg_trgm extension.

Revision ID: 0001_stage0_identity
Revises:
Create Date: 2026-12-06 00:40:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0001_stage0_identity"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    pk_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")

    op.create_table(
        "users",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False, server_default="USER"),
        sa.Column("account_type", sa.String(length=16), nullable=False, server_default="PRIVATE"),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("company_name", sa.String(length=180), nullable=True),
        sa.Column("nip", sa.String(length=10), nullable=True),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("bio", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("city", sa.String(length=100), nullable=False, server_default=""),
        sa.Column("postal_code", sa.String(length=16), nullable=True),
        sa.Column("location_lat", sa.Double(), nullable=True),
        sa.Column("location_lng", sa.Double(), nullable=True),
        sa.Column("service_radius_km", sa.SmallInteger(), nullable=False, server_default="50"),
        sa.Column(
            "supports_shipping", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column(
            "verification_status",
            sa.String(length=24),
            nullable=False,
            server_default="UNVERIFIED",
        ),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("trust_score", sa.SmallInteger(), nullable=False, server_default="36"),
        sa.Column("trust_tier", sa.String(length=24), nullable=False, server_default="NEW"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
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
        sa.Column(
            "last_active_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.CheckConstraint("role IN ('USER', 'ADMIN')", name="ck_users_role"),
        sa.CheckConstraint("account_type IN ('BUSINESS', 'PRIVATE')", name="ck_users_account_type"),
        sa.CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'CONTACT_VERIFIED', 'BUSINESS_VERIFIED')",
            name="ck_users_verification_status",
        ),
        sa.CheckConstraint(
            "trust_tier IN ('NEW', 'STANDARD', 'TRUSTED', 'VERIFIED_PARTNER', 'RESTRICTED')",
            name="ck_users_trust_tier",
        ),
        sa.CheckConstraint("trust_score BETWEEN 0 AND 100", name="ck_users_trust_score"),
        sa.CheckConstraint(
            "service_radius_km BETWEEN 1 AND 500", name="ck_users_service_radius_km"
        ),
    )

    op.create_index(
        "uq_users_nip",
        "users",
        ["nip"],
        unique=True,
        postgresql_where=sa.text("nip IS NOT NULL"),
        sqlite_where=sa.text("nip IS NOT NULL"),
    )
    op.create_index(
        "idx_users_account_verif", "users", ["account_type", "verification_status"], unique=False
    )
    op.create_index("idx_users_trust", "users", ["trust_tier", "trust_score"], unique=False)

    op.create_table(
        "refresh_tokens",
        sa.Column("id", pk_type, autoincrement=True, primary_key=True),
        sa.Column("user_id", pk_type, nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("family_id", sa.String(length=36), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("user_agent", sa.String(length=255), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("token_hash", name="uq_refresh_tokens_token_hash"),
    )

    op.create_index("idx_refresh_tokens_user", "refresh_tokens", ["user_id"], unique=False)
    op.create_index("idx_refresh_tokens_family", "refresh_tokens", ["family_id"], unique=False)
    op.create_index("idx_refresh_tokens_expires", "refresh_tokens", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_refresh_tokens_expires", table_name="refresh_tokens")
    op.drop_index("idx_refresh_tokens_family", table_name="refresh_tokens")
    op.drop_index("idx_refresh_tokens_user", table_name="refresh_tokens")
    op.drop_table("refresh_tokens")

    op.drop_index("idx_users_trust", table_name="users")
    op.drop_index("idx_users_account_verif", table_name="users")
    op.drop_index("uq_users_nip", table_name="users")
    op.drop_table("users")
