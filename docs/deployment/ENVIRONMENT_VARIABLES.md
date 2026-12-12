# VaidyaX — Environment Variables Reference

## Backend (`backend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `APP_NAME` | No | `VaidyaX` | Service display name |
| `APP_ENV` | Yes (prod) | `development` | `development` or `production` (enforces Postgres + strong JWT secret) |
| `DEBUG` | No | `true` | Enables verbose logging (`false` in production) |
| `API_V1_PREFIX` | No | `/api/v1` | REST API version prefix |
| `DATABASE_URL` | Yes (prod) | `sqlite:///./runtime/vaidyax.db` | PostgreSQL URL in production (`postgresql+psycopg://...`) |
| `JWT_SECRET_KEY` | Yes (prod) | dev default | >= 32-char random secret; rejected in prod if default |
| `JWT_ALGORITHM` | No | `HS256` | JWT signing algorithm |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | No | `120` | Token TTL in minutes |
| `GEMINI_API_KEY` | No | `""` | Google Gemini API key (backend-only; deterministic fallback if empty) |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model ID |
| `ASSISTANT_RATE_LIMIT_PER_MINUTE` | No | `20` | Per-user/IP rate limit for AI assistant & SOS summary |
| `BOOKING_HOLD_MINUTES` | No | `10` | Pending bed reservation hold duration |
| `HEALTHVAULT_STORAGE_DIR` | Yes (prod) | `./runtime/healthvault_storage` | Persistent private directory outside web root |
| `HEALTHVAULT_MAX_UPLOAD_BYTES` | No | `10485760` | Max upload size (10 MB default) |
| `ALLOWED_ORIGINS` | Yes (prod) | `http://localhost:5173` | Comma-separated CORS allowlist |

## Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes | `http://localhost:8000/api/v1` | Backend REST API base URL (`/api/v1` behind Nginx proxy) |
| `VITE_APP_NAME` | No | `VaidyaX` | Application title |
| `VITE_OSM_TILE_URL` | No | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | OpenStreetMap tile template |
| `VITE_OSRM_BASE_URL` | No | `https://router.project-osrm.org` | OSRM routing endpoint |
