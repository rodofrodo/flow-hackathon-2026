from datetime import UTC, datetime


def utcnow() -> datetime:
    """Return the current timezone-aware UTC datetime."""
    return datetime.now(UTC)


def to_utc(dt: datetime | None) -> datetime | None:
    """Normalize a datetime to timezone-aware UTC, preserving None."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)
