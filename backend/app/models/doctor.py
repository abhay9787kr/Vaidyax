from datetime import datetime, timezone
from typing import TYPE_CHECKING, List

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.doctor_availability import DoctorAvailability
    from app.models.hospital import Hospital
    from app.models.medical_record import MedicalRecord
    from app.models.user import User


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Doctor(Base):
    """Doctor profile linked to a User account and primary Hospital."""

    __tablename__ = "doctors"
    __table_args__ = (
        CheckConstraint("experience_years >= 0", name="non_negative_experience"),
        CheckConstraint("consultation_fee >= 0", name="non_negative_fee"),
        CheckConstraint(
            "consultation_type IN ('In-person', 'Teleconsultation', 'Both')",
            name="valid_consultation_type",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    doctor_code: Mapped[str] = mapped_column(String(30), nullable=False, unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    specialization: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    qualifications: Mapped[str] = mapped_column(String(150), nullable=False)
    experience_years: Mapped[int] = mapped_column(Integer, nullable=False)
    hospital_id: Mapped[int] = mapped_column(
        ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    consultation_type: Mapped[str] = mapped_column(String(40), nullable=False)
    languages: Mapped[str] = mapped_column(String(150), nullable=False)
    consultation_fee: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    user: Mapped["User"] = relationship(back_populates="doctor_profile")
    hospital: Mapped["Hospital"] = relationship(back_populates="doctors")
    availabilities: Mapped[List["DoctorAvailability"]] = relationship(
        back_populates="doctor", cascade="all, delete-orphan"
    )
    medical_records: Mapped[List["MedicalRecord"]] = relationship(back_populates="doctor")
