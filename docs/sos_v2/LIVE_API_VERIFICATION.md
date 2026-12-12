# VaidyaX SOS 2.0 — Live API Verification Report

**Verification Date:** 2026-12-12  
**SDK:** `google-genai 3.9.0`  
**API Surface:** Gemini Developer API (`GEMINI_API_KEY`, backend environment only; never committed or exposed in frontend bundles).

## 1. Gemini Live WebSocket API (`client.aio.live.connect`)
- **Root Cause Resolved**: `google-genai 3.9.0` defaults `aio.live.connect` to `v1beta`, where `gemini-3.8-live` and `gemini-2.5-flash-native-audio-preview-12-2025` returned `HTTP 404`. Configuring `http_options=types.HttpOptions(api_version="v1alpha")` with `model="gemini-3.8-live"` connects to `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent` with `HTTP 101 Switching Protocols`.
- **Standalone Verification (`backend/scripts/test_gemini_live.py`)**:
  - `setupComplete` received cleanly.
  - Text turn returned **226,562 bytes** of PCM audio and `output_transcription`: `"Hello, I am VaidyaX SOS assistant and I am ready to assist you."`
  - Streamed **16,000 bytes** of 16 kHz PCM16 audio input + `audio_stream_end` and closed cleanly.
- **End-to-End VaidyaX Gateway Verification (`WS /ws/v1/sos/live`)**:
  - Authenticated via `POST /api/v1/auth/login` + single-use `POST /api/v1/realtime/ticket`.
  - Received initial gateway status: `{"type": "status", "state": "live", "model": "gemini-3.8-live"}`.
  - Sent text turn and received **152,640 bytes** of real Gemini audio + transcript `"I am ready to assist you with your healthcare coordination needs."`.
  - Streamed 16 kHz PCM16 audio + `audio_stream_end` + `close` cleanly.

## 2. Live Gemini Text & Structured Extraction Verification (`gemini-3.5-flash-lite`)
- **`POST /api/v1/emergency/summary`**: **HTTP 200 OK** (`extraction_source: "gemini"`, extracted `approximate_location: "Master Canteen, Bhubaneswar"`).
- **`POST /api/v1/assistant/chat`**: **HTTP 200 OK** (`intent: "FIND_ICU_BEDS"`, `results: 5` real database hospitals).

## 3. Conclusion
- Real bidirectional Gemini Live audio (`gemini-3.8-live` on `v1alpha`) and Gemini REST (`generateContent`) workflows are **verified live**.
- Deterministic text fallback remains verified when `GEMINI_API_KEY` is absent or upstream is unreachable.
