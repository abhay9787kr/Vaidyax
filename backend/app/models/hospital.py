from datetime import datetime, timezone
from typing import TYPE_CHECKING, List

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.bed_inventory import BedInventory
    from app.models.doctor import Doctor
    from app.models.doctor_availability import DoctorAvailability
    from app.models.medical_record import MedicalRecord


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Hospital(Base):
    """Synthetic healthcare facility in Odisha demonstration geography."""

    __tablename__ = "hospitals"
    __table_args__ = (
        CheckConstraint(
            "hospital_type IN ('Government', 'Private', 'Multi-specialty', 'Specialty', 'Teaching hospital')",
            name="valid_hospital_type",
        ),
        CheckConstraint(
            "operating_status IN ('Operational', 'Limited', 'Emergency Only', 'Temporarily Closed')",
            name="valid_operating_status",
        ),
        CheckConstraint("latitude >= -90.0 AND latitude <= 90.0", name="valid_latitude"),
        CheckConstraint("longitude >= -180.0 AND longitude <= 180.0", name="valid_longitude"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hospital_code: Mapped[str] = mapped_column(String(30), nullable=False, unique=True, index=True)
    hospital_name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    hospital_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    locality: Mapped[str] = mapped_column(String(100), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    district: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    state: Mapped[str] = mapped_column(String(100), nullable=False)
    postal_code: Mapped[str] = mapped_column(String(12), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    emergency_available: Mapped[bool] = mapped_column(Boolean, nullable=False, index=True)
    operating_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    bed_inventories: Mapped[List["BedInventory"]] = relationship(
        back_populates="hospital", cascade="all, delete-orphan"
    )
    doctors: Mapped[List["Doctor"]] = relationship(
        back_populates="hospital", cascade="all, delete-orphan"
    )
    doctor_availabilities: Mapped[List["DoctorAvailability"]] = relationship(
        back_populates="hospital", cascade="all, delete-orphan"
    )
    medical_records: Mapped[List["MedicalRecord"]] = relationship(back_populates="hospital")
