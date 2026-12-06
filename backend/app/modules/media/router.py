from fastapi import APIRouter, File, Form, Response, UploadFile, status

from app.core.deps import AppSettings, CurrentUser, DbSession
from app.core.enums import UserRole
from app.modules.media import service
from app.modules.media.schemas import MediaAssetResponse

router = APIRouter(prefix="/api/v1/media", tags=["media"])


@router.post("/upload", response_model=MediaAssetResponse, status_code=status.HTTP_201_CREATED)
async def upload_media(
    current_user: CurrentUser,
    cfg: AppSettings,
    db: DbSession,
    file: UploadFile = File(...),
    listing_id: int | None = Form(default=None),
    sort_order: int = Form(default=0, ge=0, le=32767),
):
    return await service.upload_media_asset(
        db=db,
        owner_id=current_user.id,
        file=file,
        cfg=cfg,
        listing_id=listing_id,
        sort_order=sort_order,
    )


@router.get("/{media_id}")
def get_media(media_id: str, cfg: AppSettings, db: DbSession):
    asset, content = service.get_media_bytes(db, media_id, cfg)
    return Response(
        content=content,
        media_type=asset.mime_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.delete("/{media_id}")
def delete_media(
    media_id: str,
    current_user: CurrentUser,
    cfg: AppSettings,
    db: DbSession,
):
    return service.delete_media_asset(
        db=db,
        media_id=media_id,
        actor_id=current_user.id,
        is_admin=current_user.role == UserRole.ADMIN.value,
        cfg=cfg,
    )
