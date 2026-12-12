"""Reproducible training pipeline for VaidyaX Intelligent Care ML ranker.

Target definition:
  `satisfies_operational_request` (binary 0/1) — whether a synthetic hospital candidate
  satisfies a simulated service-and-capacity request (specialty/bed/emergency match,
  adequate bed buffer, reasonable proximity, and operational status).
  This does NOT predict patient recovery, clinical outcomes, or disease diagnosis.
"""

from __future__ import annotations

import json
import random
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.modules.intelligent_care.feature_engineering import FEATURE_NAMES
from app.modules.intelligent_care.model_evaluation import evaluate_predictions
from app.modules.intelligent_care.ranking_engine import compute_baseline_score

ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_FILENAME = "care_ranker_v1.joblib"
METADATA_FILENAME = "care_ranker_v1_metadata.json"
MODEL_VERSION = "1.0.0"


def generate_synthetic_training_scenarios(
    n_scenarios: int = 450,
    candidates_per_scenario: int = 10,
    seed: int = 42,
) -> Tuple[pd.DataFrame, np.ndarray, np.ndarray, np.ndarray]:
    """Generate grouped synthetic candidate-scenario rows with zero train/test leakage."""
    rng = random.Random(seed)
    rows: List[Dict[str, float]] = []
    labels: List[int] = []
    groups: List[int] = []
    baseline_scores: List[float] = []

    for scenario_id in range(1, n_scenarios + 1):
        for _ in range(candidates_per_scenario):
            specialty_match = 1.0 if rng.random() > 0.20 else 0.0
            doc_count_norm = round(rng.uniform(0.33, 1.0) if specialty_match else 0.0, 4)
            bed_cat_match = 1.0 if rng.random() > 0.18 else 0.0
            avail_norm = round(rng.uniform(0.02, 1.0) if bed_cat_match else 0.0, 4)
            avail_ratio = round(rng.uniform(0.05, 0.95) if bed_cat_match else 0.0, 4)
            cap_norm = round(rng.uniform(0.15, 1.0), 4)
            dist_score = round(rng.uniform(0.05, 1.0), 4)
            loc_conf = rng.choice([0.4, 0.75, 1.0])
            em_match = 1.0 if rng.random() > 0.15 else 0.0
            freshness = round(rng.uniform(0.3, 1.0), 4)
            op_status = rng.choices([1.0, 0.75, 0.5], weights=[0.7, 0.15, 0.15], k=1)[0]

            feat = {
                "specialty_match": specialty_match,
                "specialty_doctor_count_norm": doc_count_norm,
                "bed_category_match": bed_cat_match,
                "available_beds_norm": avail_norm,
                "bed_availability_ratio": avail_ratio,
                "hospital_capacity_norm": cap_norm,
                "distance_score": dist_score,
                "location_confidence": loc_conf,
                "emergency_capability_match": em_match,
                "availability_freshness": freshness,
                "operational_status_score": op_status,
            }

            # Synthetic operational suitability rule + 5% realistic label noise
            latent = (
                2.2 * specialty_match
                + 2.0 * bed_cat_match
                + 1.6 * em_match
                + 1.5 * dist_score
                + 1.1 * avail_norm
                + 0.8 * avail_ratio
                + 0.6 * op_status
                - 5.2
            )
            prob_pos = 1.0 / (1.0 + np.exp(-latent))
            label = 1 if rng.random() < prob_pos else 0

            rows.append(feat)
            labels.append(label)
            groups.append(scenario_id)
            baseline_scores.append(compute_baseline_score(feat))

    X = pd.DataFrame(rows, columns=FEATURE_NAMES)
    y = np.asarray(labels, dtype=int)
    g = np.asarray(groups, dtype=int)
    b = np.asarray(baseline_scores, dtype=float)
    return X, y, g, b


def train_and_save_model(
    output_dir: Path = ARTIFACTS_DIR,
    seed: int = 42,
) -> Dict[str, Any]:
    """Train calibrated LogisticRegression pipeline, evaluate on held-out groups, and save."""
    output_dir.mkdir(parents=True, exist_ok=True)
    X, y, groups, baseline_scores = generate_synthetic_training_scenarios(seed=seed)

    splitter = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=seed)
    train_idx, test_idx = next(splitter.split(X, y, groups))

    X_train, X_test = X.iloc[train_idx], X.iloc[test_idx]
    y_train, y_test = y[train_idx], y[test_idx]
    groups_test = groups[test_idx]
    baseline_test = baseline_scores[test_idx]

    base_pipeline = Pipeline(
        steps=[
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(C=1.0, max_iter=500, random_state=seed)),
        ]
    )
    calibrated_model = CalibratedClassifierCV(
        estimator=base_pipeline,
        cv=3,
        method="sigmoid",
    )
    calibrated_model.fit(X_train, y_train)

    y_test_prob = calibrated_model.predict_proba(X_test)[:, 1]
    metrics = evaluate_predictions(
        y_true=y_test,
        y_prob=y_test_prob,
        baseline_scores=baseline_test,
        groups=groups_test,
    )

    model_path = output_dir / MODEL_FILENAME
    metadata_path = output_dir / METADATA_FILENAME
    joblib.dump(calibrated_model, model_path)

    metadata: Dict[str, Any] = {
        "model_name": "VaidyaX Operational Care Ranker",
        "model_version": MODEL_VERSION,
        "model_type": "CalibratedClassifierCV(StandardScaler + LogisticRegression)",
        "target_definition": (
            "Synthetic binary target estimating whether a hospital candidate satisfies "
            "simulated service, bed-capacity, and proximity constraints (not clinical outcome)."
        ),
        "training_dataset_description": (
            f"450 synthetic grouped scenarios ({len(X)} candidate-scenario pairs, 75%/25% GroupShuffleSplit, seed={seed})."
        ),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_names": FEATURE_NAMES,
        "evaluation_metrics": metrics,
    }
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    meta = train_and_save_model()
    print(json.dumps(meta, indent=2))
