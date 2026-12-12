# CareGrid Dispatch Engine (`AmbulanceDispatchService`)

## Two-Layer Dispatch Architecture
### Layer A: Hard Eligibility Constraints
A vehicle is excluded before ranking if any of the following hold:
- `is_active` is `False`
- `operational_status != "AVAILABLE"`
- Vehicle is already linked to a non-terminal `AmbulanceMission`
- `is_simulation` does not match the incident's `is_simulation` namespace
- Missing GPS coordinates, or (for live vehicles) `last_location_update` is older than `600` seconds
- For live vehicles: assigned driver is missing or `duty_status != "ON_DUTY"`
- Any capability in `classification.required_capabilities` is not verified in `ambulance_capabilities`

### Layer B: Weighted Scoring (0–100)
Initial configurable engineering weights (not clinically validated weights):
- **Estimated Response Time (`0.40`)**: Normalized against a 35-minute ceiling using OSRM road duration (top 8 proximity shortlist) or haversine fallback (`1.32x` road factor, `28 km/h`).
- **Capability Fit (`0.25`)**: Baseline `0.65` for meeting required capabilities + `0.25` for preferred vehicle type + up to `0.10` for additional verified capabilities.
- **Operational Readiness (`0.15`)**: `1.0` when `AVAILABLE` and active.
- **GPS Freshness & Route Confidence (`0.10`)**: Linear decay over `600` seconds; `0.85x` multiplier when using haversine fallback.
- **Workload & Coordination (`0.10`)**: `0.9` for hospital-affiliated units, `0.7` otherwise.

Every assignment stores an explainable `assignment_reason` built directly from the evaluated fields and is protected by a conditional SQL `UPDATE`.
