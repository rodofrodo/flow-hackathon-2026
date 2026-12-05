from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from core.security import get_current_user
from db import models
from db.database import get_db
from schemas.catalog import CatalogItemResponse, UpdateSkillsRequest, UserSkillResponse
from services import catalog_service

router = APIRouter(prefix="/api/v1", tags=["catalog"])


@router.get("/catalog-items", response_model=list[CatalogItemResponse])
def list_catalog_items(
    type: str | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return catalog_service.list_catalog_items(db, item_type=type, query_text=q)


@router.get("/users/me/skills", response_model=list[UserSkillResponse])
def get_my_skills(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return catalog_service.get_user_skills_list(db, current_user.id)


@router.put("/users/me/skills", response_model=list[UserSkillResponse])
def update_my_skills(
    data: UpdateSkillsRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return catalog_service.update_user_skills(db, current_user.id, data)
