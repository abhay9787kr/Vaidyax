# VaidyaX SOS 2.0 — Known Limitations

1. All hospital, bed, doctor, and availability slot records are synthetic demonstration datasets.
2. Live upstream Gemini Live API (`GEMINI_LIVE_MODEL=gemini-3.8-live`, `GEMINI_LIVE_API_VERSION=v1alpha`) requires a valid `GEMINI_API_KEY` with Live API quota; without it, the gateway automatically uses deterministic text coordination.
3. Public OSRM routing does not include live traffic conditions.
4. VaidyaX does not dispatch ambulances, contact hospitals automatically, or provide clinical diagnosis.
5. Live microphone hardware capture in a physical Chrome browser and live PostgreSQL concurrency remain unverified in this automated headless environment.
