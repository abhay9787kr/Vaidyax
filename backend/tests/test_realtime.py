import shutil
from pathlib import Path
from typing import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.modules.realtime.manager import inventory_manager
from app.modules.realtime.tickets import ws_ticket_store


@pytest.fixture()
def realtime_client(tmp_path: Path) -> Generator[TestClient, None, None]:
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "realtime_test.db"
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
    with patch("app.modules.realtime.router.SessionLocal", TestSessionLocal):
        with TestClient(app) as client:
            yield client
    app.dependency_overrides.clear()
    test_engine.dispose()


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.json()["data"]["access_token"]


def _get_ticket(client: TestClient, token: str) -> str:
    resp = client.post(
        "/api/v1/realtime/ticket",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    return resp.json()["data"]["ticket"]


def test_ticket_endpoint_requires_auth_and_rejects_invalid_ws_tickets(
    realtime_client: TestClient,
) -> None:
    # Unauthenticated ticket request fails with 401
    unauth = realtime_client.post("/api/v1/realtime/ticket")
    assert unauth.status_code == 401

    # Missing or invalid ticket rejected on WS handshake
    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect("/ws/v1/inventory"):
            pass

    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect("/ws/v1/inventory?ticket=nonexistent-ticket"):
            pass

    # Raw JWT passed as ticket is rejected
    patient_token = _login(realtime_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={patient_token}"):
            pass

    # Expired ticket is rejected
    expired_ticket, _ = ws_ticket_store.issue(user_id=1, role="patient", ttl_seconds=-1)
    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={expired_ticket}"):
            pass

    # Unsupported role ticket is rejected
    bad_role_ticket, _ = ws_ticket_store.issue(user_id=1, role="guest_role", ttl_seconds=30)
    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={bad_role_ticket}"):
            pass


def test_single_use_ticket_cannot_be_reused(realtime_client: TestClient) -> None:
    patient_token = _login(realtime_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    ticket = _get_ticket(realtime_client, patient_token)

    # First use succeeds
    with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={ticket}"):
        assert inventory_manager.active_count >= 1

    # Second use of the same ticket is rejected
    with pytest.raises(WebSocketDisconnect):
        with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={ticket}"):
            pass


def test_ws_connect_disconnect_and_broadcast_on_valid_bed_update(
    realtime_client: TestClient,
) -> None:
    patient_token = _login(realtime_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    admin_token = _login(
        realtime_client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001"
    )
    ticket = _get_ticket(realtime_client, patient_token)

    hosp1_beds = realtime_client.get("/api/v1/hospitals/1/beds").json()["data"]
    bed_id = hosp1_beds[0]["id"]

    with realtime_client.websocket_connect(f"/ws/v1/inventory?ticket={ticket}") as ws:
        assert inventory_manager.active_count >= 1

        patch_resp = realtime_client.patch(
            f"/api/v1/hospitals/1/beds/{bed_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"total_beds": 40, "occupied_beds": 15},
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["data"]["available_beds"] == 25

        event = ws.receive_json()
        assert event["type"] == "inventory.updated"
        assert event["hospital_id"] == 1
        assert event["data_source"] == "synthetic_demo"
        assert event["bed_inventory"]["bed_id"] == bed_id
        assert event["bed_inventory"]["total_beds"] == 40
        assert event["bed_inventory"]["occupied_beds"] == 15
        assert event["bed_inventory"]["available_beds"] == 25
        assert "patient" not in event

    assert inventory_manager.active_count == 0


def test_failed_bed_update_does_not_publish_event(realtime_client: TestClient) -> None:
    admin_token = _login(
        realtime_client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001"
    )
    hosp1_beds = realtime_client.get("/api/v1/hospitals/1/beds").json()["data"]
    bed_id = hosp1_beds[0]["id"]

    with patch.object(inventory_manager, "broadcast_event") as mock_broadcast:
        r_bad = realtime_client.patch(
            f"/api/v1/hospitals/1/beds/{bed_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"total_beds": 10, "occupied_beds": 20},
        )
        assert r_bad.status_code == 400

        hosp2_beds = realtime_client.get("/api/v1/hospitals/2/beds").json()["data"]
        r_forbidden = realtime_client.patch(
            f"/api/v1/hospitals/2/beds/{hosp2_beds[0]['id']}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"total_beds": 20, "occupied_beds": 5},
        )
        assert r_forbidden.status_code == 403
        mock_broadcast.assert_not_called()
