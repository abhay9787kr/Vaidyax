# Dispatch Engine Evaluation

## Methodology
The current CareGrid dispatch engine uses deterministic, rule-based Layer A hard constraints and Layer B weighted scoring. No separate ambulance ML model is claimed to be trained or validated; instead, deterministic explainable rules ensure predictable behavior under emergency conditions.

## Verified Evaluation Scenarios (`backend/tests/test_ambulance_grid.py`)
1. **Capability Enforcement**: Verified that `CARDIAC_EMERGENCY` excludes `BLS` vehicles lacking `DEFIBRILLATOR` and `CARDIAC_MONITOR`, selecting only eligible `ALS` or `ICU_CRITICAL` units.
2. **Double-Assignment Prevention**: Verified that attempting to assign an already-`ASSIGNED` vehicle to a second concurrent incident fails with `AMBULANCE_NOT_ELIGIBLE` (`409 Conflict`).
3. **Driver Rejection & Reassignment**: Verified that driver rejection marks the rejected mission `REJECTED`, frees the vehicle, and triggers `AmbulanceDispatchService.assign_ambulance` with `exclude_ambulance_ids` so a different eligible ambulance is assigned.
4. **OSRM Fallback**: Verified that setting `allow_external_osrm=False` falls back cleanly to `haversine_fallback` with interpolated route waypoints.
