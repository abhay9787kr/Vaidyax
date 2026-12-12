# VaidyaX — Database Integrity & Migration Report

**Audit Date:** 2026-12-12

## 1. Alembic Migration Chain
1. `643862a02bc7` — `initial_schema` (Users, Patients, Hospitals, BedInventory, Doctors, DoctorAvailability, MedicalRecord, ConsentGrant, AccessLog)
2. `40e9a1fa99a3` — `add_user_hospital_id`
3. `afe537517b53` — `add_bed_reservations_and_reserved_beds` (Phase 8 Smart Bed Booking + `reserved_beds` check constraints)
4. `dd9009462096` — `add healthvault documents prescriptions appointments and audit logs` (Phase 10 HealthVault)

## 2. Verification Results
- **Fresh SQLite Initialization**: Tested `DATABASE_URL=sqlite:////tmp/vaidyax_fresh_mig_test.db alembic -c backend/alembic.ini upgrade head`. All 4 migrations applied cleanly from scratch with exit code `0`.
- **Existing Development Database**: `backend/runtime/vaidyax.db` migrated in-place preserving all 5,850 seeded synthetic records.
- **Invariants Verified** (`test_database_and_dataset.py`, `test_bookings.py`, `test_healthvault.py`):
  - `available_beds = total_beds - occupied_beds - reserved_beds`
  - `occupied_beds + reserved_beds <= total_beds`
  - Concurrent last-bed reservation race (`[201, 409]`)
  - Foreign-key enforcement (`PRAGMA foreign_keys=ON`, `PRAGMA busy_timeout=5000`)

## 3. PostgreSQL Compatibility Limitation
- PostgreSQL and Docker daemon were unavailable in the local test environment. All models and Alembic migrations use standard SQLAlchemy 2.x types and `psycopg` driver support, **but live PostgreSQL migration and row-locking concurrency remain unverified locally**.
