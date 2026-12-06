import io
import uuid

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session, undefer

from app.core.config import Settings
from app.core.errors import (
    ERR_FORBIDDEN,
    ERR_MEDIA_INVALID_TYPE,
    ERR_MEDIA_LIMIT_EXCEEDED,
    ERR_MEDIA_TOO_LARGE,
    ERR_NOT_FOUND,
    bad_request,
    forbidden,
    not_found,
    unprocessable,
)
from app.core.storage import get_storage_backend
from app.core.time import utcnow
from app.modules.listings.models import Listing
from app.modules.media.models import MediaAsset
from app.modules.media.schemas import MediaAssetResponse

_MAX_IMAGE_DIMENSION = 1920


def _parse_media_uuid(media_id: str) -> str:
    try:
        return str(uuid.UUID(media_id.strip()))
    except (ValueError, AttributeError) as exc:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono pliku multimedialnego.") from exc


def _format_max_upload_size(max_bytes: int) -> str:
    if max_bytes >= 1024 * 1024:
        return f"{max_bytes // (1024 * 1024)} MB"
    return f"{max(1, max_bytes // 1024)} KB"


def _detect_magic_image_type(raw_bytes: bytes) -> str | None:
    """Inspect magic bytes to allow only genuine JPEG, PNG, or WebP files."""
    if len(raw_bytes) < 12:
        return None
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return "webp"
    return None


def media_to_response(asset: MediaAsset) -> MediaAssetResponse:
    return MediaAssetResponse(
        id=str(asset.id),
        owner_id=asset.owner_id,
        listing_id=asset.listing_id,
        mime_type=asset.mime_type,
        size_bytes=asset.size_bytes,
        width=asset.width,
        height=asset.height,
        sort_order=asset.sort_order,
        url=f"/api/v1/media/{asset.id}",
        created_at=asset.created_at,
    )


def _convert_to_clean_webp(raw_bytes: bytes) -> tuple[bytes, int, int]:
    """Decode, strip EXIF, resize within bounds, and re-encode as WebP."""
    if _detect_magic_image_type(raw_bytes) is None:
        raise unprocessable(
            ERR_MEDIA_INVALID_TYPE,
            "Dozwolone są wyłącznie obrazy JPEG, PNG lub WebP (zweryfikowane sygnaturą pliku).",
            {"file": "Nieobsługiwany format obrazu."},
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            normalized = ImageOps.exif_transpose(img)
            if normalized.mode not in ("RGB", "RGBA"):
                normalized = normalized.convert("RGBA" if "A" in normalized.getbands() else "RGB")
            normalized.thumbnail(
                (_MAX_IMAGE_DIMENSION, _MAX_IMAGE_DIMENSION), Image.Resampling.LANCZOS
            )
            width, height = normalized.size
            output = io.BytesIO()
            normalized.save(output, format="WEBP", quality=85, method=6)
            return output.getvalue(), width, height
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise unprocessable(
            ERR_MEDIA_INVALID_TYPE,
            "Nie udało się przetworzyć pliku graficznego.",
            {"file": "Uszkodzony lub niepoprawny plik obrazu."},
        ) from exc


async def upload_media_asset(
    db: Session,
    owner_id: int,
    file: UploadFile,
    cfg: Settings,
    listing_id: int | None = None,
    sort_order: int = 0,
) -> MediaAssetResponse:
    raw_bytes = await file.read(cfg.media_max_bytes + 1)
    if not raw_bytes:
        raise bad_request(ERR_MEDIA_INVALID_TYPE, "Przesłany plik jest pusty.")
    if len(raw_bytes) > cfg.media_max_bytes:
        raise unprocessable(
            ERR_MEDIA_TOO_LARGE,
            f"Maksymalny rozmiar pliku to {_format_max_upload_size(cfg.media_max_bytes)}.",
            {"file": "Plik przekracza dopuszczalny rozmiar."},
        )

    if listing_id is not None:
        listing = db.query(Listing).filter(Listing.id == listing_id).first()
        if listing is None:
            raise not_found(ERR_NOT_FOUND, "Nie znaleziono ogłoszenia.")
        if listing.author_id != owner_id:
            raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do dodania zdjęcia do tego ogłoszenia.")
        existing_count = db.query(MediaAsset).filter(MediaAsset.listing_id == listing_id).count()
        if existing_count >= cfg.media_max_per_listing:
            raise unprocessable(
                ERR_MEDIA_LIMIT_EXCEEDED,
                f"Ogłoszenie może mieć maksymalnie {cfg.media_max_per_listing} zdjęć.",
                {"listing_id": "Osiągnięto limit zdjęć dla ogłoszenia."},
            )

    webp_bytes, width, height = _convert_to_clean_webp(raw_bytes)
    media_id = str(uuid.uuid4())
    storage_key = f"db:{owner_id}/{media_id}.webp"

    asset = MediaAsset(
        id=media_id,
        owner_id=owner_id,
        listing_id=listing_id,
        storage_key=storage_key,
        mime_type="image/webp",
        size_bytes=len(webp_bytes),
        width=width,
        height=height,
        sort_order=max(0, sort_order),
        content=webp_bytes,
        created_at=utcnow(),
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return media_to_response(asset)


def get_media_bytes(db: Session, media_id: str, cfg: Settings) -> tuple[MediaAsset, bytes]:
    normalized_id = _parse_media_uuid(media_id)
    asset = (
        db.query(MediaAsset)
        .options(undefer(MediaAsset.content))
        .filter(MediaAsset.id == normalized_id)
        .first()
    )
    if asset is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono pliku multimedialnego.")
    if asset.content is not None:
        return asset, bytes(asset.content)
    storage = get_storage_backend(cfg)
    if not storage.exists(asset.storage_key):
        raise not_found(ERR_NOT_FOUND, "Plik multimedialny nie istnieje w bazie danych.")
    return asset, storage.read(asset.storage_key)


def delete_media_asset(
    db: Session,
    media_id: str,
    actor_id: int,
    is_admin: bool,
    cfg: Settings,
) -> dict[str, str]:
    normalized_id = _parse_media_uuid(media_id)
    asset = db.query(MediaAsset).filter(MediaAsset.id == normalized_id).first()
    if asset is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono pliku multimedialnego.")
    if asset.owner_id != actor_id and not is_admin:
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do usunięcia tego pliku.")

    storage_key = asset.storage_key
    db.delete(asset)
    db.commit()
    if storage_key and not storage_key.startswith("db:"):
        get_storage_backend(cfg).delete(storage_key)
    return {"status": "deleted", "id": normalized_id}


def delete_media_files(storage_keys: list[str], cfg: Settings) -> None:
    """Best-effort cleanup of legacy disk media files after cascading listing deletion."""
    disk_keys = [k for k in storage_keys if k and not k.startswith("db:")]
    if not disk_keys:
        return
    storage = get_storage_backend(cfg)
    for key in disk_keys:
        storage.delete(key)


def verify_owned_media(db: Session, owner_id: int, media_id: str) -> MediaAsset:
    normalized_id = _parse_media_uuid(media_id)
    asset = db.query(MediaAsset).filter(MediaAsset.id == normalized_id).first()
    if asset is None:
        raise not_found(ERR_NOT_FOUND, "Nie znaleziono pliku multimedialnego.")
    if asset.owner_id != owner_id:
        raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do użycia tego pliku.")
    return asset


def sync_listing_media(
    db: Session,
    owner_id: int,
    listing_id: int,
    media_ids: list[str],
    max_per_listing: int = 5,
) -> list[MediaAsset]:
    unique_ids = list(dict.fromkeys(_parse_media_uuid(mid) for mid in media_ids))
    if len(unique_ids) > max_per_listing:
        raise unprocessable(
            ERR_MEDIA_LIMIT_EXCEEDED,
            f"Ogłoszenie może mieć maksymalnie {max_per_listing} zdjęć.",
            {"media_ids": "Przekroczono limit zdjęć."},
        )

    current_attached = db.query(MediaAsset).filter(MediaAsset.listing_id == listing_id).all()
    for asset in current_attached:
        if str(asset.id) not in unique_ids:
            asset.listing_id = None

    if not unique_ids:
        return []

    assets_by_id = {
        str(row.id): row
        for row in db.query(MediaAsset).filter(MediaAsset.id.in_(unique_ids)).all()
    }

    attached: list[MediaAsset] = []
    for idx, media_id in enumerate(unique_ids):
        asset = assets_by_id.get(media_id)
        if asset is None:
            raise not_found(ERR_NOT_FOUND, "Nie znaleziono pliku multimedialnego.")
        if asset.owner_id != owner_id:
            raise forbidden(ERR_FORBIDDEN, "Brak uprawnień do użycia tego pliku.")
        if asset.listing_id is not None and asset.listing_id != listing_id:
            raise forbidden(ERR_FORBIDDEN, "Zdjęcie jest już przypisane do innego ogłoszenia.")
        asset.listing_id = listing_id
        asset.sort_order = idx
        attached.append(asset)
    return attached


def list_media_for_listings(
    db: Session, listing_ids: list[int]
) -> dict[int, list[MediaAssetResponse]]:
    if not listing_ids:
        return {}
    rows = (
        db.query(MediaAsset)
        .filter(MediaAsset.listing_id.in_(listing_ids))
        .order_by(MediaAsset.sort_order.asc(), MediaAsset.created_at.asc())
        .all()
    )
    grouped: dict[int, list[MediaAssetResponse]] = {lid: [] for lid in listing_ids}
    for row in rows:
        grouped[row.listing_id].append(media_to_response(row))
    return grouped
