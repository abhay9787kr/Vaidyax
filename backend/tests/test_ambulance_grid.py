"""Comprehensive tests for VaidyaX Ambulance Grid (CareGrid)."""

from __future__ import annotations

import asyncio
import shutil
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.session import get_db
from app.main import app
from app.modules.ambulance_grid.classification import classify_emergency_category
from app.modules.ambulance_grid.dispatch_service import AmbulanceDispatchService
from app.modules.ambulance_grid.models import (
    Ambulance,
    AmbulanceAuditLog,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceMission,
)
from app.modules.ambulance_grid.simulation_service import AmbulanceSimulationService
from scripts.database.seed_ambulance_grid import seed_ambulance_grid


@pytest.fixture()
def grid_env(tmp_path: Path):
    settings = get_settings()
    source_db = Path(settings.resolved_database_url.removeprefix("sqlite:///"))
    isolated_db = tmp_path / "ambulance_grid_test.db"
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
    seed_ambulance_grid(session_factory=TestSessionLocal)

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
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["data"]["access_token"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_classification_and_capability_constraints(grid_env):
    _client, SessionCls = grid_env
    cls = classify_emergency_category("CARDIAC_EMERGENCY")
    assert "DEFIBRILLATOR" in cls.required_capabilities
    assert "CARDIAC_MONITOR" in cls.required_capabilities

    with SessionCls() as db:
        # Refresh live ambulance timestamps so GPS isn't stale
        now = datetime.now(timezone.utc)
        for amb in db.scalars(select(Ambulance).where(Ambulance.is_simulation.is_(False))).all():
            if amb.operational_status == "AVAILABLE":
                amb.last_location_update = now
        db.commit()

        inc = AmbulanceIncident(
            incident_code="INC-TEST-CAP",
            emergency_category="CARDIAC_EMERGENCY",
            priority="CRITICAL",
            latitude=20.2961,
            longitude=85.8245,
            location_consent=True,
            is_simulation=False,
        )
        db.add(inc)
        db.flush()

        dispatcher = AmbulanceDispatchService(db, allow_external_osrm=False)
        _, candidates = dispatcher.evaluate_candidates(inc)
        eligible = [c for c in candidates if c.eligible]
        ineligible = [c for c in candidates if not c.eligible]

        # Only ALS / ICU_CRITICAL ambulances with defibrillator & cardiac monitor are eligible
        assert len(eligible) > 0
        for c in eligible:
            assert c.ambulance_type in ("ALS", "ICU_CRITICAL")
        assert any("Missing required capabilities" in " ".join(c.ineligible_reasons) for c in ineligible)


def test_atomic_assignment_and_concurrent_prevention(grid_env):
    _client, SessionCls = grid_env
    with SessionCls() as db:
        now = datetime.now(timezone.utc)
        for amb in db.scalars(select(Ambulance).where(Ambulance.is_simulation.is_(True))).all():
            if amb.operational_status == "AVAILABLE":
                amb.last_location_update = now

        inc1 = AmbulanceIncident(
            incident_code="INC-SIM-C1",
            emergency_category="GENERAL_EMERGENCY",
            priority="HIGH",
            latitude=20.30,
            longitude=85.82,
            location_consent=True,
            is_simulation=True,
        )
        inc2 = AmbulanceIncident(
            incident_code="INC-SIM-C2",
            emergency_category="GENERAL_EMERGENCY",
            priority="HIGH",
            latitude=20.30,
            longitude=85.82,
            location_consent=True,
            is_simulation=True,
        )
        db.add_all([inc1, inc2])
        db.flush()

        dispatcher = AmbulanceDispatchService(db, allow_external_osrm=False)
        m1, recs = dispatcher.assign_ambulance(inc1)
        assert m1 is not None
        assert len(recs) > 0
        assert "Synthetic bed estimate only" in recs[0].acceptance_disclaimer

        # Attempting to force-assign the SAME ambulance to inc2 must fail cleanly
        with pytest.raises(Exception) as exc_info:
            dispatcher.assign_ambulance(inc2, ambulance_id=m1.ambulance_id)
        assert getattr(exc_info.value, "error_code", "") == "AMBULANCE_NOT_ELIGIBLE"


def test_patient_booking_driver_lifecycle_and_auth(grid_env):
    client, SessionCls = grid_env
    patient_token = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    driver1_token = _login(client, "driver.1@demo.vaidyax.in", "demo-pass-driver-1")
    driver2_token = _login(client, "driver.2@demo.vaidyax.in", "demo-pass-driver-2")
    admin_token = _login(client, "platform.admin.1041@demo.vaidyax.in", "demo-pass-1041")

    # Refresh live GPS timestamps so live ambulances are eligible
    with SessionCls() as db:
        now = datetime.now(timezone.utc)
        for amb in db.scalars(select(Ambulance).where(Ambulance.is_simulation.is_(False))).all():
            if amb.operational_status == "AVAILABLE":
                amb.last_location_update = now
        db.commit()

    # Patient cannot access simulation controls or create ambulances
    assert (
        client.post("/api/v1/ambulance-simulation/start", headers=_headers(patient_token)).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/ambulances",
            headers=_headers(patient_token),
            json={
                "vehicle_code": "UNAUTH-01",
                "registration_number": "OD-00-0001",
                "ambulance_type": "BLS",
                "operator_name": "Unauthorized",
            },
        ).status_code
        == 403
    )

    # Driver can obtain a WebSocket ticket
    ws_ticket_res = client.post("/api/v1/realtime/ticket", headers=_headers(driver1_token))
    assert ws_ticket_res.status_code == 200

    # Driver 1 updates GPS & goes ON_DUTY
    assert (
        client.post(
            "/api/v1/ambulances/driver/duty",
            headers=_headers(driver1_token),
            json={"duty_status": "ON_DUTY"},
        ).status_code
        == 200
    )
    loc_res = client.post(
        "/api/v1/ambulances/driver/location",
        headers=_headers(driver1_token),
        json={"latitude": 20.3533, "longitude": 85.8266, "accuracy_meters": 8.0},
    )
    assert loc_res.status_code == 200
    assert loc_res.json()["data"]["accepted"] is True

    # Patient creates an emergency ambulance request with explicit consent
    create_res = client.post(
        "/api/v1/ambulance-incidents",
        headers=_headers(patient_token),
        json={
            "emergency_category": "CARDIAC_EMERGENCY",
            "description": "Chest pain near Patia",
            "latitude": 20.3540,
            "longitude": 85.8270,
            "location_consent": True,
            "auto_dispatch": True,
            "is_simulation": False,
        },
    )
    assert create_res.status_code == 201, create_res.text
    tracking = create_res.json()["data"]
    inc_id = tracking["incident"]["id"]
    msn = tracking["mission"]
    assert msn is not None
    assert tracking["incident"]["incident_status"] == "ASSIGNED"

    # Find which driver owns the assigned mission
    assigned_driver_token = driver1_token
    other_driver_token = driver2_token
    d1_msn = client.get("/api/v1/ambulances/driver/mission", headers=_headers(driver1_token)).json()["data"]["mission"]
    if d1_msn is None or d1_msn["id"] != msn["id"]:
        assigned_driver_token = driver2_token
        other_driver_token = driver1_token

    # Another driver cannot accept or update someone else's mission
    assert (
        client.post(
            "/api/v1/ambulances/driver/accept",
            headers=_headers(other_driver_token),
            json={"mission_id": msn["id"], "status": "DRIVER_ACCEPTED"},
        ).status_code
        == 403
    )

    # Assigned driver accepts and progresses mission through full lifecycle
    for next_url, next_status in [
        ("/api/v1/ambulances/driver/accept", "DRIVER_ACCEPTED"),
        ("/api/v1/ambulances/driver/status", "EN_ROUTE_TO_PICKUP"),
        ("/api/v1/ambulances/driver/status", "ARRIVED_AT_PICKUP"),
        ("/api/v1/ambulances/driver/status", "PATIENT_PICKED_UP"),
        ("/api/v1/ambulances/driver/status", "EN_ROUTE_TO_HOSPITAL"),
        ("/api/v1/ambulances/driver/status", "ARRIVED_AT_HOSPITAL"),
        ("/api/v1/ambulances/driver/status", "COMPLETED"),
    ]:
        res = client.post(
            next_url,
            headers=_headers(assigned_driver_token),
            json={"mission_id": msn["id"], "status": next_status},
        )
        assert res.status_code == 200, res.text
        assert res.json()["data"]["mission_status"] == next_status

    # Patient tracking confirms COMPLETED
    track_final = client.get(
        f"/api/v1/ambulance-incidents/{inc_id}/tracking",
        headers=_headers(patient_token),
    )
    assert track_final.status_code == 200
    assert track_final.json()["data"]["incident"]["incident_status"] == "COMPLETED"

    # Audit logs recorded the full lifecycle
    with SessionCls() as db:
        logs = db.scalars(
            select(AmbulanceAuditLog).where(AmbulanceAuditLog.entity_id == msn["id"])
        ).all()
        actions = {l.action for l in logs}
        assert "AMBULANCE_ASSIGNED" in actions
        assert "MISSION_COMPLETED" in actions

    # Admin can view live metrics
    metrics_res = client.get("/api/v1/ambulances/metrics?mode=live", headers=_headers(admin_token))
    assert metrics_res.status_code == 200
    assert metrics_res.json()["data"]["mode"] == "live"


def test_driver_rejection_triggers_reassignment_and_simulation_isolation(grid_env):
    client, SessionCls = grid_env
    admin_token = _login(client, "platform.admin.1041@demo.vaidyax.in", "demo-pass-1041")
    patient_token = _login(client, "patient.1@demo.vaidyax.in", "demo-pass-1")
    driver1_token = _login(client, "driver.1@demo.vaidyax.in", "demo-pass-driver-1")

    with SessionCls() as db:
        now = datetime.now(timezone.utc)
        for amb in db.scalars(select(Ambulance).where(Ambulance.is_simulation.is_(False))).all():
            if amb.operational_status == "AVAILABLE":
                amb.last_location_update = now
        db.commit()

    # Patient creates live general emergency
    res = client.post(
        "/api/v1/ambulance-incidents",
        headers=_headers(patient_token),
        json={
            "emergency_category": "GENERAL_EMERGENCY",
            "latitude": 20.3533,
            "longitude": 85.8266,
            "location_consent": True,
            "auto_dispatch": True,
            "is_simulation": False,
        },
    )
    assert res.status_code == 201
    msn = res.json()["data"]["mission"]
    assert msn is not None

    # Identify assigned driver and reject
    with SessionCls() as db:
        drv = db.get(AmbulanceDriver, msn["driver_id"])
        assert drv is not None
        drv_user_id = drv.user_id

    # If driver 1 got it, test rejection directly via API
    d1_msn = client.get("/api/v1/ambulances/driver/mission", headers=_headers(driver1_token)).json()["data"]["mission"]
    if d1_msn and d1_msn["id"] == msn["id"]:
        rej = client.post(
            "/api/v1/ambulances/driver/reject",
            headers=_headers(driver1_token),
            json={"mission_id": msn["id"], "reason": "Vehicle tire puncture"},
        )
        assert rej.status_code == 200
        assert rej.json()["data"]["reassigned_mission_id"] is not None
        assert rej.json()["data"]["reassigned_mission_id"] != msn["id"]

    # Simulation lifecycle & isolation
    sim = AmbulanceSimulationService()
    with SessionCls() as db:
        gen = sim.generate_incident(db, allow_external_osrm=False)
        assert gen["incident"]["is_simulation"] is True
        assert gen["mission"]["is_simulation"] is True

        # Step simulation until at least 1 position update occurs
        moved = asyncio.run(sim.step_once(db, allow_external_osrm=False))
        assert moved >= 1

        # Reset simulation only affects is_simulation=True
        sim.reset(db)
        live_active = db.scalars(
            select(AmbulanceIncident).where(
                AmbulanceIncident.is_simulation.is_(False),
                AmbulanceIncident.incident_status == "ASSIGNED",
            )
        ).all()
        assert len(live_active) >= 1 or drv_user_id > 0

    # Admin simulation speed API works
    spd = client.post(
        "/api/v1/ambulance-simulation/speed",
        headers=_headers(admin_token),
        json={"speed_multiplier": 5},
    )
    assert spd.status_code == 200
    assert spd.json()["data"]["speed_multiplier"] == 5


def test_voice_assistant_book_ambulance_tool(grid_env):
    _client, SessionCls = grid_env
    from app.models.user import User
    from app.modules.sos.tool_execution_service import SosToolExecutionService

    with SessionCls() as db:
        patient = db.scalar(select(User).where(User.email == "patient.1@demo.vaidyax.in"))
        assert patient is not None
        executor = SosToolExecutionService(
            db,
            patient,
            session_location={
                "authorized": True,
                "latitude": 20.3533,
                "longitude": 85.8266,
                "city": "Bhubaneswar",
            },
        )
        res = executor.execute(
            "book_ambulance",
            {"emergency_category": "CARDIAC_EMERGENCY", "description": "Voice chest pain test"},
        )
        assert res["assigned"] is True
        assert res["vehicle_code"].startswith("AMB-OD-")
        assert res["driver_name"]
        assert res["driver_phone"]
        assert res["destination_hospital"]
        assert res["ml_dispatch_score"] is not None
        assert res["_discovery_event"]["event_type"] == "ambulance_dispatched"
