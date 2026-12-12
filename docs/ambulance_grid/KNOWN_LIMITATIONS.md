# Known Limitations

1. **Synthetic Fleet & Hospital Data**: All 32 ambulances, 8 driver accounts, hospital bed counts, and scenarios are synthetic demonstration records (`synthetic_demo`). They do not represent real-world ambulance partnerships or verified emergency department capacity.
2. **Public OSRM Routing**: Road distances and ETAs rely on the public OSRM service without live traffic data; when OSRM is unavailable, the system falls back to `haversine_fallback` (`1.32x` straight-line factor at `28 km/h`).
3. **Browser GPS Limitations**: Driver GPS tracking (`navigator.geolocation.watchPosition`) pauses if the mobile browser tab is backgrounded or the device screen locks.
4. **Single-Process WebSocket & Simulation Runtime**: `InventoryConnectionManager` and `AmbulanceSimulationService` run in-memory in a single FastAPI worker process; multi-worker deployments would require a shared pub/sub broker (e.g., Redis).
5. **Rule-Based Dispatch**: Dispatch scoring uses deterministic engineering weights (`0.40/0.25/0.15/0.10/0.10`) rather than a trained ambulance ML model.
