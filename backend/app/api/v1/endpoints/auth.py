from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserPublic
from app.schemas.common import ApiResponse
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=ApiResponse[TokenResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Register a new patient or doctor account",
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> ApiResponse[TokenResponse]:
    """Public registration for patient and doctor accounts (admin roles cannot be self-assigned)."""
    result = AuthService(db).register(payload)
    return ApiResponse(message="Registration successful", data=result)


@router.post(
    "/login",
    response_model=ApiResponse[TokenResponse],
    summary="Authenticate with email and password",
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> ApiResponse[TokenResponse]:
    """Validate credentials and issue a JWT access token."""
    result = AuthService(db).login(payload)
    return ApiResponse(message="Login successful", data=result)


@router.get(
    "/me",
    response_model=ApiResponse[UserPublic],
    summary="Get current authenticated user",
)
def get_me(current_user: User = Depends(get_current_user)) -> ApiResponse[UserPublic]:
    """Return the currently authenticated user's profile."""
    return ApiResponse(data=UserPublic.model_validate(current_user))
