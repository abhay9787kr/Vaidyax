from typing import Dict

from app.modules.intelligent_care.feature_engineering import FEATURE_NAMES

# Configurable weights summing to 1.0 (clinical/service match outweighs proximity)
BASELINE_WEIGHTS: Dict[str, float] = {
    "specialty_match": 0.22,
    "bed_category_match": 0.20,
    "emergency_capability_match": 0.16,
    "distance_score": 0.16,
    "available_beds_norm": 0.10,
    "bed_availability_ratio": 0.08,
    "operational_status_score": 0.05,
    "specialty_doctor_count_norm": 0.03,
}


def compute_baseline_score(
    features: Dict[str, float],
    weights: Dict[str, float] | None = None,
) -> float:
    """Compute a transparent 0-100 deterministic suitability score from engineered features."""
    w = weights or BASELINE_WEIGHTS
    score = 0.0
    for name in FEATURE_NAMES:
        score += features.get(name, 0.0) * w.get(name, 0.0)
    return round(max(0.0, min(100.0, score * 100.0)), 2)
