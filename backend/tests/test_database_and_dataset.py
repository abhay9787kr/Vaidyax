import sys
from pathlib import Path

from sqlalchemy import func, inspect, select

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_VAL_DIR = PROJECT_ROOT / "scripts" / "validation"
SCRIPTS_DB_DIR = PROJECT_ROOT / "scripts" / "database"
for p in (SCRIPTS_VAL_DIR, SCRIPTS_DB_DIR):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from app.database.session import SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    AccessLog,
    BedInventory,
    ConsentGrant,
    Doctor,
    DoctorAvailability,
    Hospital,
    MedicalRecord,
    Patient,
    User,
)
from import_csv_to_postgres import import_datasets  # noqa: E402
from validate_csv import DEFAULT_DATA_DIR, validate_datasets  # noqa: E402

EXPECTED_TABLES = {
    "users",
    "patients",
    "hospitals",
    "bed_inventory",
    "doctors",
    "doctor_availability",
    "medical_records",
    "consent_grants",
    "access_logs",
}


def test_expected_tables_exist() -> None:
    inspector = inspect(engine)
    existing = set(inspector.get_table_names())
    assert EXPECTED_TABLES.issubset(existing)


def test_generated_csvs_exist_and_validate() -> None:
    passed, parsed, errors = validate_datasets(DEFAULT_DATA_DIR)
    assert passed, f"CSV validation failed: {errors}"
    assert set(parsed.keys()) == EXPECTED_TABLES


def test_import_and_reset_reseed_no_duplicates() -> None:
    first_counts = import_datasets(DEFAULT_DATA_DIR, reset=True, session_factory=SessionLocal)
    second_counts = import_datasets(DEFAULT_DATA_DIR, reset=True, session_factory=SessionLocal)
    assert first_counts == second_counts

    with SessionLocal() as session:
        assert session.scalar(select(func.count()).select_from(User)) == first_counts["users"]
        assert session.scalar(select(func.count()).select_from(Patient)) == first_counts["patients"]
        assert session.scalar(select(func.count()).select_from(Hospital)) == first_counts["hospitals"]
        assert session.scalar(select(func.count()).select_from(BedInventory)) == first_counts["bed_inventory"]
        assert session.scalar(select(func.count()).select_from(Doctor)) == first_counts["doctors"]
        assert (
            session.scalar(select(func.count()).select_from(DoctorAvailability))
            == first_counts["doctor_availability"]
        )
        assert (
            session.scalar(select(func.count()).select_from(MedicalRecord))
            == first_counts["medical_records"]
        )
        assert (
            session.scalar(select(func.count()).select_from(ConsentGrant))
            == first_counts["consent_grants"]
        )
        assert session.scalar(select(func.count()).select_from(AccessLog)) == first_counts["access_logs"]


def test_database_invariants_and_relationships() -> None:
    with SessionLocal() as session:
        # Bed availability arithmetic
        beds = session.scalars(select(BedInventory)).all()
        assert len(beds) == 800
        for b in beds:
            assert b.total_beds >= 0
            assert b.occupied_beds >= 0
            assert b.occupied_beds <= b.total_beds
            assert b.available_beds == b.total_beds - b.occupied_beds

        # Hospital coordinates within Odisha bounds
        hospitals = session.scalars(select(Hospital)).all()
        assert len(hospitals) == 200
        for h in hospitals:
            assert 17.5 <= h.latitude <= 22.7
            assert 81.2 <= h.longitude <= 87.6

        # Doctors reference valid hospitals & users
        orphan_doctors = session.scalar(
            select(func.count())
            .select_from(Doctor)
            .outerjoin(Hospital, Doctor.hospital_id == Hospital.id)
            .where(Hospital.id.is_(None))
        )
        assert orphan_doctors == 0

        # Patients reference valid users
        orphan_patients = session.scalar(
            select(func.count())
            .select_from(Patient)
            .outerjoin(User, Patient.user_id == User.id)
            .where(User.id.is_(None))
        )
        assert orphan_patients == 0

        # Medical records reference valid patients
        orphan_records = session.scalar(
            select(func.count())
            .select_from(MedicalRecord)
            .outerjoin(Patient, MedicalRecord.patient_id == Patient.id)
            .where(Patient.id.is_(None))
        )
        assert orphan_records == 0

        # Consent grants reference valid patients, users, and matching patient records
        consents = session.scalars(select(ConsentGrant)).all()
        assert len(consents) == 300
        for cg in consents:
            rec = session.get(MedicalRecord, cg.record_id)
            assert rec is not None
            assert rec.patient_id == cg.patient_id
            assert session.get(User, cg.granted_to_user_id) is not None
