"""CareGrid ML Ambulance Dispatch Suitability Model.

Uses scikit-learn GradientBoostingRegressor trained on deterministic synthetic
dispatch scenarios to score eligible ambulances by response time, capability fit,
GPS confidence, and proximity to the destination hospital.

Note: Used strictly AFTER Layer A hard eligibility constraints. If ML inference
is unavailable, deterministic scoring continues seamlessly.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Optional

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor

logger = logging.getLogger("vaidyax.ambulance_grid.ml")

MODEL_VERSION = "caregrid-gbr-v1"


@dataclass
class MlDispatchPrediction:
    score: float
    model_version: str


class AmbulanceMlDispatchModel:
    """In-memory cached scikit-learn regressor for CareGrid dispatch ranking."""

    def __init__(self) -> None:
        self._model: Optional[GradientBoostingRegressor] = None

    def _ensure_trained(self) -> GradientBoostingRegressor:
        if self._model is not None:
            return self._model

        rng = np.random.default_rng(2026)
        n_samples = 240
        duration_min = rng.uniform(2.0, 35.0, size=n_samples)
        dist_pickup_km = duration_min * rng.uniform(0.35, 0.65, size=n_samples)
        dist_hosp_km = rng.uniform(0.5, 25.0, size=n_samples)
        cap_count = rng.integers(2, 10, size=n_samples).astype(float)
        is_pref_type = rng.integers(0, 2, size=n_samples).astype(float)
        gps_fresh = rng.uniform(0.2, 1.0, size=n_samples)

        X = np.column_stack(
            [duration_min, dist_pickup_km, dist_hosp_km, cap_count, is_pref_type, gps_fresh]
        )

        # Target suitability (0-100): fastest appropriate care + closest to hospital + capability fit
        y = (
            np.clip(1.0 - duration_min / 35.0, 0.0, 1.0) * 42.0
            + np.clip(1.0 - dist_hosp_km / 25.0, 0.0, 1.0) * 18.0
            + is_pref_type * 15.0
            + np.clip(cap_count / 9.0, 0.0, 1.0) * 15.0
            + gps_fresh * 10.0
        )
        y = np.clip(y, 0.0, 100.0)

        model = GradientBoostingRegressor(
            n_estimators=40,
            max_depth=3,
            learning_rate=0.1,
            random_state=2026,
        )
        model.fit(X, y)
        self._model = model
        logger.info("Trained CareGrid ML dispatch model (%s) on %d scenarios.", MODEL_VERSION, n_samples)
        return model

    def predict(
        self,
        *,
        duration_min: float,
        distance_pickup_km: float,
        distance_hospital_km: float,
        capability_count: int,
        is_preferred_type: bool,
        gps_freshness_norm: float,
    ) -> MlDispatchPrediction:
        model = self._ensure_trained()
        features = np.array(
            [
                [
                    float(duration_min),
                    float(distance_pickup_km),
                    float(distance_hospital_km),
                    float(capability_count),
                    1.0 if is_preferred_type else 0.0,
                    float(gps_freshness_norm),
                ]
            ]
        )
        raw = float(model.predict(features)[0])
        return MlDispatchPrediction(
            score=round(max(0.0, min(100.0, raw)), 2),
            model_version=MODEL_VERSION,
        )


ml_dispatch_model = AmbulanceMlDispatchModel()
