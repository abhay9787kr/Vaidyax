import shutil
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select, update
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.models.bed_inventory import BedInventory
from app.models.hospital import Hospital
from app.modules.bookings.models import BedReservation
from app.modules.realtime.manager import inventory_manager


@pytest.fixture()
def booking_env(tmp_path: Path):
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "booking_test.db"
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


def _login(client: TestClient, email: str, password: str) -> str:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["data"]["access_token"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_booking_creation_validation_and_authorization(booking_env) -> None:
    client, session_factory = booking_env
    p1_tok = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    p2_tok = _login(client, "patient.2@demo.vaidyax.in", "demo-pass-2")
    h1_tok = _login(client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001")
    h2_tok = _login(client, "hospital.admin.1002@demo.vaidyax.in", "demo-pass-1002")

    # Unauthenticated fails
    assert client.post("/api/v1/bookings", json={"hospital_id": 1, "bed_category": "General"}).status_code == 401
    # Hospital admin cannot create patient booking
    assert (
        client.post(
            "/api/v1/bookings",
            headers=_headers(h1_tok),
            json={"hospital_id": 1, "bed_category": "General"},
        ).status_code
        == 403
    )

    # Invalid hospital
    assert (
        client.post(
            "/api/v1/bookings",
            headers=_headers(p1_tok),
            json={"hospital_id": 99999, "bed_category": "General"},
        ).status_code
        == 404
    )

    # Temporarily Closed hospital rejected
    with session_factory() as db:
        db.execute(
            update(Hospital).where(Hospital.id == 3).values(operating_status="Temporarily Closed")
        )
        db.commit()
    assert (
        client.post(
            "/api/v1/bookings",
            headers=_headers(p1_tok),
            json={"hospital_id": 3, "bed_category": "General"},
        ).status_code
        == 409
    )

    # Ensure hospital 1 has at least 1 available General bed
    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        bed.total_beds = 20
        bed.occupied_beds = 10
        bed.reserved_beds = 0
        bed.available_beds = 10
        bed.availability_status = "Available"
        db.commit()

    # Valid booking creation
    res = client.post(
        "/api/v1/bookings",
        headers=_headers(p1_tok),
        json={"hospital_id": 1, "bed_category": "General", "patient_notes": "Demo note"},
    )
    assert res.status_code == 201
    booking = res.json()["data"]
    ref = booking["booking_reference"]
    assert ref.startswith("VX-")
    assert booking["status"] == "PENDING"

    # Ownership: patient 2 cannot view or cancel patient 1's booking
    assert client.get(f"/api/v1/bookings/{ref}", headers=_headers(p2_tok)).status_code == 403
    assert client.post(f"/api/v1/bookings/{ref}/cancel", headers=_headers(p2_tok)).status_code == 403

    # Ownership: hospital admin 2 cannot confirm hospital 1's booking
    assert (
        client.post(f"/api/v1/hospital/bookings/{ref}/confirm", headers=_headers(h2_tok)).status_code
        == 403
    )

    # Patient cannot confirm own booking
    assert (
        client.post(f"/api/v1/hospital/bookings/{ref}/confirm", headers=_headers(p1_tok)).status_code
        == 403
    )

    # Hospital 1 admin sees the request
    h1_list = client.get("/api/v1/hospital/bookings", headers=_headers(h1_tok))
    assert h1_list.status_code == 200
    assert h1_list.json()["summary"]["pending"] >= 1


def test_idempotency_prevents_duplicate_reservations(booking_env) -> None:
    client, session_factory = booking_env
    p1_tok = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")

    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        bed.total_beds = 15
        bed.occupied_beds = 5
        bed.reserved_beds = 0
        bed.available_beds = 10
        bed.availability_status = "Available"
        db.commit()

    payload = {
        "hospital_id": 1,
        "bed_category": "General",
        "idempotency_key": "idem-key-001",
    }
    r1 = client.post("/api/v1/bookings", headers=_headers(p1_tok), json=payload)
    r2 = client.post("/api/v1/bookings", headers=_headers(p1_tok), json=payload)
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()["data"]["booking_reference"] == r2.json()["data"]["booking_reference"]

    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        assert bed.reserved_beds == 1
        assert bed.available_beds == 9


def test_concurrent_last_bed_reservation_allows_only_one(booking_env) -> None:
    client, session_factory = booking_env
    p1_tok = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    p2_tok = _login(client, "patient.2@demo.vaidyax.in", "demo-pass-2")

    # Set Hospital 1 General beds to exactly 1 bookable bed
    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        bed.total_beds = 10
        bed.occupied_beds = 9
        bed.reserved_beds = 0
        bed.available_beds = 1
        bed.availability_status = "Limited"
        db.commit()

    def _attempt(token: str) -> int:
        with TestClient(app) as c:
            r = c.post(
                "/api/v1/bookings",
                headers=_headers(token),
                json={"hospital_id": 1, "bed_category": "General"},
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_attempt, p1_tok)
        f2 = pool.submit(_attempt, p2_tok)
        statuses = sorted([f1.result(), f2.result()])

    assert statuses == [201, 409]

    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        assert bed.reserved_beds == 1
        assert bed.available_beds == 0
        assert bed.occupied_beds + bed.reserved_beds <= bed.total_beds


def test_reservation_lifecycle_expiry_and_realtime_events(booking_env) -> None:
    client, session_factory = booking_env
    p1_tok = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    h1_tok = _login(client, "hospital.admin.1001@demo.vaidyax.in", "demo-pass-1001")

    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        bed.total_beds = 20
        bed.occupied_beds = 10
        bed.reserved_beds = 0
        bed.available_beds = 10
        bed.availability_status = "Available"
        db.commit()

    # 1. Create -> Confirm -> Check-in -> Complete
    with patch.object(inventory_manager, "broadcast_event") as mock_ws:
        r_create = client.post(
            "/api/v1/bookings",
            headers=_headers(p1_tok),
            json={"hospital_id": 1, "bed_category": "General"},
        )
        assert r_create.status_code == 201
        ref = r_create.json()["data"]["booking_reference"]
        assert mock_ws.called
        ev = mock_ws.call_args[0][0]
        assert "patient" not in ev.model_dump()

    r_confirm = client.post(
        f"/api/v1/hospital/bookings/{ref}/confirm",
        headers=_headers(h1_tok),
        json={"admin_notes": "Ready at ward A"},
    )
    assert r_confirm.status_code == 200
    assert r_confirm.json()["data"]["status"] == "CONFIRMED"

    r_checkin = client.post(
        f"/api/v1/hospital/bookings/{ref}/check-in",
        headers=_headers(h1_tok),
    )
    assert r_checkin.status_code == 200
    assert r_checkin.json()["data"]["status"] == "CHECKED_IN"

    with session_factory() as db:
        bed = db.scalar(
            select(BedInventory).where(
                BedInventory.hospital_id == 1, BedInventory.bed_category == "General"
            )
        )
        assert bed is not None
        assert bed.reserved_beds == 0
        assert bed.occupied_beds == 11

    r_complete = client.post(
        f"/api/v1/hospital/bookings/{ref}/complete",
        headers=_headers(h1_tok),
    )
    assert r_complete.status_code == 200
    assert r_complete.json()["data"]["status"] == "COMPLETED"

    # Cannot cancel a completed reservation
    assert (
        client.post(f"/api/v1/bookings/{ref}/cancel", headers=_headers(p1_tok)).status_code == 409
    )

    # 2. Expiry releases capacity and prevents confirmation
    r_exp = client.post(
        "/api/v1/bookings",
        headers=_headers(p1_tok),
        json={"hospital_id": 1, "bed_category": "General"},
    )
    exp_ref = r_exp.json()["data"]["booking_reference"]
    with session_factory() as db:
        db.execute(
            update(BedReservation)
            .where(BedReservation.booking_reference == exp_ref)
            .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=2))
        )
        db.commit()

    # Confirming expired reservation fails with 409 and transitions to EXPIRED
    r_try_confirm = client.post(
        f"/api/v1/hospital/bookings/{exp_ref}/confirm",
        headers=_headers(h1_tok),
    )
    assert r_try_confirm.status_code == 409
    assert (
        client.get(f"/api/v1/bookings/{exp_ref}", headers=_headers(p1_tok)).json()["data"]["status"]
        == "EXPIRED"
    )
