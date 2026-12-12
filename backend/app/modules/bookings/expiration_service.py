from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import case, select, update
from sqlalchemy.orm import Session

from app.models.bed_inventory import BedInventory
from app.modules.bookings.models import BedReservation


def _availability_status_expr():
    threshold = case(
        ((BedInventory.total_beds * 2) / 10 > 2, (BedInventory.total_beds * 2) / 10),
        else_=2,
    )
    new_avail = BedInventory.total_beds - BedInventory.occupied_beds - (BedInventory.reserved_beds - 1)
    return case(
        (new_avail <= 0, "Full"),
        (new_avail <= threshold, "Limited"),
        else_="Available",
    )


def expire_overdue_reservations(
    db: Session,
    *,
    hospital_id: Optional[int] = None,
    patient_id: Optional[int] = None,
) -> List[int]:
    """Idempotently expire overdue PENDING reservations and release reserved_beds.

    Returns list of hospital_ids whose inventory changed so callers can publish WS events.
    """
    now = datetime.now(timezone.utc)
    stmt = select(BedReservation).where(
        BedReservation.status == "PENDING",
        BedReservation.expires_at <= now,
    )
    if hospital_id is not None:
        stmt = stmt.where(BedReservation.hospital_id == hospital_id)
    if patient_id is not None:
        stmt = stmt.where(BedReservation.patient_id == patient_id)

    overdue = list(db.scalars(stmt).all())
    if not overdue:
        return []

    affected_hospitals: set[int] = set()
    for res in overdue:
        # Atomic conditional state transition prevents double-release
        upd_res = db.execute(
            update(BedReservation)
            .where(BedReservation.id == res.id, BedReservation.status == "PENDING")
            .values(status="EXPIRED", released_at=now, updated_at=now)
        )
        if upd_res.rowcount != 1:
            continue

        db.execute(
            update(BedInventory)
            .where(
                BedInventory.id == res.bed_inventory_id,
                BedInventory.reserved_beds >= 1,
            )
            .values(
                reserved_beds=BedInventory.reserved_beds - 1,
                available_beds=BedInventory.total_beds
                - BedInventory.occupied_beds
                - (BedInventory.reserved_beds - 1),
                availability_status=_availability_status_expr(),
                last_updated=now,
            )
        )
        affected_hospitals.add(res.hospital_id)

    if affected_hospitals:
        db.commit()
    return sorted(affected_hospitals)
