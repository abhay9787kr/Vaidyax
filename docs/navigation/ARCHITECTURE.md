# VaidyaX Intelligent Navigation & Live Patient Tracking — Architecture

> **Synthetic Demonstration Notice**: Hospital coordinates and capacities are synthetic demonstration records. Road routing uses the public OSRM demo service without live traffic feeds. VaidyaX does not dispatch ambulances, contact hospitals automatically, or guarantee timely medical arrival.

## 1. Overview

Phase 9 connects Care Finder (`/patient/care-finder`), Hospital Details, Availability Portals, and Patient Bookings (`/patient/bookings`) to an interactive patient navigation experience at `/patient/navigation`.

## 2. Reused & Extended Components

- **Map & Layers** (`frontend/src/features/map/`):
  - `HospitalMap.tsx` & `RouteLayer.tsx`: Extended with optional `alternativeRoutes` prop so unselected OSRM alternatives render as dashed slate polylines while the selected route renders in solid teal.
  - `HospitalMarker.tsx`, `UserLocationMarker.tsx`, `MapControls.tsx`, `MapLegend.tsx`: Reused directly without duplicating map instances.
- **Routing Service** (`frontend/src/features/map/services/routing.service.ts`):
  - `fetchOsrmRouteAlternatives(...)` queries `${VITE_OSRM_BASE_URL}/route/v1/driving/{lon},{lat};{lon},{lat}?overview=full&geometries=geojson&alternatives=true&steps=true`.
  - Preserves `fetchOsrmDrivingRoute(...)` for existing callers (`EmergencyDiscoveryPage`, `CareFinderPage`).
- **Scoring & ETA Utilities** (`frontend/src/features/map/utils/navigation.utils.ts`):
  - `scoreRouteAlternatives(...)`: Transparent deterministic weighted heuristic (65% estimated duration, 25% road distance, 10% route step simplicity). Not an ML model and does not use live traffic.
  - `computeEtaRange(...)`: Applies a documented uncertainty margin (`0.90x` to `1.25x` of OSRM duration) to present an ETA range instead of a false exact guarantee.
  - `computeRemainingRouteMetrics(...)`: Computes remaining straight-line distance via Haversine, proportional road distance/ETA range, and arrival threshold detection (`ARRIVAL_THRESHOLD_KM = 0.15` km / 150 m).
- **Live GPS Hook** (`frontend/src/features/navigation/hooks/useLiveNavigation.ts`):
  - Patient-initiated only; never requests permission on page load.
  - Uses a single `navigator.geolocation.watchPosition` watcher during active navigation (`navStatus === 'active'`), cleaned up on arrival confirmation, manual end, or unmount.
  - Throttles OSRM recalculations (`>= 150 m` movement and `>= 15 s` elapsed) to respect public OSRM fair-use limits.
  - Tracks `inactive`, `requesting`, `active`, `inaccurate` (`accuracy > 250 m`), `stale` (`> 45 s` without update), `denied`, `unavailable`, and `unsupported`.

## 3. Privacy & Security Model

- Precise patient GPS coordinates stay local to the active browser session and are **never** sent to Gemini, **never** proxied on every tick to FastAPI, and **never** broadcast over WebSockets.
- WebSocket inventory synchronization (`WS /ws/v1/inventory?ticket=...`) already uses short-lived single-use tickets (`POST /api/v1/realtime/ticket`) and broadcasts only aggregate hospital bed counts.

## 4. Error Handling

- Missing/invalid hospital IDs or coordinates show clear error states without inventing coordinates.
- OSRM failures fall back gracefully to Haversine straight-line distance.
- Geolocation permission denial, timeout, unavailability, or unsupported browsers fall back to manual Odisha city selection.
- Cancelled, rejected, or expired bookings display a clear warning banner before continuing.
