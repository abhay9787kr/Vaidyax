"""FastAPI REST endpoints for VaidyaX Ambulance Grid (CareGrid)."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.dependencies import get_current_user, require_roles
from app.core.exceptions import AppException
from app.database.session import get_db
from app.models.user import User
from app.modules.ambulance_grid.classification import classify_emergency_category
from app.modules.ambulance_grid.dispatch_service import AmbulanceDispatchService
from app.modules.ambulance_grid.hospital_coordination import recommend_destination_hospitals
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceMission,
)
from app.modules.ambulance_grid.realtime_events import publish_ambulance_event
from app.modules.ambulance_grid.routing_helper import estimate_road_route
from app.modules.ambulance_grid.schemas import (
    AmbulanceCreateRequest,
    AmbulanceIncidentCreateRequest,
    AmbulanceIncidentOut,
    AmbulanceMissionOut,
    AmbulanceOut,
    AmbulanceUpdateRequest,
    DispatchAssignRequest,
    DriverDutyRequest,
    DriverLocationRequest,
    DriverMissionActionRequest,
    DriverMissionRejectRequest,
    FleetMetricsOut,
    IncidentTrackingOut,
    SimulationIncidentRequest,
    SimulationSpeedRequest,
    SimulationStatusOut,
)
from app.modules.ambulance_grid.service import (
    AmbulanceGridService,
    serialize_ambulance,
    serialize_incident,
    serialize_mission,
)
from app.modules.ambulance_grid.simulation_service import simulation_service
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta

router = APIRouter(tags=["Ambulance Grid"])

DISPATCH_ADMIN_ROLES = ("platform_admin", "hospital_admin")


# ── Fleet Management ─────────────────────────────────────────────────────────


@router.get("/ambulances", response_model=PaginatedResponse[AmbulanceOut])
def list_ambulances(
    mode: str = Query(default="simulation", pattern="^(simulation|live)$"),
    status_filter: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AmbulanceOut]:
    is_sim = mode == "simulation"
    include_sensitive = current_user.role in {"platform_admin", "hospital_admin", "driver"}
    svc = AmbulanceGridService(db)
    items, total = svc.list_fleet(
        is_simulation=is_sim,
        status_filter=status_filter,
        include_sensitive=include_sensitive,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, (total + page_size - 1) // page_size)
    return PaginatedResponse(
        message="Ambulance fleet retrieved.",
        data=items,
        pagination=PaginationMeta(
            page=page,
            page_size=page_size,
            total_items=total,
            total_pages=total_pages,
        ),
    )


@router.get("/ambulances/metrics", response_model=ApiResponse[FleetMetricsOut])
def get_fleet_metrics(
    mode: str = Query(default="simulation", pattern="^(simulation|live)$"),
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[FleetMetricsOut]:
    metrics = AmbulanceGridService(db).get_fleet_metrics(is_simulation=(mode == "simulation"))
    return ApiResponse(message="Fleet metrics computed.", data=metrics)


@router.get("/ambulances/availability", response_model=ApiResponse[List[AmbulanceOut]])
def list_available_ambulances(
    mode: str = Query(default="simulation", pattern="^(simulation|live)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[AmbulanceOut]]:
    include_sensitive = current_user.role in {"platform_admin", "hospital_admin"}
    items, _ = AmbulanceGridService(db).list_fleet(
        is_simulation=(mode == "simulation"),
        status_filter="AVAILABLE",
        include_sensitive=include_sensitive,
        page=1,
        page_size=100,
    )
    return ApiResponse(message="Available ambulances retrieved.", data=items)


# ── Driver Operations (declared before /{ambulance_id} path param) ───────────


@router.post("/ambulances/driver/duty", response_model=ApiResponse[dict])
async def update_driver_duty(
    payload: DriverDutyRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    result = AmbulanceGridService(db).set_driver_duty(current_user, payload)
    await publish_ambulance_event(
        "ambulance.status.updated",
        is_simulation=False,
        payload=result,
        target_user_ids=[current_user.id],
    )
    return ApiResponse(message="Driver duty status updated.", data=result)


@router.get("/ambulances/driver/mission", response_model=ApiResponse[dict])
def get_driver_mission(
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    data = AmbulanceGridService(db).get_driver_active_mission(current_user)
    return ApiResponse(message="Driver mission status retrieved.", data=data)


@router.post("/ambulances/driver/accept", response_model=ApiResponse[AmbulanceMissionOut])
async def driver_accept_mission(
    payload: DriverMissionActionRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceMissionOut]:
    msn = AmbulanceGridService(db).transition_mission_status(
        payload.mission_id,
        "DRIVER_ACCEPTED",
        actor=current_user,
        enforce_driver_ownership=True,
        note=payload.note,
    )
    await publish_ambulance_event(
        "ambulance.driver.accepted",
        is_simulation=msn.is_simulation,
        payload={"mission_id": msn.id, "ambulance_id": msn.ambulance_id, "status": msn.mission_status},
        hospital_id=msn.destination_hospital_id,
    )
    return ApiResponse(message="Assignment accepted.", data=msn)


@router.post("/ambulances/driver/reject", response_model=ApiResponse[dict])
async def driver_reject_mission(
    payload: DriverMissionRejectRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    result = AmbulanceGridService(db).driver_reject_and_reassign(current_user, payload)
    await publish_ambulance_event(
        "ambulance.driver.rejected",
        is_simulation=False,
        payload=result,
    )
    return ApiResponse(message="Assignment rejected and reassignment evaluated.", data=result)


@router.post("/ambulances/driver/location", response_model=ApiResponse[dict])
async def driver_update_location(
    payload: DriverLocationRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    result = AmbulanceGridService(db).update_driver_location(current_user, payload)
    if not result.get("deduplicated"):
        await publish_ambulance_event(
            "ambulance.location.updated",
            is_simulation=False,
            payload=result,
            target_user_ids=[current_user.id],
        )
    return ApiResponse(message="Driver location processed.", data=result)


@router.post("/ambulances/driver/status", response_model=ApiResponse[AmbulanceMissionOut])
async def driver_update_mission_status(
    payload: DriverMissionActionRequest,
    current_user: User = Depends(require_roles("driver")),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceMissionOut]:
    msn = AmbulanceGridService(db).transition_mission_status(
        payload.mission_id,
        payload.status,
        actor=current_user,
        enforce_driver_ownership=True,
        note=payload.note,
    )
    await publish_ambulance_event(
        "ambulance.mission.updated",
        is_simulation=msn.is_simulation,
        payload={"mission_id": msn.id, "ambulance_id": msn.ambulance_id, "status": msn.mission_status},
        hospital_id=msn.destination_hospital_id,
    )
    return ApiResponse(message=f"Mission transitioned to {msn.mission_status}.", data=msn)


@router.get("/ambulances/{ambulance_id}", response_model=ApiResponse[AmbulanceOut])
def get_ambulance(
    ambulance_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceOut]:
    amb = db.scalar(
        select(Ambulance)
        .where(Ambulance.id == ambulance_id)
        .options(
            selectinload(Ambulance.capabilities),
            selectinload(Ambulance.driver_assignment).selectinload(AmbulanceDriver.user),
        )
    )
    if amb is None:
        raise AppException(
            "Ambulance not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="AMBULANCE_NOT_FOUND",
        )
    include_sensitive = current_user.role in {"platform_admin", "hospital_admin", "driver"}
    return ApiResponse(
        message="Ambulance details retrieved.",
        data=serialize_ambulance(amb, include_sensitive=include_sensitive),
    )


@router.post("/ambulances", response_model=ApiResponse[AmbulanceOut], status_code=201)
def create_ambulance(
    payload: AmbulanceCreateRequest,
    current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceOut]:
    created = AmbulanceGridService(db).create_ambulance(payload, current_user)
    return ApiResponse(message="Ambulance registered.", data=created)


@router.patch("/ambulances/{ambulance_id}", response_model=ApiResponse[AmbulanceOut])
async def update_ambulance(
    ambulance_id: int,
    payload: AmbulanceUpdateRequest,
    current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceOut]:
    updated = AmbulanceGridService(db).update_ambulance(ambulance_id, payload, current_user)
    await publish_ambulance_event(
        "ambulance.status.updated",
        is_simulation=updated.is_simulation,
        payload={"ambulance_id": updated.id, "operational_status": updated.operational_status},
    )
    return ApiResponse(message="Ambulance updated.", data=updated)


# ── Patient & Incident Operations ────────────────────────────────────────────


@router.post("/ambulance-incidents", response_model=ApiResponse[IncidentTrackingOut], status_code=201)
async def create_ambulance_incident(
    payload: AmbulanceIncidentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[IncidentTrackingOut]:
    if payload.is_simulation and current_user.role not in DISPATCH_ADMIN_ROLES:
        raise AppException(
            "Only dispatch administrators can create simulated incidents.",
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="FORBIDDEN",
        )
    tracking = AmbulanceGridService(db).create_incident(payload, actor=current_user)
    await publish_ambulance_event(
        "ambulance.incident.created",
        is_simulation=tracking.incident.is_simulation,
        payload={
            "incident_id": tracking.incident.id,
            "incident_status": tracking.incident.incident_status,
            "mission_id": tracking.mission.id if tracking.mission else None,
        },
        target_user_ids=[current_user.id],
        hospital_id=tracking.mission.destination_hospital_id if tracking.mission else None,
    )
    return ApiResponse(message="Ambulance request recorded.", data=tracking)


@router.get("/ambulance-incidents", response_model=ApiResponse[List[AmbulanceIncidentOut]])
def list_ambulance_incidents(
    mode: str = Query(default="simulation", pattern="^(simulation|live)$"),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[AmbulanceIncidentOut]]:
    items = AmbulanceGridService(db).list_incidents(
        is_simulation=(mode == "simulation"),
        actor=current_user,
        limit=limit,
    )
    return ApiResponse(message="Incidents retrieved.", data=items)


@router.get("/ambulance-incidents/{incident_id}", response_model=ApiResponse[AmbulanceIncidentOut])
def get_ambulance_incident(
    incident_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceIncidentOut]:
    tracking = AmbulanceGridService(db).get_incident_tracking(incident_id, actor=current_user)
    return ApiResponse(message="Incident retrieved.", data=tracking.incident)


@router.get(
    "/ambulance-incidents/{incident_id}/tracking",
    response_model=ApiResponse[IncidentTrackingOut],
)
def track_ambulance_incident(
    incident_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[IncidentTrackingOut]:
    tracking = AmbulanceGridService(db).get_incident_tracking(incident_id, actor=current_user)
    return ApiResponse(message="Live incident tracking retrieved.", data=tracking)


@router.post(
    "/ambulance-incidents/{incident_id}/cancel",
    response_model=ApiResponse[AmbulanceIncidentOut],
)
async def cancel_ambulance_incident(
    incident_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceIncidentOut]:
    inc = AmbulanceGridService(db).cancel_incident(incident_id, current_user)
    await publish_ambulance_event(
        "ambulance.mission.cancelled",
        is_simulation=inc.is_simulation,
        payload={"incident_id": inc.id, "incident_status": inc.incident_status},
        target_user_ids=[current_user.id],
    )
    return ApiResponse(message="Ambulance incident cancelled.", data=inc)


# ── Dispatch Operations ──────────────────────────────────────────────────────


@router.post("/ambulance-dispatch/{incident_id}/analyze", response_model=ApiResponse[dict])
def analyze_incident_dispatch(
    incident_id: int,
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    inc = db.get(AmbulanceIncident, incident_id)
    if inc is None:
        raise AppException(
            "Incident not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="INCIDENT_NOT_FOUND",
        )
    dispatcher = AmbulanceDispatchService(db)
    cls, candidates = dispatcher.evaluate_candidates(inc)
    hospitals = recommend_destination_hospitals(
        db,
        pickup_latitude=inc.latitude,
        pickup_longitude=inc.longitude,
        classification=cls,
    )
    return ApiResponse(
        message="Incident dispatch analysis completed.",
        data={
            "classification": {
                "category_code": cls.category_code,
                "label": cls.label,
                "default_priority": cls.default_priority,
                "required_capabilities": cls.required_capabilities,
                "preferred_ambulance_types": cls.preferred_ambulance_types,
                "relevant_specialties": cls.relevant_specialties,
                "guidance_note": cls.guidance_note,
            },
            "candidates": [c.model_dump(mode="json") for c in candidates],
            "recommended_hospitals": [h.model_dump(mode="json") for h in hospitals],
        },
    )


@router.get("/ambulance-dispatch/{incident_id}/candidates", response_model=ApiResponse[list])
def get_dispatch_candidates(
    incident_id: int,
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[list]:
    inc = db.get(AmbulanceIncident, incident_id)
    if inc is None:
        raise AppException(
            "Incident not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="INCIDENT_NOT_FOUND",
        )
    _, candidates = AmbulanceDispatchService(db).evaluate_candidates(inc)
    return ApiResponse(
        message="Dispatch candidates evaluated.",
        data=[c.model_dump(mode="json") for c in candidates],
    )


@router.post(
    "/ambulance-dispatch/{incident_id}/assign",
    response_model=ApiResponse[IncidentTrackingOut],
)
async def assign_ambulance_to_incident(
    incident_id: int,
    payload: DispatchAssignRequest,
    current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[IncidentTrackingOut]:
    inc = db.get(AmbulanceIncident, incident_id)
    if inc is None:
        raise AppException(
            "Incident not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="INCIDENT_NOT_FOUND",
        )
    if inc.assigned_mission_id is not None:
        raise AppException(
            "Incident already has an active mission; use reassign instead.",
            status_code=status.HTTP_409_CONFLICT,
            error_code="INCIDENT_ALREADY_ASSIGNED",
        )

    dispatcher = AmbulanceDispatchService(db)
    mission, _ = dispatcher.assign_ambulance(
        inc,
        ambulance_id=payload.ambulance_id,
        destination_hospital_id=payload.destination_hospital_id,
        actor=current_user,
        override_reason=payload.override_reason,
    )
    db.commit()
    tracking = AmbulanceGridService(db).get_incident_tracking(inc.id, actor=current_user)
    if mission is not None:
        await publish_ambulance_event(
            "ambulance.mission.assigned",
            is_simulation=inc.is_simulation,
            payload={
                "incident_id": inc.id,
                "mission_id": mission.id,
                "ambulance_id": mission.ambulance_id,
            },
            hospital_id=mission.destination_hospital_id,
        )
    return ApiResponse(message="Dispatch assignment evaluated.", data=tracking)


@router.post(
    "/ambulance-dispatch/{incident_id}/reassign",
    response_model=ApiResponse[IncidentTrackingOut],
)
async def reassign_ambulance(
    incident_id: int,
    payload: DispatchAssignRequest,
    current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[IncidentTrackingOut]:
    inc = db.get(AmbulanceIncident, incident_id)
    if inc is None:
        raise AppException(
            "Incident not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="INCIDENT_NOT_FOUND",
        )
    excluded = set()
    if inc.assigned_mission_id is not None:
        old_msn = db.get(AmbulanceMission, inc.assigned_mission_id)
        if old_msn is not None:
            excluded.add(old_msn.ambulance_id)
            old_msn.mission_status = "CANCELLED"
            old_amb = db.get(Ambulance, old_msn.ambulance_id)
            if old_amb is not None:
                old_amb.operational_status = "AVAILABLE"
        inc.assigned_mission_id = None
        inc.incident_status = "SEARCHING"
        db.flush()

    dispatcher = AmbulanceDispatchService(db)
    mission, _ = dispatcher.assign_ambulance(
        inc,
        ambulance_id=payload.ambulance_id,
        destination_hospital_id=payload.destination_hospital_id,
        actor=current_user,
        override_reason=payload.override_reason,
        exclude_ambulance_ids=excluded if payload.ambulance_id is None else None,
    )
    db.commit()
    tracking = AmbulanceGridService(db).get_incident_tracking(inc.id, actor=current_user)
    if mission is not None:
        await publish_ambulance_event(
            "ambulance.mission.reassigned",
            is_simulation=inc.is_simulation,
            payload={"incident_id": inc.id, "mission_id": mission.id, "ambulance_id": mission.ambulance_id},
            hospital_id=mission.destination_hospital_id,
        )
    return ApiResponse(message="Ambulance reassigned.", data=tracking)


# ── Mission Operations ───────────────────────────────────────────────────────


@router.get("/ambulance-missions", response_model=ApiResponse[List[AmbulanceMissionOut]])
def list_missions(
    mode: str = Query(default="simulation", pattern="^(simulation|live)$"),
    active_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[List[AmbulanceMissionOut]]:
    is_sim = mode == "simulation"
    stmt = (
        select(AmbulanceMission)
        .where(AmbulanceMission.is_simulation == is_sim)
        .options(
            selectinload(AmbulanceMission.ambulance),
            selectinload(AmbulanceMission.destination_hospital),
        )
        .order_by(AmbulanceMission.assigned_at.desc())
    )
    if active_only:
        stmt = stmt.where(
            AmbulanceMission.mission_status.notin_(
                ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
            )
        )
    if current_user.role == "hospital_admin" and current_user.hospital_id is not None and not is_sim:
        stmt = stmt.where(AmbulanceMission.destination_hospital_id == current_user.hospital_id)

    missions = list(db.scalars(stmt.limit(50)).all())
    out: List[AmbulanceMissionOut] = []
    for m in missions:
        coords: List[List[float]] = []
        if active_only and m.ambulance and m.ambulance.current_latitude and m.ambulance.current_longitude:
            if m.mission_status in ("PATIENT_PICKED_UP", "EN_ROUTE_TO_HOSPITAL") and m.destination_hospital:
                coords = estimate_road_route(
                    m.ambulance.current_latitude,
                    m.ambulance.current_longitude,
                    m.destination_hospital.latitude,
                    m.destination_hospital.longitude,
                ).coordinates
            else:
                coords = estimate_road_route(
                    m.ambulance.current_latitude,
                    m.ambulance.current_longitude,
                    m.pickup_latitude,
                    m.pickup_longitude,
                ).coordinates
        out.append(serialize_mission(m, route_coordinates=coords))
    return ApiResponse(message="Missions retrieved.", data=out)


@router.get("/ambulance-missions/{mission_id}", response_model=ApiResponse[AmbulanceMissionOut])
def get_mission(
    mission_id: int,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceMissionOut]:
    msn = db.scalar(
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
    return ApiResponse(message="Mission retrieved.", data=serialize_mission(msn))


@router.post(
    "/ambulance-missions/{mission_id}/status",
    response_model=ApiResponse[AmbulanceMissionOut],
)
async def update_mission_status(
    mission_id: int,
    payload: DriverMissionActionRequest,
    current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[AmbulanceMissionOut]:
    msn = AmbulanceGridService(db).transition_mission_status(
        mission_id,
        payload.status,
        actor=current_user,
        enforce_driver_ownership=False,
        note=payload.note,
    )
    await publish_ambulance_event(
        "ambulance.mission.updated",
        is_simulation=msn.is_simulation,
        payload={"mission_id": msn.id, "status": msn.mission_status},
        hospital_id=msn.destination_hospital_id,
    )
    return ApiResponse(message=f"Mission status updated to {msn.mission_status}.", data=msn)


# ── Simulation Operations ────────────────────────────────────────────────────


@router.get("/ambulance-simulation/status", response_model=ApiResponse[SimulationStatusOut])
def get_simulation_status(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    return ApiResponse(message="Simulation status.", data=simulation_service.get_status(db))


@router.post("/ambulance-simulation/start", response_model=ApiResponse[SimulationStatusOut])
async def start_simulation(
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    status_out = await simulation_service.start(db)
    return ApiResponse(message="Simulation started.", data=status_out)


@router.post("/ambulance-simulation/pause", response_model=ApiResponse[SimulationStatusOut])
def pause_simulation(
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    return ApiResponse(message="Simulation paused.", data=simulation_service.pause(db))


@router.post("/ambulance-simulation/resume", response_model=ApiResponse[SimulationStatusOut])
def resume_simulation(
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    return ApiResponse(message="Simulation resumed.", data=simulation_service.resume(db))


@router.post("/ambulance-simulation/reset", response_model=ApiResponse[SimulationStatusOut])
def reset_simulation(
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    return ApiResponse(message="Simulation reset.", data=simulation_service.reset(db))


@router.post("/ambulance-simulation/speed", response_model=ApiResponse[SimulationStatusOut])
def set_simulation_speed(
    payload: SimulationSpeedRequest,
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[SimulationStatusOut]:
    return ApiResponse(
        message="Simulation speed updated.",
        data=simulation_service.set_speed(db, payload.speed_multiplier),
    )


@router.post("/ambulance-simulation/generate-incident", response_model=ApiResponse[dict])
async def generate_simulation_incident(
    payload: SimulationIncidentRequest,
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    data = simulation_service.generate_incident(
        db,
        emergency_category=payload.emergency_category,
        auto_dispatch=payload.auto_dispatch,
    )
    await publish_ambulance_event(
        "ambulance.incident.created",
        is_simulation=True,
        payload={"incident_id": data["incident"]["id"]},
    )
    return ApiResponse(message="Simulated emergency generated.", data=data)


@router.post("/ambulance-simulation/clear-completed", response_model=ApiResponse[dict])
def clear_simulation_completed(
    _current_user: User = Depends(require_roles(*DISPATCH_ADMIN_ROLES)),
    db: Session = Depends(get_db),
) -> ApiResponse[dict]:
    return ApiResponse(
        message="Cleared completed simulated missions.",
        data=simulation_service.clear_completed(db),
    )
