from datetime import date, datetime, time
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

UserRole = Literal["patient", "doctor", "hospital_admin", "platform_admin"]
GenderType = Literal["Male", "Female", "Other"]
BloodGroupType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
HospitalType = Literal[
    "Government",
    "Private",
    "Multi-specialty",
    "Specialty",
    "Teaching hospital",
]
OperatingStatus = Literal["Operational", "Limited", "Emergency Only", "Temporarily Closed"]
BedCategory = Literal["General", "ICU", "Emergency", "HDU", "Pediatric ICU"]
BedAvailabilityStatus = Literal["Available", "Limited", "Full"]
ConsultationType = Literal["In-person", "Teleconsultation", "Both"]
DoctorAvailabilityStatus = Literal["Available", "Booked", "On Leave", "Unavailable"]
ConsultationMode = Literal["In-person", "Teleconsultation"]
RecordType = Literal[
    "Prescription",
    "Laboratory Report",
    "Diagnostic Report",
    "Discharge Summary",
    "Consultation Note",
    "Vaccination Record",
]
ConsentStatus = Literal["Active", "Expired", "Revoked"]
AccessAction = Literal["VIEW", "DOWNLOAD", "SHARE", "REVOKE_CHECK", "DENIED"]


class UserIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=255)
    phone: str = Field(min_length=7, max_length=20)
    role: UserRole
    password_hash: str = Field(min_length=16, max_length=255)
    is_active: bool
    created_at: datetime
    updated_at: datetime


class PatientIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    user_id: int = Field(ge=1)
    date_of_birth: date
    gender: GenderType
    blood_group: BloodGroupType
    emergency_contact: str = Field(min_length=7, max_length=20)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    created_at: datetime


class HospitalIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    hospital_code: str = Field(min_length=3, max_length=30)
    hospital_name: str = Field(min_length=3, max_length=200)
    hospital_type: HospitalType
    address: str = Field(min_length=5, max_length=255)
    locality: str = Field(min_length=2, max_length=100)
    city: str = Field(min_length=2, max_length=100)
    district: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    postal_code: str = Field(min_length=5, max_length=12)
    latitude: float = Field(ge=17.5, le=22.7)
    longitude: float = Field(ge=81.2, le=87.6)
    phone: str = Field(min_length=7, max_length=20)
    emergency_available: bool
    operating_status: OperatingStatus
    created_at: datetime
    updated_at: datetime


class BedInventoryIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    hospital_id: int = Field(ge=1)
    bed_category: BedCategory
    total_beds: int = Field(ge=0)
    occupied_beds: int = Field(ge=0)
    available_beds: int = Field(ge=0)
    availability_status: BedAvailabilityStatus
    last_updated: datetime
    created_at: datetime

    @model_validator(mode="after")
    def validate_bed_math(self) -> "BedInventoryIngest":
        if self.occupied_beds > self.total_beds:
            raise ValueError("occupied_beds cannot exceed total_beds")
        if self.available_beds != self.total_beds - self.occupied_beds:
            raise ValueError("available_beds must equal total_beds - occupied_beds")
        return self


class DoctorIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    user_id: int = Field(ge=1)
    doctor_code: str = Field(min_length=3, max_length=30)
    full_name: str = Field(min_length=2, max_length=150)
    specialization: str = Field(min_length=2, max_length=100)
    qualifications: str = Field(min_length=2, max_length=150)
    experience_years: int = Field(ge=0, le=65)
    hospital_id: int = Field(ge=1)
    consultation_type: ConsultationType
    languages: str = Field(min_length=2, max_length=150)
    consultation_fee: int = Field(ge=0, le=10000)
    is_active: bool
    created_at: datetime


class DoctorAvailabilityIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    doctor_id: int = Field(ge=1)
    hospital_id: int = Field(ge=1)
    availability_date: date
    start_time: time
    end_time: time
    availability_status: DoctorAvailabilityStatus
    consultation_mode: ConsultationMode
    last_updated: datetime

    @model_validator(mode="after")
    def validate_time_window(self) -> "DoctorAvailabilityIngest":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class MedicalRecordIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    patient_id: int = Field(ge=1)
    record_type: RecordType
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5)
    document_reference: str = Field(min_length=3, max_length=255)
    hospital_id: Optional[int] = Field(default=None, ge=1)
    doctor_id: Optional[int] = Field(default=None, ge=1)
    record_date: date
    created_at: datetime


class ConsentGrantIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    patient_id: int = Field(ge=1)
    granted_to_user_id: int = Field(ge=1)
    record_id: int = Field(ge=1)
    purpose: str = Field(min_length=3, max_length=255)
    granted_at: datetime
    expires_at: datetime
    revoked_at: Optional[datetime] = None
    consent_status: ConsentStatus

    @model_validator(mode="after")
    def validate_consent_dates(self) -> "ConsentGrantIngest":
        if self.expires_at <= self.granted_at:
            raise ValueError("expires_at must be after granted_at")
        if self.consent_status == "Revoked" and self.revoked_at is None:
            raise ValueError("revoked_at is required when consent_status is Revoked")
        if self.consent_status != "Revoked" and self.revoked_at is not None:
            raise ValueError("revoked_at must be empty unless consent_status is Revoked")
        return self


class AccessLogIngest(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(ge=1)
    patient_id: int = Field(ge=1)
    accessed_by_user_id: int = Field(ge=1)
    record_id: int = Field(ge=1)
    action: AccessAction
    access_timestamp: datetime
    purpose: str = Field(min_length=3, max_length=255)
