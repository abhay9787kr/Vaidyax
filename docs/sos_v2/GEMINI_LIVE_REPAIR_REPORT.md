# VaidyaX — Gemini Live Two-Way Voice Assistant Repair Report

## 1. Failure Classification & Root Cause
- **Failure Classification**: API version mismatch (`v1beta` vs `v1alpha`) + outdated default model identifier (`gemini-2.5-flash-native-audio-preview-12-2025`).
- **API Surface**: VaidyaX uses the **Gemini Developer API** with `GEMINI_API_KEY` (`GOOGLE_CLOUD_PROJECT` and `GOOGLE_APPLICATION_CREDENTIALS` are not configured).
- **Exact Cause**: `google-genai 3.9.0` defaults `genai.Client(api_key=...)` to `v1beta`. On the Gemini Developer API, `gemini-3.8-live` is served on **`v1alpha`** (`types.HttpOptions(api_version="v1alpha")`). Attempting `v1beta` returned `HTTP 404` on WebSocket handshake (`bidiGenerateContent`).

## 2. Changes Implemented
- **Backend Configuration**:
  - Updated `backend/app/config.py` and `backend/.env.example`: set `GEMINI_LIVE_MODEL` default to `gemini-3.8-live` and added `GEMINI_LIVE_API_VERSION` default `v1alpha`.
- **Backend Live Session Gateway (`backend/app/modules/sos/live_session_service.py`)**:
  - Initialized `genai.Client(api_key=api_key, http_options=types.HttpOptions(api_version=settings.gemini_live_api_version))`.
  - Emits `{"type": "status", "state": "live", "model": settings.gemini_live_model}` upon Live session setup.
  - Wrapped `session.receive()` in a multi-turn loop so the session remains open across multiple conversational turns.
  - Added handling for `audio_stream_end` and `interrupt` frames while preserving deterministic fallback.
- **Frontend Hook & UI (`frontend/src/features/emergency/useGeminiLive.ts`, `SosLivePanel.tsx`)**:
  - Updated `LiveConnectionState` to explicit states (`idle`, `connecting`, `live`, `reconnecting`, `fallback`, `error`, `ended`) plus `voiceActivity` (`idle`, `listening`, `processing`, `speaking`, `interrupted`).
  - Added lazy playback `AudioContext` fallback, active `AudioBufferSourceNode` tracking so `Interrupt` stops audio playback immediately, and full audio resource cleanup on session end/fallback/unmount.
  - Updated `SosLivePanel.tsx` so `fallback` mode hides voice-only controls (`Mute Mic`, `Interrupt`), displays **Voice connection unavailable — Text Assistant Active**, keeps text messaging operational, and provides **Retry Voice Connection**.
- **Independent Verification Script**:
  - Added `backend/scripts/test_gemini_live.py` to test `gemini-3.8-live` (`v1alpha`) independently of the VaidyaX WebSocket.

## 3. Verification Results
- `backend/scripts/test_gemini_live.py`: Passed (received `226,562` bytes of PCM audio + output transcription, streamed `16,000` bytes of 16 kHz PCM16 audio, closed cleanly).
- End-to-end `WS /ws/v1/sos/live` with `TestClient`: Passed (`status: live`, received `152,640` bytes of Gemini audio + transcript, streamed PCM16 audio + `audio_stream_end`, closed cleanly).
- Automated backend and frontend test suites updated and verified.
