from typing import List, Optional, Tuple

import pandas as pd

from app.modules.intelligent_care.model_registry import ModelRegistry, model_registry
from app.modules.intelligent_care.ranking_engine import compute_baseline_score


def predict_suitability(
    features_df: pd.DataFrame,
    registry: ModelRegistry = model_registry,
) -> Tuple[List[float], List[float], List[Optional[float]], str, str]:
    """Score candidates using calibrated ML + weighted baseline, or deterministic fallback.

    Returns:
      (suitability_scores, baseline_scores, operational_probabilities, inference_mode, model_version)
    """
    if features_df.empty:
        mode = "ml_plus_baseline" if registry.is_ml_available else "deterministic_fallback"
        version = str(registry.metadata.get("model_version", "baseline-1.0"))
        return [], [], [], mode, version

    baseline_scores = [
        compute_baseline_score(row.to_dict()) for _, row in features_df.iterrows()
    ]

    if not registry.is_ml_available:
        return (
            baseline_scores,
            baseline_scores,
            [None] * len(baseline_scores),
            "deterministic_fallback",
            "baseline-1.0",
        )

    probs = registry.model.predict_proba(features_df)[:, 1]
    op_probs: List[Optional[float]] = [round(float(p), 4) for p in probs]
    blended = [
        round(max(0.0, min(100.0, 0.60 * (float(p) * 100.0) + 0.40 * b)), 2)
        for p, b in zip(probs, baseline_scores)
    ]
    version = str(registry.metadata.get("model_version", "1.0.0"))
    return blended, baseline_scores, op_probs, "ml_plus_baseline", version
