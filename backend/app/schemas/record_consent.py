from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


RecordTypeLiteral = Literal[
    "Prescription",
    "Laboratory Report",
    "Diagnostic Report",
    "Discharge Summary",
    "Consultation Note",
    "Vaccination Record",
]


class MedicalRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    record_type: str
    title: str
    description: str
    document_reference: str
    hospital_id: Optional[int] = None
    doctor_id: Optional[int] = None
    record_date: date
    created_at: datetime


class MedicalRecordCreate(BaseModel):
    patient_id: Optional[int] = Field(default=None, ge=1)
    record_type: RecordTypeLiteral
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=2000)
    document_reference: str = Field(
        default="synthetic://records/demo-upload.pdf", min_length=3, max_length=255
    )
    hospital_id: Optional[int] = Field(default=None, ge=1)
    doctor_id: Optional[int] = Field(default=None, ge=1)
    record_date: date


class ConsentGrantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    granted_to_user_id: int
    record_id: int
    purpose: str
    granted_at: datetime
    expires_at: datetime
    revoked_at: Optional[datetime] = None
    consent_status: str


class ConsentGrantCreate(BaseModel):
    granted_to_user_id: int = Field(ge=1)
    record_id: int = Field(ge=1)
    purpose: str = Field(min_length=3, max_length=255)
    expires_in_days: int = Field(default=30, ge=1, le=365)
