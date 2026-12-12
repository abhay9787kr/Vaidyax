# VaidyaX Intelligent SOS 2.0 — Architecture

SOS 2.0 unifies emergency safety guidance, condition analysis, Intelligent Care ML hospital ranking, active doctor & slot matching, atomic appointment booking, Leaflet/OSRM navigation, and bidirectional Gemini Live voice coordination inside `/patient/emergency` (and `/emergency`).

- **Backend Module**: `backend/app/modules/sos/` (`schemas.py`, `specialty_mapping.py`, `service.py`, `tool_execution_service.py`, `live_session_service.py`, `router.py`).
- **Frontend Components**: Two-panel workspace in `EmergencyDiscoveryPage.tsx` (`SosLivePanel.tsx` on the left + `HospitalDiscoveryPanel.tsx` and subcomponents on the right, with mobile `Assistant` / `Nearby Hospitals` tabs), `SosMatchedCarePanel.tsx`, `useGeminiLive.ts`, `useHospitalDiscovery.ts`, `sos.service.ts`.
- **Reused Infrastructure**: `IntelligentCareService`, `HospitalService`, `DoctorService`, `HospitalMap`, `useUserLocation`, `useHospitalRoute`, `useInventoryUpdates`, `ws_ticket_store`, and `appointments` (`HealthVault` + `DoctorAvailability`).
