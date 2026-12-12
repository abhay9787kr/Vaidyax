"""SQLAlchemy ORM models package."""

from app.database.base import Base
from app.models.access_log import AccessLog
from app.models.bed_inventory import BedInventory
from app.models.consent_grant import ConsentGrant
from app.models.doctor import Doctor
from app.models.doctor_availability import DoctorAvailability
from app.models.hospital import Hospital
from app.models.medical_record import MedicalRecord
from app.models.patient import Patient
from app.models.user import User
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceAuditLog,
    AmbulanceCapability,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceLocationHistory,
    AmbulanceMission,
)
from app.modules.bookings.models import BedReservation
from app.modules.healthvault.models import (
    Appointment,
    HealthVaultAuditLog,
    HealthVaultDocument,
    Prescription,
    PrescriptionAmendment,
    PrescriptionMedication,
)

__all__ = [
    "Base",
    "User",
    "Patient",
    "Hospital",
    "BedInventory",
    "BedReservation",
    "Appointment",
    "HealthVaultDocument",
    "Prescription",
    "PrescriptionMedication",
    "PrescriptionAmendment",
    "HealthVaultAuditLog",
    "Doctor",
    "DoctorAvailability",
    "MedicalRecord",
    "ConsentGrant",
    "AccessLog",
    "Ambulance",
    "AmbulanceCapability",
    "AmbulanceDriver",
    "AmbulanceIncident",
    "AmbulanceMission",
    "AmbulanceLocationHistory",
    "AmbulanceAuditLog",
]
