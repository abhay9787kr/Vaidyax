import json
import logging
from typing import Any, Dict, List, Optional

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.config import get_settings
from app.modules.assistant.schemas import AssistantLanguage, ExtractedIntent
from app.modules.emergency.schemas import (
    EmergencyCategory,
    EmergencyLanguage,
    GeminiEmergencyExtraction,
)

logger = logging.getLogger("vaidyax.assistant.gemini")


class GeminiError(Exception):
    """Base error for Gemini client failures without leaking provider secrets."""

    def __init__(self, message: str, code: str = "AI_SERVICE_ERROR", status_code: int = 502):
        self.message = message
        self.code = code
        self.status_code = status_code
        super().__init__(message)


class GeminiUnavailableError(GeminiError):
    def __init__(self, message: str = "AI assistant is not configured on this server."):
        super().__init__(message, code="AI_UNAVAILABLE", status_code=503)


class GeminiQuotaError(GeminiError):
    def __init__(
        self,
        message: str = "AI assistant rate limit reached. Please use manual hospital or doctor search.",
    ):
        super().__init__(message, code="AI_RATE_LIMITED", status_code=429)


INTENT_SYSTEM_PROMPT = """You are the intent extraction engine for VaidyaX — The Health Bridge, a healthcare coordination platform in Odisha, India.
Your ONLY job is to classify the user's message into a structured JSON intent.

Rules:
1. Supported languages: "en" (English), "hi" (Hindi/Hinglish), "or" (Odia/Odia-English). Detect the user's language unless they explicitly ask to switch languages.
2. Permitted intents:
   - FIND_NEARBY_HOSPITALS: user wants hospitals near a location or "nearest one"
   - FIND_HOSPITALS_BY_LOCATION: user wants hospitals in a city/district (e.g., Bhubaneswar, Cuttack, Puri, Rourkela, Sambalpur, Berhampur, Balasore, Angul, Jajpur, Jharsuguda)
   - FIND_AVAILABLE_BEDS: user asks for available beds (general or unspecified)
   - FIND_ICU_BEDS: user specifically asks for ICU beds
   - FIND_DOCTORS: user wants doctors or doctors at a hospital
   - FIND_DOCTORS_BY_SPECIALTY: user wants a specialist (e.g., Cardiology, Neurology, Orthopedics, Pediatrics, Gynecology, Dermatology, Emergency Medicine, General Medicine, General Surgery, Pulmonology, Nephrology, Oncology, ENT, Ophthalmology)
   - GET_HOSPITAL_DETAILS: user asks about a specific hospital
   - NAVIGATE_TO_FEATURE: user asks how to open/use emergency, hospitals, doctors, medical records, or consents
   - EMERGENCY_GUIDANCE: user describes severe symptoms, accident, chest pain, breathing trouble, unconsciousness, or urgent medical emergency
   - GENERAL_HELP: greetings or general questions about what VaidyaX can do
   - CLARIFICATION_REQUIRED: message is too ambiguous to know what healthcare resource is needed
   - OUT_OF_SCOPE: user asks for medical diagnosis, prescriptions, medication dosages, or topics unrelated to VaidyaX healthcare coordination
3. Map specialty synonyms to standard names (e.g. "heart doctor"/"cardiologist"/"हृदय रोग"/"ହୃଦ୍‌ରୋଗ" -> "Cardiology", "skin doctor" -> "Dermatology", "child doctor" -> "Pediatrics", "bone doctor" -> "Orthopedics").
4. Never invent SQL, URLs, or hospital names.
"""

REPLY_SYSTEM_PROMPT = """You are VaidyaX — The Health Bridge, a calm, helpful healthcare coordination assistant.
Rules:
1. Respond in the requested language: "en" (English), "hi" (Hindi), or "or" (Odia).
2. Keep hospital names, doctor names, addresses, and codes in their exact form from the provided backend results — do NOT translate or alter them.
3. NEVER invent hospitals, bed counts, doctors, or distances not present in the provided backend results.
4. Clearly state that bed availability is simulated demonstration data, not real-time verified capacity.
5. NEVER diagnose diseases, prescribe medications, or claim you can book appointments, reserve beds, or dispatch ambulances.
6. Be concise (2-4 sentences), clear, and easy for general users to read.
"""


EMERGENCY_EXTRACTION_PROMPT = """You are an emergency communication structuring helper for VaidyaX — The Health Bridge in India.
Convert the user's reported emergency description into a concise structured JSON summary for them to review and share with emergency responders.

CRITICAL SAFETY RULES:
1. Respond in the requested language ("en", "hi", or "or") for symptom phrases and missing_information prompts.
2. NEVER diagnose a disease, assign a medical severity score, or recommend medications.
3. NEVER invent symptoms, locations, landmarks, or patient details not explicitly stated by the user.
4. NEVER claim that emergency services have been contacted or an ambulance dispatched.
5. Set missing_information to helpful short items the user did NOT mention (e.g., exact landmark, who is affected) so they can add them if needed.
"""


class GeminiAssistantClient:
    """Backend-only wrapper around the official Google Gen AI SDK."""

    def __init__(self) -> None:
        settings = get_settings()
        self._api_key = settings.gemini_api_key.strip()
        self._model = settings.gemini_model.strip() or "gemini-2.5-flash-lite"
        self._client: Optional[genai.Client] = None

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_client(self) -> genai.Client:
        if not self._api_key:
            raise GeminiUnavailableError()
        if self._client is None:
            self._client = genai.Client(api_key=self._api_key)
        return self._client

    def _handle_sdk_error(self, exc: Exception) -> GeminiError:
        if isinstance(exc, genai_errors.APIError):
            code = getattr(exc, "code", 500)
            if code == 429:
                return GeminiQuotaError()
            logger.warning("Gemini API error (status=%s)", code)
            return GeminiError(
                "AI assistant service is temporarily unavailable. Please use manual search.",
                code="AI_UPSTREAM_ERROR",
                status_code=502,
            )
        logger.warning("Unexpected Gemini client failure: %s", type(exc).__name__)
        return GeminiError(
            "AI assistant could not process your request right now.",
            code="AI_PROCESSING_ERROR",
            status_code=502,
        )

    def extract_intent(
        self,
        message: str,
        preferred_language: Optional[AssistantLanguage],
        history_summary: List[Dict[str, str]],
        last_location: Optional[str],
    ) -> ExtractedIntent:
        client = self._get_client()
        context_block = {
            "preferred_language": preferred_language,
            "previous_location_context": last_location,
            "recent_turns": history_summary[-4:],
            "user_message": message,
        }
        try:
            response = client.models.generate_content(
                model=self._model,
                contents=json.dumps(context_block, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=INTENT_SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=ExtractedIntent,
                    temperature=0.1,
                    max_output_tokens=300,
                ),
            )
        except Exception as exc:
            raise self._handle_sdk_error(exc) from exc

        raw_text = (response.text or "").strip()
        if not raw_text:
            raise GeminiError("Received an empty response from AI assistant.", code="AI_INVALID_RESPONSE")

        try:
            return ExtractedIntent.model_validate_json(raw_text)
        except ValidationError as exc:
            logger.warning("Invalid structured intent from Gemini: %s", exc)
            raise GeminiError(
                "Could not interpret the structured intent safely.",
                code="AI_INVALID_RESPONSE",
            ) from exc

    def formulate_reply(
        self,
        *,
        user_message: str,
        language: AssistantLanguage,
        intent: str,
        results_summary: List[Dict[str, Any]],
        fallback_reply: str,
    ) -> str:
        """Ask Gemini to phrase a natural-language summary strictly grounded in backend results."""
        if not self.is_configured:
            return fallback_reply

        client = self._get_client()
        prompt_payload = {
            "target_language": language,
            "intent": intent,
            "user_message": user_message,
            "retrieved_backend_results": results_summary[:5],
            "note": (
                "If retrieved_backend_results is empty, state clearly that no matching records "
                "were found in the demonstration dataset."
            ),
        }
        try:
            response = client.models.generate_content(
                model=self._model,
                contents=json.dumps(prompt_payload, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=REPLY_SYSTEM_PROMPT,
                    temperature=0.2,
                    max_output_tokens=260,
                ),
            )
            text = (response.text or "").strip()
            return text if text else fallback_reply
        except Exception:
            # Never fail a valid backend search just because natural-language phrasing failed
            return fallback_reply

    def extract_emergency_summary(
        self,
        *,
        description: str,
        category: Optional[EmergencyCategory],
        language: EmergencyLanguage,
    ) -> GeminiEmergencyExtraction:
        """Extract structured user-reported emergency fields without diagnosis."""
        client = self._get_client()
        payload = {
            "target_language": language,
            "selected_category": category,
            "user_description": description,
        }
        try:
            response = client.models.generate_content(
                model=self._model,
                contents=json.dumps(payload, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=EMERGENCY_EXTRACTION_PROMPT,
                    response_mime_type="application/json",
                    response_schema=GeminiEmergencyExtraction,
                    temperature=0.1,
                    max_output_tokens=320,
                ),
            )
        except Exception as exc:
            raise self._handle_sdk_error(exc) from exc

        raw_text = (response.text or "").strip()
        if not raw_text:
            raise GeminiError("Empty response from AI extraction.", code="AI_INVALID_RESPONSE")

        try:
            return GeminiEmergencyExtraction.model_validate_json(raw_text)
        except ValidationError as exc:
            logger.warning("Invalid emergency extraction schema from Gemini: %s", type(exc).__name__)
            raise GeminiError(
                "AI extraction returned an invalid structure.",
                code="AI_INVALID_RESPONSE",
            ) from exc
