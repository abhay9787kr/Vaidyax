import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, require_roles
from app.database.session import get_db
from app.models.bed_inventory import BedInventory
from app.models.user import User
from app.modules.bookings.schemas import (
    BOOKING_DISCLAIMER,
    AdminBookingActionRequest,
    BookingCreateRequest,
    BookingOut,
    HospitalAvailabilityPortalOut,
    HospitalBookingSummaryOut,
)
from app.modules.bookings.service import BookingService
from app.modules.realtime.manager import inventory_manager
from app.modules.realtime.schemas import InventoryBedPayload, InventoryUpdatedEvent
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta

router = APIRouter(tags=["Bed Bookings & Availability"])


def _schedule_inventory_event(
    background_tasks: BackgroundTasks, bed: Optional[BedInventory]
) -> None:
    if bed is None:
        return
    event = InventoryUpdatedEvent(
        event_id=str(uuid.uuid4()),
        timestamp=datetime.now(timezone.utc),
        hospital_id=bed.hospital_id,
        bed_inventory=InventoryBedPayload(
            bed_id=bed.id,
            category=bed.bed_category,
            total_beds=bed.total_beds,
            occupied_beds=bed.occupied_beds,
            available_beds=bed.available_beds,
            availability_status=bed.availability_status,
            last_updated=bed.last_updated,
        ),
    )
    background_tasks.add_task(inventory_manager.broadcast_event, event)


@router.get(
    "/hospitals/{hospital_id}/availability",
    response_model=ApiResponse[HospitalAvailabilityPortalOut],
    summary="Get hospital bed availability portal details (including reserved/bookable counts)",
)
def get_hospital_availability_portal(
    hospital_id: int,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[HospitalAvailabilityPortalOut]:
    portal, _expired = BookingService(db).get_hospital_availability_portal(hospital_id)
    return ApiResponse(message=BOOKING_DISCLAIMER, data=portal)


@router.post(
    "/bookings",
    response_model=ApiResponse[BookingOut],
    status_code=status.HTTP_201_CREATED,
    summary="Create a synthetic demonstration bed reservation (patient only)",
)
def create_booking(
    payload: BookingCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed, created_new = BookingService(db).create_patient_booking(payload, current_user)
    if created_new:
        _schedule_inventory_event(background_tasks, bed)
    msg = (
        "Prototype bed reservation created (synthetic demonstration)."
        if created_new
        else "Returned existing reservation for idempotency key."
    )
    return ApiResponse(message=msg, data=booking)


@router.get(
    "/bookings/me",
    response_model=PaginatedResponse[BookingOut],
    summary="List current patient's bed reservations",
)
def list_my_bookings(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> PaginatedResponse[BookingOut]:
    items, total = BookingService(db).list_my_bookings(
        current_user, status_filter=status_filter, page=page, page_size=page_size
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=BOOKING_DISCLAIMER,
    )


@router.get(
    "/bookings/{booking_reference}",
    response_model=ApiResponse[BookingOut],
    summary="Get reservation details by booking reference",
)
def get_booking_detail(
    booking_reference: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking = BookingService(db).get_patient_booking(booking_reference, current_user)
    return ApiResponse(data=booking)


@router.post(
    "/bookings/{booking_reference}/cancel",
    response_model=ApiResponse[BookingOut],
    summary="Cancel an eligible patient reservation",
)
def cancel_booking(
    booking_reference: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed = BookingService(db).cancel_patient_booking(booking_reference, current_user)
    _schedule_inventory_event(background_tasks, bed)
    return ApiResponse(message="Reservation cancelled and capacity released.", data=booking)


class HospitalBookingsPageOut(PaginatedResponse[BookingOut]):
    summary: HospitalBookingSummaryOut


@router.get(
    "/hospital/bookings",
    response_model=HospitalBookingsPageOut,
    summary="List reservation requests for the authenticated hospital administrator's hospital",
)
def list_hospital_bookings(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles("hospital_admin")),
    db: Session = Depends(get_db),
) -> HospitalBookingsPageOut:
    items, total, summary = BookingService(db).list_hospital_bookings(
        current_user, status_filter=status_filter, page=page, page_size=page_size
    )
    return HospitalBookingsPageOut(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        summary=summary,
        disclaimer=BOOKING_DISCLAIMER,
    )


@router.post(
    "/hospital/bookings/{booking_reference}/confirm",
    response_model=ApiResponse[BookingOut],
    summary="Confirm a pending reservation (hospital_admin)",
)
def confirm_hospital_booking(
    booking_reference: str,
    background_tasks: BackgroundTasks,
    payload: Optional[AdminBookingActionRequest] = None,
    current_user: User = Depends(require_roles("hospital_admin")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed = BookingService(db).admin_transition(
        booking_reference,
        "confirm",
        current_user,
        admin_notes=payload.admin_notes if payload else None,
    )
    _schedule_inventory_event(background_tasks, bed)
    return ApiResponse(message="Prototype reservation confirmed.", data=booking)


@router.post(
    "/hospital/bookings/{booking_reference}/reject",
    response_model=ApiResponse[BookingOut],
    summary="Reject a pending reservation and release capacity (hospital_admin)",
)
def reject_hospital_booking(
    booking_reference: str,
    background_tasks: BackgroundTasks,
    payload: Optional[AdminBookingActionRequest] = None,
    current_user: User = Depends(require_roles("hospital_admin")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed = BookingService(db).admin_transition(
        booking_reference,
        "reject",
        current_user,
        admin_notes=payload.admin_notes if payload else None,
    )
    _schedule_inventory_event(background_tasks, bed)
    return ApiResponse(message="Reservation rejected and capacity released.", data=booking)


@router.post(
    "/hospital/bookings/{booking_reference}/check-in",
    response_model=ApiResponse[BookingOut],
    summary="Check in an arriving patient (moves reserved -> occupied)",
)
def check_in_hospital_booking(
    booking_reference: str,
    background_tasks: BackgroundTasks,
    payload: Optional[AdminBookingActionRequest] = None,
    current_user: User = Depends(require_roles("hospital_admin")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed = BookingService(db).admin_transition(
        booking_reference,
        "check_in",
        current_user,
        admin_notes=payload.admin_notes if payload else None,
    )
    _schedule_inventory_event(background_tasks, bed)
    return ApiResponse(message="Patient checked in (synthetic demonstration).", data=booking)


@router.post(
    "/hospital/bookings/{booking_reference}/complete",
    response_model=ApiResponse[BookingOut],
    summary="Complete a checked-in visit and release occupied bed",
)
def complete_hospital_booking(
    booking_reference: str,
    background_tasks: BackgroundTasks,
    payload: Optional[AdminBookingActionRequest] = None,
    current_user: User = Depends(require_roles("hospital_admin")),
    db: Session = Depends(get_db),
) -> ApiResponse[BookingOut]:
    booking, bed = BookingService(db).admin_transition(
        booking_reference,
        "complete",
        current_user,
        admin_notes=payload.admin_notes if payload else None,
    )
    _schedule_inventory_event(background_tasks, bed)
    return ApiResponse(message="Visit completed and bed released.", data=booking)
