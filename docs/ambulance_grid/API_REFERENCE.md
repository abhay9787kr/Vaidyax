# VaidyaX Ambulance Grid — API Reference

All endpoints are mounted under `/api/v1` and require Bearer JWT authentication (`get_current_user`).

## Fleet Management
- `GET /api/v1/ambulances?mode={simulation|live}&status_filter=...` — Paginated fleet list.
- `GET /api/v1/ambulances/metrics?mode={simulation|live}` — Operational fleet & mission metrics.
- `GET /api/v1/ambulances/availability?mode={simulation|live}` — Available vehicles.
- `GET /api/v1/ambulances/{ambulance_id}` — Vehicle details.
- `POST /api/v1/ambulances` (`platform_admin`, `hospital_admin`) — Register vehicle & verified capabilities.
- `PATCH /api/v1/ambulances/{ambulance_id}` (`platform_admin`, `hospital_admin`) — Update status/hospital/active flag.

## Driver Operations (`role == "driver"`)
- `POST /api/v1/ambulances/driver/duty` — Set `OFF_DUTY`, `ON_DUTY`, `ON_MISSION`, or `BREAK`.
- `GET /api/v1/ambulances/driver/mission` — Current assigned vehicle and active mission.
- `POST /api/v1/ambulances/driver/accept` — Accept assigned mission (`DRIVER_ACCEPTED`).
- `POST /api/v1/ambulances/driver/reject` — Reject mission with reason & trigger reassignment.
- `POST /api/v1/ambulances/driver/location` — Submit GPS coordinates (with duplicate suppression).
- `POST /api/v1/ambulances/driver/status` — Progress mission state machine.

## Patient & Incident Operations
- `POST /api/v1/ambulance-incidents` — Create emergency request (requires `location_consent=true`).
- `GET /api/v1/ambulance-incidents?mode={simulation|live}` — List incidents (patients see only their own live requests).
- `GET /api/v1/ambulance-incidents/{incident_id}/tracking` — Live tracking, route polyline, and CareGrid hospital recommendations.
- `POST /api/v1/ambulance-incidents/{incident_id}/cancel` — Cancel active incident and release vehicle.

## Dispatch & Missions (`platform_admin`, `hospital_admin`)
- `POST /api/v1/ambulance-dispatch/{incident_id}/analyze` — Classification, candidate scores, and hospital recommendations.
- `GET /api/v1/ambulance-dispatch/{incident_id}/candidates` — Candidate list with eligibility reasons.
- `POST /api/v1/ambulance-dispatch/{incident_id}/assign` — Atomic assignment.
- `POST /api/v1/ambulance-dispatch/{incident_id}/reassign` — Reassign to another eligible vehicle.
- `GET /api/v1/ambulance-missions?mode={simulation|live}&active_only={bool}` — List missions.
- `POST /api/v1/ambulance-missions/{mission_id}/status` — Admin/hospital handover status transition.

## Simulation (`platform_admin`, `hospital_admin`)
- `GET /api/v1/ambulance-simulation/status`
- `POST /api/v1/ambulance-simulation/start`
- `POST /api/v1/ambulance-simulation/pause`
- `POST /api/v1/ambulance-simulation/resume`
- `POST /api/v1/ambulance-simulation/reset`
- `POST /api/v1/ambulance-simulation/speed` (`1 | 2 | 5 | 10`)
- `POST /api/v1/ambulance-simulation/generate-incident`
- `POST /api/v1/ambulance-simulation/clear-completed`
