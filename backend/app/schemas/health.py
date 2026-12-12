from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Structured health-check response."""

    status: Literal["ok", "degraded"]
    service: str
    environment: str
    version: str
    database: Literal["connected", "disconnected"]
