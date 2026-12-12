# VaidyaX Intelligent Navigation — API & External Service Reference

## 1. Backend Endpoints Used

Phase 9 reuses existing authenticated VaidyaX REST endpoints and introduces **no** new backend GPS-tracking endpoints (protecting patient location privacy and avoiding unnecessary backend load):

- `GET /api/v1/hospitals/{hospital_id}` — Retrieves verified hospital metadata and database coordinates (`latitude`, `longitude`).
- `GET /api/v1/bookings/{booking_reference}` — Retrieves optional linked reservation status (`PENDING`, `CONFIRMED`, `CHECKED_IN`, `CANCELLED`, `REJECTED`, `EXPIRED`, `COMPLETED`).
- `POST /api/v1/realtime/ticket` + `WS /ws/v1/inventory?ticket=...` — Existing single-use WebSocket ticket authentication for hospital bed inventory updates (no patient GPS data).

## 2. External Routing Provider (OSRM)

- **Endpoint**: `GET {VITE_OSRM_BASE_URL}/route/v1/driving/{originLon},{originLat};{destLon},{destLat}`
- **Query Params**: `overview=full&geometries=geojson&alternatives=true&steps=true`
- **Notes**:
  - Public OSRM demo server (`https://router.project-osrm.org`) does not provide live traffic, road closures, or production SLA.
  - If OSRM returns only one route, no synthetic alternatives are fabricated.
