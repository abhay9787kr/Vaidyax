# VaidyaX Database Schema & Migrations

## Entity Relationship Overview

```text
users (1) ──── (0..1) patients (1) ──── (*) medical_records (*) ──── (0..1) hospitals
  │                                            │    ▲                    │
  │ (1)                                        │    │                    ├── (*) bed_inventory
  ├──── (0..1) doctors (*) ────────────────────┼────┘                    │
  │               │                            │                         │
  │               └──── (*) doctor_availability (*) ─────────────────────┘
  │
  ├──── (*) consent_grants (granted_to_user_id) ──> medical_records & patients
  └──── (*) access_logs (accessed_by_user_id)   ──> medical_records & patients
```

## Database Configuration

- **Primary target**: PostgreSQL (`postgresql+psycopg://postgres:password@localhost:5432/vaidyax`)
- **Local fallback**: SQLite (`sqlite:///./runtime/vaidyax.db`, default when `DATABASE_URL` is unset)
- SQLite enforces `PRAGMA foreign_keys=ON` on every connection so referential integrity matches PostgreSQL.

## Alembic Migrations

Run from the repository root:

```bash
backend/.venv/bin/python -m alembic -c backend/alembic.ini upgrade head
```

To create a new migration after model changes:

```bash
backend/.venv/bin/python -m alembic -c backend/alembic.ini revision --autogenerate -m "describe_change"
```
