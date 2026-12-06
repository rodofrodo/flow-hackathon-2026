"""Add SUSPENSION, WHEELS_TIRES, and INTERIOR part categories to check constraints.

Revision ID: 0006_listing_categories
Revises: 0005_workshop_profile_garage
Create Date: 2026-12-06 05:27:00+00:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0006_listing_categories"
down_revision: str | Sequence[str] | None = "0005_workshop_profile_garage"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_OLD_LISTING_CATS = (
    "'TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', 'STEERING_RACK', "
    "'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', "
    "'ENGINE_COMPONENT', 'BODY_LIGHTING', 'WORKSHOP_SERVICE', 'OTHER'"
)
_NEW_LISTING_CATS = (
    "'TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', 'STEERING_RACK', "
    "'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', "
    "'ENGINE_COMPONENT', 'BODY_LIGHTING', 'SUSPENSION', 'WHEELS_TIRES', 'INTERIOR', "
    "'WORKSHOP_SERVICE', 'OTHER'"
)
_OLD_SPEC_CATS = (
    "'TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', 'STEERING_RACK', "
    "'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', "
    "'ENGINE_COMPONENT', 'BODY_LIGHTING'"
)
_NEW_SPEC_CATS = (
    "'TURBOCHARGER', 'INJECTOR', 'ALTERNATOR', 'STARTER', 'STEERING_RACK', "
    "'DPF_FAP', 'ECU_ELECTRONICS', 'BRAKE_CALIPER', 'GEARBOX', 'AC_COMPRESSOR', "
    "'ENGINE_COMPONENT', 'BODY_LIGHTING', 'SUSPENSION', 'WHEELS_TIRES', 'INTERIOR'"
)


def _swap_constraints(*, spec_cats: str, listing_cats: str) -> None:
    with op.batch_alter_table("user_part_specializations") as batch_op:
        batch_op.drop_constraint("ck_user_part_specializations_category", type_="check")
        batch_op.create_check_constraint(
            "ck_user_part_specializations_category",
            f"part_category IN ({spec_cats})",
        )

    with op.batch_alter_table("listings") as batch_op:
        batch_op.drop_constraint("ck_listings_part_category", type_="check")
        batch_op.create_check_constraint(
            "ck_listings_part_category",
            f"part_category IN ({listing_cats})",
        )

    with op.batch_alter_table("listing_wants") as batch_op:
        batch_op.drop_constraint("ck_listing_wants_part_category", type_="check")
        batch_op.create_check_constraint(
            "ck_listing_wants_part_category",
            f"part_category IS NULL OR part_category IN ({listing_cats})",
        )


def upgrade() -> None:
    _swap_constraints(spec_cats=_NEW_SPEC_CATS, listing_cats=_NEW_LISTING_CATS)


def downgrade() -> None:
    _swap_constraints(spec_cats=_OLD_SPEC_CATS, listing_cats=_OLD_LISTING_CATS)
