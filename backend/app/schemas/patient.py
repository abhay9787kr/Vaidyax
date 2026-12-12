from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class PatientProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    full_name: str
    email: str
    phone: str
    date_of_birth: date
    gender: str
    blood_group: str
    emergency_contact: str
    city: str
    state: str
    created_at: datetime


class PatientProfileUpdate(BaseModel):
    emergency_contact: Optional[str] = Field(default=None, min_length=7, max_length=20)
    city: Optional[str] = Field(default=None, min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, min_length=2, max_length=100)
    blood_group: Optional[Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]] = None
