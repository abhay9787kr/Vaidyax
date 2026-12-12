from dataclasses import dataclass
import logging
from typing import Dict, Iterable, Optional, Set

from fastapi import WebSocket

from app.modules.realtime.schemas import InventoryUpdatedEvent

logger = logging.getLogger("vaidyax.realtime")


@dataclass
class ConnectionMeta:
    user_id: int
    role: str
    hospital_id: Optional[int] = None


class InventoryConnectionManager:
    """In-memory WebSocket connection manager for a single backend process.

    Supports both inventory updates and role-scoped CareGrid ambulance events.
    Note: Multi-worker or multi-instance deployments require a shared pub/sub broker (e.g., Redis).
    """

    def __init__(self) -> None:
        self._connections: Dict[WebSocket, ConnectionMeta] = {}

    @property
    def active_count(self) -> int:
        return len(self._connections)

    async def connect(
        self,
        websocket: WebSocket,
        user_id: int,
        role: str = "patient",
        hospital_id: Optional[int] = None,
    ) -> None:
        await websocket.accept()
        self._connections[websocket] = ConnectionMeta(
            user_id=user_id,
            role=role,
            hospital_id=hospital_id,
        )
        logger.info(
            "WebSocket connected (user_id=%s, role=%s, active=%s)",
            user_id,
            role,
            self.active_count,
        )

    def disconnect(self, websocket: WebSocket) -> None:
        meta = self._connections.pop(websocket, None)
        if meta is not None:
            logger.info(
                "WebSocket disconnected (user_id=%s, role=%s, active=%s)",
                meta.user_id,
                meta.role,
                self.active_count,
            )

    async def broadcast_event(self, event: InventoryUpdatedEvent) -> int:
        """Broadcast a validated inventory event to all connected clients, pruning broken sockets."""
        return await self.broadcast_json(event.model_dump(mode="json"))

    async def broadcast_json(
        self,
        payload: dict,
        *,
        allowed_roles: Optional[Set[str]] = None,
        target_user_ids: Optional[Iterable[int]] = None,
        hospital_id: Optional[int] = None,
    ) -> int:
        """Broadcast a JSON payload to authorized connected clients, pruning broken sockets."""
        if not self._connections:
            return 0

        target_set = set(target_user_ids) if target_user_ids is not None else None
        stale_sockets = []
        sent_count = 0

        for ws, meta in list(self._connections.items()):
            if allowed_roles is not None or target_set is not None or hospital_id is not None:
                role_ok = allowed_roles is not None and meta.role in allowed_roles
                user_ok = target_set is not None and meta.user_id in target_set
                hosp_ok = (
                    hospital_id is not None
                    and meta.role == "hospital_admin"
                    and meta.hospital_id == hospital_id
                )
                if not (role_ok or user_ok or hosp_ok):
                    continue

            try:
                await ws.send_json(payload)
                sent_count += 1
            except Exception:
                stale_sockets.append(ws)

        for ws in stale_sockets:
            self.disconnect(ws)

        return sent_count


inventory_manager = InventoryConnectionManager()
