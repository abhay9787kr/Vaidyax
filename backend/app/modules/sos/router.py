from typing import List, Optional

from fastapi import APIRouter, Depends, Query, WebSocket, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.database.session import get_db
from app.models.user import User
from app.modules.sos.live_session_service import run_sos_live_gateway
from app.modules.sos.schemas import (
    DoctorSlotOut,
    SosAnalyzeRequest,
    SosAnalyzeResponse,
    SosAppointmentChallengeOut,
    SosAppointmentChallengeRequest,
    SosBedCategorySummary,
    SosDoctorMatchOut,
    SosHospitalDetailResponse,
    SosHospitalSearchRequest,
    SosHospitalSearchResponse,
    SosSlotBookingOut,
    SosSlotBookingRequest,
)
from app.modules.sos.service import SosService
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/sos", tags=["Intelligent SOS 2.0"])
ws_router = APIRouter(tags=["Intelligent SOS 2.0 Live"])


@router.post(
    "/analyze",
    response_model=ApiResponse[SosAnalyzeResponse],
    summary="Analyze emergency situation and return ranked hospitals, doctors, and slots",
)
def analyze_sos_request(
    payload: SosAnalyzeRequest,
    db: Session = Depends(get_db),
) -> ApiResponse[SosAnalyzeResponse]:
    """Unified SOS 2.0 matching endpoint (publicly accessible for emergency coordination)."""
    result = SosService(db).analyze(payload)
    return ApiResponse(
        message="Emergency coordination analysis completed (synthetic demonstration data).",
        data=result,
    )


@router.post(
    "/hospitals/search",
    response_model=ApiResponse[SosHospitalSearchResponse],
    summary="Search and rank hospitals for SOS discovery side panel",
)
def search_sos_hospitals(
    payload: SosHospitalSearchRequest,
    db: Session = Depends(get_db),
) -> ApiResponse[SosHospitalSearchResponse]:
    res = SosService(db).search_hospitals(payload)
    return ApiResponse(data=res)


@router.get(
    "/hospitals/{hospital_id}",
    response_model=ApiResponse[SosHospitalDetailResponse],
    summary="Get detailed SOS hospital view with bed inventory and doctors",
)
def get_sos_hospital_detail(
    hospital_id: int,
    latitude: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    db: Session = Depends(get_db),
) -> ApiResponse[SosHospitalDetailResponse]:
    res = SosService(db).get_hospital_detail_bundle(
        hospital_id, latitude=latitude, longitude=longitude
    )
    return ApiResponse(data=res)


@router.get(
    "/hospitals/{hospital_id}/availability",
    response_model=ApiResponse[List[SosBedCategorySummary]],
    summary="Get bed availability breakdown for a hospital",
)
def get_sos_hospital_availability(
    hospital_id: int,
    db: Session = Depends(get_db),
) -> ApiResponse[List[SosBedCategorySummary]]:
    res = SosService(db).get_hospital_availability(hospital_id)
    return ApiResponse(data=res)


@router.get(
    "/hospitals/{hospital_id}/doctors",
    response_model=ApiResponse[List[SosDoctorMatchOut]],
    summary="Get active doctors and available appointment slots at a hospital",
)
def get_sos_hospital_doctors(
    hospital_id: int,
    specialty: Optional[str] = Query(default=None, max_length=100),
    db: Session = Depends(get_db),
) -> ApiResponse[List[SosDoctorMatchOut]]:
    res = SosService(db).get_hospital_doctors(hospital_id, specialty=specialty)
    return ApiResponse(data=res)


@router.get(
    "/doctors/{doctor_id}/slots",
    response_model=ApiResponse[List[DoctorSlotOut]],
    summary="List available appointment slots for an active doctor",
)
def get_doctor_available_slots(
    doctor_id: int,
    db: Session = Depends(get_db),
) -> ApiResponse[List[DoctorSlotOut]]:
    slots = SosService(db).get_doctor_slots(doctor_id)
    return ApiResponse(data=slots)


@router.post(
    "/appointments/challenge",
    response_model=ApiResponse[SosAppointmentChallengeOut],
    summary="Issue a short-lived single-use confirmation challenge for an appointment slot",
)
def create_appointment_confirmation_challenge(
    payload: SosAppointmentChallengeRequest,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[SosAppointmentChallengeOut]:
    challenge = SosService(db).create_appointment_challenge(payload, current_user)
    return ApiResponse(
        message="Single-use appointment confirmation challenge issued.",
        data=challenge,
    )


@router.post(
    "/appointments",
    response_model=ApiResponse[SosSlotBookingOut],
    status_code=status.HTTP_201_CREATED,
    summary="Book an available doctor appointment slot with explicit patient confirmation",
)
def book_sos_appointment_slot(
    payload: SosSlotBookingRequest,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[SosSlotBookingOut]:
    booked = SosService(db).book_appointment_slot(payload, current_user)
    return ApiResponse(
        message="Appointment request submitted for the selected slot (synthetic demonstration).",
        data=booked,
    )


@ws_router.websocket("/ws/v1/sos/live")
async def sos_gemini_live_websocket(
    websocket: WebSocket,
    ticket: str | None = Query(default=None),
) -> None:
    """Authenticated bidirectional Gemini Live voice/text gateway using single-use ticket."""
    await run_sos_live_gateway(websocket, ticket)
