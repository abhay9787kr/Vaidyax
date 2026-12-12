from datetime import date, datetime, time, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.doctor import Doctor
    from app.models.hospital import Hospital


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class DoctorAvailability(Base):
    """Scheduled availability slot for a doctor at a hospital."""

    __tablename__ = "doctor_availability"
    __table_args__ = (
        CheckConstraint(
            "availability_status IN ('Available', 'Booked', 'On Leave', 'Unavailable')",
            name="valid_doc_availability_status",
        ),
        CheckConstraint(
            "consultation_mode IN ('In-person', 'Teleconsultation')",
            name="valid_consultation_mode",
        ),
        CheckConstraint("end_time > start_time", name="end_after_start"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    doctor_id: Mapped[int] = mapped_column(
        ForeignKey("doctors.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hospital_id: Mapped[int] = mapped_column(
        ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    availability_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    availability_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    consultation_mode: Mapped[str] = mapped_column(String(30), nullable=False)
    last_updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    doctor: Mapped["Doctor"] = relationship(back_populates="availabilities")
    hospital: Mapped["Hospital"] = relationship(back_populates="doctor_availabilities")
