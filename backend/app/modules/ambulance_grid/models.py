from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


AMBULANCE_TYPES = ("BLS", "ALS", "ICU_CRITICAL", "NEONATAL", "PATIENT_TRANSPORT")
AMBULANCE_STATUSES = (
    "AVAILABLE",
    "ASSIGNED",
    "EN_ROUTE",
    "ON_SCENE",
    "TRANSPORTING",
    "MAINTENANCE",
    "OFFLINE",
)
DRIVER_DUTY_STATUSES = ("OFF_DUTY", "ON_DUTY", "ON_MISSION", "BREAK")
INCIDENT_PRIORITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW")
INCIDENT_STATUSES = (
    "REQUESTED",
    "ANALYZING",
    "SEARCHING",
    "ASSIGNMENT_PENDING",
    "ASSIGNED",
    "DRIVER_ACCEPTED",
    "DISPATCHED",
    "EN_ROUTE_TO_PICKUP",
    "ARRIVED_AT_PICKUP",
    "PATIENT_PICKED_UP",
    "EN_ROUTE_TO_HOSPITAL",
    "ARRIVED_AT_HOSPITAL",
    "COMPLETED",
    "CANCELLED",
    "NO_VEHICLE_AVAILABLE",
    "FAILED",
)
MISSION_STATUSES = (
    "ASSIGNMENT_PENDING",
    "ASSIGNED",
    "DRIVER_ACCEPTED",
    "DISPATCHED",
    "EN_ROUTE_TO_PICKUP",
    "ARRIVED_AT_PICKUP",
    "PATIENT_PICKED_UP",
    "EN_ROUTE_TO_HOSPITAL",
    "ARRIVED_AT_HOSPITAL",
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
    "FAILED",
)


class Ambulance(Base):
    """Registered ambulance vehicle (strictly isolated between live and simulation modes)."""

    __tablename__ = "ambulances"
    __table_args__ = (
        CheckConstraint(
            "ambulance_type IN ('BLS', 'ALS', 'ICU_CRITICAL', 'NEONATAL', 'PATIENT_TRANSPORT')",
            name="valid_ambulance_type",
        ),
        CheckConstraint(
            "operational_status IN ('AVAILABLE', 'ASSIGNED', 'EN_ROUTE', 'ON_SCENE', 'TRANSPORTING', 'MAINTENANCE', 'OFFLINE')",
            name="valid_ambulance_operational_status",
        ),
        Index("ix_ambulances_sim_status", "is_simulation", "operational_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    registration_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    ambulance_type: Mapped[str] = mapped_column(String(30), nullable=False, default="BLS")
    operator_name: Mapped[str] = mapped_column(String(150), nullable=False)
    hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    operational_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="AVAILABLE", index=True
    )
    current_latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    current_longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    last_location_update: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_simulation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, index=True
    )
    data_source: Mapped[str] = mapped_column(
        String(40), nullable=False, default="live_fleet"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    capabilities: Mapped[List["AmbulanceCapability"]] = relationship(
        back_populates="ambulance", cascade="all, delete-orphan"
    )
    driver_assignment: Mapped[Optional["AmbulanceDriver"]] = relationship(
        back_populates="ambulance", uselist=False
    )
    missions: Mapped[List["AmbulanceMission"]] = relationship(
        back_populates="ambulance", cascade="all, delete-orphan"
    )
    location_history: Mapped[List["AmbulanceLocationHistory"]] = relationship(
        back_populates="ambulance", cascade="all, delete-orphan"
    )


class AmbulanceCapability(Base):
    """Explicitly registered equipment/capability attached to an ambulance."""

    __tablename__ = "ambulance_capabilities"
    __table_args__ = (
        Index("ix_ambulance_cap_amb_code", "ambulance_id", "capability_code", unique=True),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ambulance_id: Mapped[int] = mapped_column(
        ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False, index=True
    )
    capability_code: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    verified_in_fleet: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    ambulance: Mapped["Ambulance"] = relationship(back_populates="capabilities")


class AmbulanceDriver(Base):
    """Authenticated driver profile linked to an ambulance vehicle."""

    __tablename__ = "ambulance_drivers"
    __table_args__ = (
        CheckConstraint(
            "duty_status IN ('OFF_DUTY', 'ON_DUTY', 'ON_MISSION', 'BREAK')",
            name="valid_driver_duty_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    ambulance_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("ambulances.id", ondelete="SET NULL"), nullable=True, unique=True, index=True
    )
    verification_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="VERIFIED_DEMO"
    )
    duty_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="OFF_DUTY", index=True
    )
    last_seen_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    user = relationship("User")
    ambulance: Mapped[Optional["Ambulance"]] = relationship(back_populates="driver_assignment")
    missions: Mapped[List["AmbulanceMission"]] = relationship(back_populates="driver")


class AmbulanceIncident(Base):
    """Patient or SOS-initiated emergency ambulance request."""

    __tablename__ = "ambulance_incidents"
    __table_args__ = (
        CheckConstraint(
            "priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')",
            name="valid_incident_priority",
        ),
        Index("ix_amb_incidents_sim_status", "is_simulation", "incident_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    incident_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    patient_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    requested_by_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    emergency_category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="HIGH", index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_accuracy: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    location_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    contact_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    incident_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="REQUESTED", index=True
    )
    assigned_mission_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(
        String(120), nullable=True, unique=True
    )
    is_simulation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, index=True
    )
    data_source: Mapped[str] = mapped_column(
        String(40), nullable=False, default="live_request"
    )
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    missions: Mapped[List["AmbulanceMission"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )


class AmbulanceMission(Base):
    """Concrete ambulance dispatch assignment & lifecycle tracking."""

    __tablename__ = "ambulance_missions"
    __table_args__ = (
        Index("ix_amb_missions_sim_status", "is_simulation", "mission_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    mission_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    incident_id: Mapped[int] = mapped_column(
        ForeignKey("ambulance_incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ambulance_id: Mapped[int] = mapped_column(
        ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False, index=True
    )
    driver_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("ambulance_drivers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    pickup_latitude: Mapped[float] = mapped_column(Float, nullable=False)
    pickup_longitude: Mapped[float] = mapped_column(Float, nullable=False)
    destination_hospital_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    mission_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="ASSIGNED", index=True
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    dispatched_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    arrived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    hospital_arrived_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    estimated_arrival_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    actual_arrival_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    estimated_distance_km: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    estimated_duration_min: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    assignment_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    dispatch_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hospital_coordination_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    handover_confirmed_by_hospital: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    is_simulation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )

    incident: Mapped["AmbulanceIncident"] = relationship(back_populates="missions")
    ambulance: Mapped["Ambulance"] = relationship(back_populates="missions")
    driver: Mapped[Optional["AmbulanceDriver"]] = relationship(back_populates="missions")
    destination_hospital = relationship("Hospital")
    location_history: Mapped[List["AmbulanceLocationHistory"]] = relationship(
        back_populates="mission"
    )


class AmbulanceLocationHistory(Base):
    """Sampled GPS breadcrumbs for fleet vehicles and active missions."""

    __tablename__ = "ambulance_location_history"
    __table_args__ = (
        Index("ix_amb_loc_hist_amb_time", "ambulance_id", "recorded_at"),
        Index("ix_amb_loc_hist_mission_time", "mission_id", "recorded_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ambulance_id: Mapped[int] = mapped_column(
        ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False
    )
    mission_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("ambulance_missions.id", ondelete="SET NULL"), nullable=True
    )
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy_meters: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    speed_kmh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    heading_deg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    location_source: Mapped[str] = mapped_column(String(40), nullable=False, default="browser_gps")
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    ambulance: Mapped["Ambulance"] = relationship(back_populates="location_history")
    mission: Mapped[Optional["AmbulanceMission"]] = relationship(back_populates="location_history")


class AmbulanceAuditLog(Base):
    """Immutable audit trail for all consequential Ambulance Grid actions."""

    __tablename__ = "ambulance_audit_logs"
    __table_args__ = (
        Index("ix_amb_audit_entity", "entity_type", "entity_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    actor_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(30), nullable=False, default="system")
    previous_state: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    new_state: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    details_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
