import shutil
from concurrent.futures import ThreadPoolExecutor
from datetime import date, time, timedelta
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.models.doctor import Doctor
from app.models.doctor_availability import DoctorAvailability
from app.models.user import User
from app.modules.sos.tool_execution_service import SosToolExecutionService


@pytest.fixture()
def sos_env(tmp_path: Path):
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "sos_v2_test.db"
    shutil.copy2(source_db, isolated_db)

    test_engine = create_engine(
        f"sqlite:///{isolated_db}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(Engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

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
        yield client, TestSessionLocal
    app.dependency_overrides.clear()
    test_engine.dispose()


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_sos_analyze_all_categories_and_doctor_slots(sos_env):
    client, _ = sos_env

    # Empty input rejected cleanly with 422
    bad = client.post("/api/v1/sos/analyze", json={"language": "en"})
    assert bad.status_code == 422

    for cat in (
        "CHEST_PAIN",
        "BREATHING_DIFFICULTY",
        "STROKE_SIGNS",
        "SEVERE_BLEEDING",
        "UNCONSCIOUS_SEIZURE",
    ):
        res = client.post(
            "/api/v1/sos/analyze",
            json={"category": cat, "city": "Bhubaneswar", "language": "en"},
        )
        assert res.status_code == 200, res.text
        data = res.json()["data"]
        assert data["safety_guidance"]["urgent"] is True
        assert data["safety_guidance"]["emergency_number"] == "112"
        assert len(data["relevant_specialties"]) >= 2
        assert len(data["hospitals"]) > 0


def test_sos_concurrent_slot_booking_idempotency_and_cancellation(sos_env):
    client, TestSessionLocal = sos_env
    p1 = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    p2 = _login(client, "patient.2@demo.vaidyax.in", "demo-pass-2")

    with TestSessionLocal() as db:
        doc = db.scalar(select(Doctor).where(Doctor.is_active.is_(True)))
        assert doc is not None
        slot = DoctorAvailability(
            doctor_id=doc.id,
            hospital_id=doc.hospital_id,
            availability_date=date.today() + timedelta(days=1),
            start_time=time(10, 0),
            end_time=time(10, 30),
            availability_status="Available",
            consultation_mode="In-person",
        )
        db.add(slot)
        db.commit()
        db.refresh(slot)
        doc_id = doc.id
        slot_id = slot.id

    # Missing/invalid confirmation challenge rejected (403)
    bad_challenge = client.post(
        "/api/v1/sos/appointments",
        headers=p1,
        json={
            "doctor_id": doc_id,
            "doctor_availability_id": slot_id,
            "confirmation_token": "invalid-fake-token-1234567890",
        },
    )
    assert bad_challenge.status_code == 403

    # Issue challenge for p1, verify p2 cannot use p1's challenge (403)
    c1 = client.post(
        "/api/v1/sos/appointments/challenge",
        headers=p1,
        json={"doctor_id": doc_id, "doctor_availability_id": slot_id},
    )
    assert c1.status_code == 200
    tok1 = c1.json()["data"]["confirmation_token"]

    cross_patient = client.post(
        "/api/v1/sos/appointments",
        headers=p2,
        json={
            "doctor_id": doc_id,
            "doctor_availability_id": slot_id,
            "confirmation_token": tok1,
        },
    )
    assert cross_patient.status_code == 403

    # Issue challenge for p2 as well for concurrent booking race
    c2 = client.post(
        "/api/v1/sos/appointments/challenge",
        headers=p2,
        json={"doctor_id": doc_id, "doctor_availability_id": slot_id},
    )
    assert c2.status_code == 200
    tok2 = c2.json()["data"]["confirmation_token"]

    # Concurrent booking attempt by two patients -> only one succeeds (201), other gets 409
    def _book(headers: dict[str, str], key: str, tok: str) -> int:
        r = client.post(
            "/api/v1/sos/appointments",
            headers=headers,
            json={
                "doctor_id": doc_id,
                "doctor_availability_id": slot_id,
                "confirmation_token": tok,
                "idempotency_key": key,
                "reason": "SOS chest check",
            },
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_book, p1, "sos-race-1", tok1)
        f2 = pool.submit(_book, p2, "sos-race-2", tok2)
        statuses = sorted([f1.result(), f2.result()])

    assert statuses == [201, 409]

    # Winner retries with same idempotency_key -> returns 201 without double-booking
    p1_check = client.get("/api/v1/appointments/me", headers=p1).json()["data"]
    winner_headers = p1 if any(a["doctor_availability_id"] == slot_id for a in p1_check) else p2
    winner_key = "sos-race-1" if winner_headers is p1 else "sos-race-2"
    winner_tok = tok1 if winner_headers is p1 else tok2

    retry = client.post(
        "/api/v1/sos/appointments",
        headers=winner_headers,
        json={
            "doctor_id": doc_id,
            "doctor_availability_id": slot_id,
            "confirmation_token": winner_tok,
            "idempotency_key": winner_key,
        },
    )
    assert retry.status_code == 201
    apt_id = retry.json()["data"]["appointment_id"]

    # Reusing the consumed challenge with a different idempotency_key fails (403)
    reuse = client.post(
        "/api/v1/sos/appointments",
        headers=winner_headers,
        json={
            "doctor_id": doc_id,
            "doctor_availability_id": slot_id,
            "confirmation_token": winner_tok,
            "idempotency_key": "brand-new-key",
        },
    )
    assert reuse.status_code == 403

    # Cancelling releases the slot back to Available
    cancelled = client.post(f"/api/v1/appointments/{apt_id}/cancel", headers=winner_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["status"] == "CANCELLED"

    with TestSessionLocal() as db:
        refreshed_slot = db.get(DoctorAvailability, slot_id)
        assert refreshed_slot is not None
        assert refreshed_slot.availability_status == "Available"


def test_sos_gemini_live_gateway_auth_fallback_and_tool_validation(sos_env, monkeypatch):
    client, TestSessionLocal = sos_env
    p1 = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

    # Rejects missing/invalid WS ticket
    with pytest.raises(Exception):
        with client.websocket_connect("/ws/v1/sos/live?ticket=invalid"):
            pass

    # Tool executor rejects unknown/arbitrary tools
    with TestSessionLocal() as db:
        u = db.scalar(select(User).where(User.email == "patient.1@demo.vaidyax.in"))
        assert u is not None
        executor = SosToolExecutionService(db, u)
        bad_tool = executor.execute("drop_table_sql", {})
        assert "not permitted" in bad_tool["error"]
        ok_tool = executor.execute(
            "analyze_reported_emergency",
            {"category": "BREATHING_DIFFICULTY", "city": "Bhubaneswar"},
        )
        assert len(ok_tool["hospitals"]) > 0

    # When GEMINI_API_KEY is empty, Live WS enters deterministic fallback & answers text
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    try:
        ticket_res = client.post("/api/v1/realtime/ticket", headers=p1)
        assert ticket_res.status_code == 200
        ticket = ticket_res.json()["data"]["ticket"]

        with client.websocket_connect(f"/ws/v1/sos/live?ticket={ticket}") as ws:
            status_msg = ws.receive_json()
            assert status_msg["type"] == "status"
            assert status_msg["state"] == "fallback"

            ws.send_json({"type": "text", "text": "Chest pain in Bhubaneswar", "language": "en"})
            tx_user = ws.receive_json()
            disc_evt = ws.receive_json()
            tx_asst = ws.receive_json()
            tool_res = ws.receive_json()
            assert tx_user["role"] == "user"
            assert disc_evt["type"] == "discovery_event"
            assert disc_evt["event_type"] == "hospital_results_updated"
            assert tx_asst["role"] == "assistant"
            assert tool_res["type"] == "tool_result"
    finally:
        get_settings.cache_clear()


def test_sos_gemini_live_config_and_v1alpha_client_options(sos_env, monkeypatch):
    from contextlib import asynccontextmanager
    from types import SimpleNamespace

    from app.modules.sos import live_session_service

    client, _ = sos_env
    p1 = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

    monkeypatch.delenv("GEMINI_LIVE_MODEL", raising=False)
    monkeypatch.delenv("GEMINI_LIVE_API_VERSION", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-placeholder")
    get_settings.cache_clear()

    settings = get_settings()
    assert settings.gemini_live_model == "gemini-3.8-live"
    assert settings.gemini_live_api_version == "v1alpha"

    captured = {}

    class FakeSession:
        async def receive(self):
            if False:
                yield None

        async def send_client_content(self, **kwargs):
            captured["client_content"] = kwargs

        async def send_realtime_input(self, **kwargs):
            captured["realtime_input"] = kwargs

    class FakeLive:
        @asynccontextmanager
        async def connect(self, *, model, config):
            captured["model"] = model
            yield FakeSession()

    class FakeClient:
        def __init__(self, *, api_key, http_options=None):
            captured["api_key"] = api_key
            captured["api_version"] = getattr(http_options, "api_version", None)
            self.aio = SimpleNamespace(live=FakeLive())

    monkeypatch.setattr(live_session_service.genai, "Client", FakeClient)
    try:
        ticket_res = client.post("/api/v1/realtime/ticket", headers=p1)
        ticket = ticket_res.json()["data"]["ticket"]
        with client.websocket_connect(f"/ws/v1/sos/live?ticket={ticket}") as ws:
            status_msg = ws.receive_json()
            assert status_msg == {
                "type": "status",
                "state": "live",
                "model": "gemini-3.8-live",
            }
            ws.send_json({"type": "close"})
        assert captured["api_version"] == "v1alpha"
        assert captured["model"] == "gemini-3.8-live"
    finally:
        get_settings.cache_clear()


def test_sos_conversational_hospital_discovery_endpoints_and_tools(sos_env, monkeypatch):
    client, TestSessionLocal = sos_env
    p1 = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

    # 1. Invalid coordinates rejected
    bad_coords = client.post(
        "/api/v1/sos/hospitals/search",
        json={"latitude": 20.2961, "radius_km": 25},
    )
    assert bad_coords.status_code == 422

    # 2. Nearby search with coordinates & radius
    search_res = client.post(
        "/api/v1/sos/hospitals/search",
        json={
            "latitude": 20.2961,
            "longitude": 85.8245,
            "radius_km": 50,
            "icu_only": True,
            "limit": 5,
        },
    )
    assert search_res.status_code == 200
    data = search_res.json()["data"]
    assert data["data_source"] == "synthetic_demo"
    assert len(data["hospitals"]) > 0
    first_h = data["hospitals"][0]
    assert first_h["distance_km"] is not None
    assert first_h["icu_available_beds"] > 0

    # 3. Empty results when radius is tiny in remote ocean
    empty_res = client.post(
        "/api/v1/sos/hospitals/search",
        json={"latitude": 0.0, "longitude": 0.0, "radius_km": 1.0},
    )
    assert empty_res.status_code == 200
    assert empty_res.json()["data"]["hospitals"] == []

    # 4. Hospital detail, availability, and doctors endpoints
    hid = first_h["hospital_id"]
    detail_res = client.get(f"/api/v1/sos/hospitals/{hid}?latitude=20.2961&longitude=85.8245")
    assert detail_res.status_code == 200
    assert detail_res.json()["data"]["hospital"]["hospital_id"] == hid

    avail_res = client.get(f"/api/v1/sos/hospitals/{hid}/availability")
    assert avail_res.status_code == 200
    assert len(avail_res.json()["data"]) > 0

    docs_res = client.get(f"/api/v1/sos/hospitals/{hid}/doctors")
    assert docs_res.status_code == 200

    # 5. Tool executor tests for all new allowlisted tools
    with TestSessionLocal() as db:
        u = db.scalar(select(User).where(User.email == "patient.1@demo.vaidyax.in"))
        assert u is not None
        unauth_exec = SosToolExecutionService(db, u, session_location={"authorized": False})
        assert unauth_exec.execute("get_patient_location", {})["authorized"] is False

        auth_exec = SosToolExecutionService(
            db,
            u,
            session_location={
                "authorized": True,
                "latitude": 20.2961,
                "longitude": 85.8245,
                "city": "Bhubaneswar",
            },
        )
        assert auth_exec.execute("get_patient_location", {})["authorized"] is True

        nearby = auth_exec.execute("find_nearby_hospitals", {"radius_km": 50})
        assert nearby["_discovery_event"]["event_type"] == "hospital_results_updated"
        assert len(nearby["hospitals"]) > 0

        beds = auth_exec.execute("search_bed_availability", {"icu_only": True})
        assert beds["_discovery_event"]["event_type"] == "hospital_results_updated"

        hdet = auth_exec.execute("get_hospital_details", {"hospital_id": hid})
        assert hdet["_discovery_event"]["event_type"] == "hospital_details_updated"

        fdocs = auth_exec.execute("find_doctors", {"hospital_id": hid})
        assert fdocs["_discovery_event"]["event_type"] == "doctors_updated"

        route = auth_exec.execute("get_navigation_route", {"hospital_id": hid})
        assert route["_discovery_event"]["event_type"] == "route_updated"
        assert route["straight_line_distance_km"] is not None
        assert "minutes" in route["estimated_time_interval"]

        route_by_name = auth_exec.execute(
            "get_navigation_route", {"hospital_name": first_h["hospital_name"]}
        )
        assert route_by_name["hospital_id"] == hid
        assert route_by_name["_discovery_event"]["event_type"] == "route_updated"

        nav_start = auth_exec.execute(
            "start_navigation", {"hospital_name": first_h["hospital_name"]}
        )
        assert nav_start["navigation_started"] is True
        assert nav_start["_discovery_event"]["event_type"] == "start_navigation"

        bad_panel = auth_exec.execute("update_hospital_panel", {"event_type": "drop_db"})
        assert "not permitted" in bad_panel["error"]
        ok_panel = auth_exec.execute(
            "update_hospital_panel", {"event_type": "hospital_selected", "hospital_id": hid}
        )
        assert ok_panel["acknowledged"] is True

    # 6. Fallback WebSocket location_update + ICU query emits discovery_event
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    try:
        ticket = client.post("/api/v1/realtime/ticket", headers=p1).json()["data"]["ticket"]
        with client.websocket_connect(f"/ws/v1/sos/live?ticket={ticket}") as ws:
            assert ws.receive_json()["state"] == "fallback"
            ws.send_json(
                {
                    "type": "location_update",
                    "authorized": True,
                    "latitude": 20.2961,
                    "longitude": 85.8245,
                    "city": "Bhubaneswar",
                }
            )
            ws.send_json({"type": "text", "text": "Which hospital has ICU beds?", "language": "en"})
            assert ws.receive_json()["role"] == "user"
            disc = ws.receive_json()
            assert disc["type"] == "discovery_event"
            assert disc["event_type"] == "hospital_results_updated"
            assert ws.receive_json()["role"] == "assistant"
            assert ws.receive_json()["tool"] == "search_bed_availability"

            # 7. Cardiac arrest / chest pain automatically extracts context + auto-selects top hospital + auto-routes
            ws.send_json({"type": "text", "text": "There is a cardiac arrest emergency", "language": "en"})
            assert ws.receive_json()["role"] == "user"
            cardiac_disc = ws.receive_json()
            assert cardiac_disc["type"] == "discovery_event"
            assert cardiac_disc["event_type"] == "hospital_results_updated"
            payload = cardiac_disc["payload"]
            assert payload["auto_select_hospital_id"] is not None
            assert payload["auto_route"] is True
            assert payload["extracted_context"]["category"] == "CHEST_PAIN"
            assert payload["extracted_context"]["urgent"] is True
            assert "Cardiology" in payload["extracted_context"]["relevant_specialties"]
            assert ws.receive_json()["role"] == "assistant"
            assert ws.receive_json()["tool"] == "analyze_reported_emergency"
    finally:
        get_settings.cache_clear()
