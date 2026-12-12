# VaidyaX HealthVault — API Reference

All endpoints are prefixed with `/api/v1` and require a valid Bearer JWT.

## 1. HealthVault Documents & Overview
- `GET /api/v1/healthvault/summary` (`patient`): Returns real DB counts and recent activity.
- `GET /api/v1/healthvault/timeline` (`patient`): Chronological aggregation (`DOCUMENT`, `PRESCRIPTION`, `APPOINTMENT`, `LEGACY_RECORD`) with `event_type` filter & pagination.
- `POST /api/v1/healthvault/documents` (`patient`, multipart): Uploads PDF/JPG/PNG (`<= 10 MB`), validates magic bytes, stores privately as `PATIENT_UPLOADED`.
- `GET /api/v1/healthvault/documents` (`patient`): Search (`q`), filter (`category`, `source`, `date_from`, `date_to`), sort (`newest|oldest`), paginate.
- `GET /api/v1/healthvault/documents/{document_id}` (`patient` owner or authorized `doctor`)
- `GET /api/v1/healthvault/documents/{document_id}/download` (`patient` owner or authorized `doctor`): Streams file with `Content-Disposition: attachment`.
- `GET /api/v1/healthvault/documents/{document_id}/summary-pdf` (`patient` owner or authorized `doctor`)
- `PATCH /api/v1/healthvault/documents/{document_id}` (`patient` owner, `PATIENT_UPLOADED` only)
- `DELETE /api/v1/healthvault/documents/{document_id}` (`patient` owner, `PATIENT_UPLOADED` only; archives metadata & deletes file)

## 2. Prescriptions
- `GET /api/v1/prescriptions/patients` (`doctor`): Lists patients with an active `ConsentGrant` or `Appointment` with that doctor.
- `POST /api/v1/prescriptions` (`doctor`): Creates `DRAFT` or `ISSUED` prescription for an authorized patient.
- `POST /api/v1/prescriptions/{prescription_id}/issue` (`doctor` creator): Transitions `DRAFT -> ISSUED`.
- `POST /api/v1/prescriptions/{prescription_id}/amend` (`doctor` creator): Records `PrescriptionAmendment` snapshot and updates to `AMENDED`.
- `GET /api/v1/prescriptions/me` (`patient` or `doctor`)
- `GET /api/v1/prescriptions/{prescription_id}` (`patient` owner or issuing `doctor`)
- `GET /api/v1/prescriptions/{prescription_id}/pdf` (`patient` owner or issuing `doctor`)

## 3. Appointments
- `POST /api/v1/appointments` (`patient`): Requests consultation appointment (`REQUESTED`).
- `GET /api/v1/appointments/me` (`patient` or `doctor`)
- `GET /api/v1/appointments/{appointment_id}` (`patient` or assigned `doctor`)
- `POST /api/v1/appointments/{appointment_id}/cancel` (`patient` or assigned `doctor`)
- `POST /api/v1/appointments/{appointment_id}/confirm` (assigned `doctor`)
