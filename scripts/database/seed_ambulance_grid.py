"""Idempotently seed synthetic Ambulance Grid datasets into the active SQLAlchemy database.

Preserves all existing hospitals, doctors, patients, beds, and user records.
"""

from __future__ import annotations

import csv
import sys
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.database.session import SessionLocal  # noqa: E402
from app.models.hospital import Hospital  # noqa: E402
from app.models.user import User  # noqa: E402
from app.modules.ambulance_grid.models import (  # noqa: E402
    Ambulance,
    AmbulanceCapability,
    AmbulanceDriver,
    AmbulanceIncident,
    AmbulanceLocationHistory,
    AmbulanceMission,
)

DATA_DIR = PROJECT_ROOT / "data" / "generated"


def _read_csv(name: str) -> list[dict[str, str]]:
    path = DATA_DIR / name
    with path.open("r", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def _parse_bool(val: str) -> bool:
    return val.strip().lower() in {"true", "1", "yes"}


def _parse_dt(val: str | None) -> datetime | None:
    if not val:
        return None
    return datetime.fromisoformat(val)


def seed_ambulance_grid(session_factory=SessionLocal) -> dict[str, int]:
    db = session_factory()
    inserted = {
        "ambulances": 0,
        "capabilities": 0,
        "driver_users": 0,
        "drivers": 0,
        "incidents": 0,
        "missions": 0,
        "location_history": 0,
    }
    try:
        valid_hospital_ids = set(db.scalars(select(Hospital.id)).all())

        # 1. Ambulances
        amb_code_to_id: dict[str, int] = {}
        csv_id_to_db_id: dict[int, int] = {}
        for row in _read_csv("ambulances.csv"):
            existing = db.scalar(
                select(Ambulance).where(Ambulance.vehicle_code == row["vehicle_code"])
            )
            if existing is None:
                hosp_id = int(row["hospital_id"]) if row["hospital_id"] else None
                if hosp_id not in valid_hospital_ids:
                    hosp_id = next(iter(valid_hospital_ids), None)
                existing = Ambulance(
                    vehicle_code=row["vehicle_code"],
                    registration_number=row["registration_number"],
                    ambulance_type=row["ambulance_type"],
                    operator_name=row["operator_name"],
                    hospital_id=hosp_id,
                    operational_status=row["operational_status"],
                    current_latitude=float(row["current_latitude"]),
                    current_longitude=float(row["current_longitude"]),
                    last_location_update=(
                        datetime.now(timezone.utc)
                        if row["operational_status"] != "OFFLINE"
                        else _parse_dt(row["last_location_update"])
                    ),
                    is_active=_parse_bool(row["is_active"]),
                    is_simulation=_parse_bool(row["is_simulation"]),
                    data_source=row["data_source"],
                )
                db.add(existing)
                db.flush()
                inserted["ambulances"] += 1
            elif existing.data_source == "synthetic_demo" and existing.operational_status != "OFFLINE":
                existing.last_location_update = datetime.now(timezone.utc)
            amb_code_to_id[existing.vehicle_code] = existing.id
            csv_id_to_db_id[int(row["id"])] = existing.id

        # 2. Capabilities
        for row in _read_csv("ambulance_capabilities.csv"):
            amb_db_id = csv_id_to_db_id.get(int(row["ambulance_id"]))
            if amb_db_id is None:
                continue
            exists = db.scalar(
                select(AmbulanceCapability).where(
                    AmbulanceCapability.ambulance_id == amb_db_id,
                    AmbulanceCapability.capability_code == row["capability_code"],
                )
            )
            if exists is None:
                db.add(
                    AmbulanceCapability(
                        ambulance_id=amb_db_id,
                        capability_code=row["capability_code"],
                        label=row["label"],
                        verified_in_fleet=_parse_bool(row["verified_in_fleet"]),
                    )
                )
                inserted["capabilities"] += 1

        # 3. Demo Driver Users + AmbulanceDriver links
        for idx, row in enumerate(_read_csv("ambulance_drivers.csv"), start=1):
            email = row["driver_email"]
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(
                    full_name=row["full_name"],
                    email=email,
                    phone=row["phone"],
                    role="driver",
                    password_hash=hash_password(f"demo-pass-driver-{idx}"),
                    is_active=True,
                )
                db.add(user)
                db.flush()
                inserted["driver_users"] += 1

            amb_db_id = csv_id_to_db_id.get(int(row["ambulance_id"]))
            driver = db.scalar(
                select(AmbulanceDriver).where(AmbulanceDriver.user_id == user.id)
            )
            if driver is None:
                db.add(
                    AmbulanceDriver(
                        user_id=user.id,
                        ambulance_id=amb_db_id,
                        verification_status=row["verification_status"],
                        duty_status=row["duty_status"],
                        last_seen_at=_parse_dt(row["last_seen_at"]),
                    )
                )
                inserted["drivers"] += 1

        # 4. Sample completed historical incidents & missions
        csv_inc_to_db_id: dict[int, int] = {}
        for row in _read_csv("ambulance_incidents.csv"):
            inc = db.scalar(
                select(AmbulanceIncident).where(
                    AmbulanceIncident.incident_code == row["incident_code"]
                )
            )
            if inc is None:
                inc = AmbulanceIncident(
                    incident_code=row["incident_code"],
                    emergency_category=row["emergency_category"],
                    description=row["description"],
                    priority=row["priority"],
                    latitude=float(row["latitude"]),
                    longitude=float(row["longitude"]),
                    location_accuracy=float(row["location_accuracy"]),
                    location_consent=_parse_bool(row["location_consent"]),
                    incident_status=row["incident_status"],
                    is_simulation=_parse_bool(row["is_simulation"]),
                    data_source=row["data_source"],
                    requested_at=_parse_dt(row["requested_at"]),
                )
                db.add(inc)
                db.flush()
                inserted["incidents"] += 1
            csv_inc_to_db_id[int(row["id"])] = inc.id

        for row in _read_csv("ambulance_missions.csv"):
            msn = db.scalar(
                select(AmbulanceMission).where(
                    AmbulanceMission.mission_code == row["mission_code"]
                )
            )
            if msn is None:
                inc_db_id = csv_inc_to_db_id.get(int(row["incident_id"]))
                amb_db_id = csv_id_to_db_id.get(int(row["ambulance_id"]))
                hosp_id = int(row["destination_hospital_id"]) if row["destination_hospital_id"] else None
                if hosp_id not in valid_hospital_ids:
                    hosp_id = next(iter(valid_hospital_ids), None)
                if inc_db_id and amb_db_id:
                    msn = AmbulanceMission(
                        mission_code=row["mission_code"],
                        incident_id=inc_db_id,
                        ambulance_id=amb_db_id,
                        pickup_latitude=float(row["pickup_latitude"]),
                        pickup_longitude=float(row["pickup_longitude"]),
                        destination_hospital_id=hosp_id,
                        mission_status=row["mission_status"],
                        assigned_at=_parse_dt(row["assigned_at"]),
                        completed_at=_parse_dt(row["completed_at"]),
                        estimated_distance_km=float(row["estimated_distance_km"]),
                        estimated_duration_min=float(row["estimated_duration_min"]),
                        assignment_reason=row["assignment_reason"],
                        dispatch_score=float(row["dispatch_score"]),
                        is_simulation=_parse_bool(row["is_simulation"]),
                    )
                    db.add(msn)
                    db.flush()
                    inc_obj = db.get(AmbulanceIncident, inc_db_id)
                    if inc_obj:
                        inc_obj.assigned_mission_id = msn.id
                    inserted["missions"] += 1

        # 5. Location history (only if table is currently empty)
        has_hist = db.scalar(select(AmbulanceLocationHistory.id).limit(1))
        if has_hist is None:
            for row in _read_csv("ambulance_location_history.csv"):
                amb_db_id = csv_id_to_db_id.get(int(row["ambulance_id"]))
                if amb_db_id is None:
                    continue
                db.add(
                    AmbulanceLocationHistory(
                        ambulance_id=amb_db_id,
                        mission_id=None,
                        latitude=float(row["latitude"]),
                        longitude=float(row["longitude"]),
                        accuracy_meters=float(row["accuracy_meters"]),
                        speed_kmh=float(row["speed_kmh"]),
                        heading_deg=float(row["heading_deg"]),
                        location_source=row["location_source"],
                        recorded_at=_parse_dt(row["recorded_at"]),
                    )
                )
                inserted["location_history"] += 1

        db.commit()
    finally:
        db.close()
    return inserted


if __name__ == "__main__":
    result = seed_ambulance_grid()
    print("Seeded Ambulance Grid:", result)
