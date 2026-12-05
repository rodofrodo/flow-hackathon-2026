from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import models
import schemas
from database import Base, SessionLocal, engine
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer_scheme = HTTPBearer(auto_error=False)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.User:
    prefix = "user_token_"
    if credentials is None or not credentials.credentials.startswith(prefix):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Brak nagłówka Authorization: Bearer user_token_<id>",
        )

    raw_id = credentials.credentials.removeprefix(prefix)
    if not raw_id.isdigit():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Niepoprawne ID w tokenie",
        )

    user = db.query(models.User).filter(models.User.id == int(raw_id)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Użytkownik nie istnieje",
        )
    return user


@app.get("/api/test-all")
def test_all(db: Session = Depends(get_db)):
    try:
        result = db.execute(text("SELECT 1")).scalar()
        return {
            "backend": "OK",
            "database": "OK" if result == 1 else "BŁĄD",
            "message": "Połączenie Backend + PostgreSQL działa!",
        }
    except Exception as e:
        return {"backend": "OK", "database": "BŁĄD", "error": str(e)}


@app.get("/")
def root():
    return {"status": "ok", "message": "API działa! Wejdź na /docs lub /api/test-all"}


# --- 1. AUTH ---
@app.post(
    "/api/v1/auth/register",
    response_model=schemas.UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(data: schemas.RegisterRequest, db: Session = Depends(get_db)):
    normalized_email = data.email.strip().lower()
    if db.query(models.User).filter(models.User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Użytkownik z takim e-mailem już istnieje.",
        )

    if data.skill_ids:
        existing_items = {
            row.id
            for row in db.query(models.CatalogItem.id)
            .filter(models.CatalogItem.id.in_(set(data.skill_ids)))
            .all()
        }
        missing = set(data.skill_ids) - existing_items
        if missing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Nieznane item_id w catalog_items: {sorted(missing)}",
            )

    user = models.User(
        email=normalized_email,
        password_hash=data.password,
        name=data.name,
        community=data.community.strip(),
        is_producer=data.is_producer,
    )
    db.add(user)
    db.flush()

    for item_id in set(data.skill_ids):
        db.add(models.UserSkill(user_id=user.id, item_id=item_id))

    db.commit()
    db.refresh(user)
    return user


@app.post("/api/v1/auth/login", response_model=schemas.TokenResponse)
def login(data: schemas.LoginRequest, db: Session = Depends(get_db)):
    normalized_email = data.email.strip().lower()
    user = (
        db.query(models.User)
        .filter(
            models.User.email == normalized_email,
            models.User.password_hash == data.password,
        )
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Niepoprawny e-mail lub hasło.",
        )

    return schemas.TokenResponse(
        access_token=f"user_token_{user.id}",
        user_id=user.id,
    )


# --- 2. USER SKILLS ---
@app.get("/api/v1/users/me/skills", response_model=list[schemas.CatalogItemResponse])
def get_my_skills(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skills = (
        db.query(models.CatalogItem)
        .join(models.UserSkill, models.UserSkill.item_id == models.CatalogItem.id)
        .filter(models.UserSkill.user_id == current_user.id)
        .all()
    )
    return skills


@app.put("/api/v1/users/me/skills", response_model=list[schemas.CatalogItemResponse])
def update_my_skills(
    data: schemas.UpdateSkillsRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    unique_ids = set(data.item_ids)
    if unique_ids:
        found_ids = {
            row.id
            for row in db.query(models.CatalogItem.id)
            .filter(models.CatalogItem.id.in_(unique_ids))
            .all()
        }
        missing = unique_ids - found_ids
        if missing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Nieznane item_id w catalog_items: {sorted(missing)}",
            )

    db.query(models.UserSkill).filter(
        models.UserSkill.user_id == current_user.id
    ).delete()

    for item_id in unique_ids:
        db.add(models.UserSkill(user_id=current_user.id, item_id=item_id))

    db.commit()

    return (
        db.query(models.CatalogItem)
        .join(models.UserSkill, models.UserSkill.item_id == models.CatalogItem.id)
        .filter(models.UserSkill.user_id == current_user.id)
        .all()
    )


# --- 3. LISTINGS ---
@app.post(
    "/api/v1/listings",
    response_model=schemas.ListingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_listing(
    data: schemas.ListingCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.items:
        item_ids = {item.item_id for item in data.items}
        found_ids = {
            row.id
            for row in db.query(models.CatalogItem.id)
            .filter(models.CatalogItem.id.in_(item_ids))
            .all()
        }
        missing = item_ids - found_ids
        if missing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Nieznane item_id w catalog_items: {sorted(missing)}",
            )

    listing = models.Listing(
        user_id=current_user.id,
        title=data.title.strip(),
        description=data.description,
        time_mode=data.time_mode,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
        active=True,
    )
    db.add(listing)
    db.flush()

    for item in data.items:
        db.add(
            models.ListingItem(
                listing_id=listing.id,
                item_id=item.item_id,
                side=item.side,
            )
        )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplikat pozycji (listing_id, item_id, side).",
        )

    db.refresh(listing)
    return listing


# --- 4. ADMIN BOOSTS ---
@app.post(
    "/api/v1/admin/boosts",
    response_model=schemas.BoostResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_boost(data: schemas.BoostCreateRequest, db: Session = Depends(get_db)):
    item = (
        db.query(models.CatalogItem)
        .filter(models.CatalogItem.id == data.item_id)
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Podany item_id nie istnieje w catalog_items.",
        )

    boost = models.SponsoredBoost(
        item_id=data.item_id,
        sponsor_name=data.sponsor_name.strip(),
        multiplier=data.multiplier,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
    )
    db.add(boost)
    db.commit()
    db.refresh(boost)
    return boost