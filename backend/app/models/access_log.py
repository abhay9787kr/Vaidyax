from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.medical_record import MedicalRecord
    from app.models.patient import Patient
    from app.models.user import User


class AccessLog(Base):
    """Audit trail for medical record access events."""

    __tablename__ = "access_logs"
    __table_args__ = (
        CheckConstraint(
            "action IN ('VIEW', 'DOWNLOAD', 'SHARE', 'REVOKE_CHECK', 'DENIED')",
            name="valid_access_action",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[int] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    accessed_by_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    record_id: Mapped[int] = mapped_column(
        ForeignKey("medical_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    action: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    access_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
        default=lambda: datetime.now(timezone.utc),
    )
    purpose: Mapped[str] = mapped_column(String(255), nullable=False)

    patient: Mapped["Patient"] = relationship(back_populates="access_logs")
    accessed_by_user: Mapped["User"] = relationship(
        back_populates="access_logs", foreign_keys=[accessed_by_user_id]
    )
    record: Mapped["MedicalRecord"] = relationship(back_populates="access_logs")
