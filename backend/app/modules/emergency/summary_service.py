from typing import Optional

from app.modules.emergency.schemas import (
    EmergencyCategory,
    EmergencyLanguage,
    EmergencySummaryRequest,
    EmergencySummaryResponse,
)

CATEGORY_OBSERVATION_LABELS: dict[EmergencyLanguage, dict[EmergencyCategory, str]] = {
    "en": {
        "CHEST_PAIN": "Chest pain or suspected cardiac discomfort",
        "BREATHING_DIFFICULTY": "Breathing difficulty",
        "STROKE_SIGNS": "Possible stroke warning signs",
        "SEVERE_BLEEDING": "Severe bleeding",
        "UNCONSCIOUS_SEIZURE": "Unconsciousness or seizure",
        "OTHER": "Urgent medical situation reported by user",
    },
    "hi": {
        "CHEST_PAIN": "सीने में दर्द या हृदय संबंधी संभावित आपात स्थिति",
        "BREATHING_DIFFICULTY": "सांस लेने में कठिनाई",
        "STROKE_SIGNS": "स्ट्रोक के संभावित चेतावनी संकेत",
        "SEVERE_BLEEDING": "अत्यधिक रक्तस्राव",
        "UNCONSCIOUS_SEIZURE": "बेहोशी या दौरा पड़ना",
        "OTHER": "उपयोगकर्ता द्वारा बताई गई आपात स्थिति",
    },
    "or": {
        "CHEST_PAIN": "ଛାତିରେ ଯନ୍ତ୍ରଣା କିମ୍ବା ସମ୍ଭାବ୍ୟ ହୃଦ୍‌ଜନିତ ଜରୁରୀକାଳୀନ ସ୍ଥିତି",
        "BREATHING_DIFFICULTY": "ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ",
        "STROKE_SIGNS": "ଷ୍ଟ୍ରୋକ୍‌ର ସମ୍ଭାବ୍ୟ ସତର୍କତା ସଙ୍କେତ",
        "SEVERE_BLEEDING": "ଅତ୍ୟଧିକ ରକ୍ତସ୍ରାବ",
        "UNCONSCIOUS_SEIZURE": "ଅଚେତ ହେବା କିମ୍ବା ବାତ ମାରିବା",
        "OTHER": "ବ୍ୟବହାରକାରୀଙ୍କ ଦ୍ୱାରା ସୂଚିତ ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି",
    },
}

MISSING_PROMPTS: dict[EmergencyLanguage, tuple[str, str]] = {
    "en": (
        "Approximate location or nearby landmark",
        "Who is affected (self or another person)",
    ),
    "hi": (
        "अनुमानित स्थान या नजदीकी लैंडमार्क",
        "प्रभावित व्यक्ति (स्वयं या कोई अन्य)",
    ),
    "or": (
        "ଆନୁମାନିକ ସ୍ଥାନ କିମ୍ବା ନିକଟସ୍ଥ ପରିଚିତ ସ୍ଥାନ",
        "କିଏ ପ୍ରଭାବିତ (ନିଜେ କିମ୍ବା ଅନ୍ୟ କେହି)",
    ),
}


def build_deterministic_emergency_summary(
    request: EmergencySummaryRequest,
    *,
    ai_unavailable_reason: Optional[str] = None,
) -> EmergencySummaryResponse:
    """Create a safe deterministic emergency summary without AI or network dependencies."""
    category: EmergencyCategory = request.category or "OTHER"
    desc = request.description.strip()
    lang = request.language

    label = CATEGORY_OBSERVATION_LABELS[lang][category]
    loc_prompt, person_prompt = MISSING_PROMPTS[lang]

    return EmergencySummaryResponse(
        reported_category=category,
        language=lang,
        user_description=desc,
        person_affected=None,
        reported_symptoms=[label],
        approximate_location=None,
        additional_information=desc,
        missing_information=[loc_prompt, person_prompt],
        extraction_source="deterministic_fallback",
        ai_unavailable_reason=ai_unavailable_reason,
    )
