from pathlib import Path
from typing import Protocol

from app.core.config import Settings


class StorageBackend(Protocol):
    """Abstract storage interface allowing seamless swap from local disk to S3."""

    def save(self, key: str, data: bytes) -> None: ...

    def read(self, key: str) -> bytes: ...

    def delete(self, key: str) -> None: ...

    def exists(self, key: str) -> bool: ...


class LocalDiskStorage:
    """Local filesystem storage backend for development and single-node MVP."""

    def __init__(self, base_dir: Path | str):
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _resolve_path(self, key: str) -> Path:
        clean_key = key.lstrip("/\\")
        target = (self.base_dir / clean_key).resolve()
        if target != self.base_dir and self.base_dir not in target.parents:
            raise ValueError("Niedozwolona ścieżka zapisu pliku.")
        return target

    def save(self, key: str, data: bytes) -> None:
        target = self._resolve_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def read(self, key: str) -> bytes:
        target = self._resolve_path(key)
        return target.read_bytes()

    def delete(self, key: str) -> None:
        target = self._resolve_path(key)
        if target.exists():
            target.unlink()

    def exists(self, key: str) -> bool:
        return self._resolve_path(key).is_file()


def get_storage_backend(cfg: Settings) -> StorageBackend:
    return LocalDiskStorage(cfg.media_storage_dir)
