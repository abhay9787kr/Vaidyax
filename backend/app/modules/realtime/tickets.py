import secrets
import threading
import time
from dataclasses import dataclass
from typing import Dict, Optional

DEFAULT_TICKET_TTL_SECONDS = 45
MAX_ACTIVE_TICKETS = 2000


@dataclass(frozen=True)
class TicketRecord:
    user_id: int
    role: str
    expires_at: float


class WebSocketTicketStore:
    """In-memory single-use, short-lived WebSocket ticket store (single-process).

    Note: Multi-worker production deployments require a shared store such as Redis.
    """

    def __init__(self, ttl_seconds: int = DEFAULT_TICKET_TTL_SECONDS) -> None:
        self._ttl_seconds = ttl_seconds
        self._lock = threading.Lock()
        self._tickets: Dict[str, TicketRecord] = {}

    def _prune_expired(self, now: float) -> None:
        expired = [key for key, rec in self._tickets.items() if rec.expires_at <= now]
        for key in expired:
            del self._tickets[key]

    def issue(self, user_id: int, role: str, ttl_seconds: Optional[int] = None) -> tuple[str, int]:
        ttl = ttl_seconds if ttl_seconds is not None else self._ttl_seconds
        now = time.monotonic()
        ticket = secrets.token_urlsafe(32)
        with self._lock:
            self._prune_expired(now)
            if len(self._tickets) >= MAX_ACTIVE_TICKETS:
                oldest_key = next(iter(self._tickets))
                del self._tickets[oldest_key]
            self._tickets[ticket] = TicketRecord(
                user_id=user_id,
                role=role,
                expires_at=now + ttl,
            )
        return ticket, ttl

    def consume(self, ticket: Optional[str]) -> Optional[TicketRecord]:
        if not ticket:
            return None
        now = time.monotonic()
        with self._lock:
            record = self._tickets.pop(ticket, None)
            self._prune_expired(now)
        if record is None or record.expires_at <= now:
            return None
        return record


ws_ticket_store = WebSocketTicketStore()
