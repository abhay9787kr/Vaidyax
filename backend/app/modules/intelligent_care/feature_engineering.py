import math
from datetime import datetime, timezone
from typing import Dict, List

import pandas as pd

from app.modules.intelligent_care.hospital_candidate_service import HospitalCandidate
from app.modules.intelligent_care.schemas import ParsedRequirements

FEATURE_NAMES: List[str] = [
    "specialty_match",
    "specialty_doctor_count_norm",
    "bed_category_match",
    "available_beds_norm",
    "bed_availability_ratio",
    "hospital_capacity_norm",
    "distance_score",
    "location_confidence",
    "emergency_capability_match",
    "availability_freshness",
    "operational_status_score",
]

LOCATION_CONFIDENCE_MAP: Dict[str, float] = {
    "exact_coordinates": 1.0,
    "city_center": 0.75,
    "none": 0.4,
}

OPERATIONAL_STATUS_MAP: Dict[str, float] = {
    "Operational": 1.0,
    "Emergency Only": 0.75,
    "Limited": 0.5,
    "Temporarily Closed": 0.0,
}


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def compute_candidate_features(
    candidate: HospitalCandidate,
    parsed: ParsedRequirements,
    max_distance_km: float = 50.0,
    reference_now: datetime | None = None,
) -> Dict[str, float]:
    """Compute reproducible, non-PII operational features for one hospital candidate."""
    now = reference_now or datetime.now(timezone.utc)
    hosp = candidate.hospital
    beds = candidate.beds

    total_beds = sum(b.total_beds for b in beds)
    total_available = sum(b.available_beds for b in beds)

    pref_bed = (
        next((b for b in beds if b.bed_category == parsed.effective_bed_category), None)
        if parsed.effective_bed_category
        else None
    )

    specialty_match = 1.0 if (not parsed.effective_specialty or len(candidate.matching_doctors) > 0) else 0.0
    doc_count_norm = min(len(candidate.matching_doctors) / 3.0, 1.0)

    bed_category_match = 1.0 if (not parsed.effective_bed_category or (pref_bed is not None and pref_bed.available_beds > 0)) else 0.0
    relevant_available = pref_bed.available_beds if pref_bed is not None else total_available
    relevant_total = pref_bed.total_beds if pref_bed is not None else total_beds

    available_beds_norm = min(relevant_available / 40.0, 1.0)
    bed_availability_ratio = (relevant_available / relevant_total) if relevant_total > 0 else 0.0
    hospital_capacity_norm = min(total_beds / 250.0, 1.0)

    if candidate.distance_km is not None and max_distance_km > 0:
        distance_score = max(0.0, min(1.0, 1.0 - (candidate.distance_km / max_distance_km)))
    else:
        distance_score = 0.5

    location_confidence = LOCATION_CONFIDENCE_MAP.get(parsed.location_confidence, 0.4)
    emergency_match = (
        1.0 if (not parsed.requires_emergency_capability or hosp.emergency_available) else 0.0
    )

    latest_update = max((_as_utc(b.last_updated) for b in beds), default=_as_utc(hosp.updated_at))
    hours_old = max(0.0, (now - latest_update).total_seconds() / 3600.0)
    availability_freshness = math.exp(-hours_old / 72.0)

    operational_status_score = OPERATIONAL_STATUS_MAP.get(hosp.operating_status, 0.5)

    return {
        "specialty_match": float(specialty_match),
        "specialty_doctor_count_norm": float(round(doc_count_norm, 4)),
        "bed_category_match": float(bed_category_match),
        "available_beds_norm": float(round(available_beds_norm, 4)),
        "bed_availability_ratio": float(round(bed_availability_ratio, 4)),
        "hospital_capacity_norm": float(round(hospital_capacity_norm, 4)),
        "distance_score": float(round(distance_score, 4)),
        "location_confidence": float(location_confidence),
        "emergency_capability_match": float(emergency_match),
        "availability_freshness": float(round(availability_freshness, 4)),
        "operational_status_score": float(operational_status_score),
    }


def build_feature_matrix(
    candidates: List[HospitalCandidate],
    parsed: ParsedRequirements,
    max_distance_km: float = 50.0,
) -> pd.DataFrame:
    """Build a pandas DataFrame with fixed column order matching FEATURE_NAMES."""
    rows = [
        compute_candidate_features(c, parsed, max_distance_km=max_distance_km)
        for c in candidates
    ]
    if not rows:
        return pd.DataFrame(columns=FEATURE_NAMES)
    return pd.DataFrame(rows, columns=FEATURE_NAMES)
