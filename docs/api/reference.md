# VaidyaX API v1 Reference

Base URL: `/api/v1` (Interactive OpenAPI docs at `/docs` and `/redoc`)

> **Synthetic Data Notice:** All hospital, bed inventory, doctor, patient, and medical record data returned by this API is synthetic demonstration data. Distances returned by `/hospitals/nearby` are straight-line Haversine estimates, not road travel distances.

## Response & Error Envelope

- **Success (single item):** `{ "success": true, "message": "OK", "data": ... }`
- **Success (paginated):** `{ "success": true, "message": "OK", "data": [...], "pagination": { "page": 1, "page_size": 20, "total_items": ..., "total_pages": ... } }`
- **Error:** `{ "success": false, "error": { "code": "ERROR_CODE", "message": "..." } }`

## Endpoints

### Health
- `GET /health`, `GET /api/v1/health` — Application & database connectivity status.

### Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Public registration for `patient` or `doctor` accounts (Argon2id password hashing).
- `POST /api/v1/auth/login` — Email/password login returning a Bearer JWT.
- `GET /api/v1/auth/me` — Current authenticated user profile.

### Hospitals (`/api/v1/hospitals`)
- `GET /api/v1/hospitals` — Paginated hospital list (`city`, `district`, `hospital_type`, `emergency_available`).
- `GET /api/v1/hospitals/search` — Search & filter hospitals (`q`, `city`, `district`, `hospital_type`, `emergency_available`, `bed_category`, `min_available_beds`).
- `GET /api/v1/hospitals/nearby` — Nearby hospitals sorted by Haversine straight-line distance (`latitude`, `longitude`, `radius_km`).
- `GET /api/v1/hospitals/{hospital_id}` — Hospital details with bed inventory.
- `GET /api/v1/hospitals/{hospital_id}/beds` — Hospital-specific bed inventory.
- `PATCH /api/v1/hospitals/{hospital_id}/beds/{bed_id}` — Update bed inventory (`hospital_admin` for own hospital or `platform_admin`).
- `GET /api/v1/hospitals/{hospital_id}/doctors` — Active doctors at a hospital.

### Bed Inventory (`/api/v1/beds`)
- `GET /api/v1/beds` — Search bed inventory across hospitals.
- `GET /api/v1/beds/available` — Find hospitals with available beds.

### Doctors (`/api/v1/doctors`)
- `GET /api/v1/doctors` — Paginated doctor list (`specialization`, `hospital_id`, `city`, `consultation_mode`, `availability_date`, `language`).
- `GET /api/v1/doctors/search` — Search doctors by keyword and filters.
- `GET /api/v1/doctors/specialties` — Available specialties with active doctor counts.
- `GET /api/v1/doctors/{doctor_id}` — Doctor profile.
- `GET /api/v1/doctors/{doctor_id}/availability` — Scheduled availability slots.

### Patients (`/api/v1/patients`)
- `GET /api/v1/patients/me` — Current patient's profile (`patient` role).
- `PATCH /api/v1/patients/me` — Update own patient profile (`patient` role).
- `GET /api/v1/patients/{patient_id}` — Authorized patient profile (patients restricted to own ID).

### Medical Records (`/api/v1/records`)
- `GET /api/v1/records` — List authorized records (patients: own; doctors/admins: active consented; platform_admin: all).
- `GET /api/v1/records/{record_id}` — Record details (enforces ownership or active non-expired, non-revoked consent; writes `access_logs`).
- `POST /api/v1/records` — Create a synthetic demonstration record.
- `DELETE /api/v1/records/{record_id}` — Delete a record (owning patient or `platform_admin`).

### Consent Management (`/api/v1/consents`)
- `GET /api/v1/consents` — List relevant consent grants.
- `POST /api/v1/consents` — Grant explicit time-bound consent (`patient` only).
- `PATCH /api/v1/consents/{consent_id}/revoke` — Revoke an active consent grant.
- `GET /api/v1/consents/{consent_id}` — Consent grant details.

### Dashboard (`/api/v1/dashboard`)
- `GET /api/v1/dashboard/summary` — Role-specific summary (`patient`, `doctor`, `hospital_admin`, `platform_admin`).

### AI Healthcare Navigation Assistant (`/api/v1/assistant`)
- `POST /api/v1/assistant/chat` — Multilingual (`en`, `hi`, `or`) healthcare navigation assistant powered by backend-only Google Gemini intent extraction + controlled backend tool execution (`HospitalService` / `DoctorService`). Never exposes `GEMINI_API_KEY` or real patient records, and enforces medical safety boundaries (112 emergency guidance, no diagnosis/prescriptions).

### Real-Time Inventory WebSocket (`/api/v1/realtime` & `/ws/v1/inventory`)
- `POST /api/v1/realtime/ticket` — Issue a short-lived (45s), single-use WebSocket ticket bound to the authenticated user.
- `WS /ws/v1/inventory?ticket=<single-use-ticket>` — Authenticated WebSocket stream broadcasting `inventory.updated` events after committed `PATCH /api/v1/hospitals/{hospital_id}/beds/{bed_id}` transactions.
- Rejects missing, invalid, expired, or already-consumed tickets with close code `1008`. Long-lived JWTs are never placed in the WebSocket URL.
- Events include only `hospital_id`, `bed_inventory` (`bed_id`, `category`, `total_beds`, `occupied_beds`, `available_beds`, `availability_status`, `last_updated`), `event_id`, `timestamp`, and `data_source: "synthetic_demo"`. No patient data is ever broadcast.
