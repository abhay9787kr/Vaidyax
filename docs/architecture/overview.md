# VaidyaX Architecture Overview

VaidyaX follows a clean, decoupled client-server architecture with a clear boundary between public UI configuration, backend business logic, PostgreSQL persistence, and external services.

## High-Level Component Communication

```text
+-----------------------+        HTTP/JSON + WS        +-------------------------+
|   React + Vite SPA    | <--------------------------> |   FastAPI Backend       |
|  (TypeScript, TW CSS) |   VITE_API_BASE_URL          |  (REST + WebSockets)    |
+-----------------------+                              +------------+------------+
            |                                                       |
            | Tiles & Routing (Phase 2+)                            | SQLAlchemy / Alembic
            v                                                       v
+-----------------------+                              +-------------------------+
| OpenStreetMap / OSRM  |                              |      PostgreSQL         |
|  (Leaflet Client)     |                              |  (Primary Data Store)   |
+-----------------------+                              +------------+------------+
                                                                    ^
                                                                    | Phase 1 Import
                                                       +------------+------------+
                                                       |  Synthetic CSV Pipeline |
                                                       |  (data/generated/*.csv) |
                                                       +-------------------------+

Backend-Only AI Integration (Phase 3+):
FastAPI Backend  --->  Gemini API (using backend GEMINI_API_KEY, never exposed to frontend)
```

## Key Architectural Rules

1. **No Direct CSV Access from Frontend**: Synthetic CSVs under `data/generated/` are validated and imported into PostgreSQL via `scripts/database/import_csv_to_postgres.py`.
2. **Backend-Only Secrets**: `DATABASE_URL`, `JWT_SECRET_KEY`, and `GEMINI_API_KEY` live exclusively in `backend/.env`.
3. **Open-Source Mapping & Routing (Phase 4)**:
   - Map rendering uses **Leaflet** + **React Leaflet** with **OpenStreetMap** standard tiles (`VITE_OSM_TILE_URL`, default `https://tile.openstreetmap.org/{z}/{x}/{y}.png`). Standard OSM attribution is preserved and tile caching/bulk-downloading is avoided.
   - Road routing uses the public **OSRM** demo server (`VITE_OSRM_BASE_URL`, default `https://router.project-osrm.org`) with `[longitude,latitude]` ordering. Requests are only sent when the user explicitly requests a route, never on pan/zoom, and failures degrade gracefully to straight-line Haversine distances.
   - Browser Geolocation is requested only on explicit user click ("Use My Location"), with Odisha city center fallbacks when denied or unavailable.
4. **Multilingual AI Navigation Assistant (Phase 5)**:
   - Uses `google-genai` strictly on the backend (`GEMINI_API_KEY`, `GEMINI_MODEL`, `ASSISTANT_RATE_LIMIT_PER_MINUTE` in `backend/.env`; never `VITE_GEMINI_API_KEY`).
   - Supports English (`en`), Hindi (`hi`), and Odia (`or`) via structured Pydantic intent extraction (`ExtractedIntent`) and controlled tool execution against `HospitalService` and `DoctorService`.
   - Enforces medical safety boundaries (immediate `112` emergency guidance; refuses diagnosis/prescriptions), bounded in-memory conversation context (resets on backend restart), and graceful `503`/`429` degradation if Gemini is unconfigured or rate-limited.
5. **Real-Time Inventory Synchronization (Phase 6–7)**:
   - Clients obtain a 45-second, single-use ticket via `POST /api/v1/realtime/ticket` and connect to `WS /ws/v1/inventory?ticket=<single-use-ticket>` (long-lived JWTs never appear in WebSocket URLs).
   - Events (`inventory.updated`) are published via `BackgroundTasks` **only after** `PATCH /api/v1/hospitals/{hospital_id}/beds/{bed_id}` commits to the database.
   - Frontend uses a single shared `RealtimeInventoryClient` per authenticated session (`RealtimeProvider`) with exponential backoff (`1s` to `30s`), `1008` auth-failure stop, fresh ticket fetch on reconnect, `event_id` deduplication, Zod validation, and targeted TanStack Query invalidation.
   - **Single-process limitation**: `InventoryConnectionManager` and `WebSocketTicketStore` are in-memory per-process stores suitable for a single Uvicorn worker; multi-worker deployments require Redis pub/sub and shared ticket storage.
6. **Synthetic Data Transparency**: All demo hospital, bed, doctor, and patient records are synthetic and clearly labeled (`"Hospital inventory shown in this demonstration uses simulated data and is not verified in real time with hospitals."`). Road ETAs are non-traffic routing estimates, not ambulance dispatch guarantees.
