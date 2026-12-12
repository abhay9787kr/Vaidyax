# VaidyaX SOS — Safety & Limitations

- **112 Helpline**: 112 is India's national emergency response number. Clicking **Call 112 Now** triggers a `tel:112` link handled by your device and carrier; desktop browsers without calling support must dial 112 from a phone.
- **No Ambulance Dispatch**: VaidyaX does not dispatch ambulances, contact hospitals automatically, or send SMS/WhatsApp alerts.
- **No Clinical Diagnosis or Triage**: The five quick-action categories and structured summaries organize user-reported observations only and are never medical diagnoses or severity assessments.
- **Gemini Fallback**: AI extraction is optional; if Gemini is unavailable or rate-limited, a deterministic summary is generated automatically.
- **Voice Recognition**: Browser `SpeechRecognition` support varies by browser and OS across English, Hindi, and Odia; text input is always available.
- **Location Sharing**: Explicit opt-in only; coordinates stay in the browser and are never sent to Gemini.
- **Synthetic Hospitals**: Nearby hospital records and bed counts are synthetic demonstration data and do not represent verified real-time hospital capacity.
