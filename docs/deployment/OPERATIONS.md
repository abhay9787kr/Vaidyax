# VaidyaX — Operations Runbook

## 1. Startup & Shutdown
- **Docker**: `docker compose up -d` / `docker compose down` (preserves `vaidyax_pgdata` and `vaidyax_healthvault` volumes).
- **Local Dev**:
  - Backend: `cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000`
  - Frontend: `cd frontend && npm run dev -- --port 5173`

## 2. Health & Readiness Checks
- **Liveness**: `GET /health` or `GET /api/v1/health`
- **Readiness**: `GET /ready` or `GET /api/v1/ready` (returns `200` when DB and `HEALTHVAULT_STORAGE_DIR` are reachable; `503` otherwise)

## 3. Database Migrations & Backups
- Apply migrations: `backend/.venv/bin/python -m alembic -c backend/alembic.ini upgrade head`
- PostgreSQL backup: `docker compose exec postgres pg_dump -U postgres vaidyax > backup_$(date +%F).sql`
- HealthVault storage backup: archive `/var/lib/vaidyax/healthvault_storage` (`vaidyax_healthvault` volume).

## 4. Log Inspection & Failure Recovery
- `docker compose logs -f backend` (HTTP method, path, status, latency; never logs passwords, JWTs, tickets, coordinates, or document contents).
- If Gemini fails or hits quota: AI Assistant and SOS automatically switch to deterministic fallback.
- If OSRM fails: Navigation and Emergency pages display Haversine straight-line distance.
