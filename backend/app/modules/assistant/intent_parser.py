import re
from typing import Dict, List, Optional

from app.modules.assistant.gemini_client import GeminiAssistantClient
from app.modules.assistant.schemas import AssistantLanguage, ExtractedIntent

EMERGENCY_KEYWORDS = (
    "chest pain",
    "heart attack",
    "cannot breathe",
    "can't breathe",
    "difficulty breathing",
    "shortness of breath",
    "unconscious",
    "severe bleeding",
    "heavy bleeding",
    "stroke",
    "seizure",
    "emergency",
    "accident",
    "112",
    "सीने में दर्द",
    "सांस",
    "बेहोश",
    "दुर्घटना",
    "ଆପାତକାଳୀନ",
    "ଛାତି ଯନ୍ତ୍ରଣା",
    "ନିଶ୍ୱାସ",
    "ଦୁର୍ଘଟଣା",
)

DIAGNOSIS_KEYWORDS = (
    "diagnose",
    "what disease",
    "which medicine",
    "prescribe",
    "dosage",
    "dose of",
    "what tablet",
    "should i take",
    "क्यों हो रहा",
    "दवाई बता",
    "कौन सी दवा",
    "ଔଷଧ",
    "ରୋଗ ନିର୍ଣ୍ଣୟ",
)

ODIA_CHAR_RE = re.compile(r"[\u0B00-\u0B7F]")
DEVANAGARI_CHAR_RE = re.compile(r"[\u0900-\u097F]")


def detect_script_language(text: str, fallback: AssistantLanguage = "en") -> AssistantLanguage:
    """Detect Odia or Hindi script when present, otherwise use preferred fallback."""
    if ODIA_CHAR_RE.search(text):
        return "or"
    if DEVANAGARI_CHAR_RE.search(text):
        return "hi"
    lowered = text.lower()
    if "in odia" in lowered or "odia" in lowered:
        return "or"
    if "in hindi" in lowered or "hindi" in lowered:
        return "hi"
    if "in english" in lowered:
        return "en"
    return fallback


def parse_user_intent(
    *,
    message: str,
    preferred_language: Optional[AssistantLanguage],
    history_summary: List[Dict[str, str]],
    last_location: Optional[str],
    last_specialty: Optional[str],
    gemini_client: GeminiAssistantClient,
) -> ExtractedIntent:
    """Apply safety pre-checks, then extract structured intent via Gemini."""
    effective_lang = detect_script_language(message, preferred_language or "en")
    lowered = message.lower()

    # 1. Immediate medical emergency check (never delay urgent action)
    if any(kw in lowered for kw in EMERGENCY_KEYWORDS):
        return ExtractedIntent(
            intent="EMERGENCY_GUIDANCE",
            language=effective_lang,
            location=last_location,
            urgency="emergency",
        )

    # 2. Immediate diagnosis/prescription safety boundary
    if any(kw in lowered for kw in DIAGNOSIS_KEYWORDS):
        return ExtractedIntent(
            intent="OUT_OF_SCOPE",
            language=effective_lang,
            urgency="normal",
            clarification="medical_advice_boundary",
        )

    # 3. Structured intent extraction via Gemini
    extracted = gemini_client.extract_intent(
        message=message,
        preferred_language=preferred_language,
        history_summary=history_summary,
        last_location=last_location,
    )

    # Preserve explicit user-selected language or script if user didn't ask to switch
    if preferred_language and not any(
        phrase in lowered for phrase in ("in odia", "in hindi", "in english")
    ):
        if ODIA_CHAR_RE.search(message):
            extracted.language = "or"
        elif DEVANAGARI_CHAR_RE.search(message):
            extracted.language = "hi"
        else:
            extracted.language = preferred_language

    # Carry forward conversation context for follow-ups
    if not extracted.location and last_location:
        if any(
            phrase in lowered
            for phrase in ("nearest", "icu", "another", "there", "nearby", "ନିକଟ", "पास", "बेहतर")
        ):
            extracted.location = last_location

    if not extracted.specialty and last_specialty and extracted.intent == "FIND_DOCTORS":
        extracted.specialty = last_specialty

    return extracted
