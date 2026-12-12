"""Intelligent Ambulance Dispatch Engine (CareGrid).

Implements two-layer dispatch:
  Layer A: Hard constraints (active, operational status, GPS freshness, driver duty,
           strict simulation/live isolation, and explicitly registered capabilities).
  Layer B: Weighted deterministic optimization (40% response time, 25% capability fit,
           15% operational readiness, 10% GPS freshness & confidence, 10% workload/coordination)
           with OSRM route-aware evaluation on a shortlisted set and atomic DB assignment.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from fastapi import status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.hospital import Hospital
from app.models.user import User
from app.modules.ambulance_grid.classification import (
    EmergencyClassification,
    classify_emergency_category,
)
from app.modules.ambulance_grid.hospital_coordination import recommend_destination_hospitals
from app.modules.ambulance_grid.ml_dispatch_model import ml_dispatch_model
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceAuditLog,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceMission,
)
from app.modules.ambulance_grid.routing_helper import estimate_road_route
from app.modules.ambulance_grid.schemas import (
    DestinationHospitalRecommendation,
    DispatchCandidateOut,
)
from app.utils.geo import haversine_km

# Engineering weights (sum = 1.00) — initial configurable dispatch weights, not clinical weights
WEIGHT_RESPONSE_TIME = 0.40
WEIGHT_CAPABILITY_FIT = 0.25
WEIGHT_READINESS = 0.15
WEIGHT_GPS_CONFIDENCE = 0.10
WEIGHT_WORKLOAD_COORD = 0.10

GPS_FRESHNESS_THRESHOLD_SECONDS = 600  # 10 minutes for live fleet


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def is_gps_stale(last_update: Optional[datetime], *, threshold_sec: int = GPS_FRESHNESS_THRESHOLD_SECONDS) -> bool:
    if last_update is None:
        return True
    age = (_utc_now() - _as_utc(last_update)).total_seconds()
    return age > threshold_sec


def record_audit_log(
    db: Session,
    *,
    entity_type: str,
    entity_id: int,
    action: str,
    actor: Optional[User] = None,
    actor_role: str = "system",
    previous_state: Optional[str] = None,
    new_state: Optional[str] = None,
    details: Optional[dict] = None,
) -> None:
    db.add(
        AmbulanceAuditLog(
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            actor_user_id=actor.id if actor else None,
            actor_role=actor.role if actor else actor_role,
            previous_state=previous_state,
            new_state=new_state,
            details_json=json.dumps(details) if details else None,
        )
    )


class AmbulanceDispatchService:
    """Backend-authoritative CareGrid intelligent dispatch and atomic assignment."""

    def __init__(self, db: Session, *, allow_external_osrm: bool = True) -> None:
        self.db = db
        self.allow_external_osrm = allow_external_osrm

    def evaluate_candidates(
        self,
        incident: AmbulanceIncident,
        *,
        exclude_ambulance_ids: Optional[set[int]] = None,
        target_hospital: Optional[Hospital] = None,
    ) -> Tuple[EmergencyClassification, List[DispatchCandidateOut]]:
        """Evaluate fleet eligibility (Layer A) and score eligible vehicles (Layer B)."""
        classification = classify_emergency_category(
            incident.emergency_category, incident.description
        )
        excluded = exclude_ambulance_ids or set()

        stmt = (
            select(Ambulance)
            .where(Ambulance.is_simulation == incident.is_simulation)
            .options(
                selectinload(Ambulance.capabilities),
                selectinload(Ambulance.driver_assignment),
            )
        )
        fleet = list(self.db.scalars(stmt).all())

        # Active mission check for double-assignment guard
        active_mission_amb_ids = set(
            self.db.scalars(
                select(AmbulanceMission.ambulance_id).where(
                    AmbulanceMission.is_simulation == incident.is_simulation,
                    AmbulanceMission.mission_status.notin_(
                        ("COMPLETED", "CANCELLED", "REJECTED", "FAILED")
                    ),
                )
            ).all()
        )

        # Layer A: Hard constraints
        eligible_prelim: List[Tuple[Ambulance, float]] = []
        ineligible_results: List[DispatchCandidateOut] = []

        for amb in fleet:
            reasons: List[str] = []
            if amb.id in excluded:
                reasons.append("Excluded from current reassignment pass")
            if not amb.is_active:
                reasons.append("Vehicle inactive")
            if amb.operational_status != "AVAILABLE":
                reasons.append(f"Status is {amb.operational_status}")
            if amb.id in active_mission_amb_ids:
                reasons.append("Already assigned to an active mission")
            if amb.current_latitude is None or amb.current_longitude is None:
                reasons.append("Missing GPS coordinates")
            elif (
                not amb.is_simulation
                and amb.data_source != "synthetic_demo"
                and is_gps_stale(amb.last_location_update)
            ):
                reasons.append("Live GPS signal is stale (>10 min)")

            if not amb.is_simulation:
                drv = amb.driver_assignment
                if drv is None or drv.duty_status != "ON_DUTY":
                    reasons.append("Assigned driver is not ON_DUTY")

            verified_caps = {
                c.capability_code for c in amb.capabilities if c.verified_in_fleet
            }
            missing_caps = [
                req for req in classification.required_capabilities if req not in verified_caps
            ]
            if missing_caps:
                reasons.append(f"Missing required capabilities: {', '.join(missing_caps)}")

            if reasons:
                ineligible_results.append(
                    DispatchCandidateOut(
                        ambulance_id=amb.id,
                        vehicle_code=amb.vehicle_code,
                        ambulance_type=amb.ambulance_type,
                        operational_status=amb.operational_status,
                        eligible=False,
                        ineligible_reasons=reasons,
                        total_score=0.0,
                        explanation=f"{amb.vehicle_code} ineligible: {'; '.join(reasons)}.",
                    )
                )
            else:
                straight_km = haversine_km(
                    amb.current_latitude,  # type: ignore[arg-type]
                    amb.current_longitude,  # type: ignore[arg-type]
                    incident.latitude,
                    incident.longitude,
                )
                eligible_prelim.append((amb, straight_km))

        # Shortlist top 4 eligible vehicles by straight-line proximity and fetch OSRM in parallel
        eligible_prelim.sort(key=lambda item: item[1])
        shortlist = eligible_prelim[:4]
        overflow = eligible_prelim[4:]

        def _fetch_amb_route(item):
            amb, _ = item
            return estimate_road_route(
                amb.current_latitude,  # type: ignore[arg-type]
                amb.current_longitude,  # type: ignore[arg-type]
                incident.latitude,
                incident.longitude,
                allow_external_osrm=self.allow_external_osrm,
            )

        if len(shortlist) > 1 and self.allow_external_osrm:
            with ThreadPoolExecutor(max_workers=len(shortlist)) as pool:
                shortlist_routes = list(pool.map(_fetch_amb_route, shortlist))
        else:
            shortlist_routes = [_fetch_amb_route(item) for item in shortlist]

        # Resolve reference hospital for proximity scoring if not explicitly passed
        ref_hospital = target_hospital
        if ref_hospital is None:
            ref_hospital = self.db.scalar(
                select(Hospital).where(Hospital.emergency_available.is_(True)).limit(1)
            )

        now = _utc_now()
        scored_eligible: List[DispatchCandidateOut] = []

        for (amb, _), route in zip(shortlist, shortlist_routes):
            hosp_prox_km = (
                round(
                    haversine_km(
                        amb.current_latitude,  # type: ignore[arg-type]
                        amb.current_longitude,  # type: ignore[arg-type]
                        ref_hospital.latitude,
                        ref_hospital.longitude,
                    ),
                    2,
                )
                if ref_hospital is not None
                else round(route.distance_km, 2)
            )
            scored_eligible.append(
                self._score_candidate(
                    amb=amb,
                    classification=classification,
                    distance_km=route.distance_km,
                    duration_min=route.duration_min,
                    hospital_proximity_km=hosp_prox_km,
                    route_source=route.source,
                    now=now,
                )
            )

        for amb, straight_km in overflow:
            road_km = round(max(0.2, straight_km * 1.32), 2)
            dur_min = round(max(1.5, (road_km / 28.0) * 60.0), 1)
            hosp_prox_km = (
                round(
                    haversine_km(
                        amb.current_latitude,  # type: ignore[arg-type]
                        amb.current_longitude,  # type: ignore[arg-type]
                        ref_hospital.latitude,
                        ref_hospital.longitude,
                    ),
                    2,
                )
                if ref_hospital is not None
                else road_km
            )
            scored_eligible.append(
                self._score_candidate(
                    amb=amb,
                    classification=classification,
                    distance_km=road_km,
                    duration_min=dur_min,
                    hospital_proximity_km=hosp_prox_km,
                    route_source="haversine_shortlist_overflow",
                    now=now,
                )
            )

        scored_eligible.sort(key=lambda c: c.total_score, reverse=True)
        return classification, scored_eligible + ineligible_results

    def _score_candidate(
        self,
        *,
        amb: Ambulance,
        classification: EmergencyClassification,
        distance_km: float,
        duration_min: float,
        hospital_proximity_km: float,
        route_source: str,
        now: datetime,
    ) -> DispatchCandidateOut:
        # 1. Response time score (lower duration -> higher score, normalized over 35 min window)
        resp_norm = max(0.0, 1.0 - min(duration_min, 35.0) / 35.0)

        # 2. Capability match (all required met; bonus for preferred vehicle type & extra capabilities)
        verified_caps = {c.capability_code for c in amb.capabilities if c.verified_in_fleet}
        is_pref_type = amb.ambulance_type in classification.preferred_ambulance_types
        type_bonus = 0.25 if is_pref_type else 0.0
        extra_ratio = min(1.0, len(verified_caps) / 8.0)
        cap_norm = min(1.0, 0.65 + type_bonus + 0.10 * extra_ratio)

        # 3. Operational readiness (AVAILABLE & active; driver verified)
        readiness_norm = 1.0 if amb.operational_status == "AVAILABLE" else 0.5

        # 4. GPS freshness & route confidence
        last_upd = _as_utc(amb.last_location_update)
        age_sec = (now - last_upd).total_seconds() if last_upd else 600.0
        freshness_norm = max(0.0, 1.0 - min(age_sec, 600.0) / 600.0)
        if amb.data_source == "synthetic_demo":
            freshness_norm = max(0.85, freshness_norm)
        if route_source != "osrm":
            freshness_norm *= 0.85

        # 5. Workload / coordination + hospital proximity
        hosp_prox_norm = max(0.0, 1.0 - min(hospital_proximity_km, 25.0) / 25.0)
        coord_norm = 0.6 * hosp_prox_norm + (0.4 if amb.hospital_id is not None else 0.25)

        weighted = (
            WEIGHT_RESPONSE_TIME * resp_norm
            + WEIGHT_CAPABILITY_FIT * cap_norm
            + WEIGHT_READINESS * readiness_norm
            + WEIGHT_GPS_CONFIDENCE * freshness_norm
            + WEIGHT_WORKLOAD_COORD * coord_norm
        )
        deterministic_score = round(weighted * 100.0, 2)

        ml_score: Optional[float] = None
        ml_ver: Optional[str] = None
        total_score = deterministic_score
        try:
            pred = ml_dispatch_model.predict(
                duration_min=duration_min,
                distance_pickup_km=distance_km,
                distance_hospital_km=hospital_proximity_km,
                capability_count=len(verified_caps),
                is_preferred_type=is_pref_type,
                gps_freshness_norm=freshness_norm,
            )
            ml_score = pred.score
            ml_ver = pred.model_version
            total_score = round(0.70 * deterministic_score + 0.30 * ml_score, 2)
        except Exception:
            # Deterministic fallback always succeeds
            pass

        explanation = (
            f"{amb.vehicle_code} ({amb.ambulance_type}) satisfies {classification.label} capabilities, "
            f"is {amb.operational_status}, est. {duration_min:.1f} min ({distance_km:.1f} km via {route_source}), "
            f"hospital proximity {hospital_proximity_km:.1f} km, CareGrid ML score {total_score:.1f}/100."
        )

        return DispatchCandidateOut(
            ambulance_id=amb.id,
            vehicle_code=amb.vehicle_code,
            ambulance_type=amb.ambulance_type,
            operational_status=amb.operational_status,
            eligible=True,
            ineligible_reasons=[],
            total_score=total_score,
            ml_predicted_score=ml_score,
            ml_model_version=ml_ver,
            hospital_proximity_km=hospital_proximity_km,
            estimated_distance_km=distance_km,
            estimated_duration_min=duration_min,
            route_source=route_source,
            score_breakdown={
                "response_time": round(resp_norm * WEIGHT_RESPONSE_TIME * 100, 1),
                "capability_fit": round(cap_norm * WEIGHT_CAPABILITY_FIT * 100, 1),
                "readiness": round(readiness_norm * WEIGHT_READINESS * 100, 1),
                "gps_confidence": round(freshness_norm * WEIGHT_GPS_CONFIDENCE * 100, 1),
                "coordination": round(coord_norm * WEIGHT_WORKLOAD_COORD * 100, 1),
                **({"ml_suitability": ml_score} if ml_score is not None else {}),
            },
            explanation=explanation,
        )

    def assign_ambulance(
        self,
        incident: AmbulanceIncident,
        *,
        ambulance_id: Optional[int] = None,
        destination_hospital_id: Optional[int] = None,
        actor: Optional[User] = None,
        override_reason: Optional[str] = None,
        exclude_ambulance_ids: Optional[set[int]] = None,
    ) -> Tuple[Optional[AmbulanceMission], List[DestinationHospitalRecommendation]]:
        """Atomically assign an eligible ambulance and recommend CareGrid destination hospitals."""
        target_hosp = (
            self.db.get(Hospital, destination_hospital_id)
            if destination_hospital_id is not None
            else None
        )
        classification, candidates = self.evaluate_candidates(
            incident,
            exclude_ambulance_ids=exclude_ambulance_ids,
            target_hospital=target_hosp,
        )
        eligible = [c for c in candidates if c.eligible]

        recommendations = recommend_destination_hospitals(
            self.db,
            pickup_latitude=incident.latitude,
            pickup_longitude=incident.longitude,
            classification=classification,
            allow_external_osrm=self.allow_external_osrm,
        )

        if not eligible:
            prev = incident.incident_status
            incident.incident_status = "NO_VEHICLE_AVAILABLE"
            record_audit_log(
                self.db,
                entity_type="incident",
                entity_id=incident.id,
                action="DISPATCH_NO_VEHICLE",
                actor=actor,
                previous_state=prev,
                new_state="NO_VEHICLE_AVAILABLE",
                details={"candidates_evaluated": len(candidates)},
            )
            self.db.flush()
            return None, recommendations

        chosen: Optional[DispatchCandidateOut] = None
        if ambulance_id is not None:
            chosen = next((c for c in eligible if c.ambulance_id == ambulance_id), None)
            if chosen is None:
                match = next((c for c in candidates if c.ambulance_id == ambulance_id), None)
                reason = (
                    match.explanation
                    if match
                    else "Requested ambulance is not in this operational namespace."
                )
                raise AppException(
                    reason,
                    status_code=status.HTTP_409_CONFLICT,
                    error_code="AMBULANCE_NOT_ELIGIBLE",
                )
        else:
            chosen = eligible[0]

        # Resolve destination hospital (human override if valid, else top CareGrid recommendation)
        dest_hosp_id = destination_hospital_id
        dest_note = "CareGrid Care Coordination recommendation (subject to hospital handover)."
        if dest_hosp_id is not None:
            hosp = self.db.get(Hospital, dest_hosp_id)
            if hosp is None:
                raise AppException(
                    "Selected destination hospital not found.",
                    status_code=status.HTTP_404_NOT_FOUND,
                    error_code="HOSPITAL_NOT_FOUND",
                )
            dest_note = f"Dispatcher/authorized destination: {hosp.hospital_name}."
        elif recommendations:
            dest_hosp_id = recommendations[0].hospital_id
            dest_note = recommendations[0].reason

        # Atomic conditional update on Ambulance so two concurrent dispatches cannot grab the same unit
        res = self.db.execute(
            update(Ambulance)
            .where(
                Ambulance.id == chosen.ambulance_id,
                Ambulance.operational_status == "AVAILABLE",
                Ambulance.is_active.is_(True),
                Ambulance.is_simulation == incident.is_simulation,
            )
            .values(operational_status="ASSIGNED", updated_at=_utc_now())
        )
        if res.rowcount != 1:
            raise AppException(
                f"Ambulance {chosen.vehicle_code} was just claimed by another dispatch.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="CONCURRENT_ASSIGNMENT_CONFLICT",
            )

        driver = self.db.scalar(
            select(AmbulanceDriver).where(AmbulanceDriver.ambulance_id == chosen.ambulance_id)
        )
        if driver is not None and not incident.is_simulation:
            driver.duty_status = "ON_MISSION"

        now = _utc_now()
        eta_dt = (
            now + timedelta(minutes=chosen.estimated_duration_min)
            if chosen.estimated_duration_min is not None
            else None
        )
        reason_text = chosen.explanation
        if override_reason:
            reason_text = f"{reason_text} Override note: {override_reason}"

        mission_status = "ASSIGNED" if incident.is_simulation else "ASSIGNED"
        mission_code = (
            f"MSN-{'SIM' if incident.is_simulation else 'LIVE'}-"
            f"{incident.id}-{uuid.uuid4().hex[:6].upper()}"
        )

        mission = AmbulanceMission(
            mission_code=mission_code,
            incident_id=incident.id,
            ambulance_id=chosen.ambulance_id,
            driver_id=driver.id if driver else None,
            pickup_latitude=incident.latitude,
            pickup_longitude=incident.longitude,
            destination_hospital_id=dest_hosp_id,
            mission_status=mission_status,
            assigned_at=now,
            estimated_arrival_at=eta_dt,
            estimated_distance_km=chosen.estimated_distance_km,
            estimated_duration_min=chosen.estimated_duration_min,
            assignment_reason=reason_text,
            dispatch_score=chosen.total_score,
            hospital_coordination_note=dest_note,
            is_simulation=incident.is_simulation,
        )
        self.db.add(mission)
        self.db.flush()

        prev_inc_status = incident.incident_status
        incident.assigned_mission_id = mission.id
        incident.incident_status = "ASSIGNED"

        record_audit_log(
            self.db,
            entity_type="mission",
            entity_id=mission.id,
            action="AMBULANCE_ASSIGNED",
            actor=actor,
            previous_state=prev_inc_status,
            new_state="ASSIGNED",
            details={
                "incident_id": incident.id,
                "ambulance_id": chosen.ambulance_id,
                "vehicle_code": chosen.vehicle_code,
                "score": chosen.total_score,
                "destination_hospital_id": dest_hosp_id,
            },
        )
        self.db.flush()
        return mission, recommendations
