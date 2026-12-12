# VaidyaX SOS 2.0 — Test Report

- **Backend (`backend/tests/test_sos_v2.py`)**:
  - `test_sos_analyze_all_categories_and_doctor_slots`: verifies all 5 emergency categories, 112 safety guidance, specialty mapping, and real DB hospital/doctor results.
  - `test_sos_concurrent_slot_booking_idempotency_and_cancellation`: verifies `patient_confirmed=False` rejection (`400`), 2-thread concurrent slot booking race (`[201, 409]`), idempotent retry, and slot release on cancellation.
  - `test_sos_gemini_live_gateway_auth_fallback_and_tool_validation`: verifies invalid WS ticket rejection, unknown tool rejection, and deterministic WS fallback when `GEMINI_API_KEY` is unconfigured.
- **Frontend (`frontend/src/features/emergency/__tests__/SosV2.test.tsx`)**:
  - Verifies SOS 2.0 matching panel, slot selection, explicit confirmation modal, `patient_confirmed: true` submission, booking reference display, and Gemini Live WebSocket states/transcripts/interrupt/text fallback.
- **Note**: Real upstream Gemini Live audio streaming was not run against a live Google API project (mocked/fallback tested locally). Live Chrome browser inspection was not run due to missing Chrome `DevToolsActivePort`.
