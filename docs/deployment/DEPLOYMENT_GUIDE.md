# VaidyaX — Deployment Guide (`vaidyax.in`)

## 1. Prerequisites
- Docker & Docker Compose v2 (for containerized PostgreSQL deployment), or Python 3.11+ & Node.js 20+ for local development.
- A strong `JWT_SECRET_KEY` (>= 32 random characters).
- Optional `GEMINI_API_KEY` (system falls back deterministically if omitted).

## 2. Containerized Deployment (Recommended for Staging/Production)
```bash
# 1. Export required production secrets (do not commit .env)
export POSTGRES_PASSWORD="<strong-db-password>"
export JWT_SECRET_KEY="$(openssl rand -hex 32)"
export GEMINI_API_KEY="<optional-gemini-key>"
export ALLOWED_ORIGINS="https://vaidyax.in,https://www.vaidyax.in"

# 2. Build and start PostgreSQL, Backend (auto-runs alembic upgrade head), and Frontend
docker compose up -d --build

# 3. Seed synthetic demonstration dataset (first-time setup only, if desired)
docker compose exec backend python scripts/database/import_csv_to_postgres.py
```

## 3. Verification
```bash
curl -f http://localhost:8000/health
curl -f http://localhost:8000/ready
```

## 4. Production Checklist
- Configure HTTPS termination (`https://vaidyax.in`) so browser `geolocation` and `SpeechRecognition` APIs work on mobile/desktop.
- Set `APP_ENV=production` and `DEBUG=false`.
- Ensure `vaidyax_pgdata` and `vaidyax_healthvault` volumes are backed up regularly.
- Never expose demo-account shortcuts or synthetic data as real-world hospital availability.
