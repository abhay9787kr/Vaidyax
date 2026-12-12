from datetime import date, datetime, timezone
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


DOCUMENT_CATEGORIES = (
    "LABORATORY_REPORT",
    "BLOOD_TEST_REPORT",
    "RADIOLOGY_IMAGING",
    "DISCHARGE_SUMMARY",
    "PRESCRIPTION",
    "CONSULTATION_REPORT",
    "VACCINATION_RECORD",
    "MEDICAL_CERTIFICATE",
    "OTHER",
)

DOCUMENT_SOURCES = (
    "PATIENT_UPLOADED",
    "DOCTOR_ISSUED",
    "HOSPITAL_ISSUED",
    "SYSTEM_GENERATED",
)

VERIFICATION_STATUSES = (
    "UNVERIFIED_PATIENT_UPLOAD",
    "VERIFIED_HEALTHCARE_RECORD",
)

PRESCRIPTION_STATUSES = ("DRAFT", "ISSUED", "AMENDED")

APPOINTMENT_STATUSES = ("REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW")


class Appointment(Base):
    """Doctor consultation appointment (distinct from hospital bed reservations)."""

    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')",
            name="valid_appointment_status",
        ),
        UniqueConstraint(
            "patient_id",
            "idempotency_key",
            name="uq_patient_apt_idempotency_key",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    appointment_code: Mapped[str] = mapped_column(
        String(32), nullable=False, unique=True, index=True
    )
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hospital_id: Mapped[int] = mapped_column(
        ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doctor_availability_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("doctor_availability.id", ondelete="SET NULL"), nullable=True, index=True
    )
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    specialty: Mapped[str] = mapped_column(String(120), nullable=False)
    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="REQUESTED", index=True
    )
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cancellation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    patient = relationship("Patient")
    doctor = relationship("Doctor")
    hospital = relationship("Hospital")


class HealthVaultDocument(Base):
    """Personal medical drive document stored securely outside public web roots."""

    __tablename__ = "healthvault_documents"
    __table_args__ = (
        CheckConstraint(
            "category IN ('LABORATORY_REPORT', 'BLOOD_TEST_REPORT', 'RADIOLOGY_IMAGING', "
            "'DISCHARGE_SUMMARY', 'PRESCRIPTION', 'CONSULTATION_REPORT', "
            "'VACCINATION_RECORD', 'MEDICAL_CERTIFICATE', 'OTHER')",
            name="valid_hv_category",
        ),
        CheckConstraint(
            "source IN ('PATIENT_UPLOADED', 'DOCTOR_ISSUED', 'HOSPITAL_ISSUED', 'SYSTEM_GENERATED')",
            name="valid_hv_source",
        ),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED_PATIENT_UPLOAD', 'VERIFIED_HEALTHCARE_RECORD')",
            name="valid_hv_verification_status",
        ),
        CheckConstraint("file_size >= 0", name="non_negative_hv_file_size"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    source: Mapped[str] = mapped_column(
        String(40), nullable=False, default="PATIENT_UPLOADED", index=True
    )
    verification_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="UNVERIFIED_PATIENT_UPLOAD", index=True
    )
    uploaded_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    doctor_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("doctors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    appointment_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    record_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    archived_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    patient = relationship("Patient")
    uploaded_by = relationship("User")
    hospital = relationship("Hospital")
    doctor = relationship("Doctor")
    appointment = relationship("Appointment")


class Prescription(Base):
    """Doctor-issued digital prescription with structured medication entries."""

    __tablename__ = "prescriptions"
    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'ISSUED', 'AMENDED')",
            name="valid_prescription_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    prescription_code: Mapped[str] = mapped_column(
        String(32), nullable=False, unique=True, index=True
    )
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    appointment_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT", index=True)
    clinical_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    issued_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    patient = relationship("Patient")
    doctor = relationship("Doctor")
    hospital = relationship("Hospital")
    appointment = relationship("Appointment")
    medications: Mapped[List["PrescriptionMedication"]] = relationship(
        back_populates="prescription", cascade="all, delete-orphan"
    )
    amendments: Mapped[List["PrescriptionAmendment"]] = relationship(
        back_populates="prescription", cascade="all, delete-orphan"
    )


class PrescriptionMedication(Base):
    """Individual medication line item belonging to a prescription."""

    __tablename__ = "prescription_medications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    prescription_id: Mapped[int] = mapped_column(
        ForeignKey("prescriptions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medication_name: Mapped[str] = mapped_column(String(200), nullable=False)
    strength: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    dosage: Mapped[str] = mapped_column(String(100), nullable=False)
    route: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    frequency: Mapped[str] = mapped_column(String(100), nullable=False)
    duration: Mapped[str] = mapped_column(String(100), nullable=False)
    quantity: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    prescription: Mapped["Prescription"] = relationship(back_populates="medications")


class PrescriptionAmendment(Base):
    """Immutable amendment history snapshot when an issued prescription is corrected."""

    __tablename__ = "prescription_amendments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    prescription_id: Mapped[int] = mapped_column(
        ForeignKey("prescriptions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    amended_by_doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False
    )
    previous_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    previous_medications_json: Mapped[str] = mapped_column(Text, nullable=False)
    amendment_reason: Mapped[str] = mapped_column(Text, nullable=False)
    amended_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    prescription: Mapped["Prescription"] = relationship(back_populates="amendments")


class HealthVaultAuditLog(Base):
    """Audit trail for HealthVault document, prescription, and appointment events."""

    __tablename__ = "healthvault_audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    actor_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    detail: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, index=True
    )
