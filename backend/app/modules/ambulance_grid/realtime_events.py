"""Role-scoped WebSocket event publishing for VaidyaX Ambulance Grid."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Iterable, Optional, Set

from app.modules.realtime.manager import inventory_manager

DISPATCHER_ROLES: Set[str] = {"platform_admin", "hospital_admin"}


async def publish_ambulance_event(
    event_type: str,
    *,
    is_simulation: bool,
    payload: dict,
    target_user_ids: Optional[Iterable[int]] = None,
    hospital_id: Optional[int] = None,
    include_all_dispatchers: bool = True,
) -> int:
    """Publish a structured Ambulance Grid WebSocket event via the shared realtime manager."""
    envelope = {
        "type": event_type,
        "event_id": str(uuid.uuid4()),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "is_simulation": is_simulation,
        "data_source": "synthetic_demo" if is_simulation else "live_fleet",
        **payload,
    }
    allowed_roles: Optional[Set[str]] = set(DISPATCHER_ROLES) if include_all_dispatchers else None
    if is_simulation and allowed_roles is not None:
        # Simulation events can also be observed on the command centre by doctors/patients in demo mode
        allowed_roles.update({"doctor", "patient"})

    return await inventory_manager.broadcast_json(
        envelope,
        allowed_roles=allowed_roles,
        target_user_ids=target_user_ids,
        hospital_id=hospital_id,
    )
