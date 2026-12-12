import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.database.session import get_db
from app.main import app
from app.models.bed_inventory import BedInventory
from app.models.doctor import Doctor
from app.models.hospital import Hospital
from app.models.patient import Patient
from app.models.user import User


@pytest.fixture()
def e2e_env(tmp_path: Path, monkeypatch):
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "e2e_test.db"
    shutil.copy2(source_db, isolated_db)

    monkeypatch.setenv("HEALTHVAULT_STORAGE_DIR", str(tmp_path / "e2e_hv_store"))
    get_settings.cache_clear()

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
    get_settings.cache_clear()


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_readiness_endpoints_and_production_config_guard():
    with TestClient(app) as client:
        r1 = client.get("/ready")
        r2 = client.get("/api/v1/ready")
        assert r1.status_code == 200
        assert r2.status_code == 200
        assert r1.json()["status"] == "ok"

    prod_sqlite = Settings(APP_ENV="production", DATABASE_URL="sqlite:///./runtime/test.db")
    with pytest.raises(RuntimeError, match="SQLite"):
        prod_sqlite.validate_production_settings()

    prod_weak_jwt = Settings(
        APP_ENV="production",
        DATABASE_URL="postgresql+psycopg://user:pass@db:5432/vaidyax",
        JWT_SECRET_KEY="short",
    )
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        prod_weak_jwt.validate_production_settings()


def test_full_cross_module_patient_admin_doctor_platform_journey(e2e_env):
    client, TestSessionLocal = e2e_env
    patient_h = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

    with TestSessionLocal() as db:
        patient_user = db.scalar(select(User).where(User.email == "patient.1@demo.vaidyax.in"))
        patient = db.scalar(select(Patient).where(Patient.user_id == patient_user.id))
        admin_email = "hospital.admin.1001@demo.vaidyax.in"
        admin_pass = "demo-pass-1001"
        admin_user = db.scalar(select(User).where(User.email == admin_email))
        assert admin_user is not None and admin_user.hospital_id is not None

        bed = db.scalar(
            select(BedInventory)
            .join(Hospital, Hospital.id == BedInventory.hospital_id)
            .where(
                Hospital.id == admin_user.hospital_id,
                Hospital.operating_status != "Temporarily Closed",
                (BedInventory.total_beds - BedInventory.occupied_beds - BedInventory.reserved_beds)
                > 0,
            )
        )
        assert patient is not None and bed is not None
        hosp_id = bed.hospital_id
        bed_id = bed.id

        doctor = db.scalar(select(Doctor).where(Doctor.is_active.is_(True)))
        assert doctor is not None
        doc_user = db.get(User, doctor.user_id)
        assert doc_user is not None
        doc_email = doc_user.email
        doc_pass = f"demo-pass-{doc_user.id}"

        plat_user = db.scalar(select(User).where(User.role == "platform_admin"))
        assert plat_user is not None
        plat_email = plat_user.email
        plat_pass = f"demo-pass-{plat_user.id}"

    # 1. Care Finder -> Hospital Recommendations
    care_res = client.post(
        "/api/v1/intelligent-care/recommendations",
        headers=patient_h,
        json={
            "symptoms_text": "Persistent cough and fever",
            "preferred_location": "Bhubaneswar",
            "urgency": "routine",
        },
    )
    assert care_res.status_code == 200, care_res.text
    assert len(care_res.json()["data"]["recommendations"]) > 0

    # 2. Availability Portal -> Create Bed Reservation
    avail = client.get(f"/api/v1/hospitals/{hosp_id}/availability", headers=patient_h)
    assert avail.status_code == 200

    booking_res = client.post(
        "/api/v1/bookings",
        headers=patient_h,
        json={
            "hospital_id": hosp_id,
            "bed_inventory_id": bed_id,
            "idempotency_key": "e2e-booking-key-1",
        },
    )
    assert booking_res.status_code == 201, booking_res.text
    booking_ref = booking_res.json()["data"]["booking_reference"]

    # 3. Hospital Admin Confirms Reservation -> Patient Sees CONFIRMED
    admin_h = _login(client, admin_email, admin_pass)
    hosp_bookings = client.get("/api/v1/hospital/bookings", headers=admin_h)
    assert hosp_bookings.status_code == 200
    assert any(b["booking_reference"] == booking_ref for b in hosp_bookings.json()["data"])

    confirm_res = client.post(
        f"/api/v1/hospital/bookings/{booking_ref}/confirm",
        headers=admin_h,
        json={"admin_notes": "Bed held for E2E verification"},
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["data"]["status"] == "CONFIRMED"

    # 4. Navigation Hospital Coordinates Exist
    hosp_detail = client.get(f"/api/v1/hospitals/{hosp_id}")
    assert hosp_detail.status_code == 200
    assert -90 <= hosp_detail.json()["data"]["latitude"] <= 90

    # 5. HealthVault Upload + Appointment + Doctor Prescription + PDF
    upload_res = client.post(
        "/api/v1/healthvault/documents",
        headers=patient_h,
        data={
            "title": "E2E Chest X-Ray",
            "category": "RADIOLOGY_IMAGING",
            "record_date": "2026-12-12",
        },
        files={"file": ("xray.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
    )
    assert upload_res.status_code == 201
    doc_id = upload_res.json()["data"]["id"]

    apt_res = client.post(
        "/api/v1/appointments",
        headers=patient_h,
        json={
            "doctor_id": doctor.id,
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
            "reason": "E2E review",
        },
    )
    assert apt_res.status_code == 201

    doc_h = _login(client, doc_email, doc_pass)
    rx_res = client.post(
        "/api/v1/prescriptions",
        headers=doc_h,
        json={
            "patient_id": patient.id,
            "issue_immediately": True,
            "medications": [
                {
                    "medication_name": "Azithromycin",
                    "dosage": "1 tab",
                    "frequency": "OD",
                    "duration": "3 days",
                }
            ],
        },
    )
    assert rx_res.status_code == 201
    rx_id = rx_res.json()["data"]["id"]

    pdf_res = client.get(f"/api/v1/prescriptions/{rx_id}/pdf", headers=patient_h)
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-")

    timeline = client.get("/api/v1/healthvault/timeline", headers=patient_h)
    assert timeline.status_code == 200
    assert timeline.json()["pagination"]["total_items"] >= 3

    # 6. Platform Admin Dashboard + Privacy Boundary (cannot download private patient doc)
    plat_h = _login(client, plat_email, plat_pass)
    plat_dash = client.get("/api/v1/dashboard/summary", headers=plat_h)
    assert plat_dash.status_code == 200
    plat_deny = client.get(f"/api/v1/healthvault/documents/{doc_id}/download", headers=plat_h)
    assert plat_deny.status_code == 403

    # 7. VaidyaX SOS Public Summary & Nearby Hospitals
    sos_res = client.post(
        "/api/v1/emergency/summary",
        json={
            "description": "Breathing difficulty near Rasulgarh Square",
            "category": "BREATHING_DIFFICULTY",
            "language": "en",
        },
    )
    assert sos_res.status_code == 200
    assert sos_res.json()["data"]["emergency_number"] == "112"
