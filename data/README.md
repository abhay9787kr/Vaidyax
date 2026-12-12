# VaidyaX Synthetic Datasets

All hospital, bed inventory, doctor, patient, and medical record datasets in VaidyaX are **synthetic** and generated strictly for the Innovate Odisha hackathon demonstration.

> **Important:** Never represent synthetic data as verified real-world hospital availability.

## Generated Files & Row Counts (Default Seed `42`)

| Entity | File Path | Rows | Description |
|---|---|---:|---|
| Users | `data/generated/patients/users.csv` | 1,050 | Platform accounts (`patient`, `doctor`, `hospital_admin`, `platform_admin`) |
| Patients | `data/generated/patients/patients.csv` | 500 | Patient demographics and emergency contacts linked to `users` |
| Hospitals | `data/generated/hospitals/hospitals.csv` | 200 | Synthetic Odisha healthcare facilities with coordinates |
| Bed Inventory | `data/generated/beds/bed_inventory.csv` | 800 | Bed capacity & availability across 5 categories (`General`, `ICU`, `Emergency`, `HDU`, `Pediatric ICU`) |
| Doctors | `data/generated/doctors/doctors.csv` | 500 | Doctor profiles across 14 specialties linked to `users` and `hospitals` |
| Doctor Availability | `data/generated/doctors/doctor_availability.csv` | 1,000 | Scheduled availability slots linked to `doctors` and `hospitals` |
| Medical Records | `data/generated/medical_records/medical_records.csv` | 1,000 | Synthetic patient medical record metadata & document references |
| Consent Grants | `data/generated/medical_records/consent_grants.csv` | 300 | Explicit `Active`, `Expired`, and `Revoked` consent grants |
| Access Logs | `data/generated/medical_records/access_logs.csv` | 500 | Audit trail of medical record access events |

**Total:** 5,850 interconnected rows.

## Commands (Run from Repository Root)

```bash
# 1. Generate deterministic CSVs (default seed=42)
backend/.venv/bin/python scripts/data_generation/generate_synthetic_data.py

# 2. Validate schemas, constraints, and foreign-key integrity
backend/.venv/bin/python scripts/validation/validate_csv.py

# 3. Apply database migrations
backend/.venv/bin/python -m alembic -c backend/alembic.ini upgrade head

# 4. Import CSVs into configured database (resets & reseeds cleanly by default)
backend/.venv/bin/python scripts/database/import_csv_to_postgres.py
```

See [data/schemas/README.md](schemas/README.md) for column-level contracts.
