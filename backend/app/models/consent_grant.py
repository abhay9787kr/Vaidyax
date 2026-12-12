from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.medical_record import MedicalRecord
    from app.models.patient import Patient
    from app.models.user import User


class ConsentGrant(Base):
    """Explicit patient consent grant for sharing a medical record."""

    __tablename__ = "consent_grants"
    __table_args__ = (
        CheckConstraint(
            "consent_status IN ('Active', 'Expired', 'Revoked')",
            name="valid_consent_status",
        ),
        CheckConstraint("expires_at > granted_at", name="expires_after_granted"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    granted_to_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    record_id: Mapped[int] = mapped_column(
        ForeignKey("medical_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    purpose: Mapped[str] = mapped_column(String(255), nullable=False)
    granted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    consent_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)

    patient: Mapped["Patient"] = relationship(back_populates="consent_grants")
    granted_to_user: Mapped["User"] = relationship(
        back_populates="received_consents", foreign_keys=[granted_to_user_id]
    )
    record: Mapped["MedicalRecord"] = relationship(back_populates="consent_grants")
