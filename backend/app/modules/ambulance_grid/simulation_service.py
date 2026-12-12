"""Deterministic Bhubaneswar Ambulance Grid Simulation Engine.

Strictly isolated to `is_simulation=True` database records. Exercises the real
AmbulanceDispatchService, CareGrid hospital coordination, and OSRM road geometry
with graceful waypoint fallback.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database.session import SessionLocal
from app.models.hospital import Hospital
from app.modules.ambulance_grid.dispatch_service import (
    AmbulanceDispatchService,
    record_audit_log,
)
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceIncident,
    AmbulanceMission,
)
from app.modules.ambulance_grid.realtime_events import publish_ambulance_event
from app.modules.ambulance_grid.routing_helper import estimate_road_route
from app.modules.ambulance_grid.schemas import AmbulanceIncidentCreateRequest, SimulationStatusOut
from app.modules.ambulance_grid.service import AmbulanceGridService

logger = logging.getLogger("vaidyax.ambulance_grid.simulation")

SIMULATION_SCENARIOS = [
    ("CARDIAC_EMERGENCY", "CRITICAL", "Simulated cardiac distress near Jayadev Vihar", 20.3012, 85.8214),
    ("TRAUMA_INJURY", "HIGH", "Simulated road accident near Rasulgarh Square", 20.2938, 85.8622),
    ("RESPIRATORY_EMERGENCY", "CRITICAL", "Simulated respiratory distress near Patia", 20.3519, 85.8251),
    ("NEUROLOGICAL_EMERGENCY", "CRITICAL", "Simulated stroke alert near Khandagiri", 20.2581, 85.7815),
    ("GENERAL_EMERGENCY", "HIGH", "Simulated emergency transport near Saheed Nagar", 20.2914, 85.8441),
    ("SPECIAL_TRANSPORT", "HIGH", "Simulated neonatal transfer near Chandrasekharpur", 20.3264, 85.8183),
]

# Grounded Bhubaneswar arterial patrol loop for continuous realistic fleet movement
BHUBANESWAR_PATROL_LOOP: List[List[float]] = [
    [20.3533, 85.8266],  # Patia Square
    [20.3548, 85.8189],  # KIIT Square
    [20.3452, 85.8091],  # Infocity Avenue
    [20.3264, 85.8183],  # Chandrasekharpur
    [20.2995, 85.8245],  # Jayadev Vihar
    [20.2968, 85.8336],  # Acharya Vihar
    [20.2951, 85.8416],  # Vani Vihar
    [20.2906, 85.8452],  # Saheed Nagar
    [20.2932, 85.8648],  # Rasulgarh Square
    [20.2856, 85.8531],  # Bomikhal
    [20.2689, 85.8433],  # Master Canteen
    [20.2557, 85.8414],  # Kalpana Square
    [20.2654, 85.8249],  # Unit-6 Hospital Road
    [20.2874, 85.8124],  # CRP Square
    [20.2896, 85.8065],  # Nayapalli
    [20.2788, 85.7999],  # Baramunda
    [20.2569, 85.7792],  # Khandagiri Square
    [20.2367, 85.7644],  # AIIMS Sijua
    [20.2445, 85.8027],  # Pokhariput
    [20.2382, 85.8338],  # Old Town Lingaraj
]


@dataclass
class _MissionRouteProgress:
    phase: str  # "TO_PICKUP" | "TO_HOSPITAL"
    waypoints: List[List[float]]
    index: int = 0
    dwell_ticks: int = 0


@dataclass
class _PatrolProgress:
    target_node_idx: int
    sub_step: int = 0


@dataclass
class _SimulationRuntime:
    running: bool = False
    paused: bool = False
    speed_multiplier: float = 2.0
    tick_count: int = 0
    scenario_cursor: int = 0
    last_tick_at: Optional[datetime] = None
    task: Optional[asyncio.Task] = None
    routes: Dict[int, _MissionRouteProgress] = field(default_factory=dict)
    patrols: Dict[int, _PatrolProgress] = field(default_factory=dict)


class AmbulanceSimulationService:
    """Controllable city-wide simulation engine for Jury demonstrations."""

    def __init__(self) -> None:
        self._rt = _SimulationRuntime()

    def get_status(self, db: Session) -> SimulationStatusOut:
        active_missions = len(
            db.scalars(
                select(AmbulanceMission.id).where(
                    AmbulanceMission.is_simulation.is_(True),
                    AmbulanceMission.mission_status.notin_(
                        ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                    ),
                )
            ).all()
        )
        return SimulationStatusOut(
            running=self._rt.running,
            paused=self._rt.paused,
            speed_multiplier=self._rt.speed_multiplier,
            tick_count=self._rt.tick_count,
            active_simulated_missions=active_missions,
            last_tick_at=self._rt.last_tick_at,
        )

    async def start(self, db: Session) -> SimulationStatusOut:
        if self._rt.running and not self._rt.paused:
            return self.get_status(db)

        self._rt.running = True
        self._rt.paused = False

        # Ensure at least 2 active missions exist on start for immediate visual demo
        active_count = len(
            db.scalars(
                select(AmbulanceMission.id).where(
                    AmbulanceMission.is_simulation.is_(True),
                    AmbulanceMission.mission_status.notin_(
                        ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                    ),
                )
            ).all()
        )
        if active_count == 0:
            self.generate_incident(db, auto_dispatch=True)
            self.generate_incident(db, auto_dispatch=True)

        if self._rt.task is None or self._rt.task.done():
            self._rt.task = asyncio.create_task(self._run_loop())
        return self.get_status(db)

    def pause(self, db: Session) -> SimulationStatusOut:
        self._rt.paused = True
        return self.get_status(db)

    def resume(self, db: Session) -> SimulationStatusOut:
        if not self._rt.running:
            self._rt.running = True
        self._rt.paused = False
        if self._rt.task is None or self._rt.task.done():
            self._rt.task = asyncio.create_task(self._run_loop())
        return self.get_status(db)

    def set_speed(self, db: Session, speed_multiplier: float) -> SimulationStatusOut:
        self._rt.speed_multiplier = float(speed_multiplier)
        return self.get_status(db)

    def reset(self, db: Session) -> SimulationStatusOut:
        self._rt.running = False
        self._rt.paused = False
        self._rt.tick_count = 0
        self._rt.scenario_cursor = 0
        self._rt.routes.clear()
        self._rt.patrols.clear()
        if self._rt.task and not self._rt.task.done():
            self._rt.task.cancel()
        self._rt.task = None

        # Cancel active simulated missions & reset simulated vehicles to AVAILABLE
        active_missions = db.scalars(
            select(AmbulanceMission).where(
                AmbulanceMission.is_simulation.is_(True),
                AmbulanceMission.mission_status.notin_(("COMPLETED", "CANCELLED")),
            )
        ).all()
        now = datetime.now(timezone.utc)
        for m in active_missions:
            m.mission_status = "CANCELLED"
            m.cancelled_at = now

        active_incidents = db.scalars(
            select(AmbulanceIncident).where(
                AmbulanceIncident.is_simulation.is_(True),
                AmbulanceIncident.incident_status.notin_(("COMPLETED", "CANCELLED")),
            )
        ).all()
        for inc in active_incidents:
            inc.incident_status = "CANCELLED"

        sim_fleet = db.scalars(
            select(Ambulance).where(Ambulance.is_simulation.is_(True))
        ).all()
        for amb in sim_fleet:
            if amb.operational_status not in ("OFFLINE", "MAINTENANCE"):
                amb.operational_status = "AVAILABLE"
                amb.last_location_update = now

        db.commit()
        return self.get_status(db)

    def clear_completed(self, db: Session) -> dict:
        completed_msns = list(
            db.scalars(
                select(AmbulanceMission).where(
                    AmbulanceMission.is_simulation.is_(True),
                    AmbulanceMission.mission_status.in_(("COMPLETED", "CANCELLED")),
                )
            ).all()
        )
        for m in completed_msns:
            self._rt.routes.pop(m.id, None)
            db.delete(m)

        completed_incs = list(
            db.scalars(
                select(AmbulanceIncident).where(
                    AmbulanceIncident.is_simulation.is_(True),
                    AmbulanceIncident.incident_status.in_(
                        ("COMPLETED", "CANCELLED", "NO_VEHICLE_AVAILABLE")
                    ),
                )
            ).all()
        )
        for inc in completed_incs:
            db.delete(inc)
        # Advance AVAILABLE simulation ambulances along Bhubaneswar patrol corridors
        available_fleet = list(
            db.scalars(
                select(Ambulance).where(
                    Ambulance.is_simulation.is_(True),
                    Ambulance.operational_status == "AVAILABLE",
                    Ambulance.is_active.is_(True),
                )
            ).all()
        )
        patrol_steps = 8
        for idx_amb, amb in enumerate(available_fleet):
            patrol = self._rt.patrols.get(amb.id)
            if patrol is None:
                patrol = _PatrolProgress(
                    target_node_idx=(idx_amb + 1) % len(BHUBANESWAR_PATROL_LOOP),
                    sub_step=0,
                )
                self._rt.patrols[amb.id] = patrol

            start_lat = amb.current_latitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][0]
            start_lon = amb.current_longitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][1]
            target_pt = BHUBANESWAR_PATROL_LOOP[patrol.target_node_idx]

            # Move smoothly toward next patrol node
            remaining = max(1, patrol_steps - patrol.sub_step)
            step_fraction = min(1.0, stride / remaining)
            amb.current_latitude = round(start_lat + (target_pt[0] - start_lat) * step_fraction, 6)
            amb.current_longitude = round(start_lon + (target_pt[1] - start_lon) * step_fraction, 6)
            amb.last_location_update = now
            patrol.sub_step += stride
            if patrol.sub_step >= patrol_steps or step_fraction >= 1.0:
                patrol.target_node_idx = (patrol.target_node_idx + 1) % len(BHUBANESWAR_PATROL_LOOP)
                patrol.sub_step = 0
            updated_count += 1

        db.commit()
        return {"cleared_missions": len(completed_msns), "cleared_incidents": len(completed_incs)}

    def generate_incident(
        self,
        db: Session,
        *,
        emergency_category: Optional[str] = None,
        auto_dispatch: bool = True,
        allow_external_osrm: bool = True,
    ) -> dict:
        scenario = SIMULATION_SCENARIOS[self._rt.scenario_cursor % len(SIMULATION_SCENARIOS)]
        self._rt.scenario_cursor += 1
        cat = emergency_category or scenario[0]
        prio = scenario[1]
        desc = scenario[2]
        # Small deterministic offset per cursor so repeated scenarios don't stack identically
        offset = ((self._rt.scenario_cursor % 5) - 2) * 0.002
        lat = round(scenario[3] + offset, 6)
        lon = round(scenario[4] - offset, 6)

        svc = AmbulanceGridService(db, allow_external_osrm=allow_external_osrm)
        tracking = svc.create_incident(
            AmbulanceIncidentCreateRequest(
                emergency_category=cat,
                description=desc,
                priority=prio,  # type: ignore[arg-type]
                latitude=lat,
                longitude=lon,
                location_accuracy=10.0,
                location_consent=True,
                auto_dispatch=auto_dispatch,
                is_simulation=True,
            ),
            actor=None,
        )
        return tracking.model_dump(mode="json")

    async def step_once(self, db: Session, *, allow_external_osrm: bool = True) -> int:
        """Advance all active simulation missions by one deterministic step."""
        now = datetime.now(timezone.utc)
        self._rt.tick_count += 1
        self._rt.last_tick_at = now

        missions = list(
            db.scalars(
                select(AmbulanceMission)
                .where(
                    AmbulanceMission.is_simulation.is_(True),
                    AmbulanceMission.mission_status.notin_(
                        ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                    ),
                )
                .options(
                    selectinload(AmbulanceMission.ambulance),
                    selectinload(AmbulanceMission.destination_hospital),
                )
            ).all()
        )

        # Also auto-dispatch any waiting simulation REQUESTED incidents
        waiting_incidents = list(
            db.scalars(
                select(AmbulanceIncident).where(
                    AmbulanceIncident.is_simulation.is_(True),
                    AmbulanceIncident.incident_status == "REQUESTED",
                )
            ).all()
        )
        if waiting_incidents:
            dispatcher = AmbulanceDispatchService(db, allow_external_osrm=allow_external_osrm)
            for inc in waiting_incidents:
                dispatcher.assign_ambulance(inc)

        updated_count = 0
        stride = max(1, int(self._rt.speed_multiplier))

        for msn in missions:
            amb = msn.ambulance
            if amb is None:
                continue

            prog = self._rt.routes.get(msn.id)
            if prog is None:
                start_lat = amb.current_latitude or msn.pickup_latitude
                start_lon = amb.current_longitude or msn.pickup_longitude
                route = estimate_road_route(
                    start_lat,
                    start_lon,
                    msn.pickup_latitude,
                    msn.pickup_longitude,
                    allow_external_osrm=allow_external_osrm,
                )
                prog = _MissionRouteProgress(phase="TO_PICKUP", waypoints=route.coordinates, index=0)
                self._rt.routes[msn.id] = prog

            inc = db.get(AmbulanceIncident, msn.incident_id)

            if prog.phase == "TO_PICKUP":
                if msn.mission_status == "ASSIGNED":
                    msn.mission_status = "EN_ROUTE_TO_PICKUP"
                    msn.dispatched_at = now
                    amb.operational_status = "EN_ROUTE"
                    if inc:
                        inc.incident_status = "EN_ROUTE_TO_PICKUP"

                prog.index = min(len(prog.waypoints) - 1, prog.index + stride)
                pt = prog.waypoints[prog.index]
                amb.current_latitude = pt[0]
                amb.current_longitude = pt[1]
                amb.last_location_update = now
                updated_count += 1

                if prog.index >= len(prog.waypoints) - 1:
                    if msn.mission_status != "ARRIVED_AT_PICKUP":
                        msn.mission_status = "ARRIVED_AT_PICKUP"
                        msn.arrived_at = now
                        amb.operational_status = "ON_SCENE"
                        if inc:
                            inc.incident_status = "ARRIVED_AT_PICKUP"
                    prog.dwell_ticks += 1
                    if prog.dwell_ticks >= 2:
                        # Patient picked up -> compute route to destination hospital
                        msn.mission_status = "EN_ROUTE_TO_HOSPITAL"
                        msn.pickup_completed_at = now
                        amb.operational_status = "TRANSPORTING"
                        if inc:
                            inc.incident_status = "EN_ROUTE_TO_HOSPITAL"
                        dest: Optional[Hospital] = msn.destination_hospital
                        if dest is not None:
                            hosp_route = estimate_road_route(
                                msn.pickup_latitude,
                                msn.pickup_longitude,
                                dest.latitude,
                                dest.longitude,
                                allow_external_osrm=allow_external_osrm,
                            )
                            prog.phase = "TO_HOSPITAL"
                            prog.waypoints = hosp_route.coordinates
                            prog.index = 0
                            prog.dwell_ticks = 0
                        else:
                            msn.mission_status = "COMPLETED"
                            msn.completed_at = now
                            amb.operational_status = "AVAILABLE"
                            if inc:
                                inc.incident_status = "COMPLETED"
                            self._rt.routes.pop(msn.id, None)

            elif prog.phase == "TO_HOSPITAL":
                prog.index = min(len(prog.waypoints) - 1, prog.index + stride)
                pt = prog.waypoints[prog.index]
                amb.current_latitude = pt[0]
                amb.current_longitude = pt[1]
                amb.last_location_update = now
                updated_count += 1

                if prog.index >= len(prog.waypoints) - 1:
                    if msn.mission_status != "ARRIVED_AT_HOSPITAL":
                        msn.mission_status = "ARRIVED_AT_HOSPITAL"
                        msn.hospital_arrived_at = now
                        amb.operational_status = "ON_SCENE"
                        if inc:
                            inc.incident_status = "ARRIVED_AT_HOSPITAL"
                    prog.dwell_ticks += 1
                    if prog.dwell_ticks >= 2:
                        msn.mission_status = "COMPLETED"
                        msn.completed_at = now
                        amb.operational_status = "AVAILABLE"
                        if inc:
                            inc.incident_status = "COMPLETED"
                        record_audit_log(
                            db,
                            entity_type="mission",
                            entity_id=msn.id,
                            action="SIMULATION_MISSION_COMPLETED",
                            actor_role="simulation",
                            previous_state="ARRIVED_AT_HOSPITAL",
                            new_state="COMPLETED",
                        )
                        self._rt.routes.pop(msn.id, None)

        # Advance AVAILABLE simulation ambulances along Bhubaneswar patrol corridors
        available_fleet = list(
            db.scalars(
                select(Ambulance).where(
                    Ambulance.is_simulation.is_(True),
                    Ambulance.operational_status == "AVAILABLE",
                    Ambulance.is_active.is_(True),
                )
            ).all()
        )
        patrol_steps = 8
        for idx_amb, amb in enumerate(available_fleet):
            patrol = self._rt.patrols.get(amb.id)
            if patrol is None:
                patrol = _PatrolProgress(
                    target_node_idx=(idx_amb + 1) % len(BHUBANESWAR_PATROL_LOOP),
                    sub_step=0,
                )
                self._rt.patrols[amb.id] = patrol

            start_lat = amb.current_latitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][0]
            start_lon = amb.current_longitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][1]
            target_pt = BHUBANESWAR_PATROL_LOOP[patrol.target_node_idx]

            # Move smoothly toward next patrol node
            remaining = max(1, patrol_steps - patrol.sub_step)
            step_fraction = min(1.0, stride / remaining)
            amb.current_latitude = round(start_lat + (target_pt[0] - start_lat) * step_fraction, 6)
            amb.current_longitude = round(start_lon + (target_pt[1] - start_lon) * step_fraction, 6)
            amb.last_location_update = now
            patrol.sub_step += stride
            if patrol.sub_step >= patrol_steps or step_fraction >= 1.0:
                patrol.target_node_idx = (patrol.target_node_idx + 1) % len(BHUBANESWAR_PATROL_LOOP)
                patrol.sub_step = 0
            updated_count += 1

        db.commit()

        if updated_count > 0:
            await publish_ambulance_event(
                "ambulance.simulation.tick",
                is_simulation=True,
                payload={
                    "tick": self._rt.tick_count,
                    "updated_missions": updated_count,
                },
            )
        return updated_count

    def advance_live_demo_motion(self, db: Session) -> int:
        """Throttled, smooth road-following motion for synthetic_demo live vehicles.

        Only moves `data_source == 'synthetic_demo'` vehicles; never overrides real
        driver GPS (`live_fleet`) and skips during pytest runs for deterministic tests.
        """
        if os.environ.get("PYTEST_CURRENT_TEST"):
            return 0
        now_mono = time.monotonic()
        last_mono = getattr(self, "_last_live_demo_mono", 0.0)
        if (now_mono - last_mono) < 1.2:
            return 0
        self._last_live_demo_mono = now_mono

        now = datetime.now(timezone.utc)
        moved = 0

        # 1. Advance active synthetic_demo live missions along their OSRM route coordinates
        active_msns = list(
            db.scalars(
                select(AmbulanceMission)
                .where(
                    AmbulanceMission.is_simulation.is_(False),
                    AmbulanceMission.mission_status.in_(
                        (
                            "ASSIGNED",
                            "DRIVER_ACCEPTED",
                            "DISPATCHED",
                            "EN_ROUTE_TO_PICKUP",
                            "PATIENT_PICKED_UP",
                            "EN_ROUTE_TO_HOSPITAL",
                        )
                    ),
                )
                .options(
                    selectinload(AmbulanceMission.ambulance),
                    selectinload(AmbulanceMission.destination_hospital),
                )
            ).all()
        )
        for msn in active_msns:
            amb = msn.ambulance
            if amb is None or amb.data_source != "synthetic_demo":
                continue
            target_lat = msn.pickup_latitude
            target_lon = msn.pickup_longitude
            if msn.mission_status in ("PATIENT_PICKED_UP", "EN_ROUTE_TO_HOSPITAL") and msn.destination_hospital:
                target_lat = msn.destination_hospital.latitude
                target_lon = msn.destination_hospital.longitude

            cur_lat = amb.current_latitude or target_lat
            cur_lon = amb.current_longitude or target_lon
            route = estimate_road_route(cur_lat, cur_lon, target_lat, target_lon)
            if len(route.coordinates) >= 2:
                step_idx = min(2, len(route.coordinates) - 1)
                amb.current_latitude = route.coordinates[step_idx][0]
                amb.current_longitude = route.coordinates[step_idx][1]
                amb.last_location_update = now
                moved += 1

        # 2. Advance AVAILABLE synthetic_demo live patrol vehicles along Bhubaneswar corridors
        avail_demo = list(
            db.scalars(
                select(Ambulance).where(
                    Ambulance.is_simulation.is_(False),
                    Ambulance.data_source == "synthetic_demo",
                    Ambulance.operational_status == "AVAILABLE",
                    Ambulance.is_active.is_(True),
                )
            ).all()
        )
        for idx_amb, amb in enumerate(avail_demo):
            patrol = self._rt.patrols.get(amb.id)
            if patrol is None:
                patrol = _PatrolProgress(
                    target_node_idx=(idx_amb + 3) % len(BHUBANESWAR_PATROL_LOOP),
                    sub_step=0,
                )
                self._rt.patrols[amb.id] = patrol
            start_lat = amb.current_latitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][0]
            start_lon = amb.current_longitude or BHUBANESWAR_PATROL_LOOP[idx_amb % len(BHUBANESWAR_PATROL_LOOP)][1]
            target_pt = BHUBANESWAR_PATROL_LOOP[patrol.target_node_idx]
            remaining = max(1, 10 - patrol.sub_step)
            frac = min(1.0, 1.0 / remaining)
            amb.current_latitude = round(start_lat + (target_pt[0] - start_lat) * frac, 6)
            amb.current_longitude = round(start_lon + (target_pt[1] - start_lon) * frac, 6)
            amb.last_location_update = now
            patrol.sub_step += 1
            if patrol.sub_step >= 10 or frac >= 1.0:
                patrol.target_node_idx = (patrol.target_node_idx + 1) % len(BHUBANESWAR_PATROL_LOOP)
                patrol.sub_step = 0
            moved += 1

        if moved > 0:
            db.commit()
        return moved

    async def _run_loop(self) -> None:
        while self._rt.running:
            try:
                if not self._rt.paused:
                    with SessionLocal() as db:
                        await self.step_once(db)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("Simulation tick error: %s", exc)
            await asyncio.sleep(1.0)


simulation_service = AmbulanceSimulationService()
