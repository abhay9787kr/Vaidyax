# VaidyaX SOS 2.0 — Security & Privacy

- `GEMINI_API_KEY` is backend-only and never exposed to the browser.
- Gemini Live WebSocket requires a single-use 45s ticket from `POST /api/v1/realtime/ticket`.
- Gemini tools are strictly allowlisted (`ALLOWED_SOS_TOOLS`) and read-only; no raw SQL, arbitrary HTTP, or autonomous booking is permitted.
- Explicit patient confirmation (`patient_confirmed=True`) is enforced server-side on `POST /api/v1/sos/appointments`.
- Microphone and GPS permissions are requested only on explicit user action; raw audio is never stored on disk or in the database; medical records and patient PII are not sent to Gemini.
