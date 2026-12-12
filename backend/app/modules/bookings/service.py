from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.core.exceptions import AppException
from app.models.bed_inventory import BedInventory
from app.models.hospital import Hospital
from app.models.patient import Patient
from app.models.user import User
from app.modules.bookings.expiration_service import expire_overdue_reservations
from app.modules.bookings.models import BedReservation
from app.modules.bookings.reservation_engine import (
    create_atomic_reservation,
    transition_reservation,
)
from app.modules.bookings.schemas import (
    BedAvailabilityDetailOut,
    BookingCreateRequest,
    BookingOut,
    HospitalAvailabilityPortalOut,
    HospitalBookingSummaryOut,
)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _to_booking_out(res: BedReservation, include_patient_name: bool = True) -> BookingOut:
    return BookingOut(
        id=res.id,
        booking_reference=res.booking_reference,
        patient_id=res.patient_id,
        patient_name=(
            res.patient.user.full_name
            if include_patient_name and res.patient and res.patient.user
            else None
        ),
        hospital_id=res.hospital_id,
        hospital_name=res.hospital.hospital_name if res.hospital else None,
        hospital_city=res.hospital.city if res.hospital else None,
        bed_inventory_id=res.bed_inventory_id,
        bed_category=res.bed_category,
        status=res.status,  # type: ignore[arg-type]
        requested_at=res.requested_at,
        held_at=res.held_at,
        expires_at=res.expires_at,
        confirmed_at=res.confirmed_at,
        rejected_at=res.rejected_at,
        cancelled_at=res.cancelled_at,
        checked_in_at=res.checked_in_at,
        released_at=res.released_at,
        patient_notes=res.patient_notes,
        admin_notes=res.admin_notes,
        updated_at=res.updated_at,
    )


class BookingService:
    """Business logic and authorization for smart bed reservations."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def _require_patient(self, user: User) -> Patient:
        patient = self.db.scalar(select(Patient).where(Patient.user_id == user.id))
        if patient is None:
            raise AppException(
                "Patient demographic profile is required before reserving a bed.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        return patient

    def _get_by_ref(self, booking_reference: str) -> BedReservation:
        stmt = (
            select(BedReservation)
            .options(
                selectinload(BedReservation.hospital),
                selectinload(BedReservation.patient).selectinload(Patient.user),
            )
            .where(BedReservation.booking_reference == booking_reference)
        )
        res = self.db.scalar(stmt)
        if res is None:
            raise AppException(
                f"Booking '{booking_reference}' not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="BOOKING_NOT_FOUND",
            )
        return res

    def get_hospital_availability_portal(
        self, hospital_id: int
    ) -> tuple[HospitalAvailabilityPortalOut, List[int]]:
        expired_hospitals = expire_overdue_reservations(self.db, hospital_id=hospital_id)
        hospital = self.db.scalar(
            select(Hospital)
            .options(
                selectinload(Hospital.bed_inventories),
                selectinload(Hospital.doctors),
            )
            .where(Hospital.id == hospital_id)
        )
        if hospital is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )

        specialties = sorted(
            {d.specialization for d in hospital.doctors if d.is_active}
        )
        bed_details = [
            BedAvailabilityDetailOut(
                id=b.id,
                hospital_id=b.hospital_id,
                bed_category=b.bed_category,
                total_beds=b.total_beds,
                occupied_beds=b.occupied_beds,
                reserved_beds=b.reserved_beds,
                available_beds=b.available_beds,
                bookable_beds=max(0, b.total_beds - b.occupied_beds - b.reserved_beds),
                availability_status=b.availability_status,
                last_updated=b.last_updated,
            )
            for b in sorted(hospital.bed_inventories, key=lambda x: x.bed_category)
        ]
        latest = max(
            (_as_utc(b.last_updated) for b in hospital.bed_inventories),
            default=_as_utc(hospital.updated_at),
        )
        portal = HospitalAvailabilityPortalOut(
            hospital_id=hospital.id,
            hospital_code=hospital.hospital_code,
            hospital_name=hospital.hospital_name,
            hospital_type=hospital.hospital_type,
            address=hospital.address,
            locality=hospital.locality,
            city=hospital.city,
            district=hospital.district,
            phone=hospital.phone,
            latitude=hospital.latitude,
            longitude=hospital.longitude,
            emergency_available=hospital.emergency_available,
            operating_status=hospital.operating_status,
            specialties=specialties,
            bed_categories=bed_details,
            hold_duration_minutes=get_settings().booking_hold_minutes,
            last_updated=latest,
        )
        return portal, expired_hospitals

    def create_patient_booking(
        self, payload: BookingCreateRequest, current_user: User
    ) -> tuple[BookingOut, BedInventory, bool]:
        patient = self._require_patient(current_user)
        reservation, bed, created_new = create_atomic_reservation(
            self.db,
            patient_id=patient.id,
            hospital_id=payload.hospital_id,
            bed_inventory_id=payload.bed_inventory_id,
            bed_category=payload.bed_category,
            patient_notes=payload.patient_notes,
            idempotency_key=payload.idempotency_key,
        )
        loaded = self._get_by_ref(reservation.booking_reference)
        return _to_booking_out(loaded), bed, created_new

    def list_my_bookings(
        self,
        current_user: User,
        *,
        status_filter: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[BookingOut], int]:
        patient = self._require_patient(current_user)
        expire_overdue_reservations(self.db, patient_id=patient.id)

        base_filter = [BedReservation.patient_id == patient.id]
        if status_filter:
            base_filter.append(BedReservation.status == status_filter)

        total = (
            self.db.scalar(
                select(func.count()).select_from(BedReservation).where(*base_filter)
            )
            or 0
        )
        stmt = (
            select(BedReservation)
            .options(
                selectinload(BedReservation.hospital),
                selectinload(BedReservation.patient).selectinload(Patient.user),
            )
            .where(*base_filter)
            .order_by(BedReservation.requested_at.desc(), BedReservation.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = list(self.db.scalars(stmt).all())
        return [_to_booking_out(r) for r in rows], total

    def get_patient_booking(self, booking_reference: str, current_user: User) -> BookingOut:
        res = self._get_by_ref(booking_reference)
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            if res.patient_id != patient.id:
                raise AppException(
                    "You do not have permission to view this reservation.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="BOOKING_OWNERSHIP_REQUIRED",
                )
        elif current_user.role == "hospital_admin":
            if current_user.hospital_id != res.hospital_id:
                raise AppException(
                    "Hospital administrators can only view reservations for their own hospital.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="HOSPITAL_OWNERSHIP_REQUIRED",
                )
        elif current_user.role != "platform_admin":
            raise AppException(
                "Unauthorized role.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        expire_overdue_reservations(self.db, hospital_id=res.hospital_id)
        self.db.refresh(res)
        return _to_booking_out(res)

    def cancel_patient_booking(
        self, booking_reference: str, current_user: User
    ) -> tuple[BookingOut, BedInventory]:
        patient = self._require_patient(current_user)
        res = self._get_by_ref(booking_reference)
        if res.patient_id != patient.id:
            raise AppException(
                "Patients can only cancel their own reservations.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="BOOKING_OWNERSHIP_REQUIRED",
            )
        updated_res, bed = transition_reservation(self.db, reservation=res, action="cancel")
        loaded = self._get_by_ref(updated_res.booking_reference)
        return _to_booking_out(loaded), bed

    def _require_hospital_admin_ownership(
        self, current_user: User, hospital_id: Optional[int] = None
    ) -> int:
        if current_user.role == "hospital_admin":
            if not current_user.hospital_id:
                raise AppException(
                    "No hospital assigned to this administrator account.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="HOSPITAL_NOT_ASSIGNED",
                )
            if hospital_id is not None and current_user.hospital_id != hospital_id:
                raise AppException(
                    "Hospital administrators can only manage reservations for their own hospital.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="HOSPITAL_OWNERSHIP_REQUIRED",
                )
            return current_user.hospital_id
        if current_user.role == "platform_admin" and hospital_id is not None:
            return hospital_id
        raise AppException(
            "Hospital administrator access is required.",
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="FORBIDDEN",
        )

    def list_hospital_bookings(
        self,
        current_user: User,
        *,
        status_filter: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[BookingOut], int, HospitalBookingSummaryOut]:
        hosp_id = self._require_hospital_admin_ownership(current_user)
        expire_overdue_reservations(self.db, hospital_id=hosp_id)

        # Summary counts
        counts_rows = self.db.execute(
            select(BedReservation.status, func.count())
            .where(BedReservation.hospital_id == hosp_id)
            .group_by(BedReservation.status)
        ).all()
        counts_map = {st: int(cnt) for st, cnt in counts_rows}
        summary = HospitalBookingSummaryOut(
            hospital_id=hosp_id,
            pending=counts_map.get("PENDING", 0),
            confirmed=counts_map.get("CONFIRMED", 0),
            rejected=counts_map.get("REJECTED", 0),
            cancelled=counts_map.get("CANCELLED", 0),
            expired=counts_map.get("EXPIRED", 0),
            checked_in=counts_map.get("CHECKED_IN", 0),
            completed=counts_map.get("COMPLETED", 0),
        )

        filters = [BedReservation.hospital_id == hosp_id]
        if status_filter:
            filters.append(BedReservation.status == status_filter)

        total = (
            self.db.scalar(select(func.count()).select_from(BedReservation).where(*filters))
            or 0
        )
        stmt = (
            select(BedReservation)
            .options(
                selectinload(BedReservation.hospital),
                selectinload(BedReservation.patient).selectinload(Patient.user),
            )
            .where(*filters)
            .order_by(BedReservation.requested_at.desc(), BedReservation.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = list(self.db.scalars(stmt).all())
        return [_to_booking_out(r) for r in rows], total, summary

    def admin_transition(
        self,
        booking_reference: str,
        action: str,
        current_user: User,
        admin_notes: Optional[str] = None,
    ) -> tuple[BookingOut, BedInventory]:
        res = self._get_by_ref(booking_reference)
        self._require_hospital_admin_ownership(current_user, hospital_id=res.hospital_id)
        updated_res, bed = transition_reservation(
            self.db, reservation=res, action=action, admin_notes=admin_notes
        )
        loaded = self._get_by_ref(updated_res.booking_reference)
        return _to_booking_out(loaded), bed
