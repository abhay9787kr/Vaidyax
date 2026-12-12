from typing import List, Optional, Tuple

from app.modules.emergency.schemas import EmergencyCategory, EmergencyLanguage
from app.modules.sos.schemas import SosSafetyGuidanceOut

CATEGORY_TO_SPECIALTIES: dict[EmergencyCategory, List[str]] = {
    "CHEST_PAIN": ["Cardiology", "Emergency Medicine", "General Medicine"],
    "BREATHING_DIFFICULTY": ["Pulmonology", "Emergency Medicine", "General Medicine"],
    "STROKE_SIGNS": ["Neurology", "Emergency Medicine", "General Medicine"],
    "SEVERE_BLEEDING": ["Emergency Medicine", "General Surgery", "General Medicine"],
    "UNCONSCIOUS_SEIZURE": ["Neurology", "Emergency Medicine", "General Medicine"],
    "OTHER": ["Emergency Medicine", "General Medicine"],
}

CATEGORY_TO_CARE_TYPE: dict[EmergencyCategory, str] = {
    "CHEST_PAIN": "emergency",
    "BREATHING_DIFFICULTY": "emergency",
    "STROKE_SIGNS": "emergency",
    "SEVERE_BLEEDING": "emergency",
    "UNCONSCIOUS_SEIZURE": "emergency",
    "OTHER": "urgent",
}

SAFETY_MESSAGES: dict[EmergencyLanguage, dict[EmergencyCategory, Tuple[str, str]]] = {
    "en": {
        "CHEST_PAIN": (
            "Possible cardiac emergency — Call 112 immediately",
            "Do not wait for an appointment if chest pain or discomfort is severe. Dial 112 from a phone immediately and help the person rest.",
        ),
        "BREATHING_DIFFICULTY": (
            "Breathing difficulty — Call 112 immediately",
            "Severe shortness of breath requires immediate emergency assessment. Dial 112 now and keep the person upright if comfortable.",
        ),
        "STROKE_SIGNS": (
            "Possible stroke warning signs — Call 112 immediately",
            "Time is critical for stroke symptoms. Dial 112 immediately and note when symptoms were first noticed.",
        ),
        "SEVERE_BLEEDING": (
            "Severe bleeding — Call 112 immediately",
            "Severe bleeding requires urgent emergency care. Dial 112 immediately and follow responder instructions.",
        ),
        "UNCONSCIOUS_SEIZURE": (
            "Unconsciousness or seizure — Call 112 immediately",
            "Dial 112 immediately. Keep the area clear of hazards and follow emergency responder instructions.",
        ),
        "OTHER": (
            "Emergency coordination guidance — 112 available",
            "If anyone is in immediate danger, call 112 directly. Below are nearby synthetic hospitals and doctors for coordination.",
        ),
    },
    "hi": {
        "CHEST_PAIN": (
            "संभावित हृदय आपात स्थिति — तुरंत 112 पर कॉल करें",
            "यदि सीने में दर्द गंभीर है तो अपॉइंटमेंट की प्रतीक्षा न करें। तुरंत 112 डायल करें।",
        ),
        "BREATHING_DIFFICULTY": (
            "सांस लेने में कठिनाई — तुरंत 112 पर कॉल करें",
            "सांस लेने में गंभीर कठिनाई के लिए तत्काल आपातकालीन सहायता आवश्यक है। अभी 112 पर कॉल करें।",
        ),
        "STROKE_SIGNS": (
            "स्ट्रोक के संभावित संकेत — तुरंत 112 पर कॉल करें",
            "स्ट्रोक के लक्षणों में समय महत्वपूर्ण है। तुरंत 112 डायल करें।",
        ),
        "SEVERE_BLEEDING": (
            "अत्यधिक रक्तस्राव — तुरंत 112 पर कॉल करें",
            "तत्काल आपातकालीन देखभाल के लिए अभी 112 पर कॉल करें।",
        ),
        "UNCONSCIOUS_SEIZURE": (
            "बेहोशी या दौरा — तुरंत 112 पर कॉल करें",
            "तुरंत 112 डायल करें और आसपास की जगह सुरक्षित रखें।",
        ),
        "OTHER": (
            "आपातकालीन समन्वय मार्गदर्शन — 112 उपलब्ध",
            "यदि किसी को तत्काल खतरा है तो सीधे 112 पर कॉल करें।",
        ),
    },
    "or": {
        "CHEST_PAIN": (
            "ସମ୍ଭାବ୍ୟ ହୃଦ୍‌ଜନିତ ଜରୁରୀକାଳୀନ — ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ",
            "ଯଦି ଛାତି ଯନ୍ତ୍ରଣା ଗମ୍ଭୀର ଅଟେ, ଆପଏଣ୍ଟମେଣ୍ଟ ପାଇଁ ଅପେକ୍ଷା ନକରି ତୁରନ୍ତ 112 ଡାଏଲ୍ କରନ୍ତୁ।",
        ),
        "BREATHING_DIFFICULTY": (
            "ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ — ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ",
            "ନିଶ୍ୱାସ କଷ୍ଟ ପାଇଁ ତୁରନ୍ତ ଜରୁରୀକାଳୀନ ସହାୟତା ଆବଶ୍ୟକ। ଏବେ 112 କୁ କଲ୍ କରନ୍ତୁ।",
        ),
        "STROKE_SIGNS": (
            "ଷ୍ଟ୍ରୋକ୍‌ର ସମ୍ଭାବ୍ୟ ସଙ୍କେତ — ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ",
            "ଷ୍ଟ୍ରୋକ୍ ଲକ୍ଷଣରେ ସମୟ ଅତ୍ୟନ୍ତ ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ। ତୁରନ୍ତ 112 ଡାଏଲ୍ କରନ୍ତୁ।",
        ),
        "SEVERE_BLEEDING": (
            "ଅତ୍ୟଧିକ ରକ୍ତସ୍ରାବ — ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ",
            "ତୁରନ୍ତ ଜରୁରୀକାଳୀନ ଚିକିତ୍ସା ପାଇଁ ଏବେ 112 କୁ କଲ୍ କରନ୍ତୁ।",
        ),
        "UNCONSCIOUS_SEIZURE": (
            "ଅଚେତ ହେବା କିମ୍ବା ବାତ — ତୁରନ୍ତ 112 କୁ କଲ୍ କରନ୍ତୁ",
            "ତୁରନ୍ତ 112 ଡାଏଲ୍ କରନ୍ତୁ ଏବଂ ଆଖପାଖ ସ୍ଥାନ ସୁରକ୍ଷିତ ରଖନ୍ତୁ।",
        ),
        "OTHER": (
            "ଜରୁରୀକାଳୀନ ସହାୟତା — 112 ଉପଲବ୍ଧ",
            "ଯଦି କେହି ତୁରନ୍ତ ବିପଦରେ ଅଛନ୍ତି, ସିଧାସଳଖ 112 କୁ କଲ୍ କରନ୍ତୁ।",
        ),
    },
}


def resolve_specialties_and_guidance(
    category: Optional[EmergencyCategory],
    description: Optional[str],
    language: EmergencyLanguage,
) -> Tuple[EmergencyCategory, List[str], SosSafetyGuidanceOut]:
    """Deterministic emergency rule evaluation (never waits on Gemini or ML)."""
    resolved_cat: EmergencyCategory = category or "OTHER"
    if resolved_cat == "OTHER" and description:
        lower = description.lower()
        if any(k in lower for k in ("chest", "heart", "cardiac", "सीने", "ଛାତି")):
            resolved_cat = "CHEST_PAIN"
        elif any(k in lower for k in ("breath", "asthma", "suffocat", "सांस", "ନିଶ୍ୱାସ")):
            resolved_cat = "BREATHING_DIFFICULTY"
        elif any(k in lower for k in ("stroke", "slurred", "paralysis", "स्ट्रोक", "ଷ୍ଟ୍ରୋକ୍")):
            resolved_cat = "STROKE_SIGNS"
        elif any(k in lower for k in ("bleed", "hemorrhage", "blood", "रक्तस्राव", "ରକ୍ତସ୍ରାବ")):
            resolved_cat = "SEVERE_BLEEDING"
        elif any(k in lower for k in ("unconscious", "seizure", "faint", "बेहोश", "ଅଚେତ")):
            resolved_cat = "UNCONSCIOUS_SEIZURE"

    specialties = list(CATEGORY_TO_SPECIALTIES[resolved_cat])
    headline, guidance = SAFETY_MESSAGES[language][resolved_cat]
    urgent = resolved_cat != "OTHER"

    return (
        resolved_cat,
        specialties,
        SosSafetyGuidanceOut(
            urgent=urgent,
            headline=headline,
            guidance=guidance,
        ),
    )
