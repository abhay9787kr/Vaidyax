# VaidyaX Intelligent Care Engine — Architecture

## Overview

The **VaidyaX Intelligent Care Engine** (`backend/app/modules/intelligent_care/`) analyses patient-reported healthcare requirements, retrieves real hospital/bed/doctor records from SQLAlchemy, applies hard operational eligibility filters, engineers 11 non-PII features, scores candidates using a calibrated scikit-learn model blended with a deterministic weighted baseline, and returns explainable hospital recommendations.

## Pipeline Stages

1. **Requirement Intake & Safety (`requirement_processor.py`)**:
   - Validates `PatientRequirementRequest` via Pydantic.
   - Runs a deterministic emergency red-flag detector (`chest pain`, `difficulty breathing`, `stroke`, `severe bleeding`, `unconsciousness/seizure`) **before** any AI or ML inference.
   - Optionally uses Gemini (`AIExtractedRequirements`) to structure free-text symptoms into specialty, bed category, and Odisha city, falling back to deterministic keyword mapping if Gemini is unconfigured or unavailable.
2. **Stage A — Candidate Retrieval & Hard Filtering (`hospital_candidate_service.py`)**:
   - Queries `Hospital` + `BedInventory` + `Doctor` from the database.
   - Excludes `Temporarily Closed` facilities, invalid coordinates, hospitals outside `max_distance_km`, hospitals without emergency capability when required, hospitals with zero available beds, and hospitals lacking the requested bed category or specialty.
3. **Feature Engineering (`feature_engineering.py`)**:
   - Computes 11 reproducible operational features (`pandas.DataFrame`) with zero PII or protected demographic attributes.
4. **Stage B & C — Baseline + ML Scoring (`ranking_engine.py`, `ml_model.py`, `model_registry.py`)**:
   - Computes deterministic weighted `baseline_score` (0–100).
   - Loads `artifacts/care_ranker_v1.joblib` lazily; if missing, falls back cleanly to `inference_mode = "deterministic_fallback"`.
   - When ML is active, computes `operational_probability` and blends `0.60 * (prob * 100) + 0.40 * baseline_score` into `suitability_score` (0–100).
5. **Explainability (`explanation_service.py`)**:
   - Generates `match_reasons`, `limitations`, and `availability_status` strictly from retrieved database facts.

## API Endpoints

- `POST /api/v1/intelligent-care/recommendations` (authenticated)
- `GET /api/v1/intelligent-care/model-info` (authenticated)

## Future Phase 8 Integration

`HospitalRecommendationOut` returns `hospital_id`, `bed_inventories`, `latitude`, `longitude`, and `suitability_score` so Phase 8 (bed booking & route planning) can link directly from `/patient/care-finder` to availability confirmation and booking.
