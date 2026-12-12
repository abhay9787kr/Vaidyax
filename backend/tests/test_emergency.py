from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.main import app
from app.modules.assistant.gemini_client import GeminiError, GeminiQuotaError
from app.modules.emergency.schemas import (
    EmergencySummaryRequest,
    GeminiEmergencyExtraction,
)
from app.modules.emergency.service import EmergencySummaryService


def test_emergency_summary_validation_and_size_limit():
    with TestClient(app) as client:
        too_short = client.post(
            "/api/v1/emergency/summary",
            json={"description": "hi", "language": "en"},
        )
        assert too_short.status_code == 422

        too_long = client.post(
            "/api/v1/emergency/summary",
            json={"description": "x" * 1300, "language": "en"},
        )
        assert too_long.status_code == 422


def test_emergency_summary_gemini_success_and_fallback():
    mock_gemini = MagicMock()
    mock_gemini.is_configured = True
    mock_gemini.extract_emergency_summary.return_value = GeminiEmergencyExtraction(
        reported_category="CHEST_PAIN",
        person_affected="Self",
        reported_symptoms=["Chest tightness", "Sweating"],
        approximate_location="Near KIIT Square, Bhubaneswar",
        additional_information="Started 10 minutes ago",
        missing_information=[],
    )

    EmergencySummaryService._rate_buckets.clear()
    svc = EmergencySummaryService(gemini_client=mock_gemini)
    res = svc.generate_summary(
        EmergencySummaryRequest(
            description="I have chest tightness and sweating near KIIT Square, Bhubaneswar",
            category="CHEST_PAIN",
            language="en",
        ),
        client_key="test-ok",
    )
    assert res.extraction_source == "gemini"
    assert res.reported_category == "CHEST_PAIN"
    assert res.approximate_location == "Near KIIT Square, Bhubaneswar"
    assert res.emergency_number == "112"

    # Gemini quota failure -> deterministic fallback without blocking
    mock_gemini.extract_emergency_summary.side_effect = GeminiQuotaError()
    fallback_hi = svc.generate_summary(
        EmergencySummaryRequest(
            description="सांस लेने में कठिनाई हो रही है",
            category="BREATHING_DIFFICULTY",
            language="hi",
        ),
        client_key="test-fallback-hi",
    )
    assert fallback_hi.extraction_source == "deterministic_fallback"
    assert fallback_hi.language == "hi"
    assert fallback_hi.ai_unavailable_reason is not None

    # Gemini timeout/invalid -> deterministic fallback in Odia
    mock_gemini.extract_emergency_summary.side_effect = GeminiError("timeout")
    fallback_or = svc.generate_summary(
        EmergencySummaryRequest(
            description="ଛାତିରେ ଯନ୍ତ୍ରଣା ହେଉଛି",
            category="CHEST_PAIN",
            language="or",
        ),
        client_key="test-fallback-or",
    )
    assert fallback_or.extraction_source == "deterministic_fallback"
    assert fallback_or.language == "or"


def test_emergency_summary_rate_limit(monkeypatch):
    monkeypatch.setenv("ASSISTANT_RATE_LIMIT_PER_MINUTE", "2")
    from app.config import get_settings

    get_settings.cache_clear()
    EmergencySummaryService._rate_buckets.clear()

    try:
        with TestClient(app) as client:
            r1 = client.post(
                "/api/v1/emergency/summary",
                json={"description": "Severe bleeding after fall", "category": "SEVERE_BLEEDING"},
            )
            r2 = client.post(
                "/api/v1/emergency/summary",
                json={"description": "Severe bleeding after fall", "category": "SEVERE_BLEEDING"},
            )
            r3 = client.post(
                "/api/v1/emergency/summary",
                json={"description": "Severe bleeding after fall", "category": "SEVERE_BLEEDING"},
            )
            assert r1.status_code == 200
            assert r2.status_code == 200
            assert r3.status_code == 429
            assert r3.json()["error"]["code"] == "EMERGENCY_AI_RATE_LIMITED"
    finally:
        EmergencySummaryService._rate_buckets.clear()
        get_settings.cache_clear()
