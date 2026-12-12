from pathlib import Path

from fastapi import APIRouter, Response, status

from app.config import get_settings
from app.database.session import check_database_connection
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Application liveness check")
def get_health() -> HealthResponse:
    """Return structured application and database connectivity status."""
    settings = get_settings()
    db_ok = check_database_connection()
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        service=settings.app_name,
        environment=settings.app_env,
        version="0.1.0",
        database="connected" if db_ok else "disconnected",
    )


@router.get("/ready", response_model=HealthResponse, summary="Application readiness check")
def get_readiness(response: Response) -> HealthResponse:
    """Verify database connectivity and HealthVault storage directory readiness."""
    settings = get_settings()
    db_ok = check_database_connection()
    storage_ok = False
    try:
        storage_path = Path(settings.healthvault_storage_dir)
        storage_path.mkdir(parents=True, exist_ok=True)
        storage_ok = storage_path.is_dir()
    except OSError:
        storage_ok = False

    ready = db_ok and storage_ok
    if not ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthResponse(
        status="ok" if ready else "unavailable",
        service=settings.app_name,
        environment=settings.app_env,
        version="0.1.0",
        database="connected" if db_ok else "disconnected",
    )
