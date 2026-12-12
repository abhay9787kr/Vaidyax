# CareGrid Integration (Hospitals, SOS 2.0 & Realtime)

## Hospital Destination Coordination (`hospital_coordination.py`)
- Queries existing `Hospital`, `BedInventory`, and `Doctor` tables via SQLAlchemy.
- Scores operational hospitals by estimated OSRM travel time (`40` pts), emergency capability (`20` pts), relevant specialty doctors (`20` pts), synthetic bed/ICU availability (`15` pts), and inventory freshness (`5` pts).
- Displays `acceptance_disclaimer` on every recommendation: synthetic bed counts do **not** constitute emergency department acceptance.

## SOS 2.0 Integration
- `EmergencyDiscoveryPage.tsx` includes a direct **Request Ambulance** action linking to `/patient/ambulance` while keeping `tel:112` immediately accessible without waiting on AI or network calls.
- Gemini never dispatches ambulances or invents availability.

## Realtime WebSocket Integration
- Reuses `/ws/v1/inventory` with short-lived single-use tickets (`POST /api/v1/realtime/ticket`), extended to include the `'driver'` role and role-scoped `broadcast_json` filtering.
