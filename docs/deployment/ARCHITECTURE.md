# VaidyaX — Deployment Architecture

## 1. Containerized Topology (`docker-compose.yml`)
- **Frontend (`nginx:1.27-alpine`)**: Serves the production Vite SPA bundle with `try_files $uri $uri/ /index.html` fallback, proxies `/api/` to `backend:8000`, and proxies `/ws/` with HTTP/1.1 `Upgrade` headers.
- **Backend (`python:3.12-slim` + Uvicorn)**: Runs `alembic upgrade head` on startup, serves FastAPI REST + WebSockets (`--workers 1 --proxy-headers`), and warms up the Intelligent Care ML model in `lifespan`.
- **Database (`postgres:16-alpine`)**: Persistent volume `vaidyax_pgdata`, internal Docker network only (port not exposed publicly by default).
- **Private File Storage**: Persistent Docker volume `vaidyax_healthvault` mounted at `/var/lib/vaidyax/healthvault_storage`.

## 2. Scaling & HTTPS Notes
- Terminate TLS (HTTPS/WSS) at a reverse proxy (Caddy/Nginx/Cloudflare) in front of the `frontend` container for `vaidyax.in`.
- The WebSocket `inventory_manager` and `ws_ticket_store` are **in-memory** (`--workers 1`). Horizontal multi-worker scaling requires adding Redis pub/sub and a shared ticket store.
