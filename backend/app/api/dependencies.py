from typing import Callable

import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models.user import User
from app.repositories.user_repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate the caller from a Bearer JWT and verify the account is active."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppException(
            "Authentication credentials were not provided.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            error_code="UNAUTHENTICATED",
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise AppException(
            "Invalid or expired authentication token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            error_code="INVALID_TOKEN",
        )

    user = UserRepository(db).get_by_id(user_id)
    if user is None:
        raise AppException(
            "Authenticated user not found.",
            status_code=status.HTTP_401_UNAUTHORIZED,
            error_code="USER_NOT_FOUND",
        )
    if not user.is_active:
        raise AppException(
            "This account is inactive.",
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="ACCOUNT_INACTIVE",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Enforce that the authenticated user holds one of the allowed roles."""

    def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise AppException(
                "You do not have permission to perform this action.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        return current_user

    return _role_guard
