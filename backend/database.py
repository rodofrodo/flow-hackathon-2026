import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://admin:secretpassword@localhost:5432/hackathon_db",
)
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(engine)

class Base(DeclarativeBase):
    pass