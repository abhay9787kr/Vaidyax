from datetime import datetime
from typing import Any, Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, Field, model_validator

from app.schemas.hospital import BedInventoryOut

CareCategory = Literal[
    "general",
    "emergency",
    "icu",
    "pediatric",
    "maternity",
    "surgical",
    "specialist",
]
BedPreference = Literal["General", "ICU", "Emergency", "HDU", "Pediatric ICU"]
UrgencyInput = Literal["routine", "urgent", "emergency"]

INTELLIGENT_CARE_DISCLAIMER = (
    "Synthetic demonstration data only. Suitability scores and ML operational estimates reflect "
    "simulated service-and-capacity matching, not medical diagnosis, treatment outcomes, or "
    "verified real-time hospital availability."
)


class PatientRequirementRequest(BaseModel):
    """Patient-reported healthcare requirements (structured and/or natural language)."""

    symptoms_text: Optional[str] = Field(default=None, max_length=1000)
    known_condition: Optional[str] = Field(default=None, max_length=250)
    required_specialty: Optional[str] = Field(default=None, max_length=100)
    preferred_location: Optional[str] = Field(default=None, max_length=100)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    care_category: Optional[CareCategory] = None
    bed_category_preference: Optional[BedPreference] = None
    urgency: UrgencyInput = "routine"
    accessibility_required: bool = False
    additional_notes: Optional[str] = Field(default=None, max_length=500)
    max_distance_km: float = Field(default=50.0, gt=0.0, le=200.0)
    limit: int = Field(default=10, ge=1, le=25)

    @model_validator(mode="after")
    def require_meaningful_input(self) -> "PatientRequirementRequest":
        has_clinical_input = any(
            [
                (self.symptoms_text or "").strip(),
                (self.known_condition or "").strip(),
                (self.required_specialty or "").strip(),
                self.care_category is not None,
                self.bed_category_preference is not None,
            ]
        )
        if not has_clinical_input:
            raise ValueError(
                "Please provide symptoms, a condition, a specialty, care category, or bed preference."
            )
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class AIExtractedRequirements(BaseModel):
    """Structured fields optionally extracted from free-text via Gemini."""

    inferred_specialty: Optional[str] = Field(default=None, max_length=100)
    inferred_bed_category: Optional[BedPreference] = None
    inferred_location: Optional[str] = Field(default=None, max_length=100)
    inferred_care_category: Optional[CareCategory] = None


class ParsedRequirements(BaseModel):
    """Explicit separation of patient-reported, AI-extracted, and effective routing fields."""

    patient_reported: Dict[str, Any]
    ai_extracted: Optional[AIExtractedRequirements] = None
    used_ai_extraction: bool = False
    effective_specialty: Optional[str] = None
    effective_bed_category: Optional[BedPreference] = None
    effective_city: Optional[str] = None
    effective_coordinates: Optional[Tuple[float, float]] = None
    location_confidence: str = "none"
    requires_emergency_capability: bool = False
    emergency_escalation: bool = False
    emergency_red_flags: List[str] = []
    emergency_guidance: Optional[str] = None


class HospitalRecommendationOut(BaseModel):
    """Ranked hospital recommendation grounded strictly in database records."""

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
    suitability_score: float = Field(ge=0.0, le=100.0)
    baseline_score: float = Field(ge=0.0, le=100.0)
    operational_probability: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    distance_km: Optional[float] = None
    matched_specialty: Optional[str] = None
    matching_doctor_count: int = 0
    bed_inventories: List[BedInventoryOut] = []
    availability_status: str
    match_reasons: List[str]
    limitations: List[str]
    data_source: Literal["synthetic_demo"] = "synthetic_demo"
    last_updated: datetime


class IntelligentCareResponse(BaseModel):
    """Response from POST /api/v1/intelligent-care/recommendations."""

    request_id: str
    parsed_requirements: ParsedRequirements
    emergency_escalation: bool
    recommendations: List[HospitalRecommendationOut]
    total_candidates_evaluated: int
    eligible_candidates: int
    model_version: str
    inference_mode: Literal["ml_plus_baseline", "deterministic_fallback"]
    data_freshness: Optional[datetime] = None
    disclaimer: str = INTELLIGENT_CARE_DISCLAIMER


class ModelInfoResponse(BaseModel):
    """Metadata and evaluation summary for the active Intelligent Care model."""

    model_name: str
    model_version: str
    model_type: str
    inference_mode: Literal["ml_plus_baseline", "deterministic_fallback"]
    target_definition: str
    training_dataset_description: str
    trained_at: Optional[str] = None
    evaluation_metrics: Dict[str, Any] = {}
    feature_names: List[str] = []
    disclaimer: str = INTELLIGENT_CARE_DISCLAIMER
