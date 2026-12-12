# VaidyaX Smart Bed Booking — API Reference

All endpoints are prefixed with `/api/v1` and require a valid Bearer JWT unless noted. Every response includes a synthetic demonstration disclaimer.

## 1. Hospital Availability Portal

### `GET /api/v1/hospitals/{hospital_id}/availability`
- **Auth**: Any authenticated user
- **Response (`200 OK`)**: `ApiResponse[HospitalAvailabilityPortalOut]`
  - `hospital`: hospital metadata (`id`, `hospital_code`, `hospital_name`, `hospital_type`, `city`, `district`, `emergency_available`, `operating_status`, `latitude`, `longitude`)
  - `beds`: list of `BedInventoryOut` with `total_beds`, `occupied_beds`, `reserved_beds`, `available_beds` (bookable), `availability_status`, `last_updated`
  - `total_beds`, `total_occupied`, `total_reserved`, `total_bookable`
  - `hold_minutes`: configured hold duration (default `10`)
  - `data_source`: `"synthetic_demo"`
  - `disclaimer`: synthetic demonstration notice

## 2. Patient Booking Endpoints

### `POST /api/v1/bookings`
- **Auth**: `patient` role required
- **Body (`BookingCreateRequest`)**:
  - `hospital_id`: `int`
  - `bed_inventory_id`: `int`
  - `patient_notes`: `string | null` (optional, max 500 chars)
  - `idempotency_key`: `string | null` (optional, max 120 chars)
- **Responses**:
  - `201 Created`: `ApiResponse[BookingOut]` (either newly created or existing reservation for matching `idempotency_key`)
  - `404 Not Found`: Hospital or bed category not found
  - `409 Conflict`: Hospital not operational or no bookable beds remaining (`total_beds - occupied_beds - reserved_beds <= 0`)

### `GET /api/v1/bookings/me`
- **Auth**: `patient` role required
- **Query**: `status` (optional), `page` (default `1`), `page_size` (default `20`, max `100`)
- **Response (`200 OK`)**: `PaginatedResponse[BookingOut]`

### `GET /api/v1/bookings/{booking_reference}`
- **Auth**: Owning `patient`, or `hospital_admin` for that hospital, or `platform_admin`
- **Response (`200 OK`)**: `ApiResponse[BookingOut]` (`403` for unauthorized users)

### `POST /api/v1/bookings/{booking_reference}/cancel`
- **Auth**: Owning `patient` role required
- **Eligible States**: `PENDING`, `CONFIRMED`
- **Effect**: Transitions to `CANCELLED`, decrements `reserved_beds`, recalculates `available_beds`, commits, and broadcasts `inventory.updated`.

## 3. Hospital Administrator Endpoints

### `GET /api/v1/hospital/bookings`
- **Auth**: `hospital_admin` role required (scoped to administrator's assigned hospital)
- **Query**: `status` (optional), `page`, `page_size`
- **Response (`200 OK`)**: `HospitalBookingsPageOut` with `data`, `pagination`, `summary` (`pending`, `confirmed`, `checked_in`, `completed`, `cancelled`, `rejected`, `expired`), and `disclaimer`.

### `POST /api/v1/hospital/bookings/{booking_reference}/confirm`
- **Auth**: `hospital_admin` for the target hospital
- **Body**: `{ "admin_notes": "..." }` (optional)
- **Transition**: `PENDING` -> `CONFIRMED` (capacity remains reserved).

### `POST /api/v1/hospital/bookings/{booking_reference}/reject`
- **Auth**: `hospital_admin` for the target hospital
- **Body**: `{ "admin_notes": "..." }` (optional)
- **Transition**: `PENDING` -> `REJECTED` (releases `reserved_beds`, broadcasts `inventory.updated`).

### `POST /api/v1/hospital/bookings/{booking_reference}/check-in`
- **Auth**: `hospital_admin` for the target hospital
- **Body**: `{ "admin_notes": "..." }` (optional)
- **Transition**: `CONFIRMED` -> `CHECKED_IN` (moves 1 bed from `reserved_beds` to `occupied_beds`, broadcasts `inventory.updated`).

### `POST /api/v1/hospital/bookings/{booking_reference}/complete`
- **Auth**: `hospital_admin` for the target hospital
- **Body**: `{ "admin_notes": "..." }` (optional)
- **Transition**: `CHECKED_IN` -> `COMPLETED` (decrements `occupied_beds`, increases `available_beds`, broadcasts `inventory.updated`).
