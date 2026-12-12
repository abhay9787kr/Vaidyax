import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.models import ConsentGrant, MedicalRecord


@pytest.fixture()
def api_client(tmp_path: Path) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated copy of the synthetic SQLite DB."""
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "isolated_test.db"
    shutil.copy2(source_db, isolated_db)

    test_engine = create_engine(
        f"sqlite:///{isolated_db}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(Engine, "connect")
    def _fk_pragma(dbapi_connection, _record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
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
        yield client
    app.dependency_overrides.clear()
    test_engine.dispose()


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["data"]["access_token"]


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_auth_register_login_me_and_role_restrictions(api_client: TestClient) -> None:
    # Public registration succeeds for patient
    reg = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Aarav Mohanty",
            "email": "aarav.test@demo.vaidyax.in",
            "phone": "+919876543210",
            "password": "StrongPassword123!",
            "role": "patient",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["data"]["access_token"]
    assert "password_hash" not in reg.text

    # Public registration rejects admin roles
    bad_reg = api_client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Bad Admin",
            "email": "bad.admin@demo.vaidyax.in",
            "phone": "+919876543211",
            "password": "StrongPassword123!",
            "role": "platform_admin",
        },
    )
    assert bad_reg.status_code == 422

    # /me works with valid token and fails without token
    me = api_client.get("/api/v1/auth/me", headers=_auth_headers(token))
    assert me.status_code == 200
    assert me.json()["data"]["email"] == "aarav.test@demo.vaidyax.in"

    unauth = api_client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    # Invalid login returns 401
    bad_login = api_client.post(
        "/api/v1/auth/login",
        json={"email": "patient.1@demo.vaidyax.in", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # Demo user login works
    demo_token = _login(api_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    assert len(demo_token) > 20


def test_hospitals_discovery_search_nearby_and_pagination(api_client: TestClient) -> None:
    resp = api_client.get("/api/v1/hospitals?page=1&page_size=10")
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert len(body["data"]) == 10
    assert body["pagination"]["total_items"] == 200
    assert "Synthetic" in body["disclaimer"]

    detail = api_client.get("/api/v1/hospitals/1")
    assert detail.status_code == 200
    assert detail.json()["data"]["id"] == 1
    assert len(detail.json()["data"]["bed_inventories"]) == 4

    search = api_client.get("/api/v1/hospitals/search?city=Bhubaneswar&emergency_available=true")
    assert search.status_code == 200
    assert all(h["city"] == "Bhubaneswar" and h["emergency_available"] for h in search.json()["data"])

    nearby = api_client.get("/api/v1/hospitals/nearby?latitude=20.2961&longitude=85.8245&radius_km=25")
    assert nearby.status_code == 200
    distances = [h["distance_km"] for h in nearby.json()["data"]]
    assert len(distances) > 0
    assert distances == sorted(distances)

    hosp_docs = api_client.get("/api/v1/hospitals/1/doctors")
    assert hosp_docs.status_code == 200
    assert all(d["hospital_id"] == 1 for d in hosp_docs.json()["data"])


def test_beds_filtering_arithmetic_and_ownership_enforcement(api_client: TestClient) -> None:
    avail = api_client.get("/api/v1/beds/available?bed_category=ICU&min_available_beds=1")
    assert avail.status_code == 200
    for b in avail.json()["data"]:
        assert b["bed_category"] == "ICU"
        assert b["available_beds"] >= 1
        assert b["available_beds"] == b["total_beds"] - b["occupied_beds"]

    # hospital_admin user 1001 owns hospital_id = 1
    admin_token = _login(api_client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001")
    hosp1_beds = api_client.get("/api/v1/hospitals/1/beds").json()["data"]
    bed_id = hosp1_beds[0]["id"]

    # Valid update on own hospital
    patch_ok = api_client.patch(
        f"/api/v1/hospitals/1/beds/{bed_id}",
        headers=_auth_headers(admin_token),
        json={"total_beds": 50, "occupied_beds": 20},
    )
    assert patch_ok.status_code == 200
    assert patch_ok.json()["data"]["available_beds"] == 30

    # Invalid update: occupied > total
    patch_bad = api_client.patch(
        f"/api/v1/hospitals/1/beds/{bed_id}",
        headers=_auth_headers(admin_token),
        json={"total_beds": 10, "occupied_beds": 15},
    )
    assert patch_bad.status_code == 400

    # Ownership violation: hospital_admin 1001 cannot update hospital 2
    hosp2_beds = api_client.get("/api/v1/hospitals/2/beds").json()["data"]
    patch_forbidden = api_client.patch(
        f"/api/v1/hospitals/2/beds/{hosp2_beds[0]['id']}",
        headers=_auth_headers(admin_token),
        json={"total_beds": 20, "occupied_beds": 5},
    )
    assert patch_forbidden.status_code == 403

    # Patient cannot update beds
    patient_token = _login(api_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    patch_patient = api_client.patch(
        f"/api/v1/hospitals/1/beds/{bed_id}",
        headers=_auth_headers(patient_token),
        json={"total_beds": 20, "occupied_beds": 5},
    )
    assert patch_patient.status_code == 403


def test_doctors_search_specialties_and_availability(api_client: TestClient) -> None:
    specs = api_client.get("/api/v1/doctors/specialties")
    assert specs.status_code == 200
    assert len(specs.json()["data"]) >= 10

    search = api_client.get("/api/v1/doctors/search?specialization=Cardiology&city=Bhubaneswar")
    assert search.status_code == 200
    for d in search.json()["data"]:
        assert d["specialization"] == "Cardiology"
        assert d["hospital_city"] == "Bhubaneswar"

    avail = api_client.get("/api/v1/doctors/1/availability")
    assert avail.status_code == 200
    assert len(avail.json()["data"]) >= 1


def test_patient_ownership_records_and_consent_lifecycle(api_client: TestClient) -> None:
    p1_token = _login(api_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    doc_token = _login(api_client, "doctor.501@demo.vaidyax.in", "demo-pass-501")

    # Patient 1 can view own profile, cannot view Patient 2's profile
    me = api_client.get("/api/v1/patients/me", headers=_auth_headers(p1_token))
    assert me.status_code == 200
    assert me.json()["data"]["id"] == 1

    other_patient = api_client.get("/api/v1/patients/2", headers=_auth_headers(p1_token))
    assert other_patient.status_code == 403

    # Create a new synthetic record as Patient 1
    new_rec = api_client.post(
        "/api/v1/records",
        headers=_auth_headers(p1_token),
        json={
            "record_type": "Laboratory Report",
            "title": "Synthetic CBC Panel",
            "description": "Synthetic demonstration blood panel for consent testing.",
            "record_date": "2026-12-10",
        },
    )
    assert new_rec.status_code == 201
    record_id = new_rec.json()["data"]["id"]

    # Doctor 501 CANNOT access the record before consent
    denied = api_client.get(f"/api/v1/records/{record_id}", headers=_auth_headers(doc_token))
    assert denied.status_code == 403

    # Patient 1 grants consent to Doctor (user_id=501)
    grant = api_client.post(
        "/api/v1/consents",
        headers=_auth_headers(p1_token),
        json={
            "granted_to_user_id": 501,
            "record_id": record_id,
            "purpose": "Specialist consultation",
            "expires_in_days": 7,
        },
    )
    assert grant.status_code == 201
    consent_id = grant.json()["data"]["id"]

    # Doctor 501 CAN access the record now
    allowed = api_client.get(f"/api/v1/records/{record_id}", headers=_auth_headers(doc_token))
    assert allowed.status_code == 200
    assert allowed.json()["data"]["id"] == record_id

    # Patient 1 revokes consent
    revoked = api_client.patch(
        f"/api/v1/consents/{consent_id}/revoke",
        headers=_auth_headers(p1_token),
    )
    assert revoked.status_code == 200
    assert revoked.json()["data"]["consent_status"] == "Revoked"

    # Doctor 501 CANNOT access the record after revocation
    denied_after = api_client.get(
        f"/api/v1/records/{record_id}", headers=_auth_headers(doc_token)
    )
    assert denied_after.status_code == 403


def test_dashboard_summaries_and_structured_errors(api_client: TestClient) -> None:
    p_token = _login(api_client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    d_token = _login(api_client, "doctor.501@demo.vaidyax.in", "demo-pass-501")
    h_token = _login(api_client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001")
    a_token = _login(api_client, "platform.admin.1041@demo.vaidyax.in", "demo-pass-1041")

    assert api_client.get("/api/v1/dashboard/summary", headers=_auth_headers(p_token)).json()["data"]["role"] == "patient"
    assert api_client.get("/api/v1/dashboard/summary", headers=_auth_headers(d_token)).json()["data"]["role"] == "doctor"
    assert api_client.get("/api/v1/dashboard/summary", headers=_auth_headers(h_token)).json()["data"]["role"] == "hospital_admin"
    plat = api_client.get("/api/v1/dashboard/summary", headers=_auth_headers(a_token)).json()["data"]
    assert plat["role"] == "platform_admin"
    assert plat["total_hospitals"] == 200
    assert plat["total_doctors"] == 500
    assert plat["total_patients"] == 500

    not_found = api_client.get("/api/v1/hospitals/999999")
    assert not_found.status_code == 404
    assert not_found.json()["success"] is False
    assert not_found.json()["error"]["code"] == "HOSPITAL_NOT_FOUND"
