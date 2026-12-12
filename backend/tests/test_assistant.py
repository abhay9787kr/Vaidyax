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
from app.modules.assistant.gemini_client import (
    GeminiAssistantClient,
    GeminiError,
    GeminiQuotaError,
    GeminiUnavailableError,
)
from app.modules.assistant.schemas import ExtractedIntent


@pytest.fixture()
def assistant_client(tmp_path: Path) -> Generator[TestClient, None, None]:
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "assistant_test.db"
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
    token = resp.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_extracted_intent_schema_rejects_invalid_intent() -> None:
    with pytest.raises(ValidationError):
        ExtractedIntent(intent="EXECUTE_SQL")  # type: ignore[arg-type]


def test_assistant_requires_authentication(assistant_client: TestClient) -> None:
    resp = assistant_client.post("/api/v1/assistant/chat", json={"message": "Find hospitals"})
    assert resp.status_code == 401


def test_assistant_hospital_icu_search_with_mocked_gemini(assistant_client: TestClient) -> None:
    headers = _patient_headers(assistant_client)
    mock_intent = ExtractedIntent(
        intent="FIND_ICU_BEDS",
        language="en",
        location="Bhubaneswar",
        bed_type="icu",
    )
    with (
        patch.object(GeminiAssistantClient, "extract_intent", return_value=mock_intent),
        patch.object(
            GeminiAssistantClient,
            "formulate_reply",
            return_value="Found simulated ICU hospitals in Bhubaneswar.",
        ),
    ):
        resp = assistant_client.post(
            "/api/v1/assistant/chat",
            headers=headers,
            json={"message": "Show hospitals in Bhubaneswar with ICU beds", "language": "en"},
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["intent"] == "FIND_ICU_BEDS"
    assert len(data["results"]) > 0
    assert data["results"][0]["result_type"] == "hospital"
    assert data["results"][0]["city"] == "Bhubaneswar"


def test_assistant_doctor_specialty_search_with_mocked_gemini(
    assistant_client: TestClient,
) -> None:
    headers = _patient_headers(assistant_client)
    mock_intent = ExtractedIntent(
        intent="FIND_DOCTORS_BY_SPECIALTY",
        language="en",
        location="Bhubaneswar",
        specialty="Cardiology",
    )
    with (
        patch.object(GeminiAssistantClient, "extract_intent", return_value=mock_intent),
        patch.object(
            GeminiAssistantClient,
            "formulate_reply",
            return_value="Here are Cardiology specialists in Bhubaneswar.",
        ),
    ):
        resp = assistant_client.post(
            "/api/v1/assistant/chat",
            headers=headers,
            json={"message": "Find a cardiologist in Bhubaneswar"},
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["intent"] == "FIND_DOCTORS_BY_SPECIALTY"
    assert len(data["results"]) > 0
    assert data["results"][0]["result_type"] == "doctor"
    assert data["results"][0]["specialization"] == "Cardiology"


def test_assistant_missing_location_requests_clarification(assistant_client: TestClient) -> None:
    headers = _patient_headers(assistant_client)
    mock_intent = ExtractedIntent(
        intent="FIND_NEARBY_HOSPITALS",
        language="en",
        location=None,
        requires_location=True,
    )
    with patch.object(GeminiAssistantClient, "extract_intent", return_value=mock_intent):
        resp = assistant_client.post(
            "/api/v1/assistant/chat",
            headers=headers,
            json={"message": "Find nearby hospitals"},
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["intent"] == "CLARIFICATION_REQUIRED"
    assert "Odisha city" in data["reply"]


def test_assistant_no_matching_hospitals(assistant_client: TestClient) -> None:
    headers = _patient_headers(assistant_client)
    mock_intent = ExtractedIntent(
        intent="FIND_HOSPITALS_BY_LOCATION",
        language="en",
        location="NonExistentCityXYZ",
    )
    with patch.object(GeminiAssistantClient, "extract_intent", return_value=mock_intent):
        resp = assistant_client.post(
            "/api/v1/assistant/chat",
            headers=headers,
            json={"message": "Find hospitals in NonExistentCityXYZ"},
        )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["results"] == []
    assert "No matching records" in data["reply"]


def test_assistant_emergency_and_medical_boundary(assistant_client: TestClient) -> None:
    headers = _patient_headers(assistant_client)

    # Emergency keyword triggers immediate 112 guidance without calling Gemini
    with patch.object(
        GeminiAssistantClient, "extract_intent", side_effect=AssertionError("Should not call Gemini")
    ):
        em_resp = assistant_client.post(
            "/api/v1/assistant/chat",
            headers=headers,
            json={"message": "My father has severe chest pain and difficulty breathing"},
        )
    assert em_resp.status_code == 200
    em_data = em_resp.json()["data"]
    assert em_data["intent"] == "EMERGENCY_GUIDANCE"
    assert em_data["urgency"] == "emergency"
    assert "112" in em_data["reply"]

    # Diagnosis request triggers safe boundary
    diag_resp = assistant_client.post(
        "/api/v1/assistant/chat",
        headers=headers,
        json={"message": "Can you prescribe a medicine and diagnose my fever?"},
    )
    assert diag_resp.status_code == 200
    assert diag_resp.json()["data"]["intent"] == "OUT_OF_SCOPE"


def test_assistant_gemini_errors_handled_gracefully(assistant_client: TestClient) -> None:
    headers = _patient_headers(assistant_client)

    with patch.object(GeminiAssistantClient, "extract_intent", side_effect=GeminiUnavailableError()):
        r503 = assistant_client.post(
            "/api/v1/assistant/chat", headers=headers, json={"message": "Find hospitals in Puri"}
        )
    assert r503.status_code == 503
    assert r503.json()["error"]["code"] == "AI_UNAVAILABLE"

    with patch.object(GeminiAssistantClient, "extract_intent", side_effect=GeminiQuotaError()):
        r429 = assistant_client.post(
            "/api/v1/assistant/chat", headers=headers, json={"message": "Find hospitals in Puri"}
        )
    assert r429.status_code == 429
    assert r429.json()["error"]["code"] == "AI_RATE_LIMITED"

    with patch.object(
        GeminiAssistantClient,
        "extract_intent",
        side_effect=GeminiError("Invalid structured output", code="AI_INVALID_RESPONSE"),
    ):
        r502 = assistant_client.post(
            "/api/v1/assistant/chat", headers=headers, json={"message": "Find hospitals in Puri"}
        )
    assert r502.status_code == 502
    assert r502.json()["error"]["code"] == "AI_INVALID_RESPONSE"
