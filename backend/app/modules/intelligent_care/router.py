from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.modules.intelligent_care.schemas import (
    IntelligentCareResponse,
    ModelInfoResponse,
    PatientRequirementRequest,
)
from app.modules.intelligent_care.service import IntelligentCareService
from app.schemas.common import ApiResponse

router = APIRouter(prefix="/intelligent-care", tags=["Intelligent Care Engine"])


@router.post(
    "/recommendations",
    response_model=ApiResponse[IntelligentCareResponse],
    summary="Analyze patient requirements and return ranked hospital recommendations",
)
def get_care_recommendations(
    payload: PatientRequirementRequest,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[IntelligentCareResponse]:
    """Evaluate patient requirements, apply safety/eligibility rules, and rank hospitals."""
    result = IntelligentCareService(db).recommend(payload)
    return ApiResponse(data=result)


@router.get(
    "/model-info",
    response_model=ApiResponse[ModelInfoResponse],
    summary="Get Intelligent Care ML model metadata and evaluation metrics",
)
def get_model_info(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[ModelInfoResponse]:
    """Return active model version, evaluation metrics, and inference mode."""
    info = IntelligentCareService(db).get_model_info()
    return ApiResponse(data=info)
