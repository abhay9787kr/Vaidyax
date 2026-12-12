from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_health_returns_structured_status() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "VaidyaX"
    assert payload["status"] in {"ok", "degraded"}
    assert payload["database"] in {"connected", "disconnected"}
    assert payload["version"] == "0.1.0"


def test_v1_health_returns_structured_status() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "VaidyaX"
    assert payload["status"] in {"ok", "degraded"}
