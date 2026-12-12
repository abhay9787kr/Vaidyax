from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta
from app.schemas.record_consent import MedicalRecordCreate, MedicalRecordOut
from app.services.record_consent_service import RecordConsentService

router = APIRouter(prefix="/records", tags=["Medical Records"])


@router.get(
    "",
    response_model=PaginatedResponse[MedicalRecordOut],
    summary="List authorized medical records for the current user",
)
def list_records(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[MedicalRecordOut]:
    items, total = RecordConsentService(db).list_authorized_records(
        current_user, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )


@router.get(
    "/{record_id}",
    response_model=ApiResponse[MedicalRecordOut],
    summary="Get medical record details (enforces ownership or active consent)",
)
def get_record(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[MedicalRecordOut]:
    record = RecordConsentService(db).get_record_detail(record_id, current_user)
    return ApiResponse(data=record)


@router.post(
    "",
    response_model=ApiResponse[MedicalRecordOut],
    status_code=status.HTTP_201_CREATED,
    summary="Create a synthetic demonstration medical record",
)
def create_record(
    payload: MedicalRecordCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[MedicalRecordOut]:
    created = RecordConsentService(db).create_record(payload, current_user)
    return ApiResponse(message="Synthetic demonstration record created.", data=created)


@router.delete(
    "/{record_id}",
    response_model=ApiResponse[dict],
    summary="Delete a medical record (owning patient or platform_admin)",
)
def delete_record(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    RecordConsentService(db).delete_record(record_id, current_user)
    return ApiResponse(message="Medical record deleted.", data={"deleted_id": record_id})
