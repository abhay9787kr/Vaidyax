# VaidyaX SOS 2.0 — Conversational Hospital Discovery & Real-Time Side Panel Implementation

## 1. Architecture Overview
VaidyaX SOS 2.0 now operates as a coordinated **two-panel healthcare coordination workspace**:
- **Left Panel (`SosLivePanel.tsx`)**: Bidirectional Gemini Live voice assistant (`gemini-3.8-live` on `v1alpha`) with microphone capture/playback, interrupt handling, live transcripts, and deterministic text fallback.
- **Right Panel (`HospitalDiscoveryPanel.tsx`)**: Real-time hospital discovery workspace displaying Leaflet/OpenStreetMap markers, OSRM route estimates, ranked hospital cards, per-category bed availability, verified specialties, doctors, and appointment slots.

## 2. Backend Services & Endpoints
- `SosService` (`backend/app/modules/sos/service.py`): Reuses `IntelligentCareService` for suitability ranking, `haversine_km` for distance calculation, `BedInventory` for per-category bed accounting (`General`, `ICU`, `Emergency`, `HDU`, `Pediatric ICU`), and `Doctor` / `DoctorAvailability` for doctor and slot lookup. Missing inventory is explicitly reported as `unknown` (`None`), never `0`.
- Endpoints (`backend/app/modules/sos/router.py`):
  - `POST /api/v1/sos/hospitals/search`
  - `GET /api/v1/sos/hospitals/{hospital_id}`
  - `GET /api/v1/sos/hospitals/{hospital_id}/availability`
  - `GET /api/v1/sos/hospitals/{hospital_id}/doctors`
  - `GET /api/v1/sos/doctors/{doctor_id}/slots`
  - `POST /api/v1/sos/appointments/challenge` & `POST /api/v1/sos/appointments`

## 3. Gemini Live Tool-Calling & Synchronization
- **Allowlisted Tools (`tool_execution_service.py`)**:
  1. `get_patient_location` (reads explicit session-authorized coordinates/city)
  2. `find_nearby_hospitals`
  3. `search_bed_availability`
  4. `get_hospital_details`
  5. `find_doctors`
  6. `get_doctor_slots`
  7. `get_navigation_route`
  8. `update_hospital_panel`
  (Plus backward-compatible `analyze_reported_emergency` and `get_booking_status`.)
- **Real-Time Discovery Events (`live_session_service.py`)**: Every tool execution emits a validated `discovery_event` frame (`hospital_results_updated`, `hospital_details_updated`, `bed_availability_updated`, `doctors_updated`, `doctor_slots_updated`, `route_updated`, `hospital_selected`, `search_empty`, `search_error`) immediately to the frontend before Gemini completes its spoken summary.
- **Fallback Parity**: When `GEMINI_API_KEY` is absent or upstream is unavailable, `_handle_text_fallback` routes text queries to the same tools and emits the same `discovery_event` frames.

## 4. Frontend State & Real-Time Sync
- `useHospitalDiscovery.ts` maintains `HospitalDiscoveryState` with `generationId` stale-response protection, OSRM route abort-on-supersede, and `applyDiscoveryEvent`.
- `EmergencyDiscoveryPage.tsx` syncs browser/manual location to `liveSession.sendLocationContext`, renders desktop two-column layout and mobile `Assistant` / `Nearby Hospitals` tabs, and refreshes active discovery results on `/ws/v1/inventory` updates.

## 5. Security & Safety Boundaries
- `GEMINI_API_KEY` remains strictly backend-only.
- Tools are allowlisted and read-only; no arbitrary SQL or URLs.
- Appointment booking requires explicit patient confirmation via a 120-second single-use server challenge.
- All hospital, bed, and doctor data are synthetic demonstration records; 112 emergency guidance remains immediately accessible without login or AI latency.
