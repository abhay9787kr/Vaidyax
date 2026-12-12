from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.modules.assistant.schemas import AssistantChatRequest, AssistantChatResponse
from app.modules.assistant.service import AssistantService
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


@router.post(
    "/chat",
    response_model=ApiResponse[AssistantChatResponse],
    summary="Chat with the multilingual VaidyaX healthcare navigation assistant",
)
def chat_with_assistant(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[AssistantChatResponse]:
    """Process a natural-language navigation query in English, Hindi, or Odia."""
    result = AssistantService(db).chat(payload, current_user)
    return ApiResponse(data=result)
