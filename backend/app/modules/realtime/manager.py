import logging
from typing import Dict

from fastapi import WebSocket

from app.modules.realtime.schemas import InventoryUpdatedEvent

logger = logging.getLogger("vaidyax.realtime")


class InventoryConnectionManager:
    """In-memory WebSocket connection manager for a single backend process.

    Note: Multi-worker or multi-instance deployments require a shared pub/sub broker (e.g., Redis).
    """

    def __init__(self) -> None:
        self._connections: Dict[WebSocket, int] = {}

    @property
    def active_count(self) -> int:
        return len(self._connections)

    async def connect(self, websocket: WebSocket, user_id: int) -> None:
        await websocket.accept()
        self._connections[websocket] = user_id
        logger.info("WebSocket connected (user_id=%s, active=%s)", user_id, self.active_count)

    def disconnect(self, websocket: WebSocket) -> None:
        user_id = self._connections.pop(websocket, None)
        if user_id is not None:
            logger.info("WebSocket disconnected (user_id=%s, active=%s)", user_id, self.active_count)

    async def broadcast_event(self, event: InventoryUpdatedEvent) -> int:
        """Broadcast a validated inventory event to all connected clients, pruning broken sockets."""
        if not self._connections:
            return 0

        payload = event.model_dump(mode="json")
        stale_sockets = []
        sent_count = 0

        for ws in list(self._connections.keys()):
            try:
                await ws.send_json(payload)
                sent_count += 1
            except Exception:
                stale_sockets.append(ws)

        for ws in stale_sockets:
            self.disconnect(ws)

        return sent_count


inventory_manager = InventoryConnectionManager()
