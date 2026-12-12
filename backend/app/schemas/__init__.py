"""Pydantic request/response and ingestion schemas package."""

from app.schemas.entities import (
    AccessLogIngest,
    BedInventoryIngest,
    ConsentGrantIngest,
    DoctorAvailabilityIngest,
    DoctorIngest,
    HospitalIngest,
    MedicalRecordIngest,
    PatientIngest,
    UserIngest,
)
from app.schemas.health import HealthResponse

__all__ = [
    "HealthResponse",
    "UserIngest",
    "PatientIngest",
    "HospitalIngest",
    "BedInventoryIngest",
    "DoctorIngest",
    "DoctorAvailabilityIngest",
    "MedicalRecordIngest",
    "ConsentGrantIngest",
    "AccessLogIngest",
]
