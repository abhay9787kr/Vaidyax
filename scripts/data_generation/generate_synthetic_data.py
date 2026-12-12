"""Generate deterministic synthetic healthcare CSV datasets for VaidyaX (Odisha demo)."""

from __future__ import annotations

import argparse
import csv
import hashlib
import random
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

from faker import Faker

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "data" / "generated"

# Fixed anchor timestamp so identical seeds produce identical CSVs on any day.
ANCHOR_UTC = datetime(2026, 12, 12, 9, 0, 0, tzinfo=timezone.utc)
ANCHOR_DATE = date(2026, 12, 12)

ODISHA_LOCATIONS = [
    {
        "city": "Bhubaneswar",
        "district": "Khordha",
        "lat": 20.2961,
        "lon": 85.8245,
        "pin_prefix": "751",
        "localities": ["Patia", "Saheed Nagar", "Khandagiri", "Jayadev Vihar", "Unit-6", "Chandrasekharpur"],
    },
    {
        "city": "Cuttack",
        "district": "Cuttack",
        "lat": 20.4625,
        "lon": 85.8830,
        "pin_prefix": "753",
        "localities": ["Mangalabag", "Buxi Bazar", "CDA Sector-6", "Badambadi", "Link Road"],
    },
    {
        "city": "Puri",
        "district": "Puri",
        "lat": 19.8135,
        "lon": 85.8312,
        "pin_prefix": "752",
        "localities": ["Grand Road", "Chakra Tirtha", "Baliapanda", "Station Road"],
    },
    {
        "city": "Rourkela",
        "district": "Sundargarh",
        "lat": 22.2604,
        "lon": 84.8536,
        "pin_prefix": "769",
        "localities": ["Civil Township", "Sector-19", "Chhend Colony", "Udit Nagar"],
    },
    {
        "city": "Sambalpur",
        "district": "Sambalpur",
        "lat": 21.4669,
        "lon": 83.9812,
        "pin_prefix": "768",
        "localities": ["Burla", "Ainthapali", "Dhanupali", "Modipara"],
    },
    {
        "city": "Berhampur",
        "district": "Ganjam",
        "lat": 19.3150,
        "lon": 84.7941,
        "pin_prefix": "760",
        "localities": ["MKCG Nagar", "Gandhi Nagar", "Bada Bazar", "Lanjipalli"],
    },
    {
        "city": "Balasore",
        "district": "Balasore",
        "lat": 21.4934,
        "lon": 86.9135,
        "pin_prefix": "756",
        "localities": ["Fakir Mohan Nagar", "OT Road", "Sahadevkhunta", "Remuna"],
    },
    {
        "city": "Angul",
        "district": "Angul",
        "lat": 20.8409,
        "lon": 85.1012,
        "pin_prefix": "759",
        "localities": ["Amalapada", "Hakimpada", "NALCO Nagar", "Similipada"],
    },
    {
        "city": "Jajpur",
        "district": "Jajpur",
        "lat": 20.8378,
        "lon": 86.3377,
        "pin_prefix": "755",
        "localities": ["Jajpur Road", "Panikoili", "Byasanagar", "Chandikhol"],
    },
    {
        "city": "Jharsuguda",
        "district": "Jharsuguda",
        "lat": 21.8554,
        "lon": 84.0062,
        "pin_prefix": "768",
        "localities": ["Sarbahal", "Beheramal", "Mangal Bazar", "Badmal"],
    },
]

HOSPITAL_PREFIXES = [
    "Swasthya Setu",
    "Kalinga",
    "Utkal",
    "Mahanadi",
    "Konark",
    "Jagannath",
    "Odisha",
    "Biju",
    "Subarnarekha",
    "Prachi",
]
HOSPITAL_SUFFIXES = [
    "Care Hospital",
    "Medical Centre",
    "General Hospital",
    "Institute of Health",
    "Specialty Clinic",
    "Trauma & Emergency Centre",
    "Memorial Hospital",
]
HOSPITAL_TYPES = ["Government", "Private", "Multi-specialty", "Specialty", "Teaching hospital"]
OPERATING_STATUSES = ["Operational", "Operational", "Operational", "Limited", "Emergency Only"]
BED_CATEGORIES = ["General", "ICU", "Emergency", "HDU", "Pediatric ICU"]

SPECIALTIES = [
    ("General Medicine", "MBBS, MD (General Medicine)"),
    ("Cardiology", "MBBS, MD, DM (Cardiology)"),
    ("Neurology", "MBBS, MD, DM (Neurology)"),
    ("Orthopedics", "MBBS, MS (Orthopedics)"),
    ("Pediatrics", "MBBS, MD (Pediatrics)"),
    ("Gynecology", "MBBS, MS (Obstetrics & Gynecology)"),
    ("Dermatology", "MBBS, MD (Dermatology)"),
    ("Emergency Medicine", "MBBS, MD (Emergency Medicine)"),
    ("General Surgery", "MBBS, MS (General Surgery)"),
    ("Pulmonology", "MBBS, MD (Pulmonology)"),
    ("Nephrology", "MBBS, MD, DM (Nephrology)"),
    ("Oncology", "MBBS, MD, DM (Medical Oncology)"),
    ("ENT", "MBBS, MS (ENT)"),
    ("Ophthalmology", "MBBS, MS (Ophthalmology)"),
]

LANGUAGE_SETS = [
    "Odia, English",
    "Odia, Hindi, English",
    "English, Hindi",
    "Odia, Hindi",
]

RECORD_TEMPLATES = {
    "Prescription": (
        "Outpatient Medication Plan (Demo)",
        "Synthetic outpatient prescription for routine symptom management and follow-up.",
    ),
    "Laboratory Report": (
        "Complete Blood Count & Metabolic Panel (Demo)",
        "Synthetic laboratory panel generated for hackathon demonstration.",
    ),
    "Diagnostic Report": (
        "Diagnostic Imaging Summary (Demo)",
        "Synthetic radiology/diagnostic summary for demonstration workflow.",
    ),
    "Discharge Summary": (
        "Inpatient Discharge Summary (Demo)",
        "Synthetic inpatient stabilization and post-discharge care instructions.",
    ),
    "Consultation Note": (
        "Specialist Consultation Note (Demo)",
        "Synthetic specialist evaluation and recommended care pathway.",
    ),
    "Vaccination Record": (
        "Immunization Record (Demo)",
        "Synthetic immunization record entry for demonstration purposes.",
    ),
}

CONSENT_PURPOSES = [
    "Emergency triage review",
    "Specialist second opinion",
    "Outpatient follow-up consultation",
    "Diagnostic continuity of care",
]


def _demo_password_hash(user_id: int, seed: int) -> str:
    """Create a deterministic non-plaintext demo password hash."""
    salt = hashlib.sha256(f"vaidyax-demo-salt-{seed}-{user_id}".encode()).hexdigest()[:16]
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        f"demo-pass-{user_id}".encode(),
        salt.encode(),
        1000,
    ).hex()
    return f"pbkdf2_sha256$1000${salt}${digest}"


def _write_csv(path: Path, fieldnames: List[str], rows: List[Dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def generate_all(output_dir: Path, seed: int = 42) -> Dict[str, int]:
    """Generate all 9 interconnected synthetic CSV datasets."""
    rng = random.Random(seed)
    fake = Faker("en_IN")
    fake.seed_instance(seed)

    # 1. Users (500 patients + 500 doctors + 40 hospital_admin + 10 platform_admin = 1050)
    users: List[Dict[str, Any]] = []
    role_counts = (
        [("patient", 500), ("doctor", 500), ("hospital_admin", 40), ("platform_admin", 10)]
    )
    user_id = 1
    patient_user_ids: List[int] = []
    doctor_user_ids: List[int] = []
    clinician_or_admin_user_ids: List[int] = []

    for role, count in role_counts:
        for _ in range(count):
            full_name = fake.name()
            if role == "doctor" and not full_name.startswith("Dr."):
                full_name = f"Dr. {full_name}"
            created_at = ANCHOR_UTC - timedelta(days=rng.randint(10, 365))
            users.append(
                {
                    "id": user_id,
                    "full_name": full_name,
                    "email": f"{role.replace('_', '.')}.{user_id}@demo.vaidyax.in",
                    "phone": f"+91{rng.randint(7000000000, 9999999999)}",
                    "role": role,
                    "password_hash": _demo_password_hash(user_id, seed),
                    "is_active": "true" if rng.random() > 0.02 else "false",
                    "created_at": created_at.isoformat(),
                    "updated_at": (created_at + timedelta(days=rng.randint(0, 9))).isoformat(),
                }
            )
            if role == "patient":
                patient_user_ids.append(user_id)
            elif role == "doctor":
                doctor_user_ids.append(user_id)
                clinician_or_admin_user_ids.append(user_id)
            else:
                clinician_or_admin_user_ids.append(user_id)
            user_id += 1

    # 2. Patients (500)
    patients: List[Dict[str, Any]] = []
    blood_groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
    genders = ["Male", "Female", "Other"]
    for idx, p_user_id in enumerate(patient_user_ids, start=1):
        loc = rng.choice(ODISHA_LOCATIONS)
        dob = ANCHOR_DATE - timedelta(days=rng.randint(18 * 365, 78 * 365))
        patients.append(
            {
                "id": idx,
                "user_id": p_user_id,
                "date_of_birth": dob.isoformat(),
                "gender": rng.choices(genders, weights=[0.49, 0.49, 0.02], k=1)[0],
                "blood_group": rng.choice(blood_groups),
                "emergency_contact": f"+91{rng.randint(7000000000, 9999999999)}",
                "city": loc["city"],
                "state": "Odisha",
                "created_at": (ANCHOR_UTC - timedelta(days=rng.randint(5, 300))).isoformat(),
            }
        )

    # 3. Hospitals (200)
    hospitals: List[Dict[str, Any]] = []
    for h_id in range(1, 201):
        loc = ODISHA_LOCATIONS[(h_id - 1) % len(ODISHA_LOCATIONS)]
        locality = rng.choice(loc["localities"])
        prefix = rng.choice(HOSPITAL_PREFIXES)
        suffix = rng.choice(HOSPITAL_SUFFIXES)
        h_type = rng.choice(HOSPITAL_TYPES)
        op_status = rng.choice(OPERATING_STATUSES)
        emergency_avail = op_status == "Emergency Only" or rng.random() > 0.2
        lat = round(loc["lat"] + rng.uniform(-0.035, 0.035), 6)
        lon = round(loc["lon"] + rng.uniform(-0.035, 0.035), 6)
        created_at = ANCHOR_UTC - timedelta(days=rng.randint(30, 500))
        hospitals.append(
            {
                "id": h_id,
                "hospital_code": f"OD-HOSP-{h_id:04d}",
                "hospital_name": f"{prefix} {locality} {suffix} (Demo)",
                "hospital_type": h_type,
                "address": f"Plot {rng.randint(10, 499)}, {locality} Main Road",
                "locality": locality,
                "city": loc["city"],
                "district": loc["district"],
                "state": "Odisha",
                "postal_code": f"{loc['pin_prefix']}{rng.randint(101, 999)}",
                "latitude": lat,
                "longitude": lon,
                "phone": f"+91674{rng.randint(2300000, 2999999)}",
                "emergency_available": "true" if emergency_avail else "false",
                "operating_status": op_status,
                "created_at": created_at.isoformat(),
                "updated_at": (ANCHOR_UTC - timedelta(hours=rng.randint(1, 72))).isoformat(),
            }
        )

    # 4. Bed Inventory (800: 4 categories per hospital)
    bed_inventory: List[Dict[str, Any]] = []
    bed_id = 1
    for hosp in hospitals:
        # Always include General + Emergency/ICU mix, 4 distinct categories per hospital
        selected_cats = rng.sample(BED_CATEGORIES, 4)
        for cat in selected_cats:
            if cat == "General":
                total = rng.randint(40, 180)
            elif cat in ("ICU", "HDU"):
                total = rng.randint(8, 35)
            elif cat == "Emergency":
                total = rng.randint(10, 30)
            else:
                total = rng.randint(4, 16)
            occupied = rng.randint(0, total)
            available = total - occupied
            if available == 0:
                status = "Full"
            elif available <= max(2, int(total * 0.2)):
                status = "Limited"
            else:
                status = "Available"
            bed_inventory.append(
                {
                    "id": bed_id,
                    "hospital_id": hosp["id"],
                    "bed_category": cat,
                    "total_beds": total,
                    "occupied_beds": occupied,
                    "available_beds": available,
                    "availability_status": status,
                    "last_updated": (ANCHOR_UTC - timedelta(minutes=rng.randint(5, 360))).isoformat(),
                    "created_at": hosp["created_at"],
                }
            )
            bed_id += 1

    # 5. Doctors (500)
    doctors: List[Dict[str, Any]] = []
    doctors_by_hospital: Dict[int, List[int]] = {h["id"]: [] for h in hospitals}
    user_lookup = {u["id"]: u for u in users}
    for d_id, d_user_id in enumerate(doctor_user_ids, start=1):
        spec, qual = rng.choice(SPECIALTIES)
        hosp_id = ((d_id - 1) % len(hospitals)) + 1
        doctors.append(
            {
                "id": d_id,
                "user_id": d_user_id,
                "doctor_code": f"OD-DOC-{d_id:04d}",
                "full_name": user_lookup[d_user_id]["full_name"],
                "specialization": spec,
                "qualifications": qual,
                "experience_years": rng.randint(2, 32),
                "hospital_id": hosp_id,
                "consultation_type": rng.choice(["In-person", "Teleconsultation", "Both"]),
                "languages": rng.choice(LANGUAGE_SETS),
                "consultation_fee": rng.choice([200, 300, 400, 500, 600, 800, 1000]),
                "is_active": "true" if rng.random() > 0.03 else "false",
                "created_at": user_lookup[d_user_id]["created_at"],
            }
        )
        doctors_by_hospital[hosp_id].append(d_id)

    # 6. Doctor Availability (1000: 2 slots per doctor)
    doctor_availability: List[Dict[str, Any]] = []
    slot_windows = [
        (time(9, 0), time(13, 0)),
        (time(14, 0), time(18, 0)),
        (time(18, 30), time(21, 0)),
    ]
    avail_id = 1
    for doc in doctors:
        for day_offset in (0, rng.randint(1, 5)):
            start_t, end_t = rng.choice(slot_windows)
            mode = (
                "In-person"
                if doc["consultation_type"] == "In-person"
                else (
                    "Teleconsultation"
                    if doc["consultation_type"] == "Teleconsultation"
                    else rng.choice(["In-person", "Teleconsultation"])
                )
            )
            doctor_availability.append(
                {
                    "id": avail_id,
                    "doctor_id": doc["id"],
                    "hospital_id": doc["hospital_id"],
                    "availability_date": (ANCHOR_DATE + timedelta(days=day_offset)).isoformat(),
                    "start_time": start_t.isoformat(),
                    "end_time": end_t.isoformat(),
                    "availability_status": rng.choices(
                        ["Available", "Booked", "On Leave", "Unavailable"],
                        weights=[0.6, 0.25, 0.08, 0.07],
                        k=1,
                    )[0],
                    "consultation_mode": mode,
                    "last_updated": (ANCHOR_UTC - timedelta(minutes=rng.randint(10, 240))).isoformat(),
                }
            )
            avail_id += 1

    # 7. Medical Records (1000)
    medical_records: List[Dict[str, Any]] = []
    records_by_patient: Dict[int, List[int]] = {p["id"]: [] for p in patients}
    record_types = list(RECORD_TEMPLATES.keys())
    for r_id in range(1, 1001):
        patient = patients[(r_id - 1) % len(patients)]
        doc = rng.choice(doctors)
        r_type = rng.choice(record_types)
        title, desc = RECORD_TEMPLATES[r_type]
        rec_date = ANCHOR_DATE - timedelta(days=rng.randint(1, 730))
        medical_records.append(
            {
                "id": r_id,
                "patient_id": patient["id"],
                "record_type": r_type,
                "title": f"{title} #{r_id}",
                "description": desc,
                "document_reference": f"synthetic://records/patient-{patient['id']}/rec-{r_id}.pdf",
                "hospital_id": doc["hospital_id"],
                "doctor_id": doc["id"],
                "record_date": rec_date.isoformat(),
                "created_at": datetime.combine(rec_date, time(10, 30), tzinfo=timezone.utc).isoformat(),
            }
        )
        records_by_patient[patient["id"]].append(r_id)

    record_owner = {r["id"]: r["patient_id"] for r in medical_records}

    # 8. Consent Grants (300)
    consent_grants: List[Dict[str, Any]] = []
    for c_id in range(1, 301):
        rec = medical_records[(c_id * 3 - 1) % len(medical_records)]
        granted_at = ANCHOR_UTC - timedelta(days=rng.randint(1, 90))
        status = rng.choices(["Active", "Expired", "Revoked"], weights=[0.55, 0.25, 0.20], k=1)[0]
        if status == "Expired":
            granted_at = ANCHOR_UTC - timedelta(days=rng.randint(45, 180))
            expires_at = granted_at + timedelta(days=rng.randint(7, 30))
            revoked_at = ""
        elif status == "Revoked":
            expires_at = granted_at + timedelta(days=30)
            revoked_at = (granted_at + timedelta(days=rng.randint(1, 10))).isoformat()
        else:
            expires_at = ANCHOR_UTC + timedelta(days=rng.randint(7, 60))
            revoked_at = ""

        consent_grants.append(
            {
                "id": c_id,
                "patient_id": rec["patient_id"],
                "granted_to_user_id": rng.choice(clinician_or_admin_user_ids),
                "record_id": rec["id"],
                "purpose": rng.choice(CONSENT_PURPOSES),
                "granted_at": granted_at.isoformat(),
                "expires_at": expires_at.isoformat(),
                "revoked_at": revoked_at,
                "consent_status": status,
            }
        )

    # 9. Access Logs (500)
    access_logs: List[Dict[str, Any]] = []
    for a_id in range(1, 501):
        rec = medical_records[(a_id * 2 - 1) % len(medical_records)]
        access_logs.append(
            {
                "id": a_id,
                "patient_id": record_owner[rec["id"]],
                "accessed_by_user_id": rng.choice(clinician_or_admin_user_ids),
                "record_id": rec["id"],
                "action": rng.choices(
                    ["VIEW", "DOWNLOAD", "SHARE", "REVOKE_CHECK", "DENIED"],
                    weights=[0.55, 0.15, 0.10, 0.10, 0.10],
                    k=1,
                )[0],
                "access_timestamp": (ANCHOR_UTC - timedelta(hours=rng.randint(1, 720))).isoformat(),
                "purpose": rng.choice(CONSENT_PURPOSES),
            }
        )

    datasets = [
        (
            output_dir / "patients" / "users.csv",
            ["id", "full_name", "email", "phone", "role", "password_hash", "is_active", "created_at", "updated_at"],
            users,
        ),
        (
            output_dir / "patients" / "patients.csv",
            ["id", "user_id", "date_of_birth", "gender", "blood_group", "emergency_contact", "city", "state", "created_at"],
            patients,
        ),
        (
            output_dir / "hospitals" / "hospitals.csv",
            [
                "id",
                "hospital_code",
                "hospital_name",
                "hospital_type",
                "address",
                "locality",
                "city",
                "district",
                "state",
                "postal_code",
                "latitude",
                "longitude",
                "phone",
                "emergency_available",
                "operating_status",
                "created_at",
                "updated_at",
            ],
            hospitals,
        ),
        (
            output_dir / "beds" / "bed_inventory.csv",
            [
                "id",
                "hospital_id",
                "bed_category",
                "total_beds",
                "occupied_beds",
                "available_beds",
                "availability_status",
                "last_updated",
                "created_at",
            ],
            bed_inventory,
        ),
        (
            output_dir / "doctors" / "doctors.csv",
            [
                "id",
                "user_id",
                "doctor_code",
                "full_name",
                "specialization",
                "qualifications",
                "experience_years",
                "hospital_id",
                "consultation_type",
                "languages",
                "consultation_fee",
                "is_active",
                "created_at",
            ],
            doctors,
        ),
        (
            output_dir / "doctors" / "doctor_availability.csv",
            [
                "id",
                "doctor_id",
                "hospital_id",
                "availability_date",
                "start_time",
                "end_time",
                "availability_status",
                "consultation_mode",
                "last_updated",
            ],
            doctor_availability,
        ),
        (
            output_dir / "medical_records" / "medical_records.csv",
            [
                "id",
                "patient_id",
                "record_type",
                "title",
                "description",
                "document_reference",
                "hospital_id",
                "doctor_id",
                "record_date",
                "created_at",
            ],
            medical_records,
        ),
        (
            output_dir / "medical_records" / "consent_grants.csv",
            [
                "id",
                "patient_id",
                "granted_to_user_id",
                "record_id",
                "purpose",
                "granted_at",
                "expires_at",
                "revoked_at",
                "consent_status",
            ],
            consent_grants,
        ),
        (
            output_dir / "medical_records" / "access_logs.csv",
            [
                "id",
                "patient_id",
                "accessed_by_user_id",
                "record_id",
                "action",
                "access_timestamp",
                "purpose",
            ],
            access_logs,
        ),
    ]

    counts: Dict[str, int] = {}
    for file_path, columns, rows in datasets:
        _write_csv(file_path, columns, rows)
        counts[file_path.name] = len(rows)

    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate deterministic VaidyaX synthetic CSV datasets.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed (default: 42).")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Output directory for generated CSVs.",
    )
    args = parser.parse_args()

    counts = generate_all(output_dir=args.output_dir, seed=args.seed)
    total = sum(counts.values())
    print(f"Generated VaidyaX synthetic datasets (seed={args.seed}) in {args.output_dir}:")
    for filename, count in counts.items():
        print(f"  - {filename:<26} {count:>5} rows")
    print(f"Total rows generated: {total}")


if __name__ == "__main__":
    main()
