from typing import List, Literal, Optional, Union

from pydantic import BaseModel, Field

AssistantLanguage = Literal["en", "hi", "or"]

AssistantIntent = Literal[
    "FIND_NEARBY_HOSPITALS",
    "FIND_HOSPITALS_BY_LOCATION",
    "FIND_AVAILABLE_BEDS",
    "FIND_ICU_BEDS",
    "FIND_DOCTORS",
    "FIND_DOCTORS_BY_SPECIALTY",
    "GET_HOSPITAL_DETAILS",
    "NAVIGATE_TO_FEATURE",
    "EMERGENCY_GUIDANCE",
    "GENERAL_HELP",
    "CLARIFICATION_REQUIRED",
    "OUT_OF_SCOPE",
]

BedTypeFilter = Literal["general", "icu", "emergency", "hdu", "pediatric_icu"]
UrgencyLevel = Literal["normal", "urgent", "emergency"]

SafeActionType = Literal[
    "OPEN_HOSPITAL",
    "OPEN_DOCTOR",
    "OPEN_EMERGENCY_DISCOVERY",
    "OPEN_HOSPITALS",
    "OPEN_DOCTORS",
    "OPEN_MEDICAL_RECORDS",
    "OPEN_CONSENTS",
]

DATA_DISCLAIMER = (
    "Hospital availability shown is simulated demonstration data and is not verified in real time. "
    "This assistant provides healthcare navigation only, not medical diagnosis or treatment."
)


class SharedCoordinates(BaseModel):
    """Explicitly shared user coordinates (only sent when user opts in)."""

    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)


class ExtractedIntent(BaseModel):
    """Validated structured intent extracted from the user's message."""

    intent: AssistantIntent
    language: AssistantLanguage = "en"
    location: Optional[str] = Field(default=None, max_length=100)
    hospital_name: Optional[str] = Field(default=None, max_length=150)
    specialty: Optional[str] = Field(default=None, max_length=100)
    doctor_name: Optional[str] = Field(default=None, max_length=100)
    bed_type: Optional[BedTypeFilter] = None
    feature_target: Optional[
        Literal["emergency", "hospitals", "doctors", "records", "consents"]
    ] = None
    requires_location: bool = False
    urgency: UrgencyLevel = "normal"
    clarification: Optional[str] = Field(default=None, max_length=300)


class AssistantChatRequest(BaseModel):
    """Incoming chat request for the VaidyaX navigation assistant."""

    message: str = Field(min_length=1, max_length=1000)
    language: Optional[AssistantLanguage] = None
    conversation_id: Optional[str] = Field(default=None, max_length=64)
    location_hint: Optional[str] = Field(default=None, max_length=100)
    shared_coordinates: Optional[SharedCoordinates] = None


class AssistantHospitalResult(BaseModel):
    result_type: Literal["hospital"] = "hospital"
    id: int
    hospital_name: str
    hospital_type: str
    address: str
    locality: str
    city: str
    district: str
    phone: str
    emergency_available: bool
    distance_km: Optional[float] = None
    bed_summary: Optional[str] = None
    bed_category: Optional[str] = None
    available_beds: Optional[int] = None


class AssistantDoctorResult(BaseModel):
    result_type: Literal["doctor"] = "doctor"
    id: int
    full_name: str
    specialization: str
    qualifications: str
    experience_years: int
    hospital_id: int
    hospital_name: Optional[str] = None
    hospital_city: Optional[str] = None
    consultation_type: str
    languages: str
    consultation_fee: int


AssistantResultItem = Union[AssistantHospitalResult, AssistantDoctorResult]


class AssistantAction(BaseModel):
    """Predefined safe frontend navigation action (never arbitrary URLs)."""

    type: SafeActionType
    label: str
    target_id: Optional[int] = None


class AssistantChatResponse(BaseModel):
    """Structured response from the VaidyaX navigation assistant."""

    reply: str
    language: AssistantLanguage
    intent: AssistantIntent
    conversation_id: str
    urgency: UrgencyLevel = "normal"
    results: List[AssistantResultItem] = []
    actions: List[AssistantAction] = []
    data_disclaimer: str = DATA_DISCLAIMER
