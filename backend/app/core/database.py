import importlib.util
from datetime import UTC, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    DateTime,
    Integer,
    String,
    TypeDecorator,
    create_engine,
    event,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings


def normalize_postgres_driver(database_url: str) -> str:
    """Use psycopg2 driver when generic postgresql:// URL lacks psycopg v3."""
    if database_url.startswith("postgresql://"):
        if (
            importlib.util.find_spec("psycopg") is None
            and importlib.util.find_spec("psycopg2") is not None
        ):
            return database_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return database_url


class UTCDateTime(TypeDecorator):
    """Store UTC datetimes consistently across PostgreSQL TIMESTAMPTZ and SQLite."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            utc_val = value.replace(tzinfo=UTC)
        else:
            utc_val = value.astimezone(UTC)
        if dialect.name == "sqlite":
            return utc_val.replace(tzinfo=None)
        return utc_val

    def process_result_value(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


JSONType = JSONB().with_variant(JSON(), "sqlite")
PKType = BigInteger().with_variant(Integer(), "sqlite")
UUIDType = PG_UUID(as_uuid=False).with_variant(String(36), "sqlite")


def create_db_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine supporting PostgreSQL and local SQLite."""
    if database_url.startswith("sqlite"):
        kwargs: dict = {"connect_args": {"check_same_thread": False}}
        if ":memory:" in database_url:
            kwargs["poolclass"] = StaticPool
        db_engine = create_engine(database_url, **kwargs)

        @event.listens_for(db_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return db_engine

    return create_engine(
        normalize_postgres_driver(database_url),
        pool_pre_ping=True,
        connect_args={"connect_timeout": 5},
    )


engine = create_db_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
