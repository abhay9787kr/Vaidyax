# VaidyaX Smart Bed Booking — Architecture

> **Synthetic Demonstration Notice**: All hospitals, bed counts, and reservation workflows in this prototype use synthetic demonstration data. Confirmations are prototype confirmations and do **not** represent verified real-world hospital bed guarantees. Real-world hospital coordination requires integration with participating hospital systems.

## 1. Overview

The Smart Bed Booking & Hospital Coordination subsystem (`backend/app/modules/bookings/`) connects the Intelligent Care Engine (`backend/app/modules/intelligent_care/`) with hospital bed inventory (`BedInventory`), patient accounts (`Patient`), hospital administrator portals (`hospital_admin`), and real-time WebSocket synchronization (`backend/app/modules/realtime/`).

```
Patient (Care Finder / Availability Portal)
  │
  ├── GET  /api/v1/hospitals/{hospital_id}/availability
  ├── POST /api/v1/bookings  (Idempotency-Key + atomic conditional SQL UPDATE)
  │
  ▼
SQLite / PostgreSQL (BedInventory + BedReservation)
  │
  ├── Post-commit BackgroundTasks -> WS /ws/v1/inventory (inventory.updated, no PII)
  │
  ▼
Hospital Admin Portal (/hospital/bookings)
  ├── POST /api/v1/hospital/bookings/{ref}/confirm
  ├── POST /api/v1/hospital/bookings/{ref}/reject
  ├── POST /api/v1/hospital/bookings/{ref}/check-in
  └── POST /api/v1/hospital/bookings/{ref}/complete
```

## 2. Database Schema & Invariants

### `bed_inventory` Additions
- `reserved_beds` (`INTEGER`, `NOT NULL`, default `0`)
- Enforced SQL check constraints:
  - `non_negative_reserved_beds`: `reserved_beds >= 0`
  - `occupied_plus_reserved_lte_total`: `occupied_beds + reserved_beds <= total_beds`
  - `available_equals_bookable`: `available_beds = total_beds - occupied_beds - reserved_beds`
- `available_beds` always equals **bookable** capacity (`total_beds - occupied_beds - reserved_beds`).

### `bed_reservations` Table
Key columns:
- `id`: internal primary key (never used as the sole public identifier)
- `booking_reference`: unique, non-sequential public identifier (`VX-XXXXXXXX`)
- `patient_id` -> `patients.id`
- `hospital_id` -> `hospitals.id`
- `bed_inventory_id` -> `bed_inventory.id`
- `bed_category`: `General | ICU | Emergency | HDU | Pediatric ICU`
- `status`: `PENDING | CONFIRMED | REJECTED | CANCELLED | EXPIRED | CHECKED_IN | COMPLETED`
- `idempotency_key`: optional client key with unique constraint `uq_patient_idempotency_key (patient_id, idempotency_key)`
- `patient_notes`, `admin_notes`
- Lifecycle timestamps: `requested_at`, `held_at`, `expires_at`, `confirmed_at`, `rejected_at`, `cancelled_at`, `checked_in_at`, `released_at`, `created_at`, `updated_at`

## 3. Concurrency-Safe Atomic Reservation Engine

Reservation creation never performs "read in Python, check, then insert". Instead, `reservation_engine.py` executes:

1. **Lazy Expiration**: Before checking capacity, expired `PENDING` holds (`expires_at <= now`) for the target bed/hospital are expired and their `reserved_beds` returned atomically.
2. **Idempotency Check**: If `idempotency_key` is provided and already exists for `(patient_id, idempotency_key)`, the existing reservation is returned without double-decrementing capacity.
3. **Atomic Conditional SQL `UPDATE`**:
   ```sql
   UPDATE bed_inventory
   SET reserved_beds = reserved_beds + 1,
       available_beds = total_beds - occupied_beds - (reserved_beds + 1),
       availability_status = ...,
       last_updated = :now
   WHERE id = :bed_id
     AND hospital_id = :hospital_id
     AND (total_beds - occupied_beds - reserved_beds) > 0
   ```
   - On **SQLite**, `PRAGMA busy_timeout=5000` serializes concurrent write transactions safely. If `rowcount == 0`, no capacity was available and HTTP `409 Conflict` is returned.
   - On **PostgreSQL**, the `UPDATE` acquires a row-level lock and evaluates the predicate atomically. *(Note: Local testing in this environment ran against SQLite; PostgreSQL concurrency remains unverified in a live Postgres instance.)*
4. **Insert & Commit**: The `BedReservation` row is inserted in the same transaction and committed together.

## 4. Hold Expiration

- Default hold duration: `BOOKING_HOLD_MINUTES=10` (configurable in `backend/app/config.py`).
- Expiration is enforced lazily on availability reads, booking creation, patient listing, hospital admin listing, and state transitions using `execution_options(synchronize_session=False)` for SQLite datetime compatibility.
- No external Redis or Celery worker is required for the single-process prototype.

## 5. Authorization & Privacy

- Only authenticated `patient` users can create (`POST /api/v1/bookings`) or cancel (`POST /api/v1/bookings/{ref}/cancel`) their own reservations.
- Only `hospital_admin` users assigned to the matching `hospital_id` (via `HospitalAdminLink` or `hospital_admin_<hospital_id>@vaidyax.in` convention) can list or transition their hospital's reservations.
- Public `inventory.updated` WebSocket broadcasts contain **only** hospital ID and aggregate bed counts—never patient names, IDs, or notes.
- Events are scheduled via FastAPI `BackgroundTasks` strictly **after** `db.commit()` succeeds.
