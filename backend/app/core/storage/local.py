import hashlib
import uuid
from pathlib import Path

from app.core.storage.interface import StorageBackend, StoredObject


class LocalFilesystemStorage(StorageBackend):
    """Private local filesystem storage adapter with path-traversal protection."""

    def __init__(self, root_dir: str | Path) -> None:
        self.root_dir = Path(root_dir).resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)

    def _resolve_safe_path(self, storage_key: str) -> Path:
        if (
            not storage_key
            or "/" in storage_key
            or "\\" in storage_key
            or ".." in storage_key
            or storage_key.startswith(".")
        ):
            raise ValueError("Invalid storage key.")
        candidate = (self.root_dir / storage_key).resolve()
        if candidate.parent != self.root_dir:
            raise ValueError("Path traversal detected.")
        return candidate

    def save(self, content: bytes, extension: str) -> StoredObject:
        clean_ext = extension.lower().lstrip(".")
        if not clean_ext.isalnum():
            raise ValueError("Invalid file extension.")
        storage_key = f"{uuid.uuid4().hex}.{clean_ext}"
        target = self._resolve_safe_path(storage_key)
        checksum = hashlib.sha256(content).hexdigest()
        target.write_bytes(content)
        return StoredObject(
            storage_key=storage_key,
            byte_size=len(content),
            sha256_checksum=checksum,
        )

    def read(self, storage_key: str) -> bytes:
        target = self._resolve_safe_path(storage_key)
        if not target.is_file():
            raise FileNotFoundError(f"Stored object not found: {storage_key}")
        return target.read_bytes()

    def delete(self, storage_key: str) -> bool:
        target = self._resolve_safe_path(storage_key)
        if target.is_file():
            target.unlink()
            return True
        return False

    def exists(self, storage_key: str) -> bool:
        try:
            target = self._resolve_safe_path(storage_key)
        except ValueError:
            return False
        return target.is_file()
