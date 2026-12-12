from typing import List, Literal, Optional

from pydantic import BaseModel, Field

EmergencyLanguage = Literal["en", "hi", "or"]

EmergencyCategory = Literal[
    "CHEST_PAIN",
    "BREATHING_DIFFICULTY",
    "STROKE_SIGNS",
    "SEVERE_BLEEDING",
    "UNCONSCIOUS_SEIZURE",
    "OTHER",
]

EMERGENCY_SAFETY_DISCLAIMER = (
    "User-reported emergency summary for communication purposes only. "
    "VaidyaX is not an emergency medical service, does not diagnose conditions, "
    "and does not dispatch ambulances. Call 112 immediately for emergencies in India."
)


class EmergencySummaryRequest(BaseModel):
    """Input payload for structured emergency communication summary extraction."""

    description: str = Field(..., min_length=3, max_length=1200)
    category: Optional[EmergencyCategory] = None
    language: EmergencyLanguage = "en"


class GeminiEmergencyExtraction(BaseModel):
    """Strict schema enforced on Gemini structured output (non-diagnostic)."""

    reported_category: EmergencyCategory = "OTHER"
    person_affected: Optional[str] = Field(default=None, max_length=120)
    reported_symptoms: List[str] = Field(default_factory=list, max_length=8)
    approximate_location: Optional[str] = Field(default=None, max_length=200)
    additional_information: Optional[str] = Field(default=None, max_length=400)
    missing_information: List[str] = Field(default_factory=list, max_length=6)


class EmergencySummaryResponse(BaseModel):
    """Validated user-reviewable emergency communication summary."""

    reported_category: EmergencyCategory
    language: EmergencyLanguage
    user_description: str
    person_affected: Optional[str] = None
    reported_symptoms: List[str] = Field(default_factory=list)
    approximate_location: Optional[str] = None
    additional_information: Optional[str] = None
    missing_information: List[str] = Field(default_factory=list)
    extraction_source: Literal["gemini", "deterministic_fallback"]
    ai_unavailable_reason: Optional[str] = None
    emergency_number: str = "112"
    safety_disclaimer: str = EMERGENCY_SAFETY_DISCLAIMER
