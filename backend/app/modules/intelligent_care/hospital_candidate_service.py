from dataclasses import dataclass
from typing import List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.bed_inventory import BedInventory
from app.models.doctor import Doctor
from app.models.hospital import Hospital
from app.modules.intelligent_care.schemas import ParsedRequirements
from app.utils.geo import haversine_km


@dataclass
class HospitalCandidate:
    hospital: Hospital
    beds: List[BedInventory]
    matching_doctors: List[Doctor]
    distance_km: Optional[float]


def retrieve_eligible_candidates(
    db: Session,
    parsed: ParsedRequirements,
    max_distance_km: float = 50.0,
) -> Tuple[List[HospitalCandidate], int]:
    """Retrieve hospitals from SQLAlchemy and apply Stage A hard eligibility constraints.

    Returns (eligible_candidates, total_hospitals_evaluated).
    """
    stmt = select(Hospital).options(
        selectinload(Hospital.bed_inventories),
        selectinload(Hospital.doctors),
    )
    all_hospitals = list(db.scalars(stmt).all())
    total_evaluated = len(all_hospitals)

    eligible: List[HospitalCandidate] = []
    origin = parsed.effective_coordinates

    for hosp in all_hospitals:
        # 1. Must be operational (not Temporarily Closed)
        if hosp.operating_status == "Temporarily Closed":
            continue

        # 2. Must have valid Odisha/geographic coordinates
        if not (-90.0 <= hosp.latitude <= 90.0 and -180.0 <= hosp.longitude <= 180.0):
            continue

        # 3. Distance filter when coordinates are available
        dist_km: Optional[float] = None
        if origin is not None:
            dist_km = haversine_km(origin[0], origin[1], hosp.latitude, hosp.longitude)
            if dist_km > max_distance_km:
                continue
        elif parsed.effective_city:
            if hosp.city.lower() != parsed.effective_city.lower():
                continue

        # 4. Emergency capability hard constraint
        if parsed.requires_emergency_capability and not hosp.emergency_available:
            continue

        # 5. Bed availability hard constraints (never offer 0 available beds)
        beds = list(hosp.bed_inventories)
        total_available = sum(b.available_beds for b in beds)
        if total_available <= 0:
            continue

        if parsed.effective_bed_category is not None:
            matching_bed = next(
                (b for b in beds if b.bed_category == parsed.effective_bed_category),
                None,
            )
            if matching_bed is None or matching_bed.available_beds <= 0:
                continue

        # 6. Specialty hard constraint when a specialty is requested
        active_docs = [d for d in hosp.doctors if d.is_active]
        if parsed.effective_specialty:
            matching_docs = [
                d
                for d in active_docs
                if d.specialization.lower() == parsed.effective_specialty.lower()
            ]
            if not matching_docs:
                continue
        else:
            matching_docs = active_docs

        eligible.append(
            HospitalCandidate(
                hospital=hosp,
                beds=beds,
                matching_doctors=matching_docs,
                distance_km=dist_km,
            )
        )

    return eligible, total_evaluated
