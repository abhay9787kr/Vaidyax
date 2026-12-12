# VaidyaX Ambulance Grid — Architecture

## Core Principle
**NEAREST ≠ FASTEST. The objective is FASTEST APPROPRIATE CARE.**

## End-to-End Flow
1. **Intake**: Patient or SOS 2.0 submits an emergency request (`POST /api/v1/ambulance-incidents`) with explicit GPS consent or manual city fallback.
2. **Classification (`classification.py`)**: Deterministic mapping from 8 operational categories to required capabilities (`DEFIBRILLATOR`, `CARDIAC_MONITOR`, `VENTILATOR`, `NEONATAL_INCUBATOR`, etc.) and default priority.
3. **Dispatch (`dispatch_service.py`)**: Two-layer `AmbulanceDispatchService` enforces hard constraints (Layer A) and weighted scoring (Layer B) with OSRM road travel time on a proximity shortlist.
4. **Atomic Assignment**: Conditional SQL `UPDATE ambulances SET operational_status='ASSIGNED' WHERE id=:id AND operational_status='AVAILABLE'` prevents double allocation.
5. **Hospital Coordination (`hospital_coordination.py`)**: Reuses existing `Hospital`, `BedInventory`, and `Doctor` tables to rank destination hospitals without fabricating emergency department acceptance.
6. **Realtime Delivery (`realtime_events.py`, `realtime/manager.py`)**: Publishes `ambulance.*` events over `/ws/v1/inventory` using single-use WebSocket tickets.
7. **Frontend Synchronization**: TanStack Query invalidates `['ambulance-grid']`, `['driver-mission']`, and `['ambulance-incident-tracking']` on incoming events.
