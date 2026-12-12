from datetime import date, datetime, time
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.emergency.schemas import EmergencyCategory, EmergencyLanguage
from app.modules.intelligent_care.schemas import HospitalRecommendationOut

SOS_V2_DISCLAIMER = (
    "VaidyaX SOS uses synthetic demonstration hospital, bed, and doctor data. "
    "Recommendations and ML suitability scores are operational estimates, not medical diagnoses. "
    "Call 112 immediately for life-threatening emergencies in India."
)


class SosAnalyzeRequest(BaseModel):
    """Unified SOS 2.0 analysis request."""

    category: Optional[EmergencyCategory] = None
    description: Optional[str] = Field(default=None, max_length=1200)
    language: EmergencyLanguage = "en"
    city: Optional[str] = Field(default=None, max_length=100)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    max_distance_km: float = Field(default=50.0, gt=0.0, le=200.0)
    limit: int = Field(default=6, ge=1, le=20)

    @model_validator(mode="after")
    def require_category_or_description(self) -> "SosAnalyzeRequest":
        if self.category is None and not (self.description or "").strip():
            raise ValueError("Please select an emergency category or describe the situation.")
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class SosSafetyGuidanceOut(BaseModel):
    urgent: bool
    emergency_number: str = "112"
    headline: str
    guidance: str
    non_diagnostic_notice: str = (
        "This guidance is for emergency communication and coordination only; it is not a clinical diagnosis."
    )


class DoctorSlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    hospital_id: int
    availability_date: date
    start_time: time
    end_time: time
    availability_status: str
    consultation_mode: str


class SosDoctorMatchOut(BaseModel):
    id: int
    doctor_code: str
    full_name: str
    specialization: str
    qualifications: str
    experience_years: int
    hospital_id: int
    hospital_name: str
    consultation_type: str
    languages: str
    consultation_fee: float
    available_slots: List[DoctorSlotOut] = Field(default_factory=list)


class SosAnalyzeResponse(BaseModel):
    request_id: str
    language: EmergencyLanguage
    reported_category: EmergencyCategory
    relevant_specialties: List[str]
    safety_guidance: SosSafetyGuidanceOut
    hospitals: List[HospitalRecommendationOut] = Field(default_factory=list)
    doctors: List[SosDoctorMatchOut] = Field(default_factory=list)
    inference_mode: str
    model_version: str
    limitations: List[str] = Field(default_factory=list)
    disclaimer: str = SOS_V2_DISCLAIMER


class SosAppointmentChallengeRequest(BaseModel):
    doctor_id: int = Field(..., gt=0)
    doctor_availability_id: int = Field(..., gt=0)


class SosAppointmentChallengeOut(BaseModel):
    confirmation_token: str
    expires_in_seconds: int
    doctor_id: int
    doctor_name: str
    specialization: str
    hospital_id: int
    hospital_name: str
    doctor_availability_id: int
    availability_date: date
    start_time: time
    end_time: time
    consultation_mode: str


class SosSlotBookingRequest(BaseModel):
    """Explicit patient-confirmed doctor appointment slot booking request."""

    doctor_id: int = Field(..., gt=0)
    doctor_availability_id: int = Field(..., gt=0)
    reason: Optional[str] = Field(default=None, max_length=500)
    idempotency_key: Optional[str] = Field(default=None, max_length=120)
    confirmation_token: str = Field(
        ...,
        min_length=16,
        max_length=200,
        description="Single-use server-issued confirmation challenge token.",
    )


class SosSlotBookingOut(BaseModel):
    appointment_id: int
    appointment_code: str
    status: Literal["REQUESTED", "CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]
    doctor_id: int
    doctor_name: str
    hospital_id: int
    hospital_name: str
    doctor_availability_id: int
    scheduled_at: datetime
    consultation_mode: str
    disclaimer: str = SOS_V2_DISCLAIMER


class SosBedCategorySummary(BaseModel):
    bed_category: str
    total_beds: int
    occupied_beds: int
    reserved_beds: int
    available_beds: int
    availability_status: str
    last_updated: datetime


class SosHospitalCardOut(BaseModel):
    hospital_id: int
    hospital_name: str
    hospital_type: str
    address: str
    city: str
    district: str
    phone: str
    latitude: float
    longitude: float
    emergency_available: bool
    operating_status: str
    distance_km: Optional[float] = None
    estimated_travel_minutes: Optional[int] = None
    suitability_score: Optional[float] = None
    ranking_explanation: str
    availability_state: Literal["available", "limited", "full", "unknown"]
    icu_available_beds: Optional[int] = None
    general_available_beds: Optional[int] = None
    total_available_beds: Optional[int] = None
    beds: List[SosBedCategorySummary] = Field(default_factory=list)
    available_specialties: List[str] = Field(default_factory=list)
    last_inventory_updated: Optional[datetime] = None
    data_source: Literal["synthetic_demo"] = "synthetic_demo"


class SosHospitalSearchRequest(BaseModel):
    city: Optional[str] = Field(default=None, max_length=100)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, le=180.0, ge=-180.0)
    radius_km: float = Field(default=25.0, gt=0.0, le=200.0)
    bed_category: Optional[Literal["General", "ICU", "Emergency", "HDU", "Pediatric ICU"]] = None
    specialty: Optional[str] = Field(default=None, max_length=100)
    emergency_only: bool = False
    icu_only: bool = False
    query: Optional[str] = Field(default=None, max_length=200)
    limit: int = Field(default=10, ge=1, le=20)

    @model_validator(mode="after")
    def validate_coordinates(self) -> "SosHospitalSearchRequest":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class SosHospitalSearchResponse(BaseModel):
    hospitals: List[SosHospitalCardOut] = Field(default_factory=list)
    total_count: int
    search_radius_km: float
    location_source: str
    inference_mode: str
    last_updated: datetime
    data_source: Literal["synthetic_demo"] = "synthetic_demo"
    disclaimer: str = SOS_V2_DISCLAIMER


class SosHospitalDetailResponse(BaseModel):
    hospital: SosHospitalCardOut
    doctors: List[SosDoctorMatchOut] = Field(default_factory=list)
    last_updated: datetime
    data_source: Literal["synthetic_demo"] = "synthetic_demo"
    disclaimer: str = SOS_V2_DISCLAIMER


class SosStructuredRequirement(BaseModel):
    intent: Literal[
        "FIND_NEARBY_HOSPITALS",
        "CHECK_BED_AVAILABILITY",
        "FIND_DOCTORS",
        "GET_HOSPITAL_DETAILS",
        "BOOK_APPOINTMENT",
        "GET_ROUTE",
        "EMERGENCY_GUIDANCE",
        "GENERAL",
    ] = "GENERAL"
    location_required: bool = False
    search_radius_km: float = Field(default=25.0, gt=0.0, le=200.0)
    reported_condition: Optional[str] = None
    reported_symptoms: List[str] = Field(default_factory=list)
    required_specialty: Optional[str] = None
    required_facilities: List[str] = Field(default_factory=list)
    bed_category: Optional[str] = None
    urgency: Literal["EMERGENCY", "URGENT", "ROUTINE", "UNKNOWN"] = "UNKNOWN"
