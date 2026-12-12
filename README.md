# VaidyaX — The Health Bridge

**VaidyaX** is a healthcare coordination platform developed for the **Innovate Odisha 24-hour Hackathon** (Swasthya Setu category). It connects patients, hospitals, doctors, and consent-based medical records through a unified, responsive web platform.

> **Synthetic Data Notice:** All hospital, bed inventory, doctor, patient, and medical record datasets used in VaidyaX are synthetic and generated solely for hackathon demonstration. Never represent synthetic data as verified real-world hospital availability.

## Product Objectives

- Emergency hospital and bed discovery.
- Hospital availability and bed inventory management.
- Interactive hospital maps and open-source route visualization (Leaflet + OpenStreetMap + OSRM).
- Doctor discovery and specialty navigation.
- Consent-based patient medical records management and sharing.
- Multilingual AI conversational and voice assistance (English, Hindi, Odia) via backend Gemini integration.
- Role-specific portals for patients, doctors, hospital admins, and platform admins.

## Technology Stack

- **Frontend**: React 19, Vite 6, TypeScript (strict), Tailwind CSS v4, React Router, TanStack Query, Axios, Zod, Lucide React.
- **Backend**: Python, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, Alembic, Psycopg 3, WebSockets, Pytest.
- **Database**: PostgreSQL 16.
- **Mapping (Phase 2+)**: Leaflet, React Leaflet, OpenStreetMap, OSRM.
- **AI (Phase 3+)**: Google Gemini API (backend-only).

## Directory Structure

```text
vaidyax/
├── frontend/          # React + Vite + TypeScript SPA
├── backend/           # FastAPI + SQLAlchemy + Alembic API
├── data/              # Synthetic CSV datasets & schema contracts
├── scripts/           # Data generation, validation, DB import & dev scripts
├── docs/              # Architecture, API, database, setup & design docs
├── docker-compose.yml # Local PostgreSQL service
├── .editorconfig
└── .gitignore
```

## Prerequisites

- Node.js 20+ and npm
- Python 3.11+
- PostgreSQL 16+ (or Docker Desktop to run `docker-compose.yml`)

## Environment Setup

1. Copy environment templates:
   ```bash
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```
2. Update `backend/.env` with your local PostgreSQL `DATABASE_URL` and `GEMINI_API_KEY` (when needed in later phases). Never commit `.env` files.

## Installation & Running Locally

### 1. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend runs at `http://localhost:8000` (API docs at `/docs`, health check at `/health` and `/api/v1/health`).

### 3. Database (Optional in Phase 0, Required in Phase 1+)

```bash
docker compose up -d postgres
```

## Synthetic CSV Data Workflow

Run from the repository root:

```bash
# 1. Generate deterministic synthetic CSVs (5,850 rows across 9 files)
backend/.venv/bin/python scripts/data_generation/generate_synthetic_data.py

# 2. Validate schemas and foreign-key integrity
backend/.venv/bin/python scripts/validation/validate_csv.py

# 3. Apply database migrations (SQLite fallback or configured PostgreSQL)
backend/.venv/bin/python -m alembic -c backend/alembic.ini upgrade head

# 4. Import validated CSVs into the configured database (resets & reseeds cleanly)
backend/.venv/bin/python scripts/database/import_csv_to_postgres.py

# 5. Run backend test suite
cd backend && .venv/bin/pytest -v
```

## Documentation

- [Demo Runbook (5–7 min)](docs/demo/DEMO_RUNBOOK.md)
- [Architecture Overview](docs/architecture/overview.md)
- [API & WebSocket Reference](docs/api/reference.md)
- [Database Schema & Migrations](docs/database/schema.md)
- [Smart Bed Booking Architecture](docs/bookings/ARCHITECTURE.md)
- [Smart Bed Booking API Reference](docs/bookings/API_REFERENCE.md)
- [Reservation Lifecycle State Machine](docs/bookings/RESERVATION_LIFECYCLE.md)
- [Intelligent Navigation Architecture](docs/navigation/ARCHITECTURE.md)
- [Navigation API Reference](docs/navigation/API_REFERENCE.md)
- [Patient Navigation User Guide](docs/navigation/USER_GUIDE.md)
- [HealthVault Architecture](docs/healthvault/ARCHITECTURE.md)
- [HealthVault API Reference](docs/healthvault/API_REFERENCE.md)
- [HealthVault Security & Privacy](docs/healthvault/SECURITY_AND_PRIVACY.md)
- [Emergency SOS Architecture](docs/emergency/ARCHITECTURE.md)
- [Emergency SOS API Reference](docs/emergency/API_REFERENCE.md)
- [Emergency SOS Safety & Limitations](docs/emergency/SAFETY_AND_LIMITATIONS.md)
- [Intelligent SOS 2.0 Architecture](docs/sos_v2/ARCHITECTURE.md)
- [Intelligent SOS 2.0 API Reference](docs/sos_v2/API_REFERENCE.md)
- [SOS 2.0 Gemini Live Integration](docs/sos_v2/GEMINI_LIVE_INTEGRATION.md)
- [Platform Audit Report](docs/quality/PLATFORM_AUDIT.md)
- [Security Audit Report](docs/quality/SECURITY_AUDIT.md)
- [Database Integrity Report](docs/quality/DATABASE_INTEGRITY.md)
- [Performance Report](docs/quality/PERFORMANCE_REPORT.md)
- [Final QA Report](docs/quality/FINAL_QA_REPORT.md)
- [Environment Variables Reference](docs/deployment/ENVIRONMENT_VARIABLES.md)
- [Deployment Architecture](docs/deployment/ARCHITECTURE.md)
- [Deployment Guide (vaidyax.in)](docs/deployment/DEPLOYMENT_GUIDE.md)
- [Operations Runbook](docs/deployment/OPERATIONS.md)
- [Legacy Deployment Notes](docs/deployment/DEPLOYMENT.md)
- [Design & Frontend Conventions](docs/setup/design-conventions.md)
- [Synthetic Data README](data/README.md)
