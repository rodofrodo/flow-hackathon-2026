from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from core.security import get_current_user
from db import models
from db.database import get_db
from schemas.matches import (
    MatchMessageRequest,
    MatchProposeRequest,
    MatchRespondRequest,
    MatchResponse,
    MatchUpdateRequest,
)
from services import match_service

router = APIRouter(prefix="/api/v1/matches", tags=["matches"])


@router.get("", response_model=list[MatchResponse])
def list_my_matches(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.list_my_matches(db, current_user)


@router.get("/incoming", response_model=list[MatchResponse])
def list_incoming_matches(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.list_incoming_matches(db, current_user)


@router.post(
    "/{listing_id}/propose",
    response_model=MatchResponse,
    status_code=status.HTTP_201_CREATED,
)
def propose_match(
    listing_id: int,
    data: MatchProposeRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.propose_match(db, listing_id, current_user, data)


@router.put("/{match_id}", response_model=MatchResponse)
def update_match(
    match_id: int,
    data: MatchUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.update_match(db, match_id, current_user, data)


@router.delete("/{match_id}")
def delete_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.delete_match(db, match_id, current_user)


@router.post("/{match_id}/message", response_model=MatchResponse)
def send_candidate_message(
    match_id: int,
    data: MatchMessageRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.send_candidate_message(db, match_id, current_user, data)


@router.post("/{match_id}/withdraw", response_model=MatchResponse)
def withdraw_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.withdraw_match(db, match_id, current_user)


@router.post("/{match_id}/complete", response_model=MatchResponse)
def complete_match(
    match_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.complete_match(db, match_id, current_user)


@router.post("/{match_id}/respond", response_model=MatchResponse)
def respond_to_match(
    match_id: int,
    data: MatchRespondRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return match_service.respond_to_match(db, match_id, current_user, data)
