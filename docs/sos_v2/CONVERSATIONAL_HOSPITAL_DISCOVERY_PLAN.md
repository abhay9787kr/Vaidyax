# VaidyaX SOS 2.0 — Conversational Hospital Discovery & Real-Time Side Panel Plan

## 1. Existing Architecture Reused
- **Backend**:
  - `SosService` (`backend/app/modules/sos/service.py`): Reuses `IntelligentCareService` for ML-backed + deterministic suitability ranking, `Doctor` + `DoctorAvailability` for specialty matching and slot retrieval, and `appointment_challenge_store` for single-use 120s explicit appointment confirmation.
  - `HospitalService` & `BedInventoryService`: Provides hospital search, nearby Haversine filtering, hospital detail + bed inventory (`total_beds`, `occupied_beds`, `reserved_beds`, `available_beds`, `last_updated`).
  - `DoctorService`: Provides specialty/city/hospital doctor search.
  - `run_sos_live_gateway` (`backend/app/modules/sos/live_session_service.py`): Bridges `/ws/v1/sos/live?ticket=...` to `gemini-3.8-live` (`v1alpha`) with `SosToolExecutionService` and deterministic text fallback.
  - `ws_ticket_store` & `/ws/v1/inventory`: Existing single-use ticket authentication and real-time bed inventory WebSocket broadcast.
- **Frontend**:
  - `useGeminiLive` & `SosLivePanel`: Two-way Gemini Live audio + text fallback hook and UI.
  - `HospitalMap`, `HospitalMarker`, `UserLocationMarker`, `RouteLayer`, `MapControls`, `MapLegend`: Existing Leaflet + OpenStreetMap + OSRM routing components.
  - `useUserLocation` & `useHospitalRoute`: Browser geolocation (with explicit consent + manual Odisha city fallback) and OSRM route fetching.
  - `useInventoryUpdates`: Existing TanStack Query invalidation on `/ws/v1/inventory` events.
  - `SosMatchedCarePanel`: Existing explicit confirmation challenge + slot booking modal.

## 2. Proposed Integration & New Components

### Backend Extensions (`backend/app/modules/sos/`)
1. **Rich Discovery Schemas & Service (`schemas.py`, `service.py`)**:
   - `SosHospitalSearchRequest` / `SosHospitalCardOut` / `SosHospitalDiscoveryResponse`: Combines `HospitalService` + `IntelligentCareService` + `BedInventory` breakdown (General, ICU, HDU, Emergency, Pediatric ICU, `last_updated`, `availability_state`, `data_source="synthetic_demo"`) + `available_specialties` + `distance_km` + `estimated_travel_minutes` (clearly labeled as estimate).
   - `SosStructuredRequirement`: Validated Pydantic schema for conversational requirement extraction (`intent`, `location_required`, `search_radius_km`, `reported_condition`, `reported_symptoms`, `required_specialty`, `required_facilities`, `bed_category`, `urgency`).
2. **REST Endpoints (`router.py`)**:
   - `POST /api/v1/sos/hospitals/search` — Search & rank hospitals with full bed breakdown, specialties, and distance/ETA estimates.
   - `GET /api/v1/sos/hospitals/{hospital_id}` — Detailed hospital view with bed inventory, specialties, and doctors.
   - `GET /api/v1/sos/hospitals/{hospital_id}/availability` — Real-time bed availability breakdown.
   - `GET /api/v1/sos/hospitals/{hospital_id}/doctors` — Active doctors & available appointment slots at the hospital.
   - `GET /api/v1/sos/doctors/{doctor_id}/slots` — Reused existing endpoint.
3. **Gemini Live Tools & Discovery Events (`tool_execution_service.py`, `live_session_service.py`)**:
   - Allowlisted tools:
     - `get_patient_location` (reads authorized session location supplied by frontend; never accesses location without permission)
     - `find_nearby_hospitals` (reuses `SosService.search_hospitals` + `IntelligentCareService`)
     - `get_hospital_details` (returns full bed breakdown, specialties, contact, provenance)
     - `search_bed_availability` (uses `BedInventory` arithmetic + ICU/category filtering)
     - `find_doctors` (reuses `DoctorService` + hospital affiliation + slot counts)
     - `get_doctor_slots` (reuses `SosService.get_doctor_slots`)
     - `get_navigation_route` (computes straight-line/OSRM estimate + navigation target metadata)
     - `update_hospital_panel` (emits validated structured discovery events to the frontend)
   - Structured WebSocket `discovery_event` frames (`hospital_search_started`, `hospital_results_updated`, `hospital_selected`, `hospital_details_updated`, `bed_availability_updated`, `doctors_updated`, `doctor_slots_updated`, `route_updated`, `search_empty`, `search_error`) sent immediately upon tool execution, before Gemini finishes speaking.
   - Session-scoped location context (`location_update` WS message) sent only when patient grants browser geolocation or selects a manual city.

### Frontend Extensions (`frontend/src/features/emergency/`)
1. **Typed Discovery State (`useHospitalDiscovery.ts` & `sos.types.ts`)**:
   - `HospitalDiscoveryState`: `status`, `query`, `patientLocation`, `searchRadiusKm`, `hospitals`, `selectedHospitalId`, `selectedHospitalDetail`, `doctors`, `selectedDoctorId`, `doctorSlots`, `activeFilters`, `route`, `lastUpdated`, `error`, `generationId` (prevents stale async responses from overwriting newer searches).
   - Synchronized with both Gemini Live `discovery_event` frames AND direct user interactions (filters, card clicks, map marker clicks, slot selection) AND `useInventoryUpdates` WebSocket invalidation.
2. **Two-Panel Workspace (`EmergencyDiscoveryPage.tsx`)**:
   - **Desktop (`lg:grid-cols-12`)**: Left column (`lg:col-span-5`) = `SosLivePanel` (Gemini Live voice/text assistant); Right column (`lg:col-span-7`) = `HospitalDiscoveryPanel` (map + hospital cards + details + doctors + slots + route).
   - **Mobile**: Segmented tab toggle (`Assistant` | `Nearby Hospitals` with live result count badge) preserving both conversation and hospital discovery state, while keeping 112 emergency bar pinned/accessible at the top.
3. **Side-Panel Components (`frontend/src/features/emergency/components/`)**:
   - `HospitalDiscoveryPanel.tsx`
   - `HospitalDiscoveryHeader.tsx`
   - `HospitalMapPanel.tsx` (reuses `HospitalMap` with `route` + card/marker sync)
   - `HospitalSearchFilters.tsx`
   - `HospitalResultCard.tsx`
   - `HospitalAvailabilitySummary.tsx`
   - `DoctorResultCard.tsx`
   - `DoctorAppointmentSlots.tsx` (reuses `sosService.createAppointmentChallenge` & `bookSlot`)
   - `HospitalPanelEmptyState.tsx` & `HospitalPanelLoadingState.tsx`

## 3. Database Changes
- None required. All hospital, bed inventory, doctor, doctor availability, appointment, and patient models already exist and have appropriate indexes.

## 4. Implementation Sequence
1. Backend schemas, `SosService.search_hospitals` / `get_hospital_detail_bundle`, and `router.py` endpoints.
2. `SosToolExecutionService` & `live_session_service.py` (8 allowlisted tools, session location context, structured `discovery_event` emission, text fallback parity).
3. Frontend `sos.service.ts` + `useHospitalDiscovery.ts` + `useGeminiLive.ts` (`discovery_event` + `sendLocationContext`).
4. Side-panel components (`HospitalDiscoveryPanel` and subcomponents) + two-panel `EmergencyDiscoveryPage.tsx` integration.
5. Comprehensive backend & frontend tests + live browser verification + documentation.
