# VaidyaX Intelligent SOS 2.0 — API Reference

## 1. `POST /api/v1/sos/analyze`
- **Auth**: Public (emergency coordination).
- **Body (`SosAnalyzeRequest`)**: `category`, `description`, `language` (`en|hi|or`), `city`, `latitude`, `longitude`, `max_distance_km`, `limit`.
- **Response**: `safety_guidance` (deterministic 112), `relevant_specialties`, ranked `hospitals`, matched `doctors` with upcoming `available_slots`, `inference_mode`, `model_version`, `limitations`.

## 2. `GET /api/v1/sos/doctors/{doctor_id}/slots`
- **Auth**: Public read of non-PII `DoctorAvailability` (`Available` slots only).

## 3. `POST /api/v1/sos/appointments`
- **Auth**: `patient` role required.
- **Body (`SosSlotBookingRequest`)**: `doctor_id`, `doctor_availability_id`, `reason`, `idempotency_key`, `patient_confirmed: true`.
- **Behavior**: Atomic SQL `UPDATE doctor_availability SET availability_status='Booked' WHERE id=:slot_id AND availability_status='Available'`. Returns `409 Conflict` if already booked.

## 4. `POST /api/v1/sos/hospitals/search`
- **Auth**: Public (synthetic demonstration hospital discovery).
- **Body (`SosHospitalSearchRequest`)**: `city`, `latitude`, `longitude`, `radius_km`, `bed_category`, `specialty`, `emergency_only`, `icu_only`, `query`, `limit`.
- **Response**: Ranked `hospitals` (`SosHospitalCardOut` with distance/ETA estimates, ICU/General/total bed counts, `availability_state`, `available_specialties`, `last_inventory_updated`, `data_source="synthetic_demo"`).

## 5. `GET /api/v1/sos/hospitals/{hospital_id}`, `/availability`, `/doctors`
- **Auth**: Public read of non-PII synthetic facility details, per-category bed inventory, and active doctor rosters with upcoming `Available` slots.

## 6. `WS /ws/v1/sos/live?ticket=<single-use-ticket>`
- **Auth**: Requires single-use ticket from `POST /api/v1/realtime/ticket`.
- **Frames**: Bidirectional JSON (`audio`, `audio_stream_end`, `text`, `location_update`, `interrupt`, `close` -> `status`, `audio`, `transcript`, `discovery_event`, `tool_result`). Falls back to deterministic text coordination with the same `discovery_event` emissions if Gemini Live is unavailable.
