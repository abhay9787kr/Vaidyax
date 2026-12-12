# Security & Privacy Controls

1. **Authentication & RBAC**: All REST endpoints require Bearer JWT (`get_current_user`); administrative fleet, dispatch, and simulation endpoints enforce `require_roles("platform_admin", "hospital_admin")`. Driver endpoints enforce `require_roles("driver")`.
2. **Ownership Enforcement**:
   - Patients can only view or cancel their own live ambulance incidents (`requested_by_user_id`).
   - Drivers can only accept, reject, or progress missions assigned to their own `driver_id` (`FORBIDDEN_DRIVER_MISMATCH` otherwise).
3. **WebSocket Security**: `/ws/v1/inventory` uses short-lived single-use tickets (`POST /api/v1/realtime/ticket`); long-lived JWTs never appear in WebSocket URLs. Broadcasts are role-scoped via `ConnectionMeta`.
4. **Data Minimization**: Registration numbers, driver identities, and patient contact phones are omitted from non-authorized public/patient responses.
5. **Explicit Location Consent**: `POST /api/v1/ambulance-incidents` rejects requests where `location_consent` is `False`.
6. **Audit Trail**: Every incident creation, dispatch assignment, driver duty change, mission status transition, cancellation, and simulation completion is logged in `ambulance_audit_logs`.
