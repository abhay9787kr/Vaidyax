import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import status

from app.config import get_settings
from app.core.exceptions import AppException
from app.modules.assistant.gemini_client import GeminiAssistantClient, GeminiError
from app.modules.emergency.schemas import EmergencySummaryRequest, EmergencySummaryResponse
from app.modules.emergency.summary_service import build_deterministic_emergency_summary


class EmergencySummaryService:
    """Rate-limited emergency summary extraction with deterministic safety fallback."""

    _rate_lock = threading.Lock()
    _rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def __init__(self, gemini_client: GeminiAssistantClient | None = None) -> None:
        self.gemini = gemini_client or GeminiAssistantClient()
        self.settings = get_settings()

    def _enforce_rate_limit(self, client_key: str) -> None:
        limit = max(1, self.settings.assistant_rate_limit_per_minute)
        now = time.monotonic()
        cutoff = now - 60.0
        with self._rate_lock:
            bucket = self._rate_buckets[client_key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise AppException(
                    "Too many AI summary requests. Call 112 immediately for urgent emergencies or edit your summary manually.",
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    error_code="EMERGENCY_AI_RATE_LIMITED",
                )
            bucket.append(now)

    def generate_summary(
        self, request: EmergencySummaryRequest, *, client_key: str
    ) -> EmergencySummaryResponse:
        self._enforce_rate_limit(client_key)

        if not self.gemini.is_configured:
            return build_deterministic_emergency_summary(
                request,
                ai_unavailable_reason="AI extraction is not configured; using deterministic summary.",
            )

        try:
            extracted = self.gemini.extract_emergency_summary(
                description=request.description.strip(),
                category=request.category,
                language=request.language,
            )
            return EmergencySummaryResponse(
                reported_category=request.category or extracted.reported_category,
                language=request.language,
                user_description=request.description.strip(),
                person_affected=extracted.person_affected,
                reported_symptoms=extracted.reported_symptoms,
                approximate_location=extracted.approximate_location,
                additional_information=extracted.additional_information,
                missing_information=extracted.missing_information,
                extraction_source="gemini",
            )
        except GeminiError as exc:
            return build_deterministic_emergency_summary(
                request,
                ai_unavailable_reason=exc.message,
            )
        except Exception:
            return build_deterministic_emergency_summary(
                request,
                ai_unavailable_reason="AI extraction was unavailable; deterministic summary generated.",
            )
