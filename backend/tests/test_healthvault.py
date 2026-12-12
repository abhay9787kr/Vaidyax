import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.core.storage.local import LocalFilesystemStorage
from app.database.session import get_db
from app.main import app
from app.models.doctor import Doctor
from app.models.patient import Patient
from app.models.user import User
from app.modules.healthvault.models import HealthVaultAuditLog


@pytest.fixture()
def hv_env(tmp_path: Path):
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "hv_test.db"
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

PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"


def _login(client, email: str, password: str = "VaidyaXDemo@2026") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _register_second_patient(client) -> tuple[dict[str, str], int]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "HealthVault Test Patient Two",
            "email": "hv_patient2@example.com",
            "phone": "9000011112",
            "password": "TestPassword@123",
            "city": "Cuttack",
            "state": "Odisha",
            "gender": "Female",
            "blood_group": "O+",
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/v1/patients/me", headers=headers)
    assert me.status_code == 200
    return headers, me.json()["data"]["id"]


def test_storage_path_traversal_blocked(tmp_path: Path):
    storage = LocalFilesystemStorage(tmp_path / "vault")
    for bad_key in ("../secret.txt", "..\\secret.txt", "sub/file.pdf", ".hidden"):
        try:
            storage.read(bad_key)
            assert False, f"Expected ValueError for {bad_key}"
        except ValueError:
            pass


def test_patient_upload_validation_download_update_delete_and_audit(
    hv_env, tmp_path: Path, monkeypatch
):
    client, TestSessionLocal = hv_env
    monkeypatch.setenv("HEALTHVAULT_STORAGE_DIR", str(tmp_path / "hv_store"))
    monkeypatch.setenv("HEALTHVAULT_MAX_UPLOAD_BYTES", "1024")
    get_settings.cache_clear()

    try:
        headers = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

        # 1. Reject invalid extension
        bad_ext = client.post(
            "/api/v1/healthvault/documents",
            headers=headers,
            data={"title": "Bad Script", "category": "OTHER", "record_date": "2026-12-12"},
            files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
        )
        assert bad_ext.status_code == 400

        # 2. Reject invalid file signature (non-PDF bytes claiming .pdf)
        bad_sig = client.post(
            "/api/v1/healthvault/documents",
            headers=headers,
            data={"title": "Fake PDF", "category": "OTHER", "record_date": "2026-12-12"},
            files={"file": ("fake.pdf", b"not-a-real-pdf", "application/pdf")},
        )
        assert bad_sig.status_code == 400

        # 3. Reject oversized file (> 1024 bytes)
        oversized = client.post(
            "/api/v1/healthvault/documents",
            headers=headers,
            data={"title": "Huge PDF", "category": "OTHER", "record_date": "2026-12-12"},
            files={"file": ("big.pdf", PDF_BYTES + b"0" * 1500, "application/pdf")},
        )
        assert oversized.status_code == 413

        # 4. Valid upload with path-like filename gets sanitized and stored outside web root
        ok = client.post(
            "/api/v1/healthvault/documents",
            headers=headers,
            data={
                "title": "CBC Blood Report",
                "category": "BLOOD_TEST_REPORT",
                "record_date": "2026-12-12",
                "description": "Synthetic lab report",
            },
            files={"file": ("../../etc/cbc_report.pdf", PDF_BYTES, "application/pdf")},
        )
        assert ok.status_code == 201, ok.text
        doc = ok.json()["data"]
        assert doc["source"] == "PATIENT_UPLOADED"
        assert doc["verification_status"] == "UNVERIFIED_PATIENT_UPLOAD"
        assert doc["original_filename"] == "cbc_report.pdf"
        assert "storage_key" not in doc

        doc_id = doc["id"]

        # 5. Search & filter
        listed = client.get(
            "/api/v1/healthvault/documents",
            headers=headers,
            params={"q": "CBC", "category": "BLOOD_TEST_REPORT", "source": "PATIENT_UPLOADED"},
        )
        assert listed.status_code == 200
        assert listed.json()["pagination"]["total_items"] == 1

        # 6. Authenticated download
        dl = client.get(f"/api/v1/healthvault/documents/{doc_id}/download", headers=headers)
        assert dl.status_code == 200
        assert dl.content == PDF_BYTES

        # 7. Summary PDF download
        sum_pdf = client.get(
            f"/api/v1/healthvault/documents/{doc_id}/summary-pdf", headers=headers
        )
        assert sum_pdf.status_code == 200
        assert sum_pdf.content.startswith(b"%PDF-")

        # 8. Metadata update
        upd = client.patch(
            f"/api/v1/healthvault/documents/{doc_id}",
            headers=headers,
            json={"title": "CBC Blood Report Updated"},
        )
        assert upd.status_code == 200
        assert upd.json()["data"]["title"] == "CBC Blood Report Updated"

        # 9. Cross-patient access denied + hospital_admin denied
        other_headers = _login(client, "patient.2@demo.vaidyax.in", "demo-pass-2")
        cross = client.get(f"/api/v1/healthvault/documents/{doc_id}/download", headers=other_headers)
        assert cross.status_code == 403

        admin_headers = _login(client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001")
        admin_deny = client.get(
            f"/api/v1/healthvault/documents/{doc_id}/download", headers=admin_headers
        )
        assert admin_deny.status_code == 403

        # 10. Delete archives record & removes file from disk
        deleted = client.delete(f"/api/v1/healthvault/documents/{doc_id}", headers=headers)
        assert deleted.status_code == 200
        assert len(list((tmp_path / "hv_store").glob("*"))) == 0

        # Audit logs recorded
        with TestSessionLocal() as db:
            actions = [
                row.action
                for row in db.scalars(
                    select(HealthVaultAuditLog).where(HealthVaultAuditLog.entity_id == doc_id)
                ).all()
            ]
            assert "DOCUMENT_UPLOAD" in actions
            assert "DOCUMENT_DOWNLOAD" in actions
            assert "ACCESS_DENIED" in actions
            assert "DOCUMENT_ARCHIVE" in actions
    finally:
        get_settings.cache_clear()


def test_prescriptions_appointments_consent_amendment_and_timeline(hv_env):
    client, TestSessionLocal = hv_env
    patient_headers = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    other_patient_headers = _login(client, "patient.2@demo.vaidyax.in", "demo-pass-2")

    with TestSessionLocal() as db:
        patient_user = db.scalar(select(User).where(User.email == "patient.1@demo.vaidyax.in"))
        patient = db.scalar(select(Patient).where(Patient.user_id == patient_user.id))
        doctor = db.scalar(select(Doctor).where(Doctor.is_active.is_(True)))
        assert patient is not None and doctor is not None
        doctor_user = db.get(User, doctor.user_id)
        assert doctor_user is not None
        patient_id = patient.id
        doctor_id = doctor.id
        doctor_email = doctor_user.email
        doctor_pass = f"demo-pass-{doctor_user.id}"

    doctor_headers = _login(client, doctor_email, doctor_pass)

    # 1. Patient cannot create prescription
    patient_rx_attempt = client.post(
        "/api/v1/prescriptions",
        headers=patient_headers,
        json={
            "patient_id": patient_id,
            "medications": [
                {
                    "medication_name": "Paracetamol",
                    "dosage": "1 tab",
                    "frequency": "BD",
                    "duration": "3 days",
                }
            ],
        },
    )
    assert patient_rx_attempt.status_code == 403

    # 2. Patient requests appointment with doctor -> establishes treatment relationship
    apt_res = client.post(
        "/api/v1/appointments",
        headers=patient_headers,
        json={
            "doctor_id": doctor_id,
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
            "reason": "Follow-up consultation",
        },
    )
    assert apt_res.status_code == 201, apt_res.text
    apt_id = apt_res.json()["data"]["id"]

    # Doctor confirms appointment
    conf = client.post(f"/api/v1/appointments/{apt_id}/confirm", headers=doctor_headers)
    assert conf.status_code == 200
    assert conf.json()["data"]["status"] == "CONFIRMED"

    # Doctor lists authorized patients
    auth_pts = client.get("/api/v1/prescriptions/patients", headers=doctor_headers)
    assert auth_pts.status_code == 200
    assert any(p["patient_id"] == patient_id for p in auth_pts.json()["data"])

    # 3. Doctor creates draft prescription then issues it
    rx_res = client.post(
        "/api/v1/prescriptions",
        headers=doctor_headers,
        json={
            "patient_id": patient_id,
            "appointment_id": apt_id,
            "clinical_instructions": "Take after meals.",
            "issue_immediately": False,
            "medications": [
                {
                    "medication_name": "Amoxicillin",
                    "strength": "500 mg",
                    "dosage": "1 capsule",
                    "route": "Oral",
                    "frequency": "Twice daily",
                    "duration": "5 days",
                }
            ],
        },
    )
    assert rx_res.status_code == 201, rx_res.text
    rx_id = rx_res.json()["data"]["id"]
    assert rx_res.json()["data"]["status"] == "DRAFT"

    issued = client.post(f"/api/v1/prescriptions/{rx_id}/issue", headers=doctor_headers)
    assert issued.status_code == 200
    assert issued.json()["data"]["status"] == "ISSUED"

    # 4. Doctor amends issued prescription -> amendment history preserved
    amended = client.post(
        f"/api/v1/prescriptions/{rx_id}/amend",
        headers=doctor_headers,
        json={
            "amendment_reason": "Adjusted duration to 7 days",
            "clinical_instructions": "Complete full 7-day course.",
            "medications": [
                {
                    "medication_name": "Amoxicillin",
                    "strength": "500 mg",
                    "dosage": "1 capsule",
                    "route": "Oral",
                    "frequency": "Twice daily",
                    "duration": "7 days",
                }
            ],
        },
    )
    assert amended.status_code == 200
    assert amended.json()["data"]["status"] == "AMENDED"
    assert len(amended.json()["data"]["amendments"]) == 1

    # 5. Patient views prescription and downloads PDF; other patient is denied
    my_rx = client.get("/api/v1/prescriptions/me", headers=patient_headers)
    assert my_rx.status_code == 200
    assert my_rx.json()["pagination"]["total_items"] >= 1

    pdf_res = client.get(f"/api/v1/prescriptions/{rx_id}/pdf", headers=patient_headers)
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-")

    other_pdf = client.get(f"/api/v1/prescriptions/{rx_id}/pdf", headers=other_patient_headers)
    assert other_pdf.status_code == 403

    # 6. Timeline & Summary reflect real records
    timeline = client.get("/api/v1/healthvault/timeline", headers=patient_headers)
    assert timeline.status_code == 200
    types = {e["event_type"] for e in timeline.json()["data"]}
    assert "PRESCRIPTION" in types
    assert "APPOINTMENT" in types

    summary = client.get("/api/v1/healthvault/summary", headers=patient_headers)
    assert summary.status_code == 200
    assert summary.json()["data"]["issued_prescriptions"] >= 1
    assert summary.json()["data"]["upcoming_appointments"] >= 1

    # 7. Patient cancels appointment
    cancelled = client.post(
        f"/api/v1/appointments/{apt_id}/cancel",
        headers=patient_headers,
        json={"cancellation_reason": "Rescheduling"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["status"] == "CANCELLED"
