# Intelligent Care Engine — Feature Definitions

All 11 features in `FEATURE_NAMES` (`backend/app/modules/intelligent_care/feature_engineering.py`) are strictly operational and contain **no** patient PII, medical record contents, or protected demographic attributes.

| # | Feature | Range | Definition |
|---|---|---|---|
| 1 | `specialty_match` | `{0.0, 1.0}` | `1.0` if no specialty requested or at least 1 active doctor matches the requested specialty |
| 2 | `specialty_doctor_count_norm` | `[0.0, 1.0]` | `min(matching_active_doctors / 3.0, 1.0)` |
| 3 | `bed_category_match` | `{0.0, 1.0}` | `1.0` if no bed category requested or requested category has `available_beds > 0` |
| 4 | `available_beds_norm` | `[0.0, 1.0]` | `min(relevant_available_beds / 40.0, 1.0)` |
| 5 | `bed_availability_ratio` | `[0.0, 1.0]` | `relevant_available_beds / relevant_total_beds` |
| 6 | `hospital_capacity_norm` | `[0.0, 1.0]` | `min(total_hospital_beds / 250.0, 1.0)` |
| 7 | `distance_score` | `[0.0, 1.0]` | `max(0.0, 1.0 - distance_km / max_distance_km)` (`0.5` if no location) |
| 8 | `location_confidence` | `{0.4, 0.75, 1.0}` | `1.0` exact GPS, `0.75` Odisha city center, `0.4` no location |
| 9 | `emergency_capability_match` | `{0.0, 1.0}` | `1.0` if emergency not required or `hospital.emergency_available` is True |
| 10 | `availability_freshness` | `(0.0, 1.0]` | `exp(-hours_since_last_update / 72.0)` |
| 11 | `operational_status_score` | `{0.0, 0.5, 0.75, 1.0}` | `Operational=1.0`, `Emergency Only=0.75`, `Limited=0.5`, `Closed=0.0` |
