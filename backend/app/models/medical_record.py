from datetime import date, datetime, timezone
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.access_log import AccessLog
    from app.models.consent_grant import ConsentGrant
    from app.models.doctor import Doctor
    from app.models.hospital import Hospital
    from app.models.patient import Patient


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class MedicalRecord(Base):
    """Synthetic patient medical record metadata and document reference."""

    __tablename__ = "medical_records"
    __table_args__ = (
        CheckConstraint(
            "record_type IN ('Prescription', 'Laboratory Report', 'Diagnostic Report', "
            "'Discharge Summary', 'Consultation Note', 'Vaccination Record')",
            name="valid_record_type",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    record_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    document_reference: Mapped[str] = mapped_column(String(255), nullable=False)
    hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    doctor_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("doctors.id", ondelete="SET NULL"), nullable=True, index=True
    )
    record_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    patient: Mapped["Patient"] = relationship(back_populates="medical_records")
    hospital: Mapped[Optional["Hospital"]] = relationship(back_populates="medical_records")
    doctor: Mapped[Optional["Doctor"]] = relationship(back_populates="medical_records")
    consent_grants: Mapped[List["ConsentGrant"]] = relationship(
        back_populates="record", cascade="all, delete-orphan"
    )
    access_logs: Mapped[List["AccessLog"]] = relationship(
        back_populates="record", cascade="all, delete-orphan"
    )
