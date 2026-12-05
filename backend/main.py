from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from core.config import settings
from db.database import Base, SessionLocal, engine
from db.seed import ensure_schema_columns, seed_initial_data
from routers import ALL_ROUTERS


def create_app(
    db_engine: Engine | None = None,
    session_factory: sessionmaker | None = None,
    enable_seed: bool = True,
) -> FastAPI:
    active_engine = db_engine or engine
    active_session_factory = session_factory or SessionLocal

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if enable_seed:
            Base.metadata.create_all(bind=active_engine)
            ensure_schema_columns(active_engine)
            db = active_session_factory()
            try:
                seed_initial_data(db)
            finally:
                db.close()
        yield

    application = FastAPI(title="Lokalna Wymiana & Barter API", lifespan=lifespan)

    application.add_middleware(
        CORSMiddleware,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    for router in ALL_ROUTERS:
        application.include_router(router)

    return application


app = create_app()
