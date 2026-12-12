from app.config import get_settings
from app.core.storage.interface import StorageBackend
from app.core.storage.local import LocalFilesystemStorage


def get_storage_backend() -> StorageBackend:
    """Return configured storage adapter."""
    settings = get_settings()
    return LocalFilesystemStorage(settings.healthvault_storage_dir)
