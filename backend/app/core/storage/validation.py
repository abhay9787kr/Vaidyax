from dataclasses import dataclass
from pathlib import Path

from fastapi import status

from app.core.exceptions import AppException

ALLOWED_MIME_TO_EXT: dict[str, str] = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
}

ALLOWED_EXT_TO_CANONICAL_MIME: dict[str, str] = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


@dataclass(frozen=True)
class ValidatedUpload:
    """Validated file metadata ready for storage."""

    safe_original_filename: str
    canonical_mime_type: str
    extension: str
    content: bytes


def _matches_magic_signature(content: bytes, canonical_mime: str) -> bool:
    if canonical_mime == "application/pdf":
        return content.startswith(b"%PDF-")
    if canonical_mime == "image/jpeg":
        return len(content) >= 3 and content[:3] == b"\xff\xd8\xff"
    if canonical_mime == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    return False


def sanitize_filename(raw_filename: str | None) -> str:
    """Return a display-only basename stripped of directory components."""
    if not raw_filename:
        return "document"
    # Strip any Windows or POSIX directory separators
    base = raw_filename.replace("\\", "/").split("/")[-1].strip()
    base = "".join(ch for ch in base if ch.isprintable() and ch not in {"\x00"})
    return base[:200] or "document"


def validate_upload_file(
    raw_filename: str | None,
    declared_mime_type: str | None,
    content: bytes,
    max_bytes: int,
) -> ValidatedUpload:
    """Validate extension, MIME type, size, and magic bytes for medical document uploads."""
    if not content:
        raise AppException(
            "Uploaded file is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="EMPTY_UPLOAD",
        )

    if len(content) > max_bytes:
        max_mb = round(max_bytes / (1024 * 1024), 1)
        raise AppException(
            f"File exceeds maximum allowed size of {max_mb} MB.",
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            error_code="FILE_TOO_LARGE",
        )

    safe_name = sanitize_filename(raw_filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXT_TO_CANONICAL_MIME:
        raise AppException(
            "Unsupported file format. Only PDF, JPG, JPEG, and PNG files are permitted.",
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="UNSUPPORTED_FILE_TYPE",
        )

    expected_mime = ALLOWED_EXT_TO_CANONICAL_MIME[ext]
    normalized_declared = (declared_mime_type or "").split(";")[0].strip().lower()
    if normalized_declared and normalized_declared != "application/octet-stream":
        mapped = ALLOWED_MIME_TO_EXT.get(normalized_declared)
        if mapped is None or ALLOWED_EXT_TO_CANONICAL_MIME[f".{mapped}"] != expected_mime:
            raise AppException(
                "Declared MIME type does not match the file extension.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="MIME_MISMATCH",
            )

    if not _matches_magic_signature(content, expected_mime):
        raise AppException(
            "File content signature does not match the declared document format.",
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="INVALID_FILE_SIGNATURE",
        )

    return ValidatedUpload(
        safe_original_filename=safe_name,
        canonical_mime_type=expected_mime,
        extension=ALLOWED_MIME_TO_EXT[expected_mime],
        content=content,
    )
