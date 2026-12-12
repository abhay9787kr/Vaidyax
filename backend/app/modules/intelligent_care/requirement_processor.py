import json
import logging
from typing import Dict, List, Optional, Tuple

from google import genai
from google.genai import types
from pydantic import ValidationError

from app.config import get_settings
from app.modules.intelligent_care.schemas import (
    AIExtractedRequirements,
    BedPreference,
    ParsedRequirements,
    PatientRequirementRequest,
)

logger = logging.getLogger("vaidyax.intelligent_care.processor")

CITY_COORDINATES: Dict[str, Tuple[float, float]] = {
    "bhubaneswar": (20.2961, 85.8245),
    "cuttack": (20.4625, 85.8830),
    "puri": (19.8135, 85.8312),
    "rourkela": (22.2604, 84.8536),
    "sambalpur": (21.4669, 83.9812),
    "berhampur": (19.3150, 84.7941),
    "balasore": (21.4934, 86.9135),
    "angul": (20.8409, 85.1012),
    "jajpur": (20.8378, 86.3377),
    "jharsuguda": (21.8554, 84.0062),
}

RED_FLAG_PATTERNS: List[Tuple[str, Tuple[str, ...]]] = [
    ("chest pain or discomfort", ("chest pain", "chest discomfort", "heart attack", "tightness in chest")),
    ("difficulty breathing", ("difficulty breathing", "shortness of breath", "cannot breathe", "can't breathe", "breathing trouble")),
    ("stroke warning signs", ("stroke", "face drooping", "slurred speech", "sudden weakness", "paralysis")),
    ("severe bleeding", ("severe bleeding", "heavy bleeding", "uncontrolled bleeding")),
    ("unconsciousness or seizure", ("unconscious", "passed out", "fainted", "seizure", "convulsion")),
]

SYMPTOM_TO_SPECIALTY: List[Tuple[str, Tuple[str, ...]]] = [
    ("Cardiology", ("chest", "heart", "cardiac", "palpitation", "bp", "blood pressure")),
    ("Pulmonology", ("breath", "asthma", "lung", "cough", "respiratory", "pneumonia")),
    ("Neurology", ("stroke", "headache", "migraine", "seizure", "nerve", "numbness", "dizziness")),
    ("Orthopedics", ("fracture", "bone", "joint", "knee", "back pain", "sprain", "trauma")),
    ("Pediatrics", ("child", "baby", "infant", "pediatric", "kid")),
    ("Gynecology", ("pregnancy", "maternity", "gynec", "obstetric", "labor")),
    ("Dermatology", ("skin", "rash", "allergy", "eczema")),
    ("ENT", ("ear", "nose", "throat", "sinus", "hearing")),
    ("Ophthalmology", ("eye", "vision", "blurry")),
    ("Nephrology", ("kidney", "renal", "dialysis")),
    ("Oncology", ("cancer", "tumor", "chemo")),
    ("Emergency Medicine", ("emergency", "accident", "trauma", "bleeding")),
    ("General Surgery", ("surgery", "appendix", "hernia")),
    ("General Medicine", ("fever", "infection", "diabetes", "weakness", "general")),
]

EXTRACTION_PROMPT = """Extract healthcare navigation preferences from the patient's text.
Return ONLY JSON matching the schema.
Rules:
- Do NOT diagnose the patient or prescribe treatment.
- Map specialty to one of: General Medicine, Cardiology, Neurology, Orthopedics, Pediatrics, Gynecology, Dermatology, Emergency Medicine, General Surgery, Pulmonology, Nephrology, Oncology, ENT, Ophthalmology.
- Map bed category to one of: General, ICU, Emergency, HDU, Pediatric ICU.
- Map location to an Odisha city if mentioned (e.g., Bhubaneswar, Cuttack, Puri, Rourkela, Sambalpur, Berhampur, Balasore, Angul, Jajpur, Jharsuguda).
"""


def detect_emergency_red_flags(req: PatientRequirementRequest) -> List[str]:
    """Deterministic red-flag detector executed before any AI or ML inference."""
    combined = " ".join(
        filter(None, [req.symptoms_text, req.known_condition, req.additional_notes])
    ).lower()
    flags: List[str] = []
    for label, keywords in RED_FLAG_PATTERNS:
        if any(kw in combined for kw in keywords):
            flags.append(label)
    if req.urgency == "emergency" and "urgent emergency request" not in flags:
        flags.append("explicit emergency urgency")
    return flags


def _extract_with_gemini(text: str) -> Optional[AIExtractedRequirements]:
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        return None

    model = settings.gemini_model.strip() or "gemini-3.5-flash-lite"
    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=model,
            contents=json.dumps({"patient_text": text[:600]}, ensure_ascii=False),
            config=types.GenerateContentConfig(
                system_instruction=EXTRACTION_PROMPT,
                response_mime_type="application/json",
                response_schema=AIExtractedRequirements,
                temperature=0.1,
                max_output_tokens=200,
            ),
        )
        raw = (response.text or "").strip()
        if not raw:
            return None
        return AIExtractedRequirements.model_validate_json(raw)
    except (ValidationError, Exception) as exc:
        logger.warning("Gemini requirement extraction skipped: %s", type(exc).__name__)
        return None


def _deterministic_specialty(text: str) -> Optional[str]:
    lowered = text.lower()
    for specialty, keywords in SYMPTOM_TO_SPECIALTY:
        if any(kw in lowered for kw in keywords):
            return specialty
    return None


def _deterministic_city(text: str) -> Optional[str]:
    lowered = text.lower()
    for city_key in CITY_COORDINATES:
        if city_key in lowered:
            return city_key.title()
    return None


def process_patient_requirements(
    req: PatientRequirementRequest,
    *,
    allow_ai_extraction: bool = True,
) -> ParsedRequirements:
    """Structure patient requirements with deterministic emergency safety and optional AI extraction."""
    red_flags = detect_emergency_red_flags(req)
    emergency_escalation = len(red_flags) > 0

    combined_text = " ".join(filter(None, [req.symptoms_text, req.known_condition]))
    ai_extracted: Optional[AIExtractedRequirements] = None
    if allow_ai_extraction and combined_text.strip() and not req.required_specialty:
        ai_extracted = _extract_with_gemini(combined_text)

    effective_specialty = (
        req.required_specialty
        or (ai_extracted.inferred_specialty if ai_extracted else None)
        or (_deterministic_specialty(combined_text) if combined_text.strip() else None)
    )

    effective_bed: Optional[BedPreference] = req.bed_category_preference
    if effective_bed is None and ai_extracted and ai_extracted.inferred_bed_category:
        effective_bed = ai_extracted.inferred_bed_category
    if effective_bed is None and (req.care_category == "icu" or emergency_escalation):
        effective_bed = "ICU" if req.care_category == "icu" else "Emergency"

    effective_city = (
        (req.preferred_location or "").strip()
        or (ai_extracted.inferred_location if ai_extracted else None)
        or (_deterministic_city(combined_text) if combined_text.strip() else None)
    )

    effective_coords: Optional[Tuple[float, float]] = None
    location_confidence = "none"
    if req.latitude is not None and req.longitude is not None:
        effective_coords = (req.latitude, req.longitude)
        location_confidence = "exact_coordinates"
    elif effective_city and effective_city.lower() in CITY_COORDINATES:
        effective_coords = CITY_COORDINATES[effective_city.lower()]
        location_confidence = "city_center"

    requires_emergency = (
        emergency_escalation
        or req.urgency in ("urgent", "emergency")
        or req.care_category in ("emergency", "icu")
        or effective_bed == "Emergency"
    )

    guidance = (
        "Potential emergency symptoms reported. Call 112 (India national emergency number) "
        "immediately or reach the nearest emergency department. VaidyaX does not diagnose or "
        "replace emergency medical care."
        if emergency_escalation
        else None
    )

    return ParsedRequirements(
        patient_reported={
            "symptoms_text": req.symptoms_text,
            "known_condition": req.known_condition,
            "required_specialty": req.required_specialty,
            "preferred_location": req.preferred_location,
            "care_category": req.care_category,
            "bed_category_preference": req.bed_category_preference,
            "urgency": req.urgency,
            "accessibility_required": req.accessibility_required,
        },
        ai_extracted=ai_extracted,
        used_ai_extraction=ai_extracted is not None,
        effective_specialty=effective_specialty,
        effective_bed_category=effective_bed,
        effective_city=effective_city,
        effective_coordinates=effective_coords,
        location_confidence=location_confidence,
        requires_emergency_capability=requires_emergency,
        emergency_escalation=emergency_escalation,
        emergency_red_flags=red_flags,
        emergency_guidance=guidance,
    )
