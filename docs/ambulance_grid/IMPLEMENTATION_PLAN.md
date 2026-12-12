# VaidyaX Ambulance Grid — Implementation Plan

**System:** VaidyaX — The Health Bridge (`CareGrid` Ambulance Coordination)  
**Scope:** City-wide ambulance registry, deterministic capability classification, CareGrid dispatch optimization, driver GPS tracking, Bhubaneswar simulation engine, real-time WebSocket updates, and SOS 2.0 integration.

## Implemented Phases
1. **Database & Migrations (`d0681bf98c70_add_ambulance_grid_tables.py`)**:
   - Extended `users.role` check constraint to include `'driver'`.
   - Added 7 normalized tables: `ambulances`, `ambulance_capabilities`, `ambulance_drivers`, `ambulance_incidents`, `ambulance_missions`, `ambulance_location_history`, `ambulance_audit_logs`.
2. **Synthetic Fleet Datasets (`scripts/data_generation/generate_ambulance_data.py`, `scripts/database/seed_ambulance_grid.py`)**:
   - Generated 6 CSVs: `ambulances.csv` (32 units: 24 simulation + 8 live demo), `ambulance_capabilities.csv` (177), `ambulance_drivers.csv` (8), `ambulance_incidents.csv` (3), `ambulance_missions.csv` (3), `ambulance_location_history.csv` (32).
3. **Backend CareGrid Module (`backend/app/modules/ambulance_grid/`)**:
   - `classification.py`, `routing_helper.py`, `hospital_coordination.py`, `dispatch_service.py`, `simulation_service.py`, `service.py`, `realtime_events.py`, `schemas.py`, `router.py`.
4. **Shared WebSocket Extension (`backend/app/modules/realtime/`)**:
   - Extended `InventoryConnectionManager` with role-scoped `broadcast_json` and added `'driver'` to `ALLOWED_WS_ROLES`.
5. **Frontend Portals (`frontend/src/features/ambulance/`)**:
   - `AmbulanceCommandCentrePage.tsx` (`/ambulance-grid`), `PatientAmbulancePage.tsx` (`/patient/ambulance`), `DriverAmbulancePage.tsx` (`/driver/ambulance`), `AdminAmbulancePage.tsx` (`/admin/ambulance`), `AmbulanceGridMap.tsx`, and SOS 2.0 `Request Ambulance` entry point.
