from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.hospital import Hospital


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class BedInventory(Base):
    """Hospital bed capacity, occupancy, and active reservation count per category."""

    __tablename__ = "bed_inventory"
    __table_args__ = (
        UniqueConstraint("hospital_id", "bed_category", name="uq_hospital_bed_category"),
        CheckConstraint(
            "bed_category IN ('General', 'ICU', 'Emergency', 'HDU', 'Pediatric ICU')",
            name="valid_bed_category",
        ),
        CheckConstraint(
            "availability_status IN ('Available', 'Limited', 'Full')",
            name="valid_bed_availability_status",
        ),
        CheckConstraint("total_beds >= 0", name="non_negative_total_beds"),
        CheckConstraint("occupied_beds >= 0", name="non_negative_occupied_beds"),
        CheckConstraint("reserved_beds >= 0", name="non_negative_reserved_beds"),
        CheckConstraint("available_beds >= 0", name="non_negative_available_beds"),
        CheckConstraint(
            "occupied_beds + reserved_beds <= total_beds",
            name="occupied_plus_reserved_lte_total",
        ),
        CheckConstraint(
            "available_beds = total_beds - occupied_beds - reserved_beds",
            name="available_equals_bookable",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hospital_id: Mapped[int] = mapped_column(
        ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bed_category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    total_beds: Mapped[int] = mapped_column(Integer, nullable=False)
    occupied_beds: Mapped[int] = mapped_column(Integer, nullable=False)
    reserved_beds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    available_beds: Mapped[int] = mapped_column(Integer, nullable=False)
    availability_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    last_updated: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    hospital: Mapped["Hospital"] = relationship(back_populates="bed_inventories")
