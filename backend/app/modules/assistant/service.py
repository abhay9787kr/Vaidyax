import threading
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Any, Deque, Dict, List, Optional

from fastapi import status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import AppException
from app.models.user import User
from app.modules.assistant.gemini_client import GeminiAssistantClient, GeminiError
from app.modules.assistant.intent_parser import parse_user_intent
from app.modules.assistant.response_builder import (
    ASK_LOCATION_TEXT,
    EMERGENCY_TEXT,
    HELP_TEXT,
    MEDICAL_BOUNDARY_TEXT,
    NO_RESULTS_TEXT,
    UNRELATED_TEXT,
    navigation_actions_for_feature,
)
from app.modules.assistant.schemas import (
    AssistantAction,
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantDoctorResult,
    AssistantHospitalResult,
    AssistantLanguage,
    AssistantResultItem,
    ExtractedIntent,
)
from app.services.doctor_service import DoctorService
from app.services.hospital_service import HospitalService

CITY_COORDINATES: Dict[str, tuple[float, float]] = {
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

MULTILINGUAL_CITY_ALIASES: Dict[str, str] = {
    "भुवनेश्वर": "Bhubaneswar",
    "ଭୁବନେଶ୍ୱର": "Bhubaneswar",
    "कटक": "Cuttack",
    "କଟକ": "Cuttack",
    "पुरी": "Puri",
    "ପୁରୀ": "Puri",
    "राउरकेला": "Rourkela",
    "ରାଉରକେଲା": "Rourkela",
    "संबलपुर": "Sambalpur",
    "ସମ୍ବଲପୁର": "Sambalpur",
    "बरहमपुर": "Berhampur",
    "ବ୍ରହ୍ମପୁର": "Berhampur",
    "बालासोर": "Balasore",
    "ବାଲେଶ୍ୱର": "Balasore",
    "अंगुल": "Angul",
    "ଅନୁଗୁଳ": "Angul",
    "जाजपुर": "Jajpur",
    "ଯାଜପୁର": "Jajpur",
    "झारसुगुड़ा": "Jharsuguda",
    "ଝାରସୁଗୁଡ଼ା": "Jharsuguda",
}

BED_TYPE_TO_CATEGORY: Dict[str, str] = {
    "general": "General",
    "icu": "ICU",
    "emergency": "Emergency",
    "hdu": "HDU",
    "pediatric_icu": "Pediatric ICU",
}

MAX_HISTORY_TURNS = 8
MAX_CONVERSATIONS = 500


@dataclass
class ConversationState:
    language: AssistantLanguage = "en"
    last_location: Optional[str] = None
    last_specialty: Optional[str] = None
    turns: List[Dict[str, str]] = field(default_factory=list)


class InMemoryConversationStore:
    """Bounded in-memory conversation context (non-sensitive navigation state only)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._store: Dict[str, ConversationState] = {}

    def get_or_create(self, conversation_id: Optional[str]) -> tuple[str, ConversationState]:
        cid = conversation_id or str(uuid.uuid4())
        with self._lock:
            if cid not in self._store:
                if len(self._store) >= MAX_CONVERSATIONS:
                    oldest_key = next(iter(self._store))
                    del self._store[oldest_key]
                self._store[cid] = ConversationState()
            return cid, self._store[cid]

    def append_turn(
        self,
        cid: str,
        *,
        user_msg: str,
        intent: str,
        language: AssistantLanguage,
        location: Optional[str],
        specialty: Optional[str],
    ) -> None:
        with self._lock:
            state = self._store.get(cid)
            if state is None:
                return
            state.language = language
            if location:
                state.last_location = location
            if specialty:
                state.last_specialty = specialty
            state.turns.append({"user": user_msg[:200], "intent": intent})
            if len(state.turns) > MAX_HISTORY_TURNS:
                state.turns = state.turns[-MAX_HISTORY_TURNS:]


class UserRateLimiter:
    """Simple per-user sliding-window rate limiter (60s window)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._requests: Dict[int, Deque[float]] = defaultdict(deque)

    def check(self, user_id: int, limit_per_minute: int) -> None:
        now = time.monotonic()
        with self._lock:
            bucket = self._requests[user_id]
            while bucket and now - bucket[0] > 60.0:
                bucket.popleft()
            if len(bucket) >= limit_per_minute:
                raise AppException(
                    "Too many assistant requests. Please wait a moment before sending another message.",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    error_code="ASSISTANT_RATE_LIMITED",
                )
            bucket.append(now)


_conversation_store = InMemoryConversationStore()
_rate_limiter = UserRateLimiter()


def _normalize_city(raw_location: Optional[str]) -> Optional[str]:
    if not raw_location:
        return None
    cleaned = raw_location.strip()
    if cleaned in MULTILINGUAL_CITY_ALIASES:
        return MULTILINGUAL_CITY_ALIASES[cleaned]
    for alias, canonical in MULTILINGUAL_CITY_ALIASES.items():
        if alias in cleaned:
            return canonical
    return cleaned


class AssistantService:
    """Orchestrates intent parsing, controlled backend tool execution, and grounded replies."""

    def __init__(
        self,
        db: Session,
        gemini_client: Optional[GeminiAssistantClient] = None,
    ) -> None:
        self.db = db
        self.hospitals = HospitalService(db)
        self.doctors = DoctorService(db)
        self.gemini = gemini_client or GeminiAssistantClient()

    def chat(
        self, payload: AssistantChatRequest, current_user: User
    ) -> AssistantChatResponse:
        settings = get_settings()
        _rate_limiter.check(current_user.id, settings.assistant_rate_limit_per_minute)

        cid, conv = _conversation_store.get_or_create(payload.conversation_id)
        preferred_lang: AssistantLanguage = payload.language or conv.language
        location_context = _normalize_city(payload.location_hint) or conv.last_location

        try:
            extracted = parse_user_intent(
                message=payload.message,
                preferred_language=preferred_lang,
                history_summary=conv.turns,
                last_location=location_context,
                last_specialty=conv.last_specialty,
                gemini_client=self.gemini,
            )
        except GeminiError as exc:
            raise AppException(
                exc.message,
                status_code=exc.status_code,
                error_code=exc.code,
            ) from exc

        extracted.location = _normalize_city(extracted.location)

        response = self._execute_intent(
            extracted=extracted,
            user_message=payload.message,
            conversation_id=cid,
            shared_coords=(
                (payload.shared_coordinates.latitude, payload.shared_coordinates.longitude)
                if payload.shared_coordinates
                else None
            ),
        )

        _conversation_store.append_turn(
            cid,
            user_msg=payload.message,
            intent=extracted.intent,
            language=response.language,
            location=extracted.location,
            specialty=extracted.specialty,
        )
        return response

    def _execute_intent(
        self,
        *,
        extracted: ExtractedIntent,
        user_message: str,
        conversation_id: str,
        shared_coords: Optional[tuple[float, float]],
    ) -> AssistantChatResponse:
        lang = extracted.language
        intent = extracted.intent

        if intent == "EMERGENCY_GUIDANCE":
            return AssistantChatResponse(
                reply=EMERGENCY_TEXT[lang],
                language=lang,
                intent=intent,
                conversation_id=conversation_id,
                urgency="emergency",
                results=[],
                actions=[
                    AssistantAction(
                        type="OPEN_EMERGENCY_DISCOVERY",
                        label="Open Emergency Hospital Map",
                    )
                ],
            )

        if intent == "OUT_OF_SCOPE":
            reply = (
                MEDICAL_BOUNDARY_TEXT[lang]
                if extracted.clarification == "medical_advice_boundary"
                else UNRELATED_TEXT[lang]
            )
            return AssistantChatResponse(
                reply=reply,
                language=lang,
                intent=intent,
                conversation_id=conversation_id,
                actions=[
                    AssistantAction(type="OPEN_DOCTORS", label="Browse Specialist Doctors")
                ],
            )

        if intent == "GENERAL_HELP":
            return AssistantChatResponse(
                reply=HELP_TEXT[lang],
                language=lang,
                intent=intent,
                conversation_id=conversation_id,
                actions=[
                    AssistantAction(type="OPEN_EMERGENCY_DISCOVERY", label="Emergency Map"),
                    AssistantAction(type="OPEN_DOCTORS", label="Find Doctors"),
                    AssistantAction(type="OPEN_MEDICAL_RECORDS", label="Medical Records"),
                ],
            )

        if intent == "NAVIGATE_TO_FEATURE":
            actions = navigation_actions_for_feature(extracted.feature_target)
            fallback = f"You can use {actions[0].label} directly from the link below."
            reply = self.gemini.formulate_reply(
                user_message=user_message,
                language=lang,
                intent=intent,
                results_summary=[{"action": actions[0].label}],
                fallback_reply=fallback,
            )
            return AssistantChatResponse(
                reply=reply,
                language=lang,
                intent=intent,
                conversation_id=conversation_id,
                actions=actions,
            )

        if intent == "CLARIFICATION_REQUIRED":
            return AssistantChatResponse(
                reply=extracted.clarification or ASK_LOCATION_TEXT[lang],
                language=lang,
                intent=intent,
                conversation_id=conversation_id,
            )

        if intent in (
            "FIND_NEARBY_HOSPITALS",
            "FIND_HOSPITALS_BY_LOCATION",
            "FIND_AVAILABLE_BEDS",
            "FIND_ICU_BEDS",
            "GET_HOSPITAL_DETAILS",
        ):
            return self._handle_hospital_query(
                extracted=extracted,
                user_message=user_message,
                conversation_id=conversation_id,
                shared_coords=shared_coords,
            )

        if intent in ("FIND_DOCTORS", "FIND_DOCTORS_BY_SPECIALTY"):
            return self._handle_doctor_query(
                extracted=extracted,
                user_message=user_message,
                conversation_id=conversation_id,
            )

        return AssistantChatResponse(
            reply=ASK_LOCATION_TEXT[lang],
            language=lang,
            intent="CLARIFICATION_REQUIRED",
            conversation_id=conversation_id,
        )

    def _handle_hospital_query(
        self,
        *,
        extracted: ExtractedIntent,
        user_message: str,
        conversation_id: str,
        shared_coords: Optional[tuple[float, float]],
    ) -> AssistantChatResponse:
        lang = extracted.language
        bed_cat = BED_TYPE_TO_CATEGORY.get(extracted.bed_type or "")
        if extracted.intent == "FIND_ICU_BEDS":
            bed_cat = "ICU"

        # If user asked for nearby hospitals without any location or shared coords, ask for city
        if (
            extracted.intent == "FIND_NEARBY_HOSPITALS"
            and not extracted.location
            and shared_coords is None
        ):
            return AssistantChatResponse(
                reply=ASK_LOCATION_TEXT[lang],
                language=lang,
                intent="CLARIFICATION_REQUIRED",
                conversation_id=conversation_id,
                actions=[
                    AssistantAction(
                        type="OPEN_EMERGENCY_DISCOVERY",
                        label="Open Emergency Map",
                    )
                ],
            )

        results: List[AssistantResultItem] = []
        actions: List[AssistantAction] = []
        summary_for_llm: List[Dict[str, Any]] = []

        # Prefer nearby Haversine search when shared_coords or a known Odisha city center is available
        city_key = (extracted.location or "").lower()
        coords = shared_coords or CITY_COORDINATES.get(city_key)

        if coords is not None and not extracted.hospital_name:
            nearby_items, _total = self.hospitals.find_nearby_hospitals(
                latitude=coords[0],
                longitude=coords[1],
                radius_km=35.0,
                bed_category=bed_cat,
                min_available_beds=1 if bed_cat or extracted.intent == "FIND_AVAILABLE_BEDS" else None,
                page=1,
                page_size=5,
            )
            for h in nearby_items:
                matching_bed = (
                    next((b for b in h.bed_inventories if b.bed_category == bed_cat), None)
                    if bed_cat
                    else (h.bed_inventories[0] if h.bed_inventories else None)
                )
                total_avail = sum(b.available_beds for b in h.bed_inventories)
                bed_summary = (
                    f"{matching_bed.bed_category}: {matching_bed.available_beds}/{matching_bed.total_beds} ({matching_bed.availability_status})"
                    if matching_bed
                    else f"{total_avail} simulated beds available"
                )
                results.append(
                    AssistantHospitalResult(
                        id=h.id,
                        hospital_name=h.hospital_name,
                        hospital_type=h.hospital_type,
                        address=h.address,
                        locality=h.locality,
                        city=h.city,
                        district=h.district,
                        phone=h.phone,
                        emergency_available=h.emergency_available,
                        distance_km=h.distance_km,
                        bed_summary=bed_summary,
                        bed_category=matching_bed.bed_category if matching_bed else None,
                        available_beds=matching_bed.available_beds if matching_bed else total_avail,
                    )
                )
                summary_for_llm.append(
                    {
                        "hospital_name": h.hospital_name,
                        "city": h.city,
                        "distance_km": h.distance_km,
                        "bed_summary": bed_summary,
                    }
                )
        else:
            hosp_items, _total = self.hospitals.list_hospitals(
                q=extracted.hospital_name,
                city=extracted.location,
                bed_category=bed_cat,
                min_available_beds=1 if bed_cat or extracted.intent == "FIND_AVAILABLE_BEDS" else None,
                page=1,
                page_size=5,
            )
            for h in hosp_items:
                results.append(
                    AssistantHospitalResult(
                        id=h.id,
                        hospital_name=h.hospital_name,
                        hospital_type=h.hospital_type,
                        address=h.address,
                        locality=h.locality,
                        city=h.city,
                        district=h.district,
                        phone=h.phone,
                        emergency_available=h.emergency_available,
                    )
                )
                summary_for_llm.append(
                    {
                        "hospital_name": h.hospital_name,
                        "city": h.city,
                        "locality": h.locality,
                        "emergency_available": h.emergency_available,
                    }
                )

        if not results:
            return AssistantChatResponse(
                reply=NO_RESULTS_TEXT[lang],
                language=lang,
                intent=extracted.intent,
                conversation_id=conversation_id,
                results=[],
                actions=[
                    AssistantAction(type="OPEN_HOSPITALS", label="Browse All Hospitals")
                ],
            )

        actions.append(
            AssistantAction(type="OPEN_EMERGENCY_DISCOVERY", label="Open Emergency Map")
        )
        if len(results) > 0:
            actions.append(
                AssistantAction(
                    type="OPEN_HOSPITAL",
                    label=f"View {results[0].hospital_name[:28]}",
                    target_id=results[0].id,
                )
            )

        fallback_reply = (
            f"Found {len(results)} synthetic demonstration hospital(s) matching your query. "
            "Bed counts shown are simulated."
        )
        reply = self.gemini.formulate_reply(
            user_message=user_message,
            language=lang,
            intent=extracted.intent,
            results_summary=summary_for_llm,
            fallback_reply=fallback_reply,
        )

        return AssistantChatResponse(
            reply=reply,
            language=lang,
            intent=extracted.intent,
            conversation_id=conversation_id,
            urgency=extracted.urgency,
            results=results,
            actions=actions,
        )

    def _handle_doctor_query(
        self,
        *,
        extracted: ExtractedIntent,
        user_message: str,
        conversation_id: str,
    ) -> AssistantChatResponse:
        lang = extracted.language
        docs, _total = self.doctors.list_doctors(
            q=extracted.doctor_name or extracted.hospital_name,
            specialization=extracted.specialty,
            city=extracted.location,
            page=1,
            page_size=5,
        )

        results: List[AssistantResultItem] = []
        summary_for_llm: List[Dict[str, Any]] = []
        for d in docs:
            results.append(
                AssistantDoctorResult(
                    id=d.id,
                    full_name=d.full_name,
                    specialization=d.specialization,
                    qualifications=d.qualifications,
                    experience_years=d.experience_years,
                    hospital_id=d.hospital_id,
                    hospital_name=d.hospital_name,
                    hospital_city=d.hospital_city,
                    consultation_type=d.consultation_type,
                    languages=d.languages,
                    consultation_fee=d.consultation_fee,
                )
            )
            summary_for_llm.append(
                {
                    "doctor_name": d.full_name,
                    "specialization": d.specialization,
                    "hospital": d.hospital_name,
                    "city": d.hospital_city,
                    "languages": d.languages,
                }
            )

        if not results:
            return AssistantChatResponse(
                reply=NO_RESULTS_TEXT[lang],
                language=lang,
                intent=extracted.intent,
                conversation_id=conversation_id,
                results=[],
                actions=[AssistantAction(type="OPEN_DOCTORS", label="Browse All Doctors")],
            )

        fallback_reply = (
            f"Found {len(results)} doctor(s) in the synthetic demonstration directory."
        )
        reply = self.gemini.formulate_reply(
            user_message=user_message,
            language=lang,
            intent=extracted.intent,
            results_summary=summary_for_llm,
            fallback_reply=fallback_reply,
        )

        return AssistantChatResponse(
            reply=reply,
            language=lang,
            intent=extracted.intent,
            conversation_id=conversation_id,
            results=results,
            actions=[
                AssistantAction(type="OPEN_DOCTORS", label="Open Doctor Discovery"),
                AssistantAction(
                    type="OPEN_DOCTOR",
                    label=f"View {results[0].full_name[:28]}",
                    target_id=results[0].id,
                ),
            ],
        )
