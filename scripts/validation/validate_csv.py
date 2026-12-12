"""Validate generated VaidyaX synthetic CSV datasets for schema and referential integrity."""

from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple, Type

from pydantic import BaseModel, ValidationError

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.schemas.entities import (  # noqa: E402
    AccessLogIngest,
    BedInventoryIngest,
    ConsentGrantIngest,
    DoctorAvailabilityIngest,
    DoctorIngest,
    HospitalIngest,
    MedicalRecordIngest,
    PatientIngest,
    UserIngest,
)

DEFAULT_DATA_DIR = PROJECT_ROOT / "data" / "generated"

DATASET_SPECS: List[Tuple[str, Path, Type[BaseModel], List[str]]] = [
    (
        "users",
        Path("patients/users.csv"),
        UserIngest,
        ["id", "full_name", "email", "phone", "role", "password_hash", "is_active", "created_at", "updated_at"],
    ),
    (
        "patients",
        Path("patients/patients.csv"),
        PatientIngest,
        ["id", "user_id", "date_of_birth", "gender", "blood_group", "emergency_contact", "city", "state", "created_at"],
    ),
    (
        "hospitals",
        Path("hospitals/hospitals.csv"),
        HospitalIngest,
        [
            "id", "hospital_code", "hospital_name", "hospital_type", "address", "locality",
            "city", "district", "state", "postal_code", "latitude", "longitude",
            "phone", "emergency_available", "operating_status", "created_at", "updated_at",
        ],
    ),
    (
        "bed_inventory",
        Path("beds/bed_inventory.csv"),
        BedInventoryIngest,
        [
            "id", "hospital_id", "bed_category", "total_beds", "occupied_beds",
            "available_beds", "availability_status", "last_updated", "created_at",
        ],
    ),
    (
        "doctors",
        Path("doctors/doctors.csv"),
        DoctorIngest,
        [
            "id", "user_id", "doctor_code", "full_name", "specialization", "qualifications",
            "experience_years", "hospital_id", "consultation_type", "languages",
            "consultation_fee", "is_active", "created_at",
        ],
    ),
    (
        "doctor_availability",
        Path("doctors/doctor_availability.csv"),
        DoctorAvailabilityIngest,
        [
            "id", "doctor_id", "hospital_id", "availability_date", "start_time",
            "end_time", "availability_status", "consultation_mode", "last_updated",
        ],
    ),
    (
        "medical_records",
        Path("medical_records/medical_records.csv"),
        MedicalRecordIngest,
        [
            "id", "patient_id", "record_type", "title", "description", "document_reference",
            "hospital_id", "doctor_id", "record_date", "created_at",
        ],
    ),
    (
        "consent_grants",
        Path("medical_records/consent_grants.csv"),
        ConsentGrantIngest,
        [
            "id", "patient_id", "granted_to_user_id", "record_id", "purpose",
            "granted_at", "expires_at", "revoked_at", "consent_status",
        ],
    ),
    (
        "access_logs",
        Path("medical_records/access_logs.csv"),
        AccessLogIngest,
        [
            "id", "patient_id", "accessed_by_user_id", "record_id",
            "action", "access_timestamp", "purpose",
        ],
    ),
]


def _normalize_row(raw: Dict[str, str]) -> Dict[str, Any]:
    """Convert empty strings to None so optional Pydantic fields validate cleanly."""
    return {k: (None if v == "" else v) for k, v in raw.items()}


def validate_datasets(data_dir: Path) -> Tuple[bool, Dict[str, List[BaseModel]], List[str]]:
    """Validate all CSV files and return (passed, parsed_rows_by_entity, error_messages)."""
    errors: List[str] = []
    parsed: Dict[str, List[BaseModel]] = {}

    for entity_name, rel_path, schema_cls, required_cols in DATASET_SPECS:
        csv_path = data_dir / rel_path
        if not csv_path.exists():
            errors.append(f"[{entity_name}] Missing CSV file: {csv_path}")
            continue

        with csv_path.open("r", newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames is None:
                errors.append(f"[{entity_name}] Empty CSV file: {csv_path}")
                continue
            missing_cols = [c for c in required_cols if c not in reader.fieldnames]
            if missing_cols:
                errors.append(f"[{entity_name}] Missing required columns: {missing_cols}")
                continue

            rows: List[BaseModel] = []
            seen_ids: Set[int] = set()
            for row_num, raw_row in enumerate(reader, start=2):
                try:
                    model = schema_cls.model_validate(_normalize_row(raw_row))
                except ValidationError as exc:
                    errors.append(f"[{entity_name}] Row {row_num} schema error: {exc.errors()[0]['msg']}")
                    continue
                row_id = getattr(model, "id")
                if row_id in seen_ids:
                    errors.append(f"[{entity_name}] Duplicate primary key id={row_id} at row {row_num}")
                seen_ids.add(row_id)
                rows.append(model)
            parsed[entity_name] = rows

    if errors:
        return False, parsed, errors

    # Cross-entity uniqueness & referential integrity checks
    users_by_id = {u.id: u for u in parsed["users"]}
    patients_by_id = {p.id: p for p in parsed["patients"]}
    hospitals_by_id = {h.id: h for h in parsed["hospitals"]}
    doctors_by_id = {d.id: d for d in parsed["doctors"]}
    records_by_id = {r.id: r for r in parsed["medical_records"]}

    # Unique emails, hospital_codes, doctor_codes, (hospital_id, bed_category)
    seen_emails: Set[str] = set()
    for u in parsed["users"]:
        if u.email in seen_emails:
            errors.append(f"[users] Duplicate email: {u.email}")
        seen_emails.add(u.email)

    seen_hosp_codes: Set[str] = set()
    for h in parsed["hospitals"]:
        if h.hospital_code in seen_hosp_codes:
            errors.append(f"[hospitals] Duplicate hospital_code: {h.hospital_code}")
        seen_hosp_codes.add(h.hospital_code)

    seen_doc_codes: Set[str] = set()
    for d in parsed["doctors"]:
        if d.doctor_code in seen_doc_codes:
            errors.append(f"[doctors] Duplicate doctor_code: {d.doctor_code}")
        seen_doc_codes.add(d.doctor_code)

    seen_bed_pairs: Set[Tuple[int, str]] = set()
    for b in parsed["bed_inventory"]:
        if b.hospital_id not in hospitals_by_id:
            errors.append(f"[bed_inventory] Invalid hospital_id={b.hospital_id} in id={b.id}")
        pair = (b.hospital_id, b.bed_category)
        if pair in seen_bed_pairs:
            errors.append(f"[bed_inventory] Duplicate (hospital_id, bed_category): {pair}")
        seen_bed_pairs.add(pair)

    seen_patient_users: Set[int] = set()
    for p in parsed["patients"]:
        user = users_by_id.get(p.user_id)
        if not user:
            errors.append(f"[patients] Invalid user_id={p.user_id} in patient id={p.id}")
        elif user.role != "patient":
            errors.append(f"[patients] User {p.user_id} has role={user.role}, expected 'patient'")
        if p.user_id in seen_patient_users:
            errors.append(f"[patients] Duplicate user_id={p.user_id}")
        seen_patient_users.add(p.user_id)

    seen_doctor_users: Set[int] = set()
    for d in parsed["doctors"]:
        user = users_by_id.get(d.user_id)
        if not user:
            errors.append(f"[doctors] Invalid user_id={d.user_id} in doctor id={d.id}")
        elif user.role != "doctor":
            errors.append(f"[doctors] User {d.user_id} has role={user.role}, expected 'doctor'")
        if d.user_id in seen_doctor_users:
            errors.append(f"[doctors] Duplicate user_id={d.user_id}")
        seen_doctor_users.add(d.user_id)
        if d.hospital_id not in hospitals_by_id:
            errors.append(f"[doctors] Invalid hospital_id={d.hospital_id} in doctor id={d.id}")

    for avail in parsed["doctor_availability"]:
        doc = doctors_by_id.get(avail.doctor_id)
        if not doc:
            errors.append(f"[doctor_availability] Invalid doctor_id={avail.doctor_id} in id={avail.id}")
        elif avail.hospital_id != doc.hospital_id:
            errors.append(
                f"[doctor_availability] hospital_id={avail.hospital_id} mismatch with doctor's hospital_id={doc.hospital_id}"
            )
        if avail.hospital_id not in hospitals_by_id:
            errors.append(f"[doctor_availability] Invalid hospital_id={avail.hospital_id} in id={avail.id}")

    for rec in parsed["medical_records"]:
        if rec.patient_id not in patients_by_id:
            errors.append(f"[medical_records] Invalid patient_id={rec.patient_id} in id={rec.id}")
        if rec.hospital_id is not None and rec.hospital_id not in hospitals_by_id:
            errors.append(f"[medical_records] Invalid hospital_id={rec.hospital_id} in id={rec.id}")
        if rec.doctor_id is not None and rec.doctor_id not in doctors_by_id:
            errors.append(f"[medical_records] Invalid doctor_id={rec.doctor_id} in id={rec.id}")

    for cg in parsed["consent_grants"]:
        if cg.patient_id not in patients_by_id:
            errors.append(f"[consent_grants] Invalid patient_id={cg.patient_id} in id={cg.id}")
        if cg.granted_to_user_id not in users_by_id:
            errors.append(f"[consent_grants] Invalid granted_to_user_id={cg.granted_to_user_id} in id={cg.id}")
        rec = records_by_id.get(cg.record_id)
        if not rec:
            errors.append(f"[consent_grants] Invalid record_id={cg.record_id} in id={cg.id}")
        elif rec.patient_id != cg.patient_id:
            errors.append(
                f"[consent_grants] record_id={cg.record_id} belongs to patient {rec.patient_id}, not {cg.patient_id}"
            )

    for al in parsed["access_logs"]:
        if al.patient_id not in patients_by_id:
            errors.append(f"[access_logs] Invalid patient_id={al.patient_id} in id={al.id}")
        if al.accessed_by_user_id not in users_by_id:
            errors.append(f"[access_logs] Invalid accessed_by_user_id={al.accessed_by_user_id} in id={al.id}")
        rec = records_by_id.get(al.record_id)
        if not rec:
            errors.append(f"[access_logs] Invalid record_id={al.record_id} in id={al.id}")
        elif rec.patient_id != al.patient_id:
            errors.append(
                f"[access_logs] record_id={al.record_id} belongs to patient {rec.patient_id}, not {al.patient_id}"
            )

    return len(errors) == 0, parsed, errors


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate VaidyaX synthetic CSV datasets.")
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=DEFAULT_DATA_DIR,
        help="Directory containing generated CSV datasets.",
    )
    args = parser.parse_args()

    passed, parsed, errors = validate_datasets(args.data_dir)
    if not passed:
        print(f"VALIDATION FAILED with {len(errors)} error(s):")
        for err in errors[:25]:
            print(f"  - {err}")
        if len(errors) > 25:
            print(f"  ... and {len(errors) - 25} more errors.")
        sys.exit(1)

    total_rows = sum(len(rows) for rows in parsed.values())
    print(f"VALIDATION PASSED: all {len(parsed)} CSV datasets ({total_rows} rows) are valid.")
    for name, rows in parsed.items():
        print(f"  - {name:<22} {len(rows):>5} rows OK")


if __name__ == "__main__":
    main()
