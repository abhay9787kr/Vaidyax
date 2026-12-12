from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class InventoryBedPayload(BaseModel):
    """Minimal bed inventory state broadcast on updates (never contains patient data)."""

    bed_id: int
    category: str
    total_beds: int
    occupied_beds: int
    available_beds: int
    availability_status: str
    last_updated: datetime


class InventoryUpdatedEvent(BaseModel):
    """Structured WebSocket event published after a committed inventory update."""

    type: Literal["inventory.updated"] = "inventory.updated"
    event_id: str
    timestamp: datetime
    hospital_id: int
    bed_inventory: InventoryBedPayload
    data_source: Literal["synthetic_demo"] = "synthetic_demo"


class RealtimeTicketResponse(BaseModel):
    """Short-lived, single-use WebSocket handshake ticket."""

    ticket: str
    expires_in_seconds: int
