# City-Wide Simulation Engine (`AmbulanceSimulationService`)

## Isolation
All simulated vehicles (`SIM-AMB-001` through `SIM-AMB-024`), incidents, and missions carry `is_simulation=True` and `data_source="synthetic_demo"`. Live operations strictly query `is_simulation=False`.

## Movement & Lifecycle
1. `start` ensures active Bhubaneswar scenarios exist and launches an async 1-second tick loop.
2. Each new incident invokes the real `AmbulanceDispatchService` against the simulated fleet.
3. `step_once` advances active vehicles along OSRM road geometry (or deterministic 12-waypoint fallback) at `1x`, `2x`, `5x`, or `10x` speed.
4. Vehicles progress through `EN_ROUTE_TO_PICKUP` → `ARRIVED_AT_PICKUP` → `EN_ROUTE_TO_HOSPITAL` → `ARRIVED_AT_HOSPITAL` → `COMPLETED`, then return to `AVAILABLE`.
5. Each tick publishes `ambulance.simulation.tick` over `/ws/v1/inventory` so connected Command Centre clients stay synchronized.
