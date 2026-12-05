from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from db.database import get_db
from schemas.boosts import BoostCreateRequest, BoostResponse
from services import boost_service

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


@router.post(
    "/boosts",
    response_model=BoostResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_boost(data: BoostCreateRequest, db: Session = Depends(get_db)):
    return boost_service.create_boost(db, data)
