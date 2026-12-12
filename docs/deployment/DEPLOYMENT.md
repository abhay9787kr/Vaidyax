# VaidyaX Deployment Guide (`vaidyax.in`)

## 1. Frontend Build Environment

Set these build-time environment variables (no secrets):

```env
VITE_API_BASE_URL=https://vaidyax.in/api/v1
VITE_APP_NAME=VaidyaX
VITE_OSM_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_OSRM_BASE_URL=https://router.project-osrm.org
```

Build static assets:
```bash
cd frontend
npm ci
npm run build
```

Serve `frontend/dist/` behind Nginx with `try_files $uri $uri/ /index.html;` (see `nginx.vaidyax.in.conf`).

## 2. Backend Production Environment

Set in `backend/.env` (never commit):

```env
APP_NAME=VaidyaX
APP_ENV=production
DEBUG=false
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>:5432/vaidyax
JWT_SECRET_KEY=<strong-64-char-random-secret>
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=120
GEMINI_API_KEY=<backend-only-gemini-key>
GEMINI_MODEL=gemini-3.5-flash-lite
ASSISTANT_RATE_LIMIT_PER_MINUTE=20
ALLOWED_ORIGINS=https://vaidyax.in,https://www.vaidyax.in
```

Initialize database & seed synthetic demo data:
```bash
backend/.venv/bin/python -m alembic -c backend/alembic.ini upgrade head
backend/.venv/bin/python scripts/database/import_csv_to_postgres.py
```

Start FastAPI (single worker while using in-memory `InventoryConnectionManager` and `ws_ticket_store`):
```bash
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

## 3. Manual Steps Required Before Live Go-Live

1. Provision PostgreSQL 16+ database and set `DATABASE_URL` + strong `JWT_SECRET_KEY`.
2. Point DNS `A`/`AAAA` records for `vaidyax.in` and `www.vaidyax.in` to your server.
3. Issue TLS certificates (`certbot --nginx -d vaidyax.in -d www.vaidyax.in`) for HTTPS/WSS.
4. For multi-worker scaling (`--workers > 1`), replace in-memory `ws_ticket_store` and `inventory_manager` with Redis.
