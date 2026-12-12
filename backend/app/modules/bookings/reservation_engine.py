import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import case, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import AppException
from app.models.bed_inventory import BedInventory
from app.models.hospital import Hospital
from app.modules.bookings.expiration_service import expire_overdue_reservations
from app.modules.bookings.models import BedReservation


def _compute_status_expr(new_avail_expr):
    threshold = case(
        ((BedInventory.total_beds * 2) / 10 > 2, (BedInventory.total_beds * 2) / 10),
        else_=2,
    )
    return case(
        (new_avail_expr <= 0, "Full"),
        (new_avail_expr <= threshold, "Limited"),
        else_="Available",
    )


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def create_atomic_reservation(
    db: Session,
    *,
    patient_id: int,
    hospital_id: int,
    bed_inventory_id: Optional[int],
    bed_category: Optional[str],
    patient_notes: Optional[str],
    idempotency_key: Optional[str],
) -> tuple[BedReservation, BedInventory, bool]:
    """Atomically reserve 1 bed in a single transaction.

    Returns (reservation, updated_bed_inventory, created_new).
    """
    expire_overdue_reservations(db, hospital_id=hospital_id)

    # 1. Idempotency check
    if idempotency_key:
        existing = db.scalar(
            select(BedReservation).where(
                BedReservation.patient_id == patient_id,
                BedReservation.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            bed = db.get(BedInventory, existing.bed_inventory_id)
            return existing, bed, False

    # 2. Validate hospital is operational
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise AppException(
            f"Hospital {hospital_id} not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="HOSPITAL_NOT_FOUND",
        )
    if hospital.operating_status == "Temporarily Closed":
        raise AppException(
            "This hospital is temporarily closed and not accepting reservations.",
            status_code=status.HTTP_409_CONFLICT,
            error_code="HOSPITAL_INACTIVE",
        )

    # 3. Locate target bed_inventory row belonging to this hospital
    bed_stmt = select(BedInventory).where(BedInventory.hospital_id == hospital_id)
    if bed_inventory_id is not None:
        bed_stmt = bed_stmt.where(BedInventory.id == bed_inventory_id)
    if bed_category is not None:
        bed_stmt = bed_stmt.where(BedInventory.bed_category == bed_category)

    bed = db.scalar(bed_stmt)
    if bed is None:
        raise AppException(
            "Requested bed category does not exist for this hospital.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="BED_CATEGORY_NOT_FOUND",
        )

    now = datetime.now(timezone.utc)
    hold_minutes = get_settings().booking_hold_minutes
    expires_at = now + timedelta(minutes=hold_minutes)
    booking_ref = f"VX-{secrets.token_hex(4).upper()}"

    try:
        # 4. Atomic conditional UPDATE: prevents two concurrent requests reserving the last bed
        new_avail = BedInventory.total_beds - BedInventory.occupied_beds - (BedInventory.reserved_beds + 1)
        upd = db.execute(
            update(BedInventory)
            .where(
                BedInventory.id == bed.id,
                BedInventory.hospital_id == hospital_id,
                (BedInventory.total_beds - BedInventory.occupied_beds - BedInventory.reserved_beds) > 0,
            )
            .values(
                reserved_beds=BedInventory.reserved_beds + 1,
                available_beds=new_avail,
                availability_status=_compute_status_expr(new_avail),
                last_updated=now,
            )
        )
        if upd.rowcount != 1:
            db.rollback()
            raise AppException(
                f"No bookable beds remaining in {bed.bed_category} at {hospital.hospital_name}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="CAPACITY_UNAVAILABLE",
            )

        reservation = BedReservation(
            booking_reference=booking_ref,
            idempotency_key=idempotency_key,
            patient_id=patient_id,
            hospital_id=hospital_id,
            bed_inventory_id=bed.id,
            bed_category=bed.bed_category,
            status="PENDING",
            requested_at=now,
            held_at=now,
            expires_at=expires_at,
            patient_notes=patient_notes,
        )
        db.add(reservation)
        db.commit()
        db.refresh(reservation)
        db.refresh(bed)
        return reservation, bed, True
    except IntegrityError:
        db.rollback()
        if idempotency_key:
            existing = db.scalar(
                select(BedReservation).where(
                    BedReservation.patient_id == patient_id,
                    BedReservation.idempotency_key == idempotency_key,
                )
            )
            if existing is not None:
                existing_bed = db.get(BedInventory, existing.bed_inventory_id)
                return existing, existing_bed, False
        raise
    except AppException:
        raise
    except Exception:
        db.rollback()
        raise


def transition_reservation(
    db: Session,
    *,
    reservation: BedReservation,
    action: str,
    admin_notes: Optional[str] = None,
) -> tuple[BedReservation, BedInventory]:
    """Execute an atomic, idempotent state transition and corresponding inventory update."""
    now = datetime.now(timezone.utc)
    res_id = reservation.id
    bed_id = reservation.bed_inventory_id

    # Expire overdue pending holds first
    if reservation.status == "PENDING" and _as_utc(reservation.expires_at) <= now:
        expire_overdue_reservations(db, hospital_id=reservation.hospital_id)
        db.refresh(reservation)

    current = reservation.status

    if action == "confirm":
        if current != "PENDING":
            raise AppException(
                f"Cannot confirm a reservation in '{current}' state.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        upd = db.execute(
            update(BedReservation)
            .where(
                BedReservation.id == res_id,
                BedReservation.status == "PENDING",
                BedReservation.expires_at > now,
            )
            .values(
                status="CONFIRMED",
                confirmed_at=now,
                admin_notes=admin_notes if admin_notes is not None else reservation.admin_notes,
                updated_at=now,
            )
            .execution_options(synchronize_session=False)
        )
        if upd.rowcount != 1:
            db.rollback()
            raise AppException(
                "Reservation could not be confirmed (it may have just expired or changed state).",
                status_code=status.HTTP_409_CONFLICT,
                error_code="RESERVATION_EXPIRED_OR_CHANGED",
            )
        db.commit()

    elif action in ("reject", "cancel"):
        target_status = "REJECTED" if action == "reject" else "CANCELLED"
        allowed_from = ("PENDING",) if action == "reject" else ("PENDING", "CONFIRMED")
        if current not in allowed_from:
            raise AppException(
                f"Cannot {action} a reservation in '{current}' state.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        values: dict = {
            "status": target_status,
            "released_at": now,
            "updated_at": now,
        }
        if action == "reject":
            values["rejected_at"] = now
            if admin_notes is not None:
                values["admin_notes"] = admin_notes
        else:
            values["cancelled_at"] = now

        upd = db.execute(
            update(BedReservation)
            .where(BedReservation.id == res_id, BedReservation.status.in_(allowed_from))
            .values(**values)
        )
        if upd.rowcount != 1:
            db.rollback()
            raise AppException(
                f"Reservation state changed before {action} could complete.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )

        new_avail = BedInventory.total_beds - BedInventory.occupied_beds - (BedInventory.reserved_beds - 1)
        db.execute(
            update(BedInventory)
            .where(BedInventory.id == bed_id, BedInventory.reserved_beds >= 1)
            .values(
                reserved_beds=BedInventory.reserved_beds - 1,
                available_beds=new_avail,
                availability_status=_compute_status_expr(new_avail),
                last_updated=now,
            )
        )
        db.commit()

    elif action == "check_in":
        if current != "CONFIRMED":
            raise AppException(
                f"Only CONFIRMED reservations can be checked in (current: '{current}').",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        upd = db.execute(
            update(BedReservation)
            .where(BedReservation.id == res_id, BedReservation.status == "CONFIRMED")
            .values(
                status="CHECKED_IN",
                checked_in_at=now,
                admin_notes=admin_notes if admin_notes is not None else reservation.admin_notes,
                updated_at=now,
            )
        )
        if upd.rowcount != 1:
            db.rollback()
            raise AppException(
                "Reservation state changed before check-in.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        # Move 1 bed from reserved_beds -> occupied_beds (available_beds stays equal)
        db.execute(
            update(BedInventory)
            .where(BedInventory.id == bed_id, BedInventory.reserved_beds >= 1)
            .values(
                reserved_beds=BedInventory.reserved_beds - 1,
                occupied_beds=BedInventory.occupied_beds + 1,
                last_updated=now,
            )
        )
        db.commit()

    elif action == "complete":
        if current != "CHECKED_IN":
            raise AppException(
                f"Only CHECKED_IN visits can be completed (current: '{current}').",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        upd = db.execute(
            update(BedReservation)
            .where(BedReservation.id == res_id, BedReservation.status == "CHECKED_IN")
            .values(
                status="COMPLETED",
                released_at=now,
                admin_notes=admin_notes if admin_notes is not None else reservation.admin_notes,
                updated_at=now,
            )
        )
        if upd.rowcount != 1:
            db.rollback()
            raise AppException(
                "Reservation state changed before completion.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_STATE_TRANSITION",
            )
        new_avail = BedInventory.total_beds - (BedInventory.occupied_beds - 1) - BedInventory.reserved_beds
        db.execute(
            update(BedInventory)
            .where(BedInventory.id == bed_id, BedInventory.occupied_beds >= 1)
            .values(
                occupied_beds=BedInventory.occupied_beds - 1,
                available_beds=new_avail,
                availability_status=_compute_status_expr(new_avail),
                last_updated=now,
            )
        )
        db.commit()
    else:
        raise AppException(
            f"Unsupported action '{action}'.",
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="INVALID_ACTION",
        )

    db.refresh(reservation)
    bed = db.get(BedInventory, bed_id)
    return reservation, bed
