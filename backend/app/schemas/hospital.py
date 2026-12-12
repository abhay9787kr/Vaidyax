from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

SYNTHETIC_INVENTORY_DISCLAIMER = (
    "Synthetic demonstration data only. Does not represent verified real-world hospital availability."
)
HAVERSINE_DISTANCE_NOTE = (
    "Distance is straight-line Haversine distance in kilometers, not actual road travel distance."
)


class BedInventoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hospital_id: int
    bed_category: str
    total_beds: int
    occupied_beds: int
    reserved_beds: int = 0
    available_beds: int
    availability_status: str
    last_updated: datetime


class BedInventoryWithHospitalOut(BedInventoryOut):
    hospital_name: str
    hospital_code: str
    city: str
    district: str
    emergency_available: bool


class BedInventoryUpdate(BaseModel):
    """Payload for updating a hospital's bed inventory (available_beds is computed server-side)."""

    total_beds: Optional[int] = Field(default=None, ge=0)
    occupied_beds: Optional[int] = Field(default=None, ge=0)
    bed_category: Optional[str] = Field(default=None)

    @model_validator(mode="after")
    def ensure_at_least_one_field(self) -> "BedInventoryUpdate":
        if self.total_beds is None and self.occupied_beds is None and self.bed_category is None:
            raise ValueError("At least one field (total_beds, occupied_beds, or bed_category) is required.")
        return self


class HospitalSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hospital_code: str
    hospital_name: str
    hospital_type: str
    address: str
    locality: str
    city: str
    district: str
    state: str
    postal_code: str
    latitude: float
    longitude: float
    phone: str
    emergency_available: bool
    operating_status: str
    updated_at: datetime


class HospitalDetailOut(HospitalSummaryOut):
    bed_inventories: List[BedInventoryOut] = []
    data_notice: str = SYNTHETIC_INVENTORY_DISCLAIMER


class NearbyHospitalOut(HospitalSummaryOut):
    distance_km: float
    distance_note: str = HAVERSINE_DISTANCE_NOTE
    bed_inventories: List[BedInventoryOut] = []
