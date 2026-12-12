"""CareGrid Hospital Destination Coordination Service.

Reuses existing VaidyaX Hospital, BedInventory, and Doctor tables to rank
destination hospitals by emergency suitability, relevant specialty availability,
bed freshness, and estimated travel time—never fabricating ED acceptance.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import List

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.hospital import Hospital
from app.modules.ambulance_grid.classification import EmergencyClassification
from app.modules.ambulance_grid.routing_helper import estimate_road_route
from app.modules.ambulance_grid.schemas import DestinationHospitalRecommendation
from app.utils.geo import haversine_km


def recommend_destination_hospitals(
    db: Session,
    *,
    pickup_latitude: float,
    pickup_longitude: float,
    classification: EmergencyClassification,
    limit: int = 5,
    allow_external_osrm: bool = True,
) -> List[DestinationHospitalRecommendation]:
    """Rank operational hospitals for an ambulance destination without assuming nearest=best."""
    stmt = select(Hospital).options(
        selectinload(Hospital.bed_inventories),
        selectinload(Hospital.doctors),
    )
    hospitals = list(db.scalars(stmt).all())
    candidates = []

    for hosp in hospitals:
        if hosp.operating_status == "Temporarily Closed":
            continue
        if not (-90.0 <= hosp.latitude <= 90.0 and -180.0 <= hosp.longitude <= 180.0):
            continue
        straight_km = haversine_km(pickup_latitude, pickup_longitude, hosp.latitude, hosp.longitude)
        if straight_km > 60.0:
            continue
        candidates.append((hosp, straight_km))

    # Shortlist top 4 by straight-line proximity + emergency flag and fetch OSRM routes in parallel
    candidates.sort(key=lambda item: (0 if item[0].emergency_available else 1, item[1]))
    shortlist = candidates[:4]

    def _fetch_route(item):
        hosp, _ = item
        return estimate_road_route(
            pickup_latitude,
            pickup_longitude,
            hosp.latitude,
            hosp.longitude,
            allow_external_osrm=allow_external_osrm,
        )

    if len(shortlist) > 1 and allow_external_osrm:
        with ThreadPoolExecutor(max_workers=len(shortlist)) as pool:
            routes_list = list(pool.map(_fetch_route, shortlist))
    else:
        routes_list = [_fetch_route(item) for item in shortlist]

    scored: List[DestinationHospitalRecommendation] = []
    now = datetime.now(timezone.utc)

    for (hosp, _), route in zip(shortlist, routes_list):
        beds = list(hosp.bed_inventories)
        total_avail = sum(max(0, b.available_beds) for b in beds)
        icu_avail = sum(
            max(0, b.available_beds) for b in beds if b.bed_category.upper() == "ICU"
        )
        latest_update = max((b.last_updated for b in beds), default=hosp.updated_at)

        active_docs = [d for d in hosp.doctors if d.is_active]
        matching_docs = [
            d
            for d in active_docs
            if any(spec.lower() in d.specialization.lower() for spec in classification.relevant_specialties)
        ]

        # Transparent suitability score (0-100)
        time_score = max(0.0, 1.0 - min(route.duration_min, 45.0) / 45.0) * 40.0
        emergency_score = 20.0 if hosp.emergency_available else 5.0
        specialty_score = min(1.0, len(matching_docs) / 2.0) * 20.0
        if classification.requires_icu_bed_preference:
            bed_score = 15.0 if icu_avail > 0 else (7.0 if total_avail > 0 else 0.0)
        else:
            bed_score = 15.0 if total_avail > 0 else 0.0

        freshness_hours = 24.0
        if latest_update is not None:
            lu = latest_update if latest_update.tzinfo else latest_update.replace(tzinfo=timezone.utc)
            freshness_hours = max(0.0, (now - lu).total_seconds() / 3600.0)
        freshness_score = max(0.0, 1.0 - min(freshness_hours, 24.0) / 24.0) * 5.0

        total_score = round(
            time_score + emergency_score + specialty_score + bed_score + freshness_score, 1
        )

        reasons: List[str] = []
        if hosp.emergency_available:
            reasons.append("emergency-capable")
        if matching_docs:
            reasons.append(f"{len(matching_docs)} relevant specialist(s)")
        if classification.requires_icu_bed_preference and icu_avail > 0:
            reasons.append(f"{icu_avail} synthetic ICU bed(s) listed")
        elif total_avail > 0:
            reasons.append(f"{total_avail} synthetic bed(s) listed")
        else:
            reasons.append("no synthetic beds currently listed")
        reasons.append(f"~{route.duration_min:.0f} min est. ({route.source})")

        scored.append(
            DestinationHospitalRecommendation(
                hospital_id=hosp.id,
                hospital_name=hosp.hospital_name,
                hospital_type=hosp.hospital_type,
                city=hosp.city,
                latitude=hosp.latitude,
                longitude=hosp.longitude,
                emergency_available=hosp.emergency_available,
                available_beds_total=total_avail,
                icu_beds_available=icu_avail,
                matching_specialty_doctors=len(matching_docs),
                estimated_distance_km=route.distance_km,
                estimated_duration_min=route.duration_min,
                suitability_score=total_score,
                reason=f"Recommended: {', '.join(reasons)}.",
                inventory_last_updated=latest_update,
            )
        )

    scored.sort(key=lambda r: r.suitability_score, reverse=True)
    return scored[:limit]
