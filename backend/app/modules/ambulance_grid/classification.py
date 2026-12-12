"""Deterministic emergency-to-capability operational classification layer.

Maps patient-reported emergency categories to operational ambulance capability
requirements, default priorities, and relevant hospital specialties without
performing clinical diagnosis or using LLM triage.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List


CAPABILITY_CATALOG: Dict[str, str] = {
    "BASIC_LIFE_SUPPORT": "Basic Life Support (BLS)",
    "ADVANCED_LIFE_SUPPORT": "Advanced Life Support (ALS)",
    "CRITICAL_CARE": "Critical Care Transport",
    "OXYGEN_SUPPORT": "Medical Oxygen Supply",
    "DEFIBRILLATOR": "Automated External / Manual Defibrillator",
    "CARDIAC_MONITOR": "Multi-Parameter Cardiac Monitor",
    "VENTILATOR": "Portable ICU Ventilator",
    "STRETCHER": "Hydraulic Ambulance Stretcher",
    "TRAINED_EMT": "Trained Emergency Medical Technician",
    "NEONATAL_INCUBATOR": "Neonatal Transport Incubator",
}


@dataclass(frozen=True)
class EmergencyClassification:
    category_code: str
    label: str
    default_priority: str
    required_capabilities: List[str]
    preferred_ambulance_types: List[str]
    relevant_specialties: List[str]
    requires_icu_bed_preference: bool
    guidance_note: str


CLASSIFICATION_MATRIX: Dict[str, EmergencyClassification] = {
    "CRITICAL_EMERGENCY": EmergencyClassification(
        category_code="CRITICAL_EMERGENCY",
        label="Critical Emergency",
        default_priority="CRITICAL",
        required_capabilities=["ADVANCED_LIFE_SUPPORT", "OXYGEN_SUPPORT", "TRAINED_EMT"],
        preferred_ambulance_types=["ICU_CRITICAL", "ALS"],
        relevant_specialties=["Emergency Medicine", "Critical Care", "General Medicine"],
        requires_icu_bed_preference=True,
        guidance_note="Requires ALS/Critical Care equipped vehicle with oxygen and trained EMT.",
    ),
    "CARDIAC_EMERGENCY": EmergencyClassification(
        category_code="CARDIAC_EMERGENCY",
        label="Cardiac Emergency",
        default_priority="CRITICAL",
        required_capabilities=[
            "ADVANCED_LIFE_SUPPORT",
            "DEFIBRILLATOR",
            "CARDIAC_MONITOR",
            "OXYGEN_SUPPORT",
        ],
        preferred_ambulance_types=["ICU_CRITICAL", "ALS"],
        relevant_specialties=["Cardiology", "Emergency Medicine"],
        requires_icu_bed_preference=True,
        guidance_note="Requires cardiac monitor and defibrillator-equipped ALS/ICU ambulance.",
    ),
    "RESPIRATORY_EMERGENCY": EmergencyClassification(
        category_code="RESPIRATORY_EMERGENCY",
        label="Respiratory Emergency",
        default_priority="CRITICAL",
        required_capabilities=["ADVANCED_LIFE_SUPPORT", "OXYGEN_SUPPORT", "VENTILATOR"],
        preferred_ambulance_types=["ICU_CRITICAL", "ALS"],
        relevant_specialties=["Pulmonology", "Emergency Medicine", "General Medicine"],
        requires_icu_bed_preference=True,
        guidance_note="Requires oxygen support and ventilator-ready ICU/ALS ambulance.",
    ),
    "TRAUMA_INJURY": EmergencyClassification(
        category_code="TRAUMA_INJURY",
        label="Trauma & Severe Injury",
        default_priority="HIGH",
        required_capabilities=["BASIC_LIFE_SUPPORT", "STRETCHER", "OXYGEN_SUPPORT", "TRAINED_EMT"],
        preferred_ambulance_types=["ALS", "ICU_CRITICAL", "BLS"],
        relevant_specialties=["Orthopedics", "General Surgery", "Emergency Medicine"],
        requires_icu_bed_preference=False,
        guidance_note="Requires stretcher, oxygen, and trained EMT response.",
    ),
    "NEUROLOGICAL_EMERGENCY": EmergencyClassification(
        category_code="NEUROLOGICAL_EMERGENCY",
        label="Neurological Emergency",
        default_priority="CRITICAL",
        required_capabilities=["ADVANCED_LIFE_SUPPORT", "OXYGEN_SUPPORT", "CARDIAC_MONITOR"],
        preferred_ambulance_types=["ICU_CRITICAL", "ALS"],
        relevant_specialties=["Neurology", "Emergency Medicine"],
        requires_icu_bed_preference=True,
        guidance_note="Requires ALS/ICU ambulance for rapid stroke/neurological stabilization.",
    ),
    "GENERAL_EMERGENCY": EmergencyClassification(
        category_code="GENERAL_EMERGENCY",
        label="General Emergency Transport",
        default_priority="HIGH",
        required_capabilities=["BASIC_LIFE_SUPPORT", "STRETCHER", "OXYGEN_SUPPORT"],
        preferred_ambulance_types=["BLS", "ALS", "ICU_CRITICAL"],
        relevant_specialties=["Emergency Medicine", "General Medicine"],
        requires_icu_bed_preference=False,
        guidance_note="Standard emergency transport with BLS, oxygen, and stretcher.",
    ),
    "NON_CRITICAL_TRANSPORT": EmergencyClassification(
        category_code="NON_CRITICAL_TRANSPORT",
        label="Non-Critical Medical Transport",
        default_priority="MEDIUM",
        required_capabilities=["BASIC_LIFE_SUPPORT", "STRETCHER"],
        preferred_ambulance_types=["PATIENT_TRANSPORT", "BLS"],
        relevant_specialties=["General Medicine"],
        requires_icu_bed_preference=False,
        guidance_note="Scheduled or non-critical stretcher transport.",
    ),
    "SPECIAL_TRANSPORT": EmergencyClassification(
        category_code="SPECIAL_TRANSPORT",
        label="Special / Neonatal Transport",
        default_priority="HIGH",
        required_capabilities=["NEONATAL_INCUBATOR", "OXYGEN_SUPPORT", "TRAINED_EMT"],
        preferred_ambulance_types=["NEONATAL", "ICU_CRITICAL"],
        relevant_specialties=["Pediatrics", "Neonatology", "Obstetrics & Gynecology"],
        requires_icu_bed_preference=True,
        guidance_note="Requires specialized neonatal incubator and oxygen transport.",
    ),
}

ALIASES: Dict[str, str] = {
    "CHEST_PAIN": "CARDIAC_EMERGENCY",
    "CARDIAC": "CARDIAC_EMERGENCY",
    "ACCIDENT_TRAUMA": "TRAUMA_INJURY",
    "TRAUMA": "TRAUMA_INJURY",
    "BREATHING_DIFFICULTY": "RESPIRATORY_EMERGENCY",
    "RESPIRATORY": "RESPIRATORY_EMERGENCY",
    "MATERNITY": "SPECIAL_TRANSPORT",
    "NEONATAL": "SPECIAL_TRANSPORT",
    "STROKE": "NEUROLOGICAL_EMERGENCY",
    "NEUROLOGICAL": "NEUROLOGICAL_EMERGENCY",
    "FEVER_GENERAL": "GENERAL_EMERGENCY",
    "GENERAL": "GENERAL_EMERGENCY",
    "CRITICAL": "CRITICAL_EMERGENCY",
}


def classify_emergency_category(category: str, description: str | None = None) -> EmergencyClassification:
    """Deterministically classify an emergency request into operational capability needs."""
    normalized = (category or "GENERAL_EMERGENCY").strip().upper().replace(" ", "_")
    resolved = ALIASES.get(normalized, normalized)
    if resolved in CLASSIFICATION_MATRIX:
        return CLASSIFICATION_MATRIX[resolved]

    # Conservative keyword fallback on category/description only for operational routing
    text = f"{normalized} {(description or '').lower()}"
    if any(k in text for k in ("cardiac", "heart", "chest")):
        return CLASSIFICATION_MATRIX["CARDIAC_EMERGENCY"]
    if any(k in text for k in ("breath", "respir", "asthma", "oxygen")):
        return CLASSIFICATION_MATRIX["RESPIRATORY_EMERGENCY"]
    if any(k in text for k in ("neonat", "infant", "newborn", "matern")):
        return CLASSIFICATION_MATRIX["SPECIAL_TRANSPORT"]
    if any(k in text for k in ("stroke", "seizure", "unconscious", "neuro")):
        return CLASSIFICATION_MATRIX["NEUROLOGICAL_EMERGENCY"]
    if any(k in text for k in ("accident", "trauma", "bleed", "fracture", "burn")):
        return CLASSIFICATION_MATRIX["TRAUMA_INJURY"]
    return CLASSIFICATION_MATRIX["GENERAL_EMERGENCY"]
