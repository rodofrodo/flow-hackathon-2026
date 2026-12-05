from collections import defaultdict
from datetime import datetime, timezone
from typing import Literal
from sqlalchemy.orm import Session
from services.listing_service import not_expired

from core.config import settings
from core.exceptions import forbidden, not_found, unprocessable
from db import models
from levels import XP_REWARD_COMPLETE_MATCH
from schemas.catalog import UserSkillResponse
from schemas.listings import ListingFeedResponse
from schemas.matches import (
    AutoIncludedSkillOutput,
    MatchMessageOutput,
    MatchMessageRequest,
    MatchOfferedItemInput,
    MatchOfferedItemOutput,
    MatchProposeRequest,
    MatchRespondRequest,
    MatchResponse,
    MatchUpdateRequest,
)
from services.catalog_service import (
    get_user_skills_list,
    get_user_skills_map,
    validate_catalog_items_map,
)
from services.scoring_service import (
    compute_listing_data,
    get_active_boosts_map,
    load_listing_items_map,
)


def load_match_offered_map(
    db: Session,
    match_ids: list[int] | set[int],
) -> dict[int, list[tuple[models.MatchOfferedItem, models.CatalogItem]]]:
    if not match_ids:
        return {}
    rows = (
        db.query(models.MatchOfferedItem, models.CatalogItem)
        .join(models.CatalogItem, models.MatchOfferedItem.item_id == models.CatalogItem.id)
        .filter(models.MatchOfferedItem.match_id.in_(match_ids))
        .all()
    )
    grouped: dict[int, list[tuple[models.MatchOfferedItem, models.CatalogItem]]] = defaultdict(list)
    for moi, cat in rows:
        grouped[moi.match_id].append((moi, cat))
    return dict(grouped)


def load_match_messages_map(
    db: Session,
    match_ids: list[int] | set[int],
) -> dict[int, list[models.MatchMessage]]:
    if not match_ids:
        return {}
    rows = (
        db.query(models.MatchMessage)
        .filter(models.MatchMessage.match_id.in_(match_ids))
        .order_by(models.MatchMessage.created_at.asc(), models.MatchMessage.id.asc())
        .all()
    )
    grouped: dict[int, list[models.MatchMessage]] = defaultdict(list)
    for msg in rows:
        grouped[msg.match_id].append(msg)
    return dict(grouped)


def get_match_bundle(
    db: Session,
    match_id: int,
) -> tuple[models.Match, models.Listing, models.User, models.User]:
    row = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(models.Match.id == match_id)
        .first()
    )
    if not row:
        raise not_found("Nie znaleziono propozycji wymiany.")
    match, listing, author = row
    candidate = db.query(models.User).filter(models.User.id == match.candidate_user_id).first()
    if not candidate:
        raise not_found("Nie znaleziono kandydata dla tej propozycji.")
    return match, listing, author, candidate


def get_match_for_role(
    db: Session,
    match_id: int,
    user_id: int,
    role: Literal["candidate", "author"],
    forbidden_detail: str,
) -> tuple[models.Match, models.Listing, models.User, models.User]:
    match, listing, author, candidate = get_match_bundle(db, match_id)
    expected_id = candidate.id if role == "candidate" else author.id
    if expected_id != user_id:
        raise forbidden(forbidden_detail)
    return match, listing, author, candidate


def build_match_response(
    db: Session,
    match: models.Match,
    listing: models.Listing,
    author: models.User,
    candidate: models.User,
    candidate_skills: list[UserSkillResponse] | None = None,
    active_boosts: dict[int, models.SponsoredBoost] | None = None,
    listing_item_rows: list[tuple[models.ListingItem, models.CatalogItem]] | None = None,
    offered_rows: list[tuple[models.MatchOfferedItem, models.CatalogItem]] | None = None,
    msg_rows: list[models.MatchMessage] | None = None,
    xp_awarded: int = 0,
) -> MatchResponse:
    if candidate_skills is None:
        candidate_skills = get_user_skills_list(db, candidate.id)
    if active_boosts is None:
        active_boosts = get_active_boosts_map(db)
    if offered_rows is None:
        offered_rows = load_match_offered_map(db, [match.id]).get(match.id, [])
    if msg_rows is None:
        msg_rows = load_match_messages_map(db, [match.id]).get(match.id, [])

    offered_override = [(cat, moi.quantity) for moi, cat in offered_rows]
    listing_out, auto_skills = compute_listing_data(
        db=db,
        listing=listing,
        author=author,
        viewer=candidate,
        viewer_skills=candidate_skills,
        active_boosts_by_item=active_boosts,
        item_rows=listing_item_rows,
        offered_items_override=offered_override,
    )
    offered_out = [
        MatchOfferedItemOutput(
            catalog_item_id=cat.id,
            name=cat.name,
            quantity=moi.quantity,
            unit=cat.default_unit,
        )
        for moi, cat in offered_rows
    ]
    messages_out = [
        MatchMessageOutput(
            id=msg.id,
            sender=msg.sender_role,
            sender_name=msg.sender_name,
            text=msg.text,
            created_at=msg.created_at,
        )
        for msg in msg_rows
    ]

    return MatchResponse(
        id=match.id,
        listing_id=listing.id,
        listing_title=listing.title,
        author_name=author.name or author.email,
        candidate_user_id=candidate.id,
        candidate_name=candidate.name or candidate.email,
        candidate_reputation=candidate.reputation_score,
        candidate_distance_km=listing_out.author.distance_km,
        candidate_level=candidate.level,
        offered_items=offered_out,
        auto_included_skills=auto_skills,
        note=match.note or "",
        messages=messages_out,
        match_score=listing_out.match_score,
        score_breakdown=listing_out.score_breakdown,
        status=match.status,
        created_at=match.created_at,
        updated_at=match.updated_at,
        xp_awarded=xp_awarded,
    )


def _resolve_and_score_offer(
    db: Session,
    listing: models.Listing,
    author: models.User,
    candidate: models.User,
    offered_items_input: list[MatchOfferedItemInput] | None,
    existing_match_id: int | None = None,
) -> tuple[
    list[tuple[models.CatalogItem, float]],
    list[UserSkillResponse],
    dict[int, models.SponsoredBoost],
    ListingFeedResponse,
    list[AutoIncludedSkillOutput],
]:
    if offered_items_input is not None:
        offered_ids = {item.catalog_item_id for item in offered_items_input}
        cats = validate_catalog_items_map(db, offered_ids)
        offered_override = [(cats[item.catalog_item_id], item.quantity) for item in offered_items_input]
    else:
        existing_rows = (
            load_match_offered_map(db, [existing_match_id]).get(existing_match_id, [])
            if existing_match_id is not None
            else []
        )
        offered_override = [(cat, moi.quantity) for moi, cat in existing_rows]

    candidate_skills = get_user_skills_list(db, candidate.id)
    active_boosts = get_active_boosts_map(db)
    listing_out, auto_skills = compute_listing_data(
        db=db,
        listing=listing,
        author=author,
        viewer=candidate,
        viewer_skills=candidate_skills,
        active_boosts_by_item=active_boosts,
        offered_items_override=offered_override,
    )

    if len(offered_override) == 0 and len(auto_skills) == 0:
        raise unprocessable(
            "Wybierz co najmniej jeden zasób do wymiany lub aktywuj pasującą umiejętność w profilu."
        )

    return offered_override, candidate_skills, active_boosts, listing_out, auto_skills


def list_my_matches(db: Session, current_user: models.User) -> list[MatchResponse]:
    rows = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(models.Match.candidate_user_id == current_user.id)
        .order_by(models.Match.created_at.desc())
        .all()
    )
    if not rows:
        return []

    candidate_skills = get_user_skills_list(db, current_user.id)
    active_boosts = get_active_boosts_map(db)
    match_ids = [match.id for match, _, _ in rows]
    listing_ids = {listing.id for _, listing, _ in rows}

    listing_items_map = load_listing_items_map(db, listing_ids)
    offered_map = load_match_offered_map(db, match_ids)
    messages_map = load_match_messages_map(db, match_ids)

    return [
        build_match_response(
            db=db,
            match=match,
            listing=listing,
            author=author,
            candidate=current_user,
            candidate_skills=candidate_skills,
            active_boosts=active_boosts,
            listing_item_rows=listing_items_map.get(listing.id, []),
            offered_rows=offered_map.get(match.id, []),
            msg_rows=messages_map.get(match.id, []),
        )
        for match, listing, author in rows
    ]


def list_incoming_matches(db: Session, current_user: models.User) -> list[MatchResponse]:
    rows = (
        db.query(models.Match, models.Listing, models.User)
        .join(models.Listing, models.Match.listing_id == models.Listing.id)
        .join(models.User, models.Match.candidate_user_id == models.User.id)
        .filter(
            models.Listing.user_id == current_user.id,
            models.Match.status != "WITHDRAWN",
        )
        .order_by(models.Match.created_at.desc())
        .all()
    )
    if not rows:
        return []

    active_boosts = get_active_boosts_map(db)
    match_ids = [match.id for match, _, _ in rows]
    listing_ids = {listing.id for _, listing, _ in rows}
    candidate_ids = {candidate.id for _, _, candidate in rows}

    skills_map = get_user_skills_map(db, candidate_ids)
    listing_items_map = load_listing_items_map(db, listing_ids)
    offered_map = load_match_offered_map(db, match_ids)
    messages_map = load_match_messages_map(db, match_ids)

    return [
        build_match_response(
            db=db,
            match=match,
            listing=listing,
            author=current_user,
            candidate=candidate,
            candidate_skills=skills_map.get(candidate.id, []),
            active_boosts=active_boosts,
            listing_item_rows=listing_items_map.get(listing.id, []),
            offered_rows=offered_map.get(match.id, []),
            msg_rows=messages_map.get(match.id, []),
        )
        for match, listing, candidate in rows
    ]


def propose_match(
    db: Session,
    listing_id: int,
    current_user: models.User,
    data: MatchProposeRequest,
) -> MatchResponse:
    listing_row = (
        db.query(models.Listing, models.User)
        .join(models.User, models.Listing.user_id == models.User.id)
        .filter(
            models.Listing.id == listing_id,
            models.Listing.active.is_(True),
            not_expired(),
        )
        .first()
    )
    if not listing_row:
        raise not_found("Nie znaleziono aktywnego ogłoszenia.")
    listing, author = listing_row

    if listing.user_id == current_user.id:
        raise unprocessable("Nie możesz wysłać propozycji wymiany do własnego ogłoszenia.")

    existing = (
        db.query(models.Match)
        .filter(
            models.Match.listing_id == listing_id,
            models.Match.candidate_user_id == current_user.id,
            models.Match.status.in_(["PENDING", "ACCEPTED"]),
        )
        .first()
    )
    if existing:
        raise unprocessable("Wysłałeś już aktywną propozycję wymiany dla tego ogłoszenia.")

    offered_override, candidate_skills, active_boosts, listing_out, _ = _resolve_and_score_offer(
        db=db,
        listing=listing,
        author=author,
        candidate=current_user,
        offered_items_input=data.offered_items,
    )

    match = models.Match(
        listing_id=listing.id,
        candidate_user_id=current_user.id,
        note=data.note.strip()[: settings.max_note_length],
        match_score=listing_out.match_score,
        status="PENDING",
    )
    db.add(match)
    db.flush()

    db.add(models.MatchMember(match_id=match.id, listing_id=listing.id, accepted=False))
    for cat, qty in offered_override:
        db.add(models.MatchOfferedItem(match_id=match.id, item_id=cat.id, quantity=qty))

    db.commit()
    db.refresh(match)
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=current_user,
        candidate_skills=candidate_skills,
        active_boosts=active_boosts,
    )


def update_match(
    db: Session,
    match_id: int,
    current_user: models.User,
    data: MatchUpdateRequest,
) -> MatchResponse:
    match, listing, author, candidate = get_match_for_role(
        db, match_id, current_user.id, "candidate", "Możesz edytować tylko własną propozycję."
    )
    if match.status != "PENDING":
        raise unprocessable("Można edytować tylko propozycję oczekującą na decyzję.")

    offered_override, candidate_skills, active_boosts, listing_out, _ = _resolve_and_score_offer(
        db=db,
        listing=listing,
        author=author,
        candidate=candidate,
        offered_items_input=data.offered_items,
        existing_match_id=match.id,
    )

    if data.offered_items is not None:
        db.query(models.MatchOfferedItem).filter(
            models.MatchOfferedItem.match_id == match.id
        ).delete()
        for cat, qty in offered_override:
            db.add(models.MatchOfferedItem(match_id=match.id, item_id=cat.id, quantity=qty))

    if data.note is not None:
        match.note = data.note.strip()[: settings.max_note_length]
    match.match_score = listing_out.match_score
    match.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(match)
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        candidate_skills=candidate_skills,
        active_boosts=active_boosts,
    )


def delete_match(
    db: Session,
    match_id: int,
    current_user: models.User,
) -> dict[str, str | int]:
    match, _, _, _ = get_match_for_role(
        db, match_id, current_user.id, "candidate", "Możesz usunąć tylko własną propozycję."
    )
    if match.status in ("PENDING", "ACCEPTED"):
        raise unprocessable("Najpierw wycofaj aktywną propozycję, zanim usuniesz ją z listy.")

    db.query(models.MatchMessage).filter(models.MatchMessage.match_id == match.id).delete()
    db.query(models.MatchOfferedItem).filter(models.MatchOfferedItem.match_id == match.id).delete()
    db.query(models.MatchMember).filter(models.MatchMember.match_id == match.id).delete()
    db.delete(match)
    db.commit()
    return {"status": "deleted", "id": match_id}


def send_candidate_message(
    db: Session,
    match_id: int,
    current_user: models.User,
    data: MatchMessageRequest,
) -> MatchResponse:
    match, listing, author, candidate = get_match_for_role(
        db,
        match_id,
        current_user.id,
        "candidate",
        "Brak uprawnień do wysłania wiadomości w tej propozycji.",
    )
    if match.status not in ("PENDING", "ACCEPTED"):
        raise unprocessable("Wątek wiadomości jest zamknięty dla tego statusu propozycji.")

    text_msg = data.message.strip()
    if not text_msg:
        raise unprocessable("Wpisz treść wiadomości przed wysłaniem.")

    db.add(
        models.MatchMessage(
            match_id=match.id,
            sender_user_id=current_user.id,
            sender_role="candidate",
            sender_name=current_user.name or current_user.email,
            text=text_msg,
        )
    )
    db.commit()
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
    )


def withdraw_match(
    db: Session,
    match_id: int,
    current_user: models.User,
) -> MatchResponse:
    match, listing, author, candidate = get_match_for_role(
        db, match_id, current_user.id, "candidate", "Możesz wycofać tylko własną propozycję."
    )
    if match.status not in ("PENDING", "ACCEPTED"):
        raise unprocessable("Nie można wycofać propozycji w bieżącym statusie.")

    match.status = "WITHDRAWN"
    match.updated_at = datetime.now(timezone.utc)
    db.commit()
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
    )


def complete_match(
    db: Session,
    match_id: int,
    current_user: models.User,
) -> MatchResponse:
    match, listing, author, candidate = get_match_for_role(
        db,
        match_id,
        current_user.id,
        "candidate",
        "Brak uprawnień do aktualizacji tej propozycji.",
    )
    if match.status != "ACCEPTED":
        raise unprocessable("Można zakończyć tylko zaakceptowaną wymianę.")

    match.status = "COMPLETED"
    match.updated_at = datetime.now(timezone.utc)
    author.xp = (author.xp or 0) + XP_REWARD_COMPLETE_MATCH
    candidate.xp = (candidate.xp or 0) + XP_REWARD_COMPLETE_MATCH
    db.commit()
    db.refresh(candidate)
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        xp_awarded=XP_REWARD_COMPLETE_MATCH,
    )


def respond_to_match(
    db: Session,
    match_id: int,
    current_user: models.User,
    data: MatchRespondRequest,
) -> MatchResponse:
    match, listing, author, candidate = get_match_for_role(
        db,
        match_id,
        current_user.id,
        "author",
        "Tylko autor ogłoszenia może odpowiadać na otrzymane propozycje.",
    )

    clean_msg = data.message.strip()
    xp_awarded = 0
    if data.action == "REPLY":
        if not clean_msg:
            raise unprocessable("Wpisz odpowiedź przed wysłaniem.")
    elif data.action == "ACCEPT":
        if match.status != "PENDING":
            raise unprocessable("Można zaakceptować tylko oczekującą propozycję.")
        match.status = "ACCEPTED"
        db.query(models.MatchMember).filter(models.MatchMember.match_id == match.id).update(
            {"accepted": True}
        )
    elif data.action == "REJECT":
        if match.status not in ("PENDING", "ACCEPTED"):
            raise unprocessable("Nie można odrzucić propozycji w bieżącym statusie.")
        match.status = "REJECTED"
        db.query(models.MatchMember).filter(models.MatchMember.match_id == match.id).update(
            {"accepted": False}
        )
    elif data.action == "COMPLETE":
        if match.status != "ACCEPTED":
            raise unprocessable("Można zakończyć tylko zaakceptowaną wymianę.")
        match.status = "COMPLETED"
        author.xp = (author.xp or 0) + XP_REWARD_COMPLETE_MATCH
        candidate.xp = (candidate.xp or 0) + XP_REWARD_COMPLETE_MATCH
        xp_awarded = XP_REWARD_COMPLETE_MATCH

    if clean_msg:
        db.add(
            models.MatchMessage(
                match_id=match.id,
                sender_user_id=current_user.id,
                sender_role="author",
                sender_name=current_user.name or current_user.email,
                text=clean_msg,
            )
        )

    match.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(author)
    return build_match_response(
        db=db,
        match=match,
        listing=listing,
        author=author,
        candidate=candidate,
        xp_awarded=xp_awarded,
    )
