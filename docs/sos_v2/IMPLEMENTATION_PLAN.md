# VaidyaX Intelligent SOS 2.0 — Implementation Plan

## 1. Existing Functionality Reused
- **Database & Models**: `Hospital`, `BedInventory`, `Doctor`, `DoctorAvailability`, `Patient`, `User`, `Appointment` (`backend/app/modules/healthvault/models.py`), `BedReservation` (`backend/app/modules/bookings/models.py`).
- **Intelligent Care Engine**: `IntelligentCareService`, `model_registry`, `predict_suitability`, `retrieve_eligible_candidates` (`backend/app/modules/intelligent_care/`).
- **Mapping & Navigation**: `HospitalMap`, `HospitalDetailModal`, `useUserLocation`, `useHospitalRoute`, `fetchOsrmRouteAlternatives`, `/patient/navigation` (Phases 4 & 9).
- **WebSocket Ticket Auth**: `POST /api/v1/realtime/ticket` and `ws_ticket_store` (Phase 7).
- **SOS 1.0 Foundation**: 5 emergency quick-action shortcuts, immediate `112` safety banner, `en`/`hi`/`or` i18n, browser `SpeechRecognition` fallback (Phase 11).

## 2. Missing Functionality to Implement
- **Unified SOS Analysis (`POST /api/v1/sos/analyze`)**: Deterministic safety rules + specialty mapping + Intelligent Care ML hospital ranking + matched active doctors + actual `DoctorAvailability` slots.
- **Direct Slot-Safe Appointment Booking (`POST /api/v1/sos/appointments`, `GET /api/v1/sos/doctors/{id}/slots`)**: Atomic SQL `UPDATE` on `doctor_availability` (`Available -> Booked`) with `idempotency_key` and concurrent race protection.
- **Gemini Live Bidirectional Voice Gateway (`WS /ws/v1/sos/live?ticket=...`)**: Backend-mediated `google-genai` Live API session with validated read-only function tools, interruption handling, transcription, and deterministic text fallback.
- **Unified SOS 2.0 Workspace**: Single cohesive experience in `EmergencyDiscoveryPage.tsx` integrating Situation Shortcuts, Text/Voice Input, Matched Hospitals & Doctors, Direct Slot Booking, Leaflet/OSRM Navigation, and Gemini Live Voice Panel.

## 3. Database Changes (Alembic Migration)
- Extend `appointments` table with:
  - `doctor_availability_id` (nullable FK -> `doctor_availability.id`, `ondelete="SET NULL"`)
  - `idempotency_key` (`String(120)`, nullable) with unique constraint `uq_patient_apt_idempotency_key (patient_id, idempotency_key)`

## 4. Security & Privacy
- `GEMINI_API_KEY` remains strictly on the backend; Live WebSocket requires a single-use 45s ticket (`POST /api/v1/realtime/ticket`).
- Gemini tools are read-only; appointment booking requires explicit patient confirmation via `POST /api/v1/sos/appointments` with server-side validation.
- No medical records, prescriptions, or raw audio are sent to or stored by Gemini.

## 5. Testing Strategy
- Backend: SOS analysis, 5 categories, safety rules, ML fallback, doctor/slot matching, concurrent slot booking race (`[201, 409]`), idempotency, cancellation slot release, Gemini Live tool validation, and rate limiting.
- Frontend: SOS 2.0 rendering, 5 selectors, hospital/doctor cards, slot selection & confirmation, Gemini Live states/transcription/interruption/text fallback, navigation integration, and 112 accessibility.
