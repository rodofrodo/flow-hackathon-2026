import os

import pytest
from sqlalchemy import text

from app.seed import seed_demo_data


def test_seed_demo_data_idempotent(db_session):
    seed_demo_data(db_session)
    seed_demo_data(db_session)
    users_count = db_session.execute(text("SELECT COUNT(*) FROM users")).scalar()
    listings_count = db_session.execute(text("SELECT COUNT(*) FROM listings")).scalar()
    assert users_count == 4
    assert listings_count == 4


@pytest.mark.postgres
def test_postgres_pg_trgm_fuzzy_oem_search(client, db_session):
    if not os.getenv("TEST_DATABASE_URL", "").startswith("postgresql"):
        pytest.skip("Wymaga PostgreSQL (TEST_DATABASE_URL=postgresql://...)")

    seed_demo_data(db_session)

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["dialect"] == "postgresql"
    assert health.json()["extensions"]["pg_trgm"] is True

    # Fuzzy pg_trgm search with a 1-character typo on OEM 03L253010G -> 03L253010X
    fuzzy = client.get("/api/v1/listings", params={"q": "03L253010X"})
    assert fuzzy.status_code == 200
    assert fuzzy.json()["total"] >= 1
