# VaidyaX SOS 2.0 — Doctor Appointment Workflow

- **Schema (`d4f467f8e8ec`)**: Extended `appointments` with `doctor_availability_id` (FK -> `doctor_availability.id`) and `idempotency_key` (`uq_patient_apt_idempotency_key`).
- **Atomic Slot Reservation (`POST /api/v1/sos/appointments`)**:
  1. Requires authenticated `patient` role and `patient_confirmed: true`.
  2. Checks `(patient_id, idempotency_key)` for safe retries.
  3. Executes conditional SQL `UPDATE doctor_availability SET availability_status='Booked' WHERE id=:slot_id AND doctor_id=:doctor_id AND availability_status='Available'`.
  4. Returns `409 Conflict` if a concurrent patient claimed the slot first.
  5. Creates `Appointment` (`REQUESTED`) and `HealthVaultAuditLog`.
- **Cancellation**: Cancelling an appointment (`POST /api/v1/appointments/{id}/cancel`) atomically resets its linked `DoctorAvailability` slot back to `Available`.
