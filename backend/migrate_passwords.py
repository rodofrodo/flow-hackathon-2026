"""Jednorazowo: hashuje hasła zapisane otwartym tekstem. Uruchom z folderu backend."""
from core.security import hash_password
from db import models
from db.database import SessionLocal

with SessionLocal() as db:
    changed = 0
    for user in db.query(models.User).all():
        if not user.password_hash.startswith("scrypt$"):
            user.password_hash = hash_password(user.password_hash)
            changed += 1
    db.commit()
    print(f"Zahashowano hasła: {changed}")