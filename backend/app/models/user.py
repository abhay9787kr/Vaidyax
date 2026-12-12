from datetime import datetime, timezone
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base

if TYPE_CHECKING:
    from app.models.access_log import AccessLog
    from app.models.consent_grant import ConsentGrant
    from app.models.doctor import Doctor
    from app.models.patient import Patient


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Platform user account (patient, doctor, hospital_admin, platform_admin, or driver)."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('patient', 'doctor', 'hospital_admin', 'platform_admin', 'driver')",
            name="valid_user_role",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    role: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    patient_profile: Mapped[Optional["Patient"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    doctor_profile: Mapped[Optional["Doctor"]] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    received_consents: Mapped[List["ConsentGrant"]] = relationship(
        back_populates="granted_to_user",
        foreign_keys="ConsentGrant.granted_to_user_id",
        cascade="all, delete-orphan",
    )
    access_logs: Mapped[List["AccessLog"]] = relationship(
        back_populates="accessed_by_user",
        foreign_keys="AccessLog.accessed_by_user_id",
        cascade="all, delete-orphan",
    )
