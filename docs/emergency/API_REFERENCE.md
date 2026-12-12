# VaidyaX SOS — API Reference

## `POST /api/v1/emergency/summary`
- **Auth**: Public (does not require login so emergency guidance remains accessible; rate-limited per client IP using `ASSISTANT_RATE_LIMIT_PER_MINUTE`).
- **Request (`EmergencySummaryRequest`)**:
  - `description`: `string` (`3..1200` chars)
  - `category`: `Optional[CHEST_PAIN | BREATHING_DIFFICULTY | STROKE_SIGNS | SEVERE_BLEEDING | UNCONSCIOUS_SEIZURE | OTHER]`
  - `language`: `"en" | "hi" | "or"` (default `"en"`)
- **Response (`200 OK`, `ApiResponse[EmergencySummaryResponse]`)**:
  - `reported_category`, `language`, `user_description`, `person_affected`, `reported_symptoms`, `approximate_location`, `additional_information`, `missing_information`
  - `extraction_source`: `"gemini"` or `"deterministic_fallback"`
  - `ai_unavailable_reason`: `string | null`
  - `emergency_number`: `"112"`
  - `safety_disclaimer`: explicit non-diagnostic disclaimer
- **Privacy**: Does not persist descriptions to the database, does not retrieve medical records, and does not accept or log GPS coordinates.
