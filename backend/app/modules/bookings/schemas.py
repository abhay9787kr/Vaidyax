from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

ReservationStatus = Literal[
    "PENDING",
    "CONFIRMED",
    "REJECTED",
    "CANCELLED",
    "EXPIRED",
    "CHECKED_IN",
    "COMPLETED",
]

BOOKING_DISCLAIMER = (
    "Synthetic demonstration reservation only. This prototype workflow does not contact real "
    "hospitals, guarantee admission, or reserve verified real-world capacity."
)


class BookingCreateRequest(BaseModel):
    """Patient request to reserve a bed in a specific hospital category."""

    hospital_id: int = Field(ge=1)
    bed_inventory_id: Optional[int] = Field(default=None, ge=1)
    bed_category: Optional[Literal["General", "ICU", "Emergency", "HDU", "Pediatric ICU"]] = None
    patient_notes: Optional[str] = Field(default=None, max_length=500)
    idempotency_key: Optional[str] = Field(default=None, min_length=4, max_length=64)

    @model_validator(mode="after")
    def require_bed_selector(self) -> "BookingCreateRequest":
        if self.bed_inventory_id is None and self.bed_category is None:
            raise ValueError("Either bed_inventory_id or bed_category is required.")
        return self


class AdminBookingActionRequest(BaseModel):
    """Optional note when a hospital admin confirms, rejects, checks in, or completes a booking."""

    admin_notes: Optional[str] = Field(default=None, max_length=500)


class BookingOut(BaseModel):
    """Reservation representation for patient and hospital-admin views."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_reference: str
    patient_id: int
    patient_name: Optional[str] = None
    hospital_id: int
    hospital_name: Optional[str] = None
    hospital_city: Optional[str] = None
    bed_inventory_id: int
    bed_category: str
    status: ReservationStatus
    requested_at: datetime
    held_at: Optional[datetime] = None
    expires_at: datetime
    confirmed_at: Optional[datetime] = None
    rejected_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    checked_in_at: Optional[datetime] = None
    released_at: Optional[datetime] = None
    patient_notes: Optional[str] = None
    admin_notes: Optional[str] = None
    updated_at: datetime
    is_demo_reservation: bool = True
    disclaimer: str = BOOKING_DISCLAIMER


class HospitalBookingSummaryOut(BaseModel):
    """Summary counts for a hospital administrator's reservation queue."""

    hospital_id: int
    pending: int = 0
    confirmed: int = 0
    rejected: int = 0
    cancelled: int = 0
    expired: int = 0
    checked_in: int = 0
    completed: int = 0


class BedAvailabilityDetailOut(BaseModel):
    """Detailed bed category capacity including bookable count."""

    id: int
    hospital_id: int
    bed_category: str
    total_beds: int
    occupied_beds: int
    reserved_beds: int
    available_beds: int
    bookable_beds: int
    availability_status: str
    last_updated: datetime


class HospitalAvailabilityPortalOut(BaseModel):
    """Hospital availability portal payload for patients before booking."""

    hospital_id: int
    hospital_code: str
    hospital_name: str
    hospital_type: str
    address: str
    locality: str
    city: str
    district: str
    phone: str
    latitude: float
    longitude: float
    emergency_available: bool
    operating_status: str
    specialties: List[str] = []
    bed_categories: List[BedAvailabilityDetailOut] = []
    hold_duration_minutes: int
    last_updated: datetime
    disclaimer: str = BOOKING_DISCLAIMER
