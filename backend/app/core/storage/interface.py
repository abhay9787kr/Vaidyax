from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class StoredObject:
    """Metadata returned after persisting a file in a storage backend."""

    storage_key: str
    byte_size: int
    sha256_checksum: str


class StorageBackend(ABC):
    """Abstract storage interface so local disk can later be swapped for object storage."""

    @abstractmethod
    def save(self, content: bytes, extension: str) -> StoredObject:
        """Persist raw bytes under a server-generated storage key."""

    @abstractmethod
    def read(self, storage_key: str) -> bytes:
        """Read bytes for a stored object."""

    @abstractmethod
    def delete(self, storage_key: str) -> bool:
        """Delete a stored object if it exists."""

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        """Return True if the storage key exists."""
