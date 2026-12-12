# VaidyaX SOS 2.0 — ML Matching Methodology

1. **Deterministic Safety & Specialty Layer (`specialty_mapping.py`)**: Maps the 5 emergency categories and symptom keywords to relevant specialties (`Cardiology`, `Pulmonology`, `Neurology`, `General Surgery`, `Emergency Medicine`, `General Medicine`) and sets immediate `112` guidance without waiting for ML or Gemini.
2. **Hard Eligibility & Capability Filtering**: Delegates to `IntelligentCareService` (`retrieve_eligible_candidates`) so operational status and required capabilities are enforced before ranking. Hospitals with full inpatient beds are not hidden from emergency navigation.
3. **Operational ML Ranking & Fallback**: Uses the Phase 7 scikit-learn model (`model_registry`) warmed at startup to estimate operational suitability alongside the transparent weighted baseline. If the ML artifact is missing, deterministic baseline ranking runs seamlessly.
4. **Doctor & Slot Retrieval**: Queries active `Doctor` records at ranked hospitals matching the resolved specialties and attaches real `Available` `DoctorAvailability` slots.
5. **Limitations**: Trained on synthetic Odisha facility data; never diagnoses diseases or claims clinical certainty.
