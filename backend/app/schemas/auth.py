from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    """Public registration payload (restricted to patient or doctor roles)."""

    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=8, max_length=128)
    role: Literal["patient", "doctor"] = "patient"


class LoginRequest(BaseModel):
    """User login credentials."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserPublic(BaseModel):
    """Public user representation without password hashes."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: str
    role: str
    hospital_id: Optional[int] = None
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    """JWT access token and authenticated user profile."""

    access_token: str
    token_type: str = "bearer"
    user: UserPublic
