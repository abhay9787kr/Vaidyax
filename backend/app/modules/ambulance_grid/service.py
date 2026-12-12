"""Core backend service for VaidyaX Ambulance Grid operations."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.hospital import Hospital
from app.models.patient import Patient
from app.models.user import User
from app.modules.ambulance_grid.classification import (
    CAPABILITY_CATALOG,
    classify_emergency_category,
)
from app.modules.ambulance_grid.dispatch_service import (
    AmbulanceDispatchService,
    is_gps_stale,
    record_audit_log,
)
from app.modules.ambulance_grid.hospital_coordination import recommend_destination_hospitals
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceCapability,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceLocationHistory,
    AmbulanceMission,
)
from app.modules.ambulance_grid.routing_helper import estimate_road_route
from app.modules.ambulance_grid.schemas import (
    AmbulanceCapabilityOut,
    AmbulanceCreateRequest,
    AmbulanceDriverSummaryOut,
    AmbulanceIncidentCreateRequest,
    AmbulanceIncidentOut,
    AmbulanceMissionOut,
    AmbulanceOut,
    AmbulanceUpdateRequest,
    DriverDutyRequest,
    DriverLocationRequest,
    DriverMissionActionRequest,
    DriverMissionRejectRequest,
    FleetMetricsOut,
    IncidentTrackingOut,
)

# Valid backend-enforced mission state transitions
ALLOWED_MISSION_TRANSITIONS = {
    "ASSIGNMENT_PENDING": {"DRIVER_ACCEPTED", "REJECTED", "CANCELLED"},
    "ASSIGNED": {"DRIVER_ACCEPTED", "DISPATCHED", "EN_ROUTE_TO_PICKUP", "REJECTED", "CANCELLED"},
    "DRIVER_ACCEPTED": {"DISPATCHED", "EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "CANCELLED"},
    "DISPATCHED": {"EN_ROUTE_TO_PICKUP", "ARRIVED_AT_PICKUP", "CANCELLED"},
    "EN_ROUTE_TO_PICKUP": {"ARRIVED_AT_PICKUP", "CANCELLED"},
    "ARRIVED_AT_PICKUP": {"PATIENT_PICKED_UP", "CANCELLED"},
    "PATIENT_PICKED_UP": {"EN_ROUTE_TO_HOSPITAL", "ARRIVED_AT_HOSPITAL"},
    "EN_ROUTE_TO_HOSPITAL": {"ARRIVED_AT_HOSPITAL"},
    "ARRIVED_AT_HOSPITAL": {"COMPLETED"},
}

MISSION_TO_AMBULANCE_STATUS = {
    "ASSIGNED": "ASSIGNED",
    "DRIVER_ACCEPTED": "ASSIGNED",
    "DISPATCHED": "EN_ROUTE",
    "EN_ROUTE_TO_PICKUP": "EN_ROUTE",
    "ARRIVED_AT_PICKUP": "ON_SCENE",
    "PATIENT_PICKED_UP": "TRANSPORTING",
    "EN_ROUTE_TO_HOSPITAL": "TRANSPORTING",
    "ARRIVED_AT_HOSPITAL": "ON_SCENE",
    "COMPLETED": "AVAILABLE",
    "CANCELLED": "AVAILABLE",
    "REJECTED": "AVAILABLE",
}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def serialize_ambulance(
    amb: Ambulance,
    *,
    include_sensitive: bool = False,
    include_driver_contact: bool = False,
    active_mission_id: Optional[int] = None,
) -> AmbulanceOut:
    drv_out: Optional[AmbulanceDriverSummaryOut] = None
    if (
        (include_sensitive or include_driver_contact)
        and amb.driver_assignment is not None
        and amb.driver_assignment.user is not None
    ):
        drv = amb.driver_assignment
        drv_out = AmbulanceDriverSummaryOut(
            id=drv.id,
            user_id=drv.user_id,
            full_name=drv.user.full_name,
            phone=drv.user.phone,
            duty_status=drv.duty_status,
            verification_status=drv.verification_status,
            last_seen_at=drv.last_seen_at,
        )

    return AmbulanceOut(
        id=amb.id,
        vehicle_code=amb.vehicle_code,
        registration_number=amb.registration_number if include_sensitive else None,
        ambulance_type=amb.ambulance_type,
        operator_name=amb.operator_name,
        hospital_id=amb.hospital_id if include_sensitive else None,
        operational_status=amb.operational_status,
        current_latitude=amb.current_latitude,
        current_longitude=amb.current_longitude,
        last_location_update=amb.last_location_update,
        is_gps_stale=(
            False
            if (amb.is_simulation or (amb.data_source == "synthetic_demo" and amb.operational_status != "OFFLINE"))
            else is_gps_stale(amb.last_location_update)
        ),
        is_active=amb.is_active,
        is_simulation=amb.is_simulation,
        data_source=amb.data_source,
        capabilities=[
            AmbulanceCapabilityOut.model_validate(c) for c in amb.capabilities
        ],
        driver=drv_out,
        active_mission_id=active_mission_id,
    )


def serialize_incident(
    inc: AmbulanceIncident, *, include_contact: bool = False
) -> AmbulanceIncidentOut:
    cls = classify_emergency_category(inc.emergency_category, inc.description)
    return AmbulanceIncidentOut(
        id=inc.id,
        incident_code=inc.incident_code,
        patient_id=inc.patient_id,
        requested_by_user_id=inc.requested_by_user_id,
        emergency_category=inc.emergency_category,
        description=inc.description,
        priority=inc.priority,
        latitude=inc.latitude,
        longitude=inc.longitude,
        location_accuracy=inc.location_accuracy,
        location_consent=inc.location_consent,
        contact_phone=inc.contact_phone if include_contact else None,
        incident_status=inc.incident_status,
        assigned_mission_id=inc.assigned_mission_id,
        is_simulation=inc.is_simulation,
        data_source=inc.data_source,
        requested_at=inc.requested_at,
        classification_summary={
            "category_code": cls.category_code,
            "label": cls.label,
            "required_capabilities": cls.required_capabilities,
            "relevant_specialties": cls.relevant_specialties,
            "guidance_note": cls.guidance_note,
        },
    )


def serialize_mission(
    msn: AmbulanceMission, *, route_coordinates: Optional[List[List[float]]] = None
) -> AmbulanceMissionOut:
    return AmbulanceMissionOut(
        id=msn.id,
        mission_code=msn.mission_code,
        incident_id=msn.incident_id,
        ambulance_id=msn.ambulance_id,
        vehicle_code=msn.ambulance.vehicle_code if msn.ambulance else None,
        driver_id=msn.driver_id,
        pickup_latitude=msn.pickup_latitude,
        pickup_longitude=msn.pickup_longitude,
        destination_hospital_id=msn.destination_hospital_id,
        destination_hospital_name=(
            msn.destination_hospital.hospital_name if msn.destination_hospital else None
        ),
        destination_hospital_latitude=(
            msn.destination_hospital.latitude if msn.destination_hospital else None
        ),
        destination_hospital_longitude=(
            msn.destination_hospital.longitude if msn.destination_hospital else None
        ),
        mission_status=msn.mission_status,
        assigned_at=msn.assigned_at,
        accepted_at=msn.accepted_at,
        dispatched_at=msn.dispatched_at,
        arrived_at=msn.arrived_at,
        pickup_completed_at=msn.pickup_completed_at,
        hospital_arrived_at=msn.hospital_arrived_at,
        completed_at=msn.completed_at,
        cancelled_at=msn.cancelled_at,
        estimated_arrival_at=msn.estimated_arrival_at,
        estimated_distance_km=msn.estimated_distance_km,
        estimated_duration_min=msn.estimated_duration_min,
        assignment_reason=msn.assignment_reason,
        dispatch_score=msn.dispatch_score,
        handover_confirmed_by_hospital=msn.handover_confirmed_by_hospital,
        is_simulation=msn.is_simulation,
        route_coordinates=route_coordinates or [],
    )


class AmbulanceGridService:
    """Application service for Ambulance Grid fleet, incidents, driver ops, and metrics."""

    def __init__(self, db: Session, *, allow_external_osrm: bool = True) -> None:
        self.db = db
        self.allow_external_osrm = allow_external_osrm

    def list_fleet(
        self,
        *,
        is_simulation: bool,
        status_filter: Optional[str] = None,
        include_sensitive: bool = False,
        page: int = 1,
        page_size: int = 50,
    ) -> Tuple[List[AmbulanceOut], int]:
        if not is_simulation:
            from app.modules.ambulance_grid.simulation_service import simulation_service

            simulation_service.advance_live_demo_motion(self.db)

        stmt = (
            select(Ambulance)
            .where(Ambulance.is_simulation == is_simulation)
            .options(
                selectinload(Ambulance.capabilities),
                selectinload(Ambulance.driver_assignment).selectinload(AmbulanceDriver.user),
            )
            .order_by(Ambulance.id.asc())
        )
        if status_filter and status_filter.upper() != "ALL":
            stmt = stmt.where(Ambulance.operational_status == status_filter.upper())

        all_rows = list(self.db.scalars(stmt).all())
        total = len(all_rows)
        start = (page - 1) * page_size
        sliced = all_rows[start : start + page_size]

        active_missions = self.db.scalars(
            select(AmbulanceMission).where(
                AmbulanceMission.is_simulation == is_simulation,
                AmbulanceMission.mission_status.notin_(
                    ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                ),
            )
        ).all()
        amb_to_mission = {m.ambulance_id: m.id for m in active_missions}

        items = [
            serialize_ambulance(
                amb,
                include_sensitive=include_sensitive,
                active_mission_id=amb_to_mission.get(amb.id),
            )
            for amb in sliced
        ]
        return items, total

    def get_fleet_metrics(self, *, is_simulation: bool) -> FleetMetricsOut:
        fleet = list(
            self.db.scalars(
                select(Ambulance).where(Ambulance.is_simulation == is_simulation)
            ).all()
        )
        counts = {
            "AVAILABLE": 0,
            "ASSIGNED": 0,
            "EN_ROUTE": 0,
            "ON_SCENE": 0,
            "TRANSPORTING": 0,
            "OFFLINE": 0,
            "MAINTENANCE": 0,
        }
        for amb in fleet:
            counts[amb.operational_status] = counts.get(amb.operational_status, 0) + 1

        active_incidents = len(
            self.db.scalars(
                select(AmbulanceIncident.id).where(
                    AmbulanceIncident.is_simulation == is_simulation,
                    AmbulanceIncident.incident_status.notin_(
                        ("COMPLETED", "CANCELLED", "NO_VEHICLE_AVAILABLE", "FAILED")
                    ),
                )
            ).all()
        )
        missions = list(
            self.db.scalars(
                select(AmbulanceMission).where(
                    AmbulanceMission.is_simulation == is_simulation
                )
            ).all()
        )
        completed = [m for m in missions if m.mission_status == "COMPLETED"]
        durations = [m.estimated_duration_min for m in missions if m.estimated_duration_min is not None]

        # Compute average dispatch time from incident.requested_at -> mission.assigned_at
        dispatch_secs: List[float] = []
        if missions:
            inc_ids = {m.incident_id for m in missions}
            inc_map = {
                inc.id: inc
                for inc in self.db.scalars(
                    select(AmbulanceIncident).where(AmbulanceIncident.id.in_(inc_ids))
                ).all()
            }
            for m in missions:
                inc = inc_map.get(m.incident_id)
                if inc and inc.requested_at and m.assigned_at:
                    delta = (_as_utc(m.assigned_at) - _as_utc(inc.requested_at)).total_seconds()  # type: ignore[operator]
                    if 0 <= delta <= 3600:
                        dispatch_secs.append(delta)

        return FleetMetricsOut(
            mode="simulation" if is_simulation else "live",
            total_ambulances=len(fleet),
            available_ambulances=counts["AVAILABLE"],
            assigned_ambulances=counts["ASSIGNED"],
            en_route_ambulances=counts["EN_ROUTE"],
            on_scene_ambulances=counts["ON_SCENE"],
            transporting_ambulances=counts["TRANSPORTING"],
            offline_ambulances=counts["OFFLINE"],
            maintenance_ambulances=counts["MAINTENANCE"],
            active_incidents=active_incidents,
            completed_missions=len(completed),
            average_dispatch_seconds=(
                round(sum(dispatch_secs) / len(dispatch_secs), 1) if dispatch_secs else None
            ),
            average_estimated_response_minutes=(
                round(sum(durations) / len(durations), 1) if durations else None
            ),
            computed_at=_utc_now(),
        )

    def create_ambulance(self, payload: AmbulanceCreateRequest, actor: User) -> AmbulanceOut:
        existing = self.db.scalar(
            select(Ambulance).where(
                (Ambulance.vehicle_code == payload.vehicle_code)
                | (Ambulance.registration_number == payload.registration_number)
            )
        )
        if existing is not None:
            raise AppException(
                "An ambulance with this vehicle code or registration number already exists.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="AMBULANCE_EXISTS",
            )
        amb = Ambulance(
            vehicle_code=payload.vehicle_code,
            registration_number=payload.registration_number,
            ambulance_type=payload.ambulance_type,
            operator_name=payload.operator_name,
            hospital_id=payload.hospital_id,
            operational_status="AVAILABLE",
            current_latitude=payload.current_latitude,
            current_longitude=payload.current_longitude,
            last_location_update=_utc_now() if payload.current_latitude is not None else None,
            is_active=True,
            is_simulation=payload.is_simulation,
            data_source="synthetic_demo" if payload.is_simulation else "live_fleet",
        )
        self.db.add(amb)
        self.db.flush()

        for code in payload.capability_codes:
            label = CAPABILITY_CATALOG.get(code, code.replace("_", " ").title())
            self.db.add(
                AmbulanceCapability(
                    ambulance_id=amb.id,
                    capability_code=code,
                    label=label,
                    verified_in_fleet=True,
                )
            )
        record_audit_log(
            self.db,
            entity_type="ambulance",
            entity_id=amb.id,
            action="AMBULANCE_CREATED",
            actor=actor,
            new_state=amb.operational_status,
        )
        self.db.commit()
        self.db.refresh(amb)
        return serialize_ambulance(amb, include_sensitive=True)

    def update_ambulance(
        self, ambulance_id: int, payload: AmbulanceUpdateRequest, actor: User
    ) -> AmbulanceOut:
        amb = self.db.get(Ambulance, ambulance_id)
        if amb is None:
            raise AppException(
                "Ambulance not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="AMBULANCE_NOT_FOUND",
            )
        prev = amb.operational_status
        if payload.operational_status is not None:
            amb.operational_status = payload.operational_status
        if payload.hospital_id is not None:
            amb.hospital_id = payload.hospital_id
        if payload.is_active is not None:
            amb.is_active = payload.is_active
        if payload.operator_name is not None:
            amb.operator_name = payload.operator_name

        record_audit_log(
            self.db,
            entity_type="ambulance",
            entity_id=amb.id,
            action="AMBULANCE_UPDATED",
            actor=actor,
            previous_state=prev,
            new_state=amb.operational_status,
        )
        self.db.commit()
        self.db.refresh(amb)
        return serialize_ambulance(amb, include_sensitive=True)

    def create_incident(
        self,
        payload: AmbulanceIncidentCreateRequest,
        *,
        actor: Optional[User] = None,
    ) -> IncidentTrackingOut:
        if payload.idempotency_key:
            existing = self.db.scalar(
                select(AmbulanceIncident).where(
                    AmbulanceIncident.idempotency_key == payload.idempotency_key
                )
            )
            if existing is not None:
                return self.get_incident_tracking(existing.id, actor=actor)

        if not payload.location_consent:
            raise AppException(
                "Explicit location consent or manual pickup selection is required.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="LOCATION_CONSENT_REQUIRED",
            )

        classification = classify_emergency_category(
            payload.emergency_category, payload.description
        )
        patient_id: Optional[int] = None
        if actor is not None and actor.role == "patient":
            patient = self.db.scalar(select(Patient).where(Patient.user_id == actor.id))
            if patient is not None:
                patient_id = patient.id

        now = _utc_now()
        code = f"INC-{'SIM' if payload.is_simulation else 'LIVE'}-{int(now.timestamp() * 1000) % 1000000}"
        incident = AmbulanceIncident(
            incident_code=code,
            patient_id=patient_id,
            requested_by_user_id=actor.id if actor else None,
            emergency_category=classification.category_code,
            description=payload.description,
            priority=payload.priority or classification.default_priority,
            latitude=payload.latitude,
            longitude=payload.longitude,
            location_accuracy=payload.location_accuracy,
            location_consent=payload.location_consent,
            contact_phone=payload.contact_phone or (actor.phone if actor else None),
            incident_status="REQUESTED",
            idempotency_key=payload.idempotency_key,
            is_simulation=payload.is_simulation,
            data_source="synthetic_demo" if payload.is_simulation else "live_request",
            requested_at=now,
        )
        self.db.add(incident)
        self.db.flush()

        record_audit_log(
            self.db,
            entity_type="incident",
            entity_id=incident.id,
            action="INCIDENT_CREATED",
            actor=actor,
            new_state="REQUESTED",
            details={"category": classification.category_code, "is_simulation": payload.is_simulation},
        )

        if payload.auto_dispatch:
            dispatcher = AmbulanceDispatchService(
                self.db, allow_external_osrm=self.allow_external_osrm
            )
            dispatcher.assign_ambulance(
                incident,
                destination_hospital_id=payload.preferred_hospital_id,
                actor=actor,
            )

        self.db.commit()
        return self.get_incident_tracking(incident.id, actor=actor)

    def get_incident_tracking(
        self, incident_id: int, *, actor: Optional[User] = None
    ) -> IncidentTrackingOut:
        inc = self.db.get(AmbulanceIncident, incident_id)
        if inc is None:
            raise AppException(
                "Ambulance incident not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="INCIDENT_NOT_FOUND",
            )
        if not inc.is_simulation:
            from app.modules.ambulance_grid.simulation_service import simulation_service

            simulation_service.advance_live_demo_motion(self.db)
            self.db.refresh(inc)

        # Authorization check for live requests
        if not inc.is_simulation and actor is not None:
            if actor.role == "patient" and inc.requested_by_user_id not in (None, actor.id):
                raise AppException(
                    "You are not authorized to view this incident.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="FORBIDDEN",
                )

        mission: Optional[AmbulanceMission] = None
        if inc.assigned_mission_id:
            mission = self.db.scalar(
                select(AmbulanceMission)
                .where(AmbulanceMission.id == inc.assigned_mission_id)
                .options(
                    selectinload(AmbulanceMission.ambulance).selectinload(Ambulance.capabilities),
                    selectinload(AmbulanceMission.ambulance)
                    .selectinload(Ambulance.driver_assignment)
                    .selectinload(AmbulanceDriver.user),
                    selectinload(AmbulanceMission.destination_hospital),
                )
            )

        include_sensitive = actor is not None and actor.role in {
            "platform_admin",
            "hospital_admin",
            "driver",
        }
        amb_out: Optional[AmbulanceOut] = None
        mission_out: Optional[AmbulanceMissionOut] = None

        if mission is not None:
            amb = mission.ambulance
            amb_out = serialize_ambulance(
                amb,
                include_sensitive=include_sensitive,
                include_driver_contact=True,
                active_mission_id=mission.id,
            )
            route_coords: List[List[float]] = []
            if amb.current_latitude is not None and amb.current_longitude is not None:
                if mission.mission_status in (
                    "PATIENT_PICKED_UP",
                    "EN_ROUTE_TO_HOSPITAL",
                ) and mission.destination_hospital is not None:
                    est = estimate_road_route(
                        amb.current_latitude,
                        amb.current_longitude,
                        mission.destination_hospital.latitude,
                        mission.destination_hospital.longitude,
                        allow_external_osrm=self.allow_external_osrm,
                    )
                    route_coords = est.coordinates
                else:
                    est = estimate_road_route(
                        amb.current_latitude,
                        amb.current_longitude,
                        mission.pickup_latitude,
                        mission.pickup_longitude,
                        allow_external_osrm=self.allow_external_osrm,
                    )
                    route_coords = est.coordinates
            mission_out = serialize_mission(mission, route_coordinates=route_coords)

        cls = classify_emergency_category(inc.emergency_category, inc.description)
        recs = recommend_destination_hospitals(
            self.db,
            pickup_latitude=inc.latitude,
            pickup_longitude=inc.longitude,
            classification=cls,
            allow_external_osrm=self.allow_external_osrm,
        )

        return IncidentTrackingOut(
            incident=serialize_incident(inc, include_contact=include_sensitive),
            mission=mission_out,
            ambulance=amb_out,
            recommended_hospitals=recs,
        )

    def list_incidents(
        self, *, is_simulation: bool, actor: Optional[User] = None, limit: int = 50
    ) -> List[AmbulanceIncidentOut]:
        stmt = select(AmbulanceIncident).where(
            AmbulanceIncident.is_simulation == is_simulation
        )
        if not is_simulation and actor is not None and actor.role == "patient":
            stmt = stmt.where(AmbulanceIncident.requested_by_user_id == actor.id)

        rows = list(self.db.scalars(stmt.order_by(AmbulanceIncident.requested_at.desc()).limit(limit)).all())
        priority_rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
        terminal = {"COMPLETED", "CANCELLED", "FAILED"}
        rows.sort(
            key=lambda r: (
                1 if r.incident_status in terminal else 0,
                priority_rank.get(r.priority, 9),
                -r.requested_at.timestamp(),
            )
        )
        include_contact = actor is not None and actor.role in {"platform_admin", "hospital_admin"}
        return [serialize_incident(r, include_contact=include_contact) for r in rows]

    def cancel_incident(self, incident_id: int, actor: User) -> AmbulanceIncidentOut:
        inc = self.db.get(AmbulanceIncident, incident_id)
        if inc is None:
            raise AppException(
                "Incident not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="INCIDENT_NOT_FOUND",
            )
        if actor.role == "patient" and inc.requested_by_user_id != actor.id:
            raise AppException(
                "You can only cancel your own ambulance request.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        if inc.incident_status in ("COMPLETED", "CANCELLED"):
            raise AppException(
                f"Incident is already {inc.incident_status}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )

        prev = inc.incident_status
        inc.incident_status = "CANCELLED"
        if inc.assigned_mission_id:
            msn = self.db.get(AmbulanceMission, inc.assigned_mission_id)
            if msn and msn.mission_status not in ("COMPLETED", "CANCELLED"):
                msn.mission_status = "CANCELLED"
                msn.cancelled_at = _utc_now()
                amb = self.db.get(Ambulance, msn.ambulance_id)
                if amb:
                    amb.operational_status = "AVAILABLE"
                if msn.driver_id:
                    drv = self.db.get(AmbulanceDriver, msn.driver_id)
                    if drv and drv.duty_status == "ON_MISSION":
                        drv.duty_status = "ON_DUTY"

        record_audit_log(
            self.db,
            entity_type="incident",
            entity_id=inc.id,
            action="INCIDENT_CANCELLED",
            actor=actor,
            previous_state=prev,
            new_state="CANCELLED",
        )
        self.db.commit()
        self.db.refresh(inc)
        return serialize_incident(inc, include_contact=True)

    # ── Driver Operations ──────────────────────────────────────────────────

    def _get_driver_record(self, user: User) -> AmbulanceDriver:
        drv = self.db.scalar(
            select(AmbulanceDriver)
            .where(AmbulanceDriver.user_id == user.id)
            .options(selectinload(AmbulanceDriver.ambulance))
        )
        if drv is None:
            raise AppException(
                "No driver profile is linked to this account.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DRIVER_PROFILE_NOT_FOUND",
            )
        return drv

    def set_driver_duty(self, user: User, payload: DriverDutyRequest) -> dict:
        drv = self._get_driver_record(user)
        prev = drv.duty_status
        drv.duty_status = payload.duty_status
        drv.last_seen_at = _utc_now()
        if drv.ambulance is not None:
            if payload.duty_status == "OFF_DUTY" and drv.ambulance.operational_status == "AVAILABLE":
                drv.ambulance.operational_status = "OFFLINE"
            elif payload.duty_status == "ON_DUTY" and drv.ambulance.operational_status == "OFFLINE":
                drv.ambulance.operational_status = "AVAILABLE"

        record_audit_log(
            self.db,
            entity_type="driver",
            entity_id=drv.id,
            action="DRIVER_DUTY_CHANGED",
            actor=user,
            previous_state=prev,
            new_state=drv.duty_status,
        )
        self.db.commit()
        return {
            "driver_id": drv.id,
            "duty_status": drv.duty_status,
            "ambulance_id": drv.ambulance_id,
            "ambulance_status": drv.ambulance.operational_status if drv.ambulance else None,
        }

    def get_driver_active_mission(self, user: User) -> dict:
        drv = self._get_driver_record(user)
        amb = drv.ambulance
        msn = self.db.scalar(
            select(AmbulanceMission)
            .where(
                AmbulanceMission.driver_id == drv.id,
                AmbulanceMission.mission_status.notin_(
                    ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                ),
            )
            .options(
                selectinload(AmbulanceMission.ambulance),
                selectinload(AmbulanceMission.destination_hospital),
            )
            .order_by(AmbulanceMission.assigned_at.desc())
        )
        return {
            "driver_id": drv.id,
            "duty_status": drv.duty_status,
            "ambulance": serialize_ambulance(amb, include_sensitive=True) if amb else None,
            "mission": serialize_mission(msn) if msn else None,
        }

    def update_driver_location(self, user: User, payload: DriverLocationRequest) -> dict:
        drv = self._get_driver_record(user)
        if drv.ambulance is None:
            raise AppException(
                "Driver has no assigned ambulance vehicle.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="NO_ASSIGNED_AMBULANCE",
            )
        amb = drv.ambulance
        now = _utc_now()
        drv.last_seen_at = now

        # Duplicate coordinate suppression (within ~5m and <15s)
        if (
            amb.current_latitude is not None
            and amb.current_longitude is not None
            and amb.last_location_update is not None
        ):
            age = (now - _as_utc(amb.last_location_update)).total_seconds()  # type: ignore[operator]
            if (
                age < 15
                and abs(amb.current_latitude - payload.latitude) < 0.00005
                and abs(amb.current_longitude - payload.longitude) < 0.00005
            ):
                return {
                    "accepted": True,
                    "deduplicated": True,
                    "ambulance_id": amb.id,
                    "recorded_at": now.isoformat(),
                }

        amb.current_latitude = payload.latitude
        amb.current_longitude = payload.longitude
        amb.last_location_update = now

        active_msn = self.db.scalar(
            select(AmbulanceMission).where(
                AmbulanceMission.ambulance_id == amb.id,
                AmbulanceMission.mission_status.notin_(
                    ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                ),
            )
        )
        self.db.add(
            AmbulanceLocationHistory(
                ambulance_id=amb.id,
                mission_id=active_msn.id if active_msn else None,
                latitude=payload.latitude,
                longitude=payload.longitude,
                accuracy_meters=payload.accuracy_meters,
                speed_kmh=payload.speed_kmh,
                heading_deg=payload.heading_deg,
                location_source=payload.location_source,
                recorded_at=now,
            )
        )
        self.db.commit()
        return {
            "accepted": True,
            "deduplicated": False,
            "ambulance_id": amb.id,
            "mission_id": active_msn.id if active_msn else None,
            "latitude": payload.latitude,
            "longitude": payload.longitude,
            "recorded_at": now.isoformat(),
        }

    def transition_mission_status(
        self,
        mission_id: int,
        new_status: str,
        *,
        actor: User,
        enforce_driver_ownership: bool = False,
        note: Optional[str] = None,
    ) -> AmbulanceMissionOut:
        msn = self.db.scalar(
            select(AmbulanceMission)
            .where(AmbulanceMission.id == mission_id)
            .options(
                selectinload(AmbulanceMission.ambulance),
                selectinload(AmbulanceMission.destination_hospital),
            )
        )
        if msn is None:
            raise AppException(
                "Mission not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="MISSION_NOT_FOUND",
            )

        if enforce_driver_ownership:
            drv = self._get_driver_record(actor)
            if msn.driver_id != drv.id:
                raise AppException(
                    "You can only update missions assigned to your vehicle.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="FORBIDDEN_DRIVER_MISMATCH",
                )

        allowed_next = ALLOWED_MISSION_TRANSITIONS.get(msn.mission_status, set())
        if new_status not in allowed_next:
            raise AppException(
                f"Cannot transition mission from {msn.mission_status} to {new_status}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )

        now = _utc_now()
        prev = msn.mission_status
        msn.mission_status = new_status

        if new_status == "DRIVER_ACCEPTED":
            msn.accepted_at = now
        elif new_status in ("DISPATCHED", "EN_ROUTE_TO_PICKUP"):
            msn.dispatched_at = msn.dispatched_at or now
        elif new_status == "ARRIVED_AT_PICKUP":
            msn.arrived_at = now
            msn.actual_arrival_at = now
        elif new_status == "PATIENT_PICKED_UP":
            msn.pickup_completed_at = now
        elif new_status == "ARRIVED_AT_HOSPITAL":
            msn.hospital_arrived_at = now
        elif new_status == "COMPLETED":
            msn.completed_at = now
            if actor.role == "hospital_admin":
                msn.handover_confirmed_by_hospital = True

        if note:
            msn.hospital_coordination_note = note

        amb = msn.ambulance
        if amb is not None and new_status in MISSION_TO_AMBULANCE_STATUS:
            amb.operational_status = MISSION_TO_AMBULANCE_STATUS[new_status]

        if new_status == "COMPLETED" and msn.driver_id:
            drv = self.db.get(AmbulanceDriver, msn.driver_id)
            if drv is not None and drv.duty_status == "ON_MISSION":
                drv.duty_status = "ON_DUTY"

        inc = self.db.get(AmbulanceIncident, msn.incident_id)
        if inc is not None:
            inc.incident_status = new_status

        record_audit_log(
            self.db,
            entity_type="mission",
            entity_id=msn.id,
            action=f"MISSION_{new_status}",
            actor=actor,
            previous_state=prev,
            new_state=new_status,
            details={"note": note} if note else None,
        )
        self.db.commit()
        self.db.refresh(msn)
        return serialize_mission(msn)

    def driver_reject_and_reassign(
        self, user: User, payload: DriverMissionRejectRequest
    ) -> dict:
        drv = self._get_driver_record(user)
        msn = self.db.scalar(
            select(AmbulanceMission)
            .where(AmbulanceMission.id == payload.mission_id)
            .options(selectinload(AmbulanceMission.ambulance))
        )
        if msn is None:
            raise AppException(
                "Mission not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="MISSION_NOT_FOUND",
            )
        if msn.driver_id != drv.id:
            raise AppException(
                "You can only reject a mission assigned to your vehicle.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN_DRIVER_MISMATCH",
            )

        rejected_amb_id = msn.ambulance_id
        prev = msn.mission_status
        msn.mission_status = "REJECTED"
        msn.cancelled_at = _utc_now()
        if msn.ambulance is not None:
            msn.ambulance.operational_status = "AVAILABLE"
        if drv.duty_status == "ON_MISSION":
            drv.duty_status = "ON_DUTY"

        inc = self.db.get(AmbulanceIncident, msn.incident_id)
        if inc is not None:
            inc.assigned_mission_id = None
            inc.incident_status = "SEARCHING"

        record_audit_log(
            self.db,
            entity_type="mission",
            entity_id=msn.id,
            action="MISSION_REJECTED_BY_DRIVER",
            actor=user,
            previous_state=prev,
            new_state="REJECTED",
            details={"reason": payload.reason},
        )
        self.db.flush()

        new_mission = None
        if inc is not None:
            dispatcher = AmbulanceDispatchService(
                self.db, allow_external_osrm=self.allow_external_osrm
            )
            new_mission, _ = dispatcher.assign_ambulance(
                inc,
                actor=user,
                exclude_ambulance_ids={rejected_amb_id},
            )
        self.db.commit()
        return {
            "rejected_mission_id": msn.id,
            "reassigned_mission_id": new_mission.id if new_mission else None,
            "incident_status": inc.incident_status if inc else None,
        }
