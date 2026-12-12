from datetime import date, datetime, timezone
from typing import TYPE_CHECKING, List

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.access_log import AccessLog
    from app.models.consent_grant import ConsentGrant
    from app.models.medical_record import MedicalRecord
    from app.models.user import User


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Patient(Base):
    """Patient demographic and emergency contact profile linked to a User."""

    __tablename__ = "patients"
    __table_args__ = (
        CheckConstraint(
            "gender IN ('Male', 'Female', 'Other')",
            name="valid_patient_gender",
        ),
        CheckConstraint(
            "blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')",
            name="valid_blood_group",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    date_of_birth: Mapped[date] = mapped_column(Date, nullable=False)
    gender: Mapped[str] = mapped_column(String(20), nullable=False)
    blood_group: Mapped[str] = mapped_column(String(10), nullable=False)
    emergency_contact: Mapped[str] = mapped_column(String(20), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    state: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    user: Mapped["User"] = relationship(back_populates="patient_profile")
    medical_records: Mapped[List["MedicalRecord"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan"
    )
    consent_grants: Mapped[List["ConsentGrant"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan"
    )
    access_logs: Mapped[List["AccessLog"]] = relationship(
        back_populates="patient", cascade="all, delete-orphan"
    )
