# VaidyaX Smart Bed Booking — Reservation Lifecycle

## State Machine

```
                  ┌───────────┐
                  │  PENDING  │ (reserved_beds + 1, hold = BOOKING_HOLD_MINUTES)
                  └─────┬─────┘
        ┌───────────────┼───────────────┬────────────────┐
        ▼               ▼               ▼                ▼
  ┌───────────┐   ┌───────────┐   ┌───────────┐    ┌───────────┐
  │ CONFIRMED │   │ REJECTED  │   │ CANCELLED │    │  EXPIRED  │
  └─────┬─────┘   └───────────┘   └───────────┘    └───────────┘
        │          (reserved - 1)  (reserved - 1)   (reserved - 1)
        ├───────────────┐
        ▼               ▼
  ┌───────────┐   ┌───────────┐
  │CHECKED_IN │   │ CANCELLED │
  └─────┬─────┘   └───────────┘
        │          (reserved - 1)
        ▼
  ┌───────────┐
  │ COMPLETED │
  └───────────┘
   (occupied - 1,
    available + 1)
```

## Valid Transitions & Inventory Effects

| Current State | Action | Actor | New State | Inventory Effect |
|---|---|---|---|---|
| `PENDING` | Confirm | `hospital_admin` | `CONFIRMED` | `reserved_beds` unchanged (bed remains held) |
| `PENDING` | Reject | `hospital_admin` | `REJECTED` | `reserved_beds -= 1`, `available_beds += 1` |
| `PENDING` | Cancel | `patient` | `CANCELLED` | `reserved_beds -= 1`, `available_beds += 1` |
| `PENDING` | Hold Timeout | System (lazy) | `EXPIRED` | `reserved_beds -= 1`, `available_beds += 1` |
| `CONFIRMED` | Check In | `hospital_admin` | `CHECKED_IN` | `reserved_beds -= 1`, `occupied_beds += 1` (`available_beds` unchanged) |
| `CONFIRMED` | Cancel | `patient` | `CANCELLED` | `reserved_beds -= 1`, `available_beds += 1` |
| `CHECKED_IN` | Complete | `hospital_admin` | `COMPLETED` | `occupied_beds -= 1`, `available_beds += 1` |

## Disallowed Transitions

Any other transition (for example, confirming an `EXPIRED`, `REJECTED`, or `CANCELLED` booking, or cancelling a `CHECKED_IN` or `COMPLETED` visit) is rejected by the backend with `HTTP 409 Conflict`.
