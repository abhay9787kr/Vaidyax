from typing import List, Tuple

from app.modules.intelligent_care.hospital_candidate_service import HospitalCandidate
from app.modules.intelligent_care.schemas import ParsedRequirements, PatientRequirementRequest


def build_explanation(
    candidate: HospitalCandidate,
    parsed: ParsedRequirements,
    raw_request: PatientRequirementRequest,
) -> Tuple[List[str], List[str], str]:
    """Build transparent match_reasons, limitations, and aggregate availability_status."""
    hosp = candidate.hospital
    beds = candidate.beds
    reasons: List[str] = []
    limitations: List[str] = []

    if parsed.effective_specialty:
        reasons.append(
            f"Matched specialty: {parsed.effective_specialty} ({len(candidate.matching_doctors)} active doctor(s) in demo directory)"
        )
    elif candidate.matching_doctors:
        reasons.append(f"{len(candidate.matching_doctors)} active doctor(s) listed at facility")

    if parsed.effective_bed_category:
        pref_bed = next(
            (b for b in beds if b.bed_category == parsed.effective_bed_category),
            None,
        )
        if pref_bed is not None:
            reasons.append(
                f"{pref_bed.bed_category} beds (simulated): {pref_bed.available_beds} available of {pref_bed.total_beds} ({pref_bed.availability_status})"
            )
    else:
        total_avail = sum(b.available_beds for b in beds)
        total_beds = sum(b.total_beds for b in beds)
        reasons.append(f"Simulated bed capacity: {total_avail} available of {total_beds} total")

    if hosp.emergency_available:
        reasons.append("Emergency department flagged as available in demonstration dataset")
    elif parsed.requires_emergency_capability:
        limitations.append("Hospital does not flag emergency availability")

    if candidate.distance_km is not None:
        if parsed.location_confidence == "exact_coordinates":
            reasons.append(f"Distance: {candidate.distance_km:.1f} km straight-line from your coordinates")
        else:
            reasons.append(
                f"Distance: {candidate.distance_km:.1f} km straight-line from {parsed.effective_city or 'city'} center"
            )
    else:
        limitations.append("No location provided; results are not ranked by geographic distance")

    if parsed.location_confidence == "city_center":
        limitations.append("Estimated from city center; share exact coordinates on the map for precise distance")

    if raw_request.accessibility_required:
        limitations.append(
            "Accessibility features are not tracked in the current hospital database schema; please verify directly with the facility"
        )

    limitations.append("Synthetic demonstration data — verify real-world availability with the hospital")

    # Aggregate availability status
    total_avail = sum(b.available_beds for b in beds)
    if total_avail <= 0:
        agg_status = "Full"
    elif any(b.availability_status == "Available" for b in beds):
        agg_status = "Available"
    else:
        agg_status = "Limited"

    return reasons, limitations, agg_status
