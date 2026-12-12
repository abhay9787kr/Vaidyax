from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserPublic


class AuthService:
    """Business logic for user registration, login, and token issuance."""

    def __init__(self, db: Session) -> None:
        self.users = UserRepository(db)

    def register(self, payload: RegisterRequest) -> TokenResponse:
        existing = self.users.get_by_email(payload.email)
        if existing is not None:
            raise AppException(
                "An account with this email already exists.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="EMAIL_ALREADY_EXISTS",
            )

        user = self.users.create(
            full_name=payload.full_name,
            email=payload.email,
            phone=payload.phone,
            role=payload.role,
            password_hash=hash_password(payload.password),
        )
        token = create_access_token(subject=str(user.id), role=user.role)
        return TokenResponse(access_token=token, user=UserPublic.model_validate(user))

    def login(self, payload: LoginRequest) -> TokenResponse:
        user: User | None = self.users.get_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.password_hash):
            raise AppException(
                "Invalid email or password.",
                status_code=status.HTTP_401_UNAUTHORIZED,
                error_code="INVALID_CREDENTIALS",
            )
        if not user.is_active:
            raise AppException(
                "This account is inactive.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="ACCOUNT_INACTIVE",
            )

        token = create_access_token(subject=str(user.id), role=user.role)
        return TokenResponse(access_token=token, user=UserPublic.model_validate(user))
