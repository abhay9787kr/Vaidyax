from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_SQLITE_PATH = BACKEND_DIR / "runtime" / "vaidyax.db"
PRODUCTION_ORIGINS = ["https://vaidyax.in", "https://www.vaidyax.in"]


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = Field(default="VaidyaX", alias="APP_NAME")
    app_env: str = Field(default="development", alias="APP_ENV")
    debug: bool = Field(default=True, alias="DEBUG")
    api_v1_prefix: str = Field(default="/api/v1", alias="API_V1_PREFIX")

    database_url: str = Field(
        default=f"sqlite:///{DEFAULT_SQLITE_PATH}",
        alias="DATABASE_URL",
    )
    jwt_secret_key: str = Field(
        default="vaidyax-dev-only-jwt-secret-change-in-production-2026",
        alias="JWT_SECRET_KEY",
    )
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_access_token_expire_minutes: int = Field(
        default=120, alias="JWT_ACCESS_TOKEN_EXPIRE_MINUTES"
    )
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")
    gemini_live_model: str = Field(
        default="gemini-3.8-live",
        alias="GEMINI_LIVE_MODEL",
    )
    gemini_live_api_version: str = Field(
        default="v1alpha",
        alias="GEMINI_LIVE_API_VERSION",
    )
    assistant_rate_limit_per_minute: int = Field(
        default=20, alias="ASSISTANT_RATE_LIMIT_PER_MINUTE"
    )
    booking_hold_minutes: int = Field(default=10, alias="BOOKING_HOLD_MINUTES")
    healthvault_storage_dir: str = Field(
        default=str(BACKEND_DIR / "runtime" / "healthvault_storage"),
        alias="HEALTHVAULT_STORAGE_DIR",
    )
    healthvault_max_upload_bytes: int = Field(
        default=10 * 1024 * 1024,
        alias="HEALTHVAULT_MAX_UPLOAD_BYTES",
    )
    allowed_origins: str = Field(
        default="http://localhost:5173",
        alias="ALLOWED_ORIGINS",
    )

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite paths against the backend directory."""
        url = self.database_url
        if url.startswith("sqlite:///./"):
            rel_path = url.removeprefix("sqlite:///./")
            abs_path = (BACKEND_DIR / rel_path).resolve()
            abs_path.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{abs_path}"
        if url == f"sqlite:///{DEFAULT_SQLITE_PATH}":
            DEFAULT_SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
        return url

    @property
    def is_sqlite(self) -> bool:
        """Return True when the configured database backend is SQLite."""
        return self.resolved_database_url.startswith("sqlite")

    @property
    def database_backend_name(self) -> str:
        """Human-readable database backend name."""
        url = self.resolved_database_url
        if url.startswith("sqlite"):
            return "sqlite"
        if url.startswith("postgresql"):
            return "postgresql"
        return url.split(":", 1)[0]

    @property
    def cors_origins(self) -> List[str]:
        """Parse comma-separated CORS origins; enforce explicit origins in production."""
        configured = [
            origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()
        ]
        if self.app_env.lower() == "production":
            return [o for o in configured if o != "*"] or PRODUCTION_ORIGINS
        return configured

    def validate_production_settings(self) -> None:
        """Fail fast if unsafe development defaults are used in production."""
        if self.app_env.lower() != "production":
            return
        if self.is_sqlite:
            raise RuntimeError(
                "Production environment cannot silently fall back to SQLite. Configure PostgreSQL DATABASE_URL."
            )
        if "dev-only" in self.jwt_secret_key or "change-me" in self.jwt_secret_key or len(self.jwt_secret_key) < 32:
            raise RuntimeError(
                "Production environment requires a strong, non-default JWT_SECRET_KEY (>= 32 characters)."
            )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
