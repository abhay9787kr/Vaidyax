from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.database.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta
from app.schemas.record_consent import ConsentGrantCreate, ConsentGrantOut
from app.services.record_consent_service import RecordConsentService

router = APIRouter(prefix="/consents", tags=["Consent Management"])


@router.get(
    "",
    response_model=PaginatedResponse[ConsentGrantOut],
    summary="List relevant consent grants for the current user",
)
def list_consents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ConsentGrantOut]:
    items, total = RecordConsentService(db).list_consents(
        current_user, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )


@router.post(
    "",
    response_model=ApiResponse[ConsentGrantOut],
    status_code=status.HTTP_201_CREATED,
    summary="Grant explicit consent for a medical record (patient only)",
)
def create_consent(
    payload: ConsentGrantCreate,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[ConsentGrantOut]:
    grant = RecordConsentService(db).create_consent(payload, current_user)
    return ApiResponse(message="Consent granted.", data=grant)


@router.patch(
    "/{consent_id}/revoke",
    response_model=ApiResponse[ConsentGrantOut],
    summary="Revoke an active consent grant",
)
def revoke_consent(
    consent_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConsentGrantOut]:
    grant = RecordConsentService(db).revoke_consent(consent_id, current_user)
    return ApiResponse(message="Consent revoked.", data=grant)


@router.get(
    "/{consent_id}",
    response_model=ApiResponse[ConsentGrantOut],
    summary="Get consent grant details",
)
def get_consent(
    consent_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ConsentGrantOut]:
    grant = RecordConsentService(db).get_consent_detail(consent_id, current_user)
    return ApiResponse(data=grant)
