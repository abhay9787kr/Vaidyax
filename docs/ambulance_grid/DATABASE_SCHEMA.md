# VaidyaX Ambulance Grid — Database Schema

Alembic migration: `d0681bf98c70_add_ambulance_grid_tables.py` (revises `d4f467f8e8ec`).

## Tables
- **`users`**: Check constraint `valid_user_role` updated to `('patient', 'doctor', 'hospital_admin', 'platform_admin', 'driver')`.
- **`ambulances`**: `id`, `vehicle_code` (unique), `registration_number` (unique), `ambulance_type` (`BLS`, `ALS`, `ICU_CRITICAL`, `NEONATAL`, `PATIENT_TRANSPORT`), `operator_name`, `hospital_id` (FK `hospitals.id`), `operational_status` (`AVAILABLE`, `ASSIGNED`, `EN_ROUTE`, `ON_SCENE`, `TRANSPORTING`, `MAINTENANCE`, `OFFLINE`), `current_latitude`, `current_longitude`, `last_location_update`, `is_active`, `is_simulation`, `data_source`.
- **`ambulance_capabilities`**: `id`, `ambulance_id` (FK `ambulances.id`), `capability_code`, `label`, `verified_in_fleet`.
- **`ambulance_drivers`**: `id`, `user_id` (FK `users.id`, unique), `ambulance_id` (FK `ambulances.id`, unique), `verification_status`, `duty_status` (`OFF_DUTY`, `ON_DUTY`, `ON_MISSION`, `BREAK`), `last_seen_at`.
- **`ambulance_incidents`**: `id`, `incident_code` (unique), `patient_id` (FK `patients.id`), `requested_by_user_id` (FK `users.id`), `emergency_category`, `description`, `priority` (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), `latitude`, `longitude`, `location_accuracy`, `location_consent`, `contact_phone`, `incident_status`, `assigned_mission_id`, `idempotency_key` (unique), `is_simulation`, `data_source`, `requested_at`.
- **`ambulance_missions`**: `id`, `mission_code` (unique), `incident_id` (FK `ambulance_incidents.id`), `ambulance_id` (FK `ambulances.id`), `driver_id` (FK `ambulance_drivers.id`), `pickup_latitude`, `pickup_longitude`, `destination_hospital_id` (FK `hospitals.id`), `mission_status`, timestamps (`assigned_at`, `accepted_at`, `dispatched_at`, `arrived_at`, `pickup_completed_at`, `hospital_arrived_at`, `completed_at`, `cancelled_at`), `estimated_distance_km`, `estimated_duration_min`, `assignment_reason`, `dispatch_score`, `handover_confirmed_by_hospital`, `is_simulation`.
- **`ambulance_location_history`**: Indexed on `(ambulance_id, recorded_at)` and `(mission_id, recorded_at)`.
- **`ambulance_audit_logs`**: Indexed on `(entity_type, entity_id, created_at)` and `action`.
