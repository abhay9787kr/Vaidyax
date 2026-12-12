# VaidyaX — Performance Measurement Report

**Environment:** macOS (local development, Python 3.15.2, SQLite `vaidyax.db` with 5,850 seeded records, Vite 6.4.6 production build).  
**Date:** 2026-12-12

## 1. Backend Measurements (Observed)
- **FastAPI `app.main` import**: `907.28 ms`
- **Intelligent Care ML artifact (`joblib.load`)**: `0.65 ms` (loaded once during `lifespan` startup)
- **`GET /health`**: `2.16 ms` (`200 OK`)
- **`GET /ready`**: `1.29 ms` (`200 OK`)
- **`GET /api/v1/hospitals/nearby?latitude=20.2961&longitude=85.8245&radius_km=25`**: `60.95 ms` (`200 OK`)

## 2. Backend Optimizations Applied
- **Startup ML Warmup**: `model_registry.load()` runs in `lifespan` so the first Care Finder request incurs zero disk-load latency.
- **Pagination**: List endpoints (`/hospitals`, `/doctors`, `/records`, `/bookings/me`, `/hospital/bookings`, `/healthvault/documents`, `/healthvault/timeline`, `/prescriptions/me`, `/appointments/me`) enforce `page` and `page_size` (`le=100`).
- **Eager Loading**: `selectinload` is used on HealthVault documents, prescriptions, appointments, and hospitals to avoid N+1 query cascades.

## 3. Frontend Measurements (Observed)
- **Route-level Code Splitting**: All portals (`HealthVaultPage`, `NavigationPage`, `EmergencyDiscoveryPage`, `CareFinderPage`, `HospitalBookingsPage`, etc.) are lazy-loaded via `React.lazy`.
- **Production Bundle (`npm run build`)**:
  - `dist/assets/index-*.js`: `451.46 kB` (`138.50 kB` gzip)
  - `dist/assets/routing.service-*.js` (Leaflet chunk): `176.13 kB` (`55.93 kB` gzip)
  - `dist/assets/EmergencyDiscoveryPage-*.js`: `38.63 kB` (`11.47 kB` gzip)
  - `dist/assets/HealthVaultPage-*.js`: `25.16 kB` (`6.82 kB` gzip)
  - `dist/assets/NavigationPage-*.js`: `21.01 kB` (`6.71 kB` gzip)
  - Build time: `940 ms`

> **Note**: These are local single-user measurements, not production load-test benchmarks.
