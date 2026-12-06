import os
from pathlib import Path

from alembic.config import Config
from sqlalchemy import inspect, text

from alembic import command
from app.core.database import create_db_engine

BACKEND_DIR = Path(__file__).resolve().parent.parent

EXPECTED_TABLES = {
    "users",
    "refresh_tokens",
    "vehicle_makes",
    "capabilities",
    "user_capabilities",
    "user_brand_specializations",
    "user_business_segments",
    "user_part_specializations",
    "user_vehicles",
    "listings",
    "listing_oem_refs",
    "listing_wants",
    "media_assets",
    "proposals",
    "proposal_messages",
    "reviews",
    "trust_events",
}


def test_alembic_upgrade_downgrade_upgrade(tmp_path):
    test_pg_url = os.getenv("TEST_DATABASE_URL", "")
    db_url = (
        test_pg_url
        if test_pg_url.startswith("postgresql")
        else f"sqlite:///{(tmp_path / 'alembic_test.db').as_posix()}"
    )

    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)

    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")
    engine = create_db_engine(db_url)
    try:
        tables_after_up = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables_after_up)
        with engine.connect() as conn:
            makes_count = conn.execute(text("SELECT COUNT(*) FROM vehicle_makes")).scalar()
            caps_count = conn.execute(text("SELECT COUNT(*) FROM capabilities")).scalar()
            assert makes_count == 20
            assert caps_count >= 14
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "base")
    engine = create_db_engine(db_url)
    try:
        tables_after_down = set(inspect(engine).get_table_names())
        assert not (EXPECTED_TABLES & tables_after_down)
    finally:
        engine.dispose()

    command.upgrade(alembic_cfg, "head")
    engine = create_db_engine(db_url)
    try:
        tables_after_reup = set(inspect(engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables_after_reup)
    finally:
        engine.dispose()
