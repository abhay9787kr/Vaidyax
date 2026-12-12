# VaidyaX SOS — Emergency Coordination Architecture

## 1. Safety-First Design
VaidyaX SOS (`/emergency` and `/patient/emergency`) renders a deterministic emergency safety layer immediately on load—without waiting for authentication, Gemini, ML models, GPS permission, or hospital API responses:
- Prominent `tel:112` call action and desktop dialing instructions.
- Clear notice that VaidyaX does not replace emergency services, diagnose, or dispatch ambulances.

## 2. Multilingual & Voice Support
- `frontend/src/features/emergency/sos.i18n.ts` provides unified translations for **English (`en`)**, **Hindi (`hi`)**, and **Odia (`or`)** across headers, quick-action categories, safety guidance, voice controls, summary review, and location sharing.
- `frontend/src/features/emergency/useEmergencyVoice.ts` wraps `SpeechRecognition` / `webkitSpeechRecognition` with explicit user-initiated microphone access, editable transcript review, and graceful fallback to text input when unsupported or denied. Audio is never uploaded or stored.

## 3. Gemini Extraction & Deterministic Fallback
- `backend/app/modules/emergency/` reuses `GeminiAssistantClient` (`extract_emergency_summary`) with strict Pydantic validation (`GeminiEmergencyExtraction`) and rate limiting.
- If Gemini is unconfigured, times out, rate-limits, or returns invalid JSON, `summary_service.py` (`build_deterministic_emergency_summary`) and `buildClientFallbackSummary` ensure the emergency workflow never blocks.

## 4. Explicit Location & Hospital Integration
- Reuses `useUserLocation` (Phase 4/9) so location permission is requested only when the user clicks **Share My Current Location**, with a **Stop Sharing Location** control. Coordinates are never sent to Gemini or logged.
- Reuses `/api/v1/hospitals/nearby`, `HospitalMap`, `HospitalDetailModal`, and Phase 9 `/patient/navigation?hospitalId=...`.
