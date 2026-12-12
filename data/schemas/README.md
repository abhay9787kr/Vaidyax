# Synthetic Dataset Schemas & Contracts

All 9 CSV files under `data/generated/` map 1-to-1 to the SQLAlchemy models in `backend/app/models/` and are validated by `backend/app/schemas/entities.py`.

## Column Contracts

- **`users.csv`**: `id`, `full_name`, `email` (unique), `phone`, `role` (`patient|doctor|hospital_admin|platform_admin`), `password_hash` (PBKDF2-SHA256 demo hash), `is_active`, `created_at`, `updated_at`
- **`patients.csv`**: `id`, `user_id` (unique FK -> `users.id`), `date_of_birth`, `gender` (`Male|Female|Other`), `blood_group`, `emergency_contact`, `city`, `state`, `created_at`
- **`hospitals.csv`**: `id`, `hospital_code` (unique), `hospital_name`, `hospital_type`, `address`, `locality`, `city`, `district`, `state`, `postal_code`, `latitude` (`17.5..22.7`), `longitude` (`81.2..87.6`), `phone`, `emergency_available`, `operating_status`, `created_at`, `updated_at`
- **`bed_inventory.csv`**: `id`, `hospital_id` (FK -> `hospitals.id`), `bed_category` (`General|ICU|Emergency|HDU|Pediatric ICU`), `total_beds`, `occupied_beds`, `available_beds` (`= total_beds - occupied_beds`), `availability_status` (`Available|Limited|Full`), `last_updated`, `created_at`
- **`doctors.csv`**: `id`, `user_id` (unique FK -> `users.id`), `doctor_code` (unique), `full_name`, `specialization`, `qualifications`, `experience_years`, `hospital_id` (FK -> `hospitals.id`), `consultation_type`, `languages`, `consultation_fee`, `is_active`, `created_at`
- **`doctor_availability.csv`**: `id`, `doctor_id` (FK -> `doctors.id`), `hospital_id` (FK -> `hospitals.id`, matches doctor's hospital), `availability_date`, `start_time`, `end_time` (`> start_time`), `availability_status`, `consultation_mode`, `last_updated`
- **`medical_records.csv`**: `id`, `patient_id` (FK -> `patients.id`), `record_type`, `title`, `description`, `document_reference`, `hospital_id` (nullable FK -> `hospitals.id`), `doctor_id` (nullable FK -> `doctors.id`), `record_date`, `created_at`
- **`consent_grants.csv`**: `id`, `patient_id` (FK -> `patients.id`), `granted_to_user_id` (FK -> `users.id`), `record_id` (FK -> `medical_records.id`), `purpose`, `granted_at`, `expires_at` (`> granted_at`), `revoked_at`, `consent_status` (`Active|Expired|Revoked`)
- **`access_logs.csv`**: `id`, `patient_id` (FK -> `patients.id`), `accessed_by_user_id` (FK -> `users.id`), `record_id` (FK -> `medical_records.id`), `action` (`VIEW|DOWNLOAD|SHARE|REVOKE_CHECK|DENIED`), `access_timestamp`, `purpose`
