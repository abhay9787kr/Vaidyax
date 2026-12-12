from fastapi import APIRouter, Request

from app.modules.emergency.schemas import EmergencySummaryRequest, EmergencySummaryResponse
from app.modules.emergency.service import EmergencySummaryService
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/emergency", tags=["Emergency SOS"])


@router.post(
    "/summary",
    response_model=ApiResponse[EmergencySummaryResponse],
    summary="Extract a structured user-reported emergency communication summary",
)
def create_emergency_summary(
    payload: EmergencySummaryRequest,
    request: Request,
) -> ApiResponse[EmergencySummaryResponse]:
    """Public, rate-limited endpoint for non-diagnostic emergency summary extraction.

    Does not persist emergency descriptions, does not retrieve medical records,
    and falls back deterministically if Gemini is unavailable.
    """
    client_host = request.client.host if request.client else "anonymous"
    summary = EmergencySummaryService().generate_summary(
        payload,
        client_key=f"sos:{client_host}",
    )
    return ApiResponse(
        message="User-reported emergency summary prepared. Call 112 for immediate emergencies.",
        data=summary,
    )
