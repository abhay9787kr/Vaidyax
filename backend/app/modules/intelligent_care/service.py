import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from app.modules.intelligent_care.explanation_service import build_explanation
from app.modules.intelligent_care.feature_engineering import FEATURE_NAMES, build_feature_matrix
from app.modules.intelligent_care.hospital_candidate_service import retrieve_eligible_candidates
from app.modules.intelligent_care.ml_model import predict_suitability
from app.modules.intelligent_care.model_registry import ModelRegistry, model_registry
from app.modules.intelligent_care.requirement_processor import process_patient_requirements
from app.modules.intelligent_care.schemas import (
    HospitalRecommendationOut,
    IntelligentCareResponse,
    ModelInfoResponse,
    PatientRequirementRequest,
)
from app.schemas.hospital import BedInventoryOut


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class IntelligentCareService:
    """Orchestrates requirement parsing, candidate filtering, ML/baseline ranking, and explanations."""

    def __init__(self, db: Session, registry: ModelRegistry = model_registry) -> None:
        self.db = db
        self.registry = registry

    def recommend(
        self,
        payload: PatientRequirementRequest,
        *,
        allow_ai_extraction: bool = True,
    ) -> IntelligentCareResponse:
        request_id = str(uuid.uuid4())
        parsed = process_patient_requirements(payload, allow_ai_extraction=allow_ai_extraction)

        candidates, total_evaluated = retrieve_eligible_candidates(
            self.db, parsed, max_distance_km=payload.max_distance_km
        )

        features_df = build_feature_matrix(
            candidates, parsed, max_distance_km=payload.max_distance_km
        )
        suitability_scores, baseline_scores, op_probs, inference_mode, model_version = (
            predict_suitability(features_df, registry=self.registry)
        )

        ranked_items: List[HospitalRecommendationOut] = []
        latest_data_ts: Optional[datetime] = None

        for cand, suit_score, base_score, op_prob in zip(
            candidates, suitability_scores, baseline_scores, op_probs
        ):
            hosp = cand.hospital
            reasons, limitations, agg_status = build_explanation(cand, parsed, payload)
            bed_outs = [BedInventoryOut.model_validate(b) for b in cand.beds]
            cand_updated = max(
                (_as_utc(b.last_updated) for b in cand.beds),
                default=_as_utc(hosp.updated_at),
            )
            if latest_data_ts is None or cand_updated > latest_data_ts:
                latest_data_ts = cand_updated

            ranked_items.append(
                HospitalRecommendationOut(
                    hospital_id=hosp.id,
                    hospital_code=hosp.hospital_code,
                    hospital_name=hosp.hospital_name,
                    hospital_type=hosp.hospital_type,
                    address=hosp.address,
                    locality=hosp.locality,
                    city=hosp.city,
                    district=hosp.district,
                    phone=hosp.phone,
                    latitude=hosp.latitude,
                    longitude=hosp.longitude,
                    emergency_available=hosp.emergency_available,
                    operating_status=hosp.operating_status,
                    suitability_score=suit_score,
                    baseline_score=base_score,
                    operational_probability=op_prob,
                    distance_km=cand.distance_km,
                    matched_specialty=parsed.effective_specialty,
                    matching_doctor_count=len(cand.matching_doctors),
                    bed_inventories=bed_outs,
                    availability_status=agg_status,
                    match_reasons=reasons,
                    limitations=limitations,
                    last_updated=cand_updated,
                )
            )

        ranked_items.sort(
            key=lambda item: (
                -item.suitability_score,
                item.distance_km if item.distance_km is not None else 9999.0,
                item.hospital_id,
            )
        )

        return IntelligentCareResponse(
            request_id=request_id,
            parsed_requirements=parsed,
            emergency_escalation=parsed.emergency_escalation,
            recommendations=ranked_items[: payload.limit],
            total_candidates_evaluated=total_evaluated,
            eligible_candidates=len(candidates),
            model_version=model_version,
            inference_mode=inference_mode,  # type: ignore[arg-type]
            data_freshness=latest_data_ts,
        )

    def get_model_info(self) -> ModelInfoResponse:
        if self.registry.is_ml_available:
            meta = self.registry.metadata
            return ModelInfoResponse(
                model_name=str(meta.get("model_name", "VaidyaX Operational Care Ranker")),
                model_version=str(meta.get("model_version", "1.0.0")),
                model_type=str(
                    meta.get(
                        "model_type",
                        "CalibratedClassifierCV(StandardScaler + LogisticRegression)",
                    )
                ),
                inference_mode="ml_plus_baseline",
                target_definition=str(
                    meta.get(
                        "target_definition",
                        "Simulated service-and-capacity satisfaction probability",
                    )
                ),
                training_dataset_description=str(
                    meta.get("training_dataset_description", "Synthetic grouped scenarios")
                ),
                trained_at=meta.get("trained_at"),
                evaluation_metrics=meta.get("evaluation_metrics", {}),
                feature_names=list(meta.get("feature_names", FEATURE_NAMES)),
            )

        return ModelInfoResponse(
            model_name="VaidyaX Deterministic Weighted Baseline",
            model_version="baseline-1.0",
            model_type="Weighted Linear Suitability Scorer (Fallback)",
            inference_mode="deterministic_fallback",
            target_definition="Deterministic weighted sum of operational features",
            training_dataset_description="No trained ML artifact loaded; using deterministic baseline.",
            feature_names=FEATURE_NAMES,
        )
