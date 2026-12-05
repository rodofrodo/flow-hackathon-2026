from datetime import datetime, timedelta, timezone
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from core.security import hash_password
from db import models

SCHEMA_UPGRADE_STATEMENTS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR UNIQUE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio VARCHAR NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION NOT NULL DEFAULT 50.2945",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION NOT NULL DEFAULT 18.6714",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS reputation_score DOUBLE PRECISION NOT NULL DEFAULT 5.0",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS type VARCHAR NOT NULL DEFAULT 'PRODUCT'",
    "ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS default_unit VARCHAR NOT NULL DEFAULT 'szt.'",
    "ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS base_market_points INTEGER NOT NULL DEFAULT 50",
    "ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS proficiency_level INTEGER NOT NULL DEFAULT 3",
    "ALTER TABLE user_skills ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS pillar VARCHAR NOT NULL DEFAULT 'przedmioty'",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS location_label VARCHAR NOT NULL DEFAULT 'Gliwice'",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS location_lat DOUBLE PRECISION NOT NULL DEFAULT 50.2945",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS location_lng DOUBLE PRECISION NOT NULL DEFAULT 18.6714",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS status VARCHAR NOT NULL DEFAULT 'ACTIVE'",
    "ALTER TABLE listings ADD COLUMN IF NOT EXISTS completion_xp_awarded BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE listing_items ADD COLUMN IF NOT EXISTS quantity DOUBLE PRECISION NOT NULL DEFAULT 1.0",
    "ALTER TABLE listing_items ADD COLUMN IF NOT EXISTS unit VARCHAR",
    "ALTER TABLE listing_items ADD COLUMN IF NOT EXISTS weight DOUBLE PRECISION NOT NULL DEFAULT 1.0",
    "ALTER TABLE matches ADD COLUMN IF NOT EXISTS listing_id INTEGER REFERENCES listings(id)",
    "ALTER TABLE matches ADD COLUMN IF NOT EXISTS candidate_user_id INTEGER REFERENCES users(id)",
    "ALTER TABLE matches ADD COLUMN IF NOT EXISTS note VARCHAR NOT NULL DEFAULT ''",
    "ALTER TABLE matches ADD COLUMN IF NOT EXISTS match_score INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE matches ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ",
]

SQLITE_COLUMN_UPGRADES: list[tuple[str, str, str]] = [
    ("users", "username", "VARCHAR"),
    ("users", "bio", "VARCHAR NOT NULL DEFAULT ''"),
    ("users", "avatar_url", "VARCHAR NOT NULL DEFAULT ''"),
    ("users", "location_lat", "REAL NOT NULL DEFAULT 50.2945"),
    ("users", "location_lng", "REAL NOT NULL DEFAULT 18.6714"),
    ("users", "reputation_score", "REAL NOT NULL DEFAULT 5.0"),
    ("users", "xp", "INTEGER NOT NULL DEFAULT 0"),
    ("catalog_items", "type", "VARCHAR NOT NULL DEFAULT 'PRODUCT'"),
    ("catalog_items", "default_unit", "VARCHAR NOT NULL DEFAULT 'szt.'"),
    ("catalog_items", "base_market_points", "INTEGER NOT NULL DEFAULT 50"),
    ("user_skills", "proficiency_level", "INTEGER NOT NULL DEFAULT 3"),
    ("user_skills", "is_active", "BOOLEAN NOT NULL DEFAULT 1"),
    ("listings", "pillar", "VARCHAR NOT NULL DEFAULT 'przedmioty'"),
    ("listings", "location_label", "VARCHAR NOT NULL DEFAULT 'Gliwice'"),
    ("listings", "location_lat", "REAL NOT NULL DEFAULT 50.2945"),
    ("listings", "location_lng", "REAL NOT NULL DEFAULT 18.6714"),
    ("listings", "status", "VARCHAR NOT NULL DEFAULT 'ACTIVE'"),
    ("listings", "completion_xp_awarded", "BOOLEAN NOT NULL DEFAULT 0"),
    ("listing_items", "quantity", "REAL NOT NULL DEFAULT 1.0"),
    ("listing_items", "unit", "VARCHAR"),
    ("listing_items", "weight", "REAL NOT NULL DEFAULT 1.0"),
    ("matches", "listing_id", "INTEGER REFERENCES listings(id)"),
    ("matches", "candidate_user_id", "INTEGER REFERENCES users(id)"),
    ("matches", "note", "VARCHAR NOT NULL DEFAULT ''"),
    ("matches", "match_score", "INTEGER NOT NULL DEFAULT 0"),
    ("matches", "updated_at", "DATETIME"),
]

INITIAL_CATALOG_ITEMS = [
    {"id": 201, "name": "Serwis elektryki / drobne naprawy", "kind": "service", "type": "SKILL", "default_unit": "godz.", "base_market_points": 60},
    {"id": 202, "name": "Transport busem", "kind": "service", "type": "SKILL", "default_unit": "kurs", "base_market_points": 80},
    {"id": 203, "name": "Korepetycje z matematyki", "kind": "service", "type": "SKILL", "default_unit": "godz.", "base_market_points": 50},
    {"id": 103, "name": "Tworzenie strony WWW", "kind": "service", "type": "SKILL", "default_unit": "projekt", "base_market_points": 140},
    {"id": 205, "name": "Prace ogrodowe", "kind": "service", "type": "SKILL", "default_unit": "godz.", "base_market_points": 45},
    {"id": 207, "name": "Pomoc fizyczna / sprzątanie", "kind": "service", "type": "SKILL", "default_unit": "godz.", "base_market_points": 40},
    {"id": 209, "name": "Naprawa maszyn rolniczych", "kind": "service", "type": "SKILL", "default_unit": "godz.", "base_market_points": 90},
    {"id": 101, "name": "Świeże maliny", "kind": "item", "type": "PRODUCE", "default_unit": "kg", "base_market_points": 22},
    {"id": 206, "name": "Ziemniaki lub warzywa sezonowe", "kind": "item", "type": "PRODUCE", "default_unit": "kg", "base_market_points": 5},
    {"id": 210, "name": "Jaja wiejskie", "kind": "item", "type": "PRODUCE", "default_unit": "szt.", "base_market_points": 2},
    {"id": 211, "name": "Miód lipowy", "kind": "item", "type": "PRODUCE", "default_unit": "słoik", "base_market_points": 45},
    {"id": 102, "name": "Wiertarko-wkrętarka 18V", "kind": "item", "type": "PRODUCT", "default_unit": "szt.", "base_market_points": 220},
    {"id": 204, "name": "Rower miejski", "kind": "item", "type": "PRODUCT", "default_unit": "szt.", "base_market_points": 450},
    {"id": 208, "name": "Narzędzia ogrodowe (grabie)", "kind": "item", "type": "PRODUCT", "default_unit": "szt.", "base_market_points": 35},
    {"id": 212, "name": "Nawóz organiczny", "kind": "item", "type": "PRODUCT", "default_unit": "worek", "base_market_points": 75},
    {"id": 104, "name": "Ognisko i poczęstunek", "kind": "community", "type": "COMMUNITY", "default_unit": "os.", "base_market_points": 30},
]


SEED_USER_XP = {
    "marek@barter.local": 180,
    "kowalski@barter.local": 320,
    "anna@barter.local": 140,
    "kacper@barter.local": 510,
    "sasiedzi@barter.local": 760,
}


def _seed_missing_user_xp(conn) -> None:
    for email, initial_xp in SEED_USER_XP.items():
        conn.execute(
            text("UPDATE users SET xp = :xp WHERE email = :email AND xp = 0"),
            {"xp": initial_xp, "email": email},
        )


def ensure_schema_columns(db_engine: Engine) -> None:
    """Idempotently add new columns to existing PostgreSQL and SQLite tables."""
    if db_engine.dialect.name == "postgresql":
        with db_engine.begin() as conn:
            xp_existed = (
                conn.execute(
                    text(
                        "SELECT 1 FROM information_schema.columns "
                        "WHERE table_name = 'users' AND column_name = 'xp'"
                    )
                ).scalar()
                is not None
            )
            for stmt in SCHEMA_UPGRADE_STATEMENTS:
                conn.execute(text(stmt))
            if not xp_existed:
                _seed_missing_user_xp(conn)
        return

    if db_engine.dialect.name == "sqlite":
        with db_engine.begin() as conn:
            inspector = inspect(conn)
            cols_by_table = {
                tbl: {c["name"] for c in inspector.get_columns(tbl)}
                for tbl in inspector.get_table_names()
            }
            xp_existed = "xp" in cols_by_table.get("users", set())
            for table, col, col_def in SQLITE_COLUMN_UPGRADES:
                if table in cols_by_table and col not in cols_by_table[table]:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}"))
                    cols_by_table[table].add(col)
            if "users" in cols_by_table and not xp_existed:
                _seed_missing_user_xp(conn)


def seed_initial_data(db: Session) -> None:
    """Populate catalog_items, initial users, listings, and boosts when DB is empty."""
    if db.query(models.CatalogItem).count() == 0:
        for item in INITIAL_CATALOG_ITEMS:
            db.add(models.CatalogItem(**item))
        db.commit()
        if db.get_bind().dialect.name == "postgresql":
            db.execute(
                text(
                    "SELECT setval(pg_get_serial_sequence('catalog_items', 'id'), "
                    "COALESCE((SELECT MAX(id) FROM catalog_items), 1), true)"
                )
            )
            db.commit()

    if db.query(models.User).count() > 0 or db.query(models.Listing).count() > 0:
        return

    now = datetime.now(timezone.utc)
    demo_hash = hash_password("demo1234")

    marek_demo = models.User(
        email="marek@barter.local",
        password_hash=demo_hash,
        name="Marek Nowak",
        username="marek_k",
        bio="Pomagam w drobnych naprawach domowych, elektryce i pracach w ogrodzie.",
        community="Gliwice",
        location_lat=50.2945,
        location_lng=18.6714,
        reputation_score=4.8,
        xp=SEED_USER_XP["marek@barter.local"],
        is_producer=False,
    )
    marek_rolnik = models.User(
        email="kowalski@barter.local",
        password_hash=demo_hash,
        name="Marek Kowalski",
        username="marek_maliny",
        bio="Lokalny plantator malin i owoców sezonowych spod Gliwic.",
        community="Gliwice",
        location_lat=50.3210,
        location_lng=18.6280,
        reputation_score=4.9,
        xp=SEED_USER_XP["kowalski@barter.local"],
        is_producer=True,
    )
    anna = models.User(
        email="anna@barter.local",
        password_hash=demo_hash,
        name="Anna Nowak",
        username="anna_n",
        bio="Po remoncie zostały mi narzędzia, chętnie wymienię na pomoc lub sprzęt.",
        community="Gliwice",
        location_lat=50.3050,
        location_lng=18.6910,
        reputation_score=4.7,
        xp=SEED_USER_XP["anna@barter.local"],
        is_producer=False,
    )
    kacper = models.User(
        email="kacper@barter.local",
        password_hash=demo_hash,
        name="Kacper Zieliński",
        username="kacper_dev",
        bio="Tworzę strony WWW dla lokalnych gospodarstw i sąsiadów.",
        community="Zabrze",
        location_lat=50.3249,
        location_lng=18.7450,
        reputation_score=4.8,
        xp=SEED_USER_XP["kacper@barter.local"],
        is_producer=False,
    )
    sasiedzi = models.User(
        email="sasiedzi@barter.local",
        password_hash=demo_hash,
        name="Stowarzyszenie Sąsiedzi",
        username="sasiedzi_gliwice",
        bio="Organizujemy akcje sąsiedzkie, porządkowanie parków i wspólne spotkania.",
        community="Gliwice",
        location_lat=50.2980,
        location_lng=18.6860,
        reputation_score=5.0,
        xp=SEED_USER_XP["sasiedzi@barter.local"],
        is_producer=False,
    )

    db.add_all([marek_demo, marek_rolnik, anna, kacper, sasiedzi])
    db.flush()

    db.add_all(
        [
            models.UserSkill(user_id=marek_demo.id, item_id=201, proficiency_level=4, is_active=True),
            models.UserSkill(user_id=marek_demo.id, item_id=203, proficiency_level=5, is_active=True),
            models.UserSkill(user_id=marek_demo.id, item_id=205, proficiency_level=3, is_active=True),
        ]
    )

    saturday_start = (now + timedelta(days=2)).replace(hour=8, minute=0, second=0, microsecond=0)
    saturday_end = saturday_start + timedelta(hours=3)
    sunday_start = (now + timedelta(days=3)).replace(hour=9, minute=0, second=0, microsecond=0)
    sunday_end = sunday_start + timedelta(hours=4)

    listing_1 = models.Listing(
        user_id=marek_rolnik.id,
        title="10 kg świeżych malin prosto z pola",
        description="Zebrane rano, idealne na przetwory lub do zjedzenia od razu. Odbiór bezpośrednio w gospodarstwie pod Gliwicami.",
        pillar="przedmioty",
        time_mode="STRICT",
        starts_at=saturday_start,
        ends_at=saturday_end,
        location_label="Gliwice",
        location_lat=50.3210,
        location_lng=18.6280,
        active=True,
    )
    listing_2 = models.Listing(
        user_id=anna.id,
        title="Wiertarko-wkrętarka udarowa 18V + zestaw bitów",
        description="Używana przy jednym remoncie, w pełni sprawna z dwoma akumulatorami.",
        pillar="przedmioty",
        time_mode="FLEXIBLE",
        starts_at=None,
        ends_at=None,
        location_label="Gliwice",
        location_lat=50.3050,
        location_lng=18.6910,
        active=True,
    )
    listing_3 = models.Listing(
        user_id=kacper.id,
        title="Postawienie prostej strony WWW / wizytówki",
        description="Zrobię responsywną stronę dla lokalnej firmy lub gospodarstwa w zamian za pomoc w ogrodzie lub domowe przetwory.",
        pillar="uslugi",
        time_mode="FLEXIBLE",
        starts_at=None,
        ends_at=None,
        location_label="Zabrze",
        location_lat=50.3249,
        location_lng=18.7450,
        active=True,
    )
    listing_4 = models.Listing(
        user_id=sasiedzi.id,
        title="Wspólne porządkowanie parku i ognisko sąsiedzkie",
        description="Szukamy osób z rękawicami, grabiami lub wolnym czasem w niedzielę rano. Po akcji wspólne ognisko i lokalne wypieki.",
        pillar="spolecznosc",
        time_mode="STRICT",
        starts_at=sunday_start,
        ends_at=sunday_end,
        location_label="Gliwice",
        location_lat=50.2980,
        location_lng=18.6860,
        active=True,
    )

    db.add_all([listing_1, listing_2, listing_3, listing_4])
    db.flush()

    db.add_all(
        [
            models.ListingItem(listing_id=listing_1.id, item_id=101, side="OFFER", quantity=10, unit="kg", weight=1.0),
            models.ListingItem(listing_id=listing_1.id, item_id=201, side="WANT", quantity=2, unit="godz.", weight=1.5),
            models.ListingItem(listing_id=listing_1.id, item_id=202, side="WANT", quantity=1, unit="kurs", weight=1.0),

            models.ListingItem(listing_id=listing_2.id, item_id=102, side="OFFER", quantity=1, unit="szt.", weight=1.0),
            models.ListingItem(listing_id=listing_2.id, item_id=203, side="WANT", quantity=3, unit="godz.", weight=1.25),
            models.ListingItem(listing_id=listing_2.id, item_id=204, side="WANT", quantity=1, unit="szt.", weight=1.0),

            models.ListingItem(listing_id=listing_3.id, item_id=103, side="OFFER", quantity=1, unit="projekt", weight=1.0),
            models.ListingItem(listing_id=listing_3.id, item_id=205, side="WANT", quantity=4, unit="godz.", weight=1.25),
            models.ListingItem(listing_id=listing_3.id, item_id=206, side="WANT", quantity=20, unit="kg", weight=1.0),

            models.ListingItem(listing_id=listing_4.id, item_id=104, side="OFFER", quantity=1, unit="Dla wszystkich", weight=1.0),
            models.ListingItem(listing_id=listing_4.id, item_id=207, side="WANT", quantity=3, unit="godz.", weight=1.0),
            models.ListingItem(listing_id=listing_4.id, item_id=208, side="WANT", quantity=2, unit="szt.", weight=1.0),
        ]
    )

    db.add_all(
        [
            models.SponsoredBoost(
                item_id=101,
                sponsor_name="AgroPol Lokalnie",
                multiplier=1.25,
                starts_at=now - timedelta(days=1),
                ends_at=now + timedelta(days=30),
            ),
            models.SponsoredBoost(
                item_id=102,
                sponsor_name="ToolMax Pro",
                multiplier=1.2,
                starts_at=now - timedelta(days=1),
                ends_at=now + timedelta(days=30),
            ),
        ]
    )

    initial_match = models.Match(
        listing_id=listing_3.id,
        candidate_user_id=marek_demo.id,
        note="Mogę pomóc z pracami w ogrodzie w ten weekend i dorzucić warzywa.",
        match_score=75,
        status="PENDING",
    )
    db.add(initial_match)
    db.flush()

    db.add(models.MatchOfferedItem(match_id=initial_match.id, item_id=206, quantity=10))

    db.commit()
