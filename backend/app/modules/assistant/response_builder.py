from typing import List

from app.modules.assistant.schemas import (
    AssistantAction,
    AssistantLanguage,
)

EMERGENCY_TEXT: dict[AssistantLanguage, str] = {
    "en": (
        "If this is a medical emergency, please call 112 (India's national emergency number) "
        "immediately or go to the nearest hospital emergency department. Do not wait to chat. "
        "You can open Emergency Discovery below to view nearby demonstration hospital details."
    ),
    "hi": (
        "यदि यह एक चिकित्सा आपातकाल है, तो कृपया तुरंत 112 (राष्ट्रीय आपातकालीन नंबर) पर कॉल करें "
        "या निकटतम अस्पताल के आपातकालीन विभाग में जाएं। चैट में समय न गंवाएं। "
        "आप नीचे इमरजेंसी डिस्कवरी खोलकर निकटतम डेमो अस्पतालों की जानकारी देख सकते हैं।"
    ),
    "or": (
        "ଯଦି ଏହା ଏକ ଜରୁରୀକାଳୀନ ସ୍ୱାସ୍ଥ୍ୟ ପରିସ୍ଥିତି, ଦୟାକରି ତୁରନ୍ତ 112 (ଜାତୀୟ ଜରୁରୀକାଳୀନ ନମ୍ବର) କୁ କଲ୍ କରନ୍ତୁ "
        "କିମ୍ବା ନିକଟତମ ହସ୍ପିଟାଲ୍‌ର ଜରୁରୀକାଳୀନ ବିଭାଗକୁ ଯାଆନ୍ତୁ। ଚାଟ୍‌ରେ ବିଳମ୍ବ କରନ୍ତୁ ନାହିଁ। "
        "ତଳେ ଥିବା ଏମର୍ଜେନ୍ସି ଡିସ୍କଭରି ଖୋଲି ନିକଟତମ ଡେମୋ ହସ୍ପିଟାଲ୍ ଦେଖିପାରିବେ।"
    ),
}

MEDICAL_BOUNDARY_TEXT: dict[AssistantLanguage, str] = {
    "en": (
        "I am VaidyaX's healthcare navigation assistant, not a doctor. I cannot diagnose conditions, "
        "prescribe medication, or recommend dosages. Please consult a qualified healthcare professional. "
        "I can help you find a specialist doctor or nearby hospital."
    ),
    "hi": (
        "मैं VaidyaX का हेल्थकेयर नेविगेशन सहायक हूँ, डॉक्टर नहीं। मैं किसी बीमारी का निदान नहीं कर सकता "
        "और न ही दवा या खुराक की सलाह दे सकता हूँ। कृपया किसी योग्य डॉक्टर से परामर्श लें। "
        "मैं आपको सही विशेषज्ञ डॉक्टर या नजदीकी अस्पताल खोजने में मदद कर सकता हूँ।"
    ),
    "or": (
        "ମୁଁ VaidyaX ର ହେଲ୍ଥକେୟାର ନେଭିଗେସନ୍ ସହାୟକ, ଡାକ୍ତର ନୁହେଁ। ମୁଁ ରୋଗ ନିର୍ଣ୍ଣୟ କିମ୍ବା ଔଷଧ ପରାମର୍ଶ ଦେଇପାରିବି ନାହିଁ। "
        "ଦୟାକରି ଜଣେ ଯୋଗ୍ୟ ଡାକ୍ତରଙ୍କ ସହ ପରାମର୍ଶ କରନ୍ତୁ। ମୁଁ ଆପଣଙ୍କୁ ବିଶେଷଜ୍ଞ ଡାକ୍ତର କିମ୍ବା ନିକଟତମ ହସ୍ପିଟାଲ୍ ଖୋଜିବାରେ ସାହାଯ୍ୟ କରିପାରିବି।"
    ),
}

ASK_LOCATION_TEXT: dict[AssistantLanguage, str] = {
    "en": "Please tell me which Odisha city or district you are looking in (for example: Bhubaneswar, Cuttack, Puri, Rourkela, or Sambalpur).",
    "hi": "कृपया बताएं कि आप ओडिशा के किस शहर या जिले में खोज रहे हैं (जैसे: भुवनेश्वर, कटक, पुरी, राउरकेला, या संबलपुर)।",
    "or": "ଦୟାକରି ଆପଣ ଓଡ଼ିଶାର କେଉଁ ସହର କିମ୍ବା ଜିଲ୍ଲାରେ ଖୋଜୁଛନ୍ତି କୁହନ୍ତୁ (ଯେପରିକି: ଭୁବନେଶ୍ୱର, କଟକ, ପୁରୀ, ରାଉରକେଲା, କିମ୍ବା ସମ୍ବଲପୁର)।",
}

HELP_TEXT: dict[AssistantLanguage, str] = {
    "en": (
        "I can help you find synthetic demonstration hospitals, check simulated General or ICU bed "
        "availability, discover specialist doctors, and navigate your medical records and consent settings."
    ),
    "hi": (
        "मैं आपको डेमो अस्पताल खोजने, सिम्युलेटेड जनरल या ICU बेड की स्थिति देखने, "
        "विशेषज्ञ डॉक्टर खोजने और मेडिकल रिकॉर्ड व कंसेंट सेटिंग्स तक पहुँचने में मदद कर सकता हूँ।"
    ),
    "or": (
        "ମୁଁ ଆପଣଙ୍କୁ ଡେମୋ ହସ୍ପିଟାଲ୍ ଖୋଜିବା, ସିମୁଲେଟେଡ୍ ଜେନେରାଲ୍ କିମ୍ବା ICU ବେଡ୍ ଦେଖିବା, "
        "ବିଶେଷଜ୍ଞ ଡାକ୍ତର ଖୋଜିବା ଏବଂ ମେଡିକାଲ୍ ରେକର୍ଡ ଓ କନସେଣ୍ଟ ସେଟିଂସ୍‌କୁ ଯିବାରେ ସାହାଯ୍ୟ କରିପାରିବି।"
    ),
}

UNRELATED_TEXT: dict[AssistantLanguage, str] = {
    "en": "I can only assist with VaidyaX healthcare coordination — finding hospitals, bed availability, doctors, medical records, and consent sharing.",
    "hi": "मैं केवल VaidyaX हेल्थकेयर समन्वय — अस्पताल, बेड उपलब्धता, डॉक्टर, मेडिकल रिकॉर्ड और कंसेंट शेयरिंग में सहायता कर सकता हूँ।",
    "or": "ମୁଁ କେବଳ VaidyaX ସ୍ୱାସ୍ଥ୍ୟ ସେବା ସମନ୍ୱୟ — ହସ୍ପିଟାଲ୍, ବେଡ୍ ଉପଲବ୍ଧତା, ଡାକ୍ତର, ମେଡିକାଲ୍ ରେକର୍ଡ ଏବଂ କନସେଣ୍ଟ ସେୟାରିଂରେ ସାହାଯ୍ୟ କରିପାରିବି।",
}

NO_RESULTS_TEXT: dict[AssistantLanguage, str] = {
    "en": "No matching records were found in the demonstration dataset for your request. Try another city or broader criteria.",
    "hi": "आपके अनुरोध के लिए डेमो डेटासेट में कोई मिलान करने वाला रिकॉर्ड नहीं मिला। कृपया कोई दूसरा शहर या अन्य फ़िल्टर आज़माएं।",
    "or": "ଆପଣଙ୍କ ଅନୁରୋଧ ପାଇଁ ଡେମୋ ଡାଟାସେଟ୍‌ରେ କୌଣସି ମେଳ ଖାଉଥିବା ତଥ୍ୟ ମିଳିଲା ନାହିଁ। ଦୟାକରି ଅନ୍ୟ ସହର କିମ୍ବା ଫିଲ୍ଟର୍ ଚେଷ୍ଟା କରନ୍ତୁ।",
}


def navigation_actions_for_feature(target: str | None) -> List[AssistantAction]:
    if target == "emergency":
        return [AssistantAction(type="OPEN_EMERGENCY_DISCOVERY", label="Open Emergency Discovery")]
    if target == "records":
        return [AssistantAction(type="OPEN_MEDICAL_RECORDS", label="Open Medical Records")]
    if target == "consents":
        return [AssistantAction(type="OPEN_CONSENTS", label="Open Consent Management")]
    if target == "doctors":
        return [AssistantAction(type="OPEN_DOCTORS", label="Open Doctor Discovery")]
    return [AssistantAction(type="OPEN_HOSPITALS", label="Open Hospital Directory")]
