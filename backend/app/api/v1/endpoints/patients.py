from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.patient import PatientProfileOut, PatientProfileUpdate
from app.services.patient_service import PatientService

router = APIRouter(prefix="/patients", tags=["Patients"])


@router.get(
    "/me",
    response_model=ApiResponse[PatientProfileOut],
    summary="Get current patient's profile",
)
def get_my_patient_profile(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[PatientProfileOut]:
    profile = PatientService(db).get_own_profile(current_user)
    return ApiResponse(data=profile)


@router.patch(
    "/me",
    response_model=ApiResponse[PatientProfileOut],
    summary="Update current patient's profile",
)
def update_my_patient_profile(
    payload: PatientProfileUpdate,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[PatientProfileOut]:
    profile = PatientService(db).update_own_profile(current_user, payload)
    return ApiResponse(message="Patient profile updated.", data=profile)


@router.get(
    "/{patient_id}",
    response_model=ApiResponse[PatientProfileOut],
    summary="Get authorized patient profile by ID",
)
def get_patient_profile(
    patient_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[PatientProfileOut]:
    profile = PatientService(db).get_patient_by_id(patient_id, current_user)
    return ApiResponse(data=profile)
