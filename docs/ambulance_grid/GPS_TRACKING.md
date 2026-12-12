# GPS Tracking Architecture

## Driver Browser GPS (`DriverAmbulancePage.tsx`)
- Uses `navigator.geolocation.watchPosition` **only** after explicit driver toggle while authenticated and on duty/mission.
- Transmits `latitude`, `longitude`, `accuracy_meters`, `speed_kmh`, and `heading_deg` to `POST /api/v1/ambulances/driver/location`.
- **Duplicate Suppression**: Backend suppresses redundant writes within `15` seconds and `< 0.00005°` (~5 meters) to avoid unbounded GPS table growth.
- **Stale Detection**: `is_gps_stale` flags any live vehicle whose `last_location_update` exceeds `600` seconds (`10` minutes), rendering it grey/stale on the Command Centre map and ineligible for live dispatch.
- **Limitation**: Browser-based GPS tracking pauses when the mobile screen locks or the browser tab is backgrounded.
