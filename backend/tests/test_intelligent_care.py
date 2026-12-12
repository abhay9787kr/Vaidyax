import shutil
from pathlib import Path
from typing import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.modules.intelligent_care.feature_engineering import FEATURE_NAMES, build_feature_matrix
from app.modules.intelligent_care.hospital_candidate_service import retrieve_eligible_candidates
from app.modules.intelligent_care.ml_model import predict_suitability
from app.modules.intelligent_care.model_registry import ModelRegistry
from app.modules.intelligent_care.ranking_engine import compute_baseline_score
from app.modules.intelligent_care.requirement_processor import process_patient_requirements
from app.modules.intelligent_care.schemas import PatientRequirementRequest


@pytest.fixture()
def care_client(tmp_path: Path) -> Generator[TestClient, None, None]:
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "care_test.db"
    shutil.copy2(source_db, isolated_db)

    test_engine = create_engine(
        f"sqlite:///{isolated_db}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestSessionLocal = sessionmaker(
        bind=test_engine, autocommit=False, autoflush=False, expire_on_commit=False
    )

    def _override_get_db() -> Generator[Session, None, None]:
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    test_engine.dispose()


def _patient_headers(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "patient.1@demo.vaidyax.in", "password": "demo-pass-1"},
    )
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['data']['access_token']}"}


def test_requirement_schema_validation_rejects_empty_and_partial_coords() -> None:
    with pytest.raises(ValidationError):
        PatientRequirementRequest()

    with pytest.raises(ValidationError):
        PatientRequirementRequest(required_specialty="Cardiology", latitude=20.3)


def test_intelligent_care_requires_authentication(care_client: TestClient) -> None:
    r1 = care_client.post(
        "/api/v1/intelligent-care/recommendations",
        json={"required_specialty": "Cardiology"},
    )
    assert r1.status_code == 401
    r2 = care_client.get("/api/v1/intelligent-care/model-info")
    assert r2.status_code == 401


def test_emergency_escalation_triggers_112_and_filters_emergency_hospitals(
    care_client: TestClient,
) -> None:
    headers = _patient_headers(care_client)
    with patch(
        "app.modules.intelligent_care.requirement_processor._extract_with_gemini",
        return_value=None,
    ):
        resp = care_client.post(
            "/api/v1/intelligent-care/recommendations",
            headers=headers,
            json={
                "symptoms_text": "Severe chest pain and difficulty breathing",
                "preferred_location": "Bhubaneswar",
                "urgency": "emergency",
            },
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["emergency_escalation"] is True
    assert "112" in data["parsed_requirements"]["emergency_guidance"]
    assert len(data["recommendations"]) > 0
    for rec in data["recommendations"]:
        assert rec["emergency_available"] is True
        assert rec["data_source"] == "synthetic_demo"
        assert 0.0 <= rec["suitability_score"] <= 100.0
        assert len(rec["match_reasons"]) > 0


def test_ml_inference_and_deterministic_fallback_when_artifact_missing(
    tmp_path: Path,
) -> None:
    req = PatientRequirementRequest(
        required_specialty="Cardiology",
        preferred_location="Bhubaneswar",
        bed_category_preference="ICU",
    )
    parsed = process_patient_requirements(req, allow_ai_extraction=False)

    from app.database.session import SessionLocal

    with SessionLocal() as db:
        candidates, total = retrieve_eligible_candidates(db, parsed, max_distance_km=50.0)
        assert total == 200
        assert len(candidates) > 0
        for c in candidates:
            icu = next((b for b in c.beds if b.bed_category == "ICU"), None)
            assert icu is not None and icu.available_beds > 0
            assert len(c.matching_doctors) > 0

        df = build_feature_matrix(candidates, parsed, max_distance_km=50.0)
        assert list(df.columns) == FEATURE_NAMES

        # ML inference with trained artifact
        scores_ml, base_scores, probs, mode_ml, _ver = predict_suitability(df)
        assert mode_ml == "ml_plus_baseline"
        assert all(p is not None and 0.0 <= p <= 1.0 for p in probs)
        assert all(0.0 <= s <= 100.0 for s in scores_ml)

        # Fallback when artifact directory is empty
        empty_registry = ModelRegistry(artifacts_dir=tmp_path / "missing_artifacts")
        scores_fb, base_fb, probs_fb, mode_fb, ver_fb = predict_suitability(
            df, registry=empty_registry
        )
        assert mode_fb == "deterministic_fallback"
        assert ver_fb == "baseline-1.0"
        assert scores_fb == base_fb
        assert all(p is None for p in probs_fb)
        assert scores_fb[0] == compute_baseline_score(df.iloc[0].to_dict())


def test_model_info_endpoint_returns_evaluation_metrics(care_client: TestClient) -> None:
    headers = _patient_headers(care_client)
    resp = care_client.get("/api/v1/intelligent-care/model-info", headers=headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["inference_mode"] == "ml_plus_baseline"
    assert "ml_roc_auc" in data["evaluation_metrics"]
    assert "ml_precision_at_3" in data["evaluation_metrics"]
    assert len(data["feature_names"]) == len(FEATURE_NAMES)
