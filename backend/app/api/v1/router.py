from fastapi import APIRouter

from app.api.v1.endpoints import (
    auth,
    beds,
    consents,
    dashboard,
    doctors,
    health,
    hospitals,
    patients,
    records,
)
from app.modules.ambulance_grid.router import router as ambulance_grid_router
from app.modules.assistant.router import router as assistant_router
from app.modules.bookings.router import router as bookings_router
from app.modules.emergency.router import router as emergency_router
from app.modules.healthvault.router import router as healthvault_router
from app.modules.intelligent_care.router import router as intelligent_care_router
from app.modules.realtime.router import rest_router as realtime_rest_router
from app.modules.sos.router import router as sos_router

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(hospitals.router)
api_router.include_router(beds.router)
api_router.include_router(doctors.router)
api_router.include_router(patients.router)
api_router.include_router(records.router)
api_router.include_router(consents.router)
api_router.include_router(dashboard.router)
api_router.include_router(assistant_router)
api_router.include_router(realtime_rest_router)
api_router.include_router(sos_router)
api_router.include_router(intelligent_care_router)
api_router.include_router(bookings_router)
api_router.include_router(emergency_router)
api_router.include_router(healthvault_router)
api_router.include_router(ambulance_grid_router)
