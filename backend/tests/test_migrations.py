import os
from pathlib import Path

from alembic.config import Config
from sqlalchemy import inspect

from alembic import command
from app.core.database import create_db_engine

BACKEND_DIR = Path(__file__).resolve().parent.parent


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

    command.upgrade(alembic_cfg, "head")
    engine = create_db_engine(db_url)
    try:
        tables_after_up = set(inspect(engine).get_table_names())
        assert "users" in tables_after_up
        assert "refresh_tokens" in tables_after_up
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "base")
    engine = create_db_engine(db_url)
    try:
        tables_after_down = set(inspect(engine).get_table_names())
        assert "users" not in tables_after_down
        assert "refresh_tokens" not in tables_after_down
    finally:
        engine.dispose()

    command.upgrade(alembic_cfg, "head")
    engine = create_db_engine(db_url)
    try:
        tables_after_reup = set(inspect(engine).get_table_names())
        assert "users" in tables_after_reup
        assert "refresh_tokens" in tables_after_reup
    finally:
        engine.dispose()
