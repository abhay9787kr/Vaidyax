from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status

from app.api.dependencies import get_current_user
from app.core.exceptions import AppException
from app.database.session import SessionLocal
from app.models.user import User
from app.modules.realtime.manager import inventory_manager
from app.modules.realtime.schemas import RealtimeTicketResponse
from app.modules.realtime.tickets import ws_ticket_store
from app.repositories.user_repository import UserRepository
from app.schemas.common import ApiResponse

router = APIRouter(tags=["Realtime"])
rest_router = APIRouter(prefix="/realtime", tags=["Realtime"])

ALLOWED_WS_ROLES = {"patient", "doctor", "hospital_admin", "platform_admin", "driver"}


@rest_router.post(
    "/ticket",
    response_model=ApiResponse[RealtimeTicketResponse],
    summary="Issue a short-lived, single-use WebSocket ticket",
)
def issue_websocket_ticket(
    current_user: User = Depends(get_current_user),
) -> ApiResponse[RealtimeTicketResponse]:
    """Issue a 45-second, single-use ticket bound to the authenticated user."""
    if current_user.role not in ALLOWED_WS_ROLES:
        raise AppException(
            "Your role is not permitted to subscribe to inventory updates.",
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="FORBIDDEN",
        )
    ticket, ttl = ws_ticket_store.issue(user_id=current_user.id, role=current_user.role)
    return ApiResponse(
        message="Single-use WebSocket ticket issued.",
        data=RealtimeTicketResponse(ticket=ticket, expires_in_seconds=ttl),
    )


def _consume_and_verify_ticket(ticket: str | None) -> tuple[int, str, int | None] | None:
    """Consume a single-use ticket and verify the bound user is still active and authorized."""
    record = ws_ticket_store.consume(ticket)
    if record is None or record.role not in ALLOWED_WS_ROLES:
        return None

    with SessionLocal() as db:
        user = UserRepository(db).get_by_id(record.user_id)
        if user is None or not user.is_active or user.role not in ALLOWED_WS_ROLES:
            return None
        return (user.id, user.role, user.hospital_id)


@router.websocket("/ws/v1/inventory")
async def inventory_websocket(
    websocket: WebSocket,
    ticket: str | None = Query(default=None),
) -> None:
    """Authenticated WebSocket stream using a short-lived, single-use ticket."""
    verified = _consume_and_verify_ticket(ticket)
    if verified is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    user_id, role, hospital_id = verified
    await inventory_manager.connect(websocket, user_id, role=role, hospital_id=hospital_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        inventory_manager.disconnect(websocket)
    except Exception:
        inventory_manager.disconnect(websocket)
