from datetime import datetime, timezone
from typing import Optional
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.core.exceptions import AppException
from app.database.session import get_db
from app.models.user import User
from app.modules.realtime.manager import inventory_manager
from app.modules.realtime.schemas import InventoryBedPayload, InventoryUpdatedEvent
from app.repositories.hospital_repository import HospitalRepository
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta
from app.schemas.doctor import DoctorOut
from app.schemas.hospital import (
    SYNTHETIC_INVENTORY_DISCLAIMER,
    BedInventoryOut,
    BedInventoryUpdate,
    HospitalDetailOut,
    HospitalSummaryOut,
    NearbyHospitalOut,
)
from app.services.hospital_service import HospitalService

router = APIRouter(prefix="/hospitals", tags=["Hospitals"])


@router.get(
    "",
    response_model=PaginatedResponse[HospitalSummaryOut],
    summary="List hospitals with optional filters",
)
def list_hospitals(
    city: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    hospital_type: Optional[str] = Query(default=None),
    emergency_available: Optional[bool] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[HospitalSummaryOut]:
    items, total = HospitalService(db).list_hospitals(
        city=city,
        district=district,
        hospital_type=hospital_type,
        emergency_available=emergency_available,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=SYNTHETIC_INVENTORY_DISCLAIMER,
    )


@router.get(
    "/search",
    response_model=PaginatedResponse[HospitalSummaryOut],
    summary="Search and filter hospitals",
)
def search_hospitals(
    q: Optional[str] = Query(default=None, description="Search by name, locality, city, district, or code"),
    city: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    hospital_type: Optional[str] = Query(default=None),
    emergency_available: Optional[bool] = Query(default=None),
    bed_category: Optional[str] = Query(default=None),
    min_available_beds: Optional[int] = Query(default=None, ge=0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[HospitalSummaryOut]:
    items, total = HospitalService(db).list_hospitals(
        q=q,
        city=city,
        district=district,
        hospital_type=hospital_type,
        emergency_available=emergency_available,
        bed_category=bed_category,
        min_available_beds=min_available_beds,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=SYNTHETIC_INVENTORY_DISCLAIMER,
    )


@router.get(
    "/nearby",
    response_model=PaginatedResponse[NearbyHospitalOut],
    summary="Discover nearby hospitals using Haversine straight-line distance",
)
def nearby_hospitals(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    radius_km: float = Query(default=25.0, gt=0.0, le=200.0),
    emergency_available: Optional[bool] = Query(default=None),
    bed_category: Optional[str] = Query(default=None),
    min_available_beds: Optional[int] = Query(default=None, ge=0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[NearbyHospitalOut]:
    items, total = HospitalService(db).find_nearby_hospitals(
        latitude=latitude,
        longitude=longitude,
        radius_km=radius_km,
        emergency_available=emergency_available,
        bed_category=bed_category,
        min_available_beds=min_available_beds,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=SYNTHETIC_INVENTORY_DISCLAIMER,
    )


@router.get(
    "/{hospital_id}",
    response_model=ApiResponse[HospitalDetailOut],
    summary="Get hospital details and bed inventory",
)
def get_hospital(hospital_id: int, db: Session = Depends(get_db)) -> ApiResponse[HospitalDetailOut]:
    detail = HospitalService(db).get_hospital_detail(hospital_id)
    return ApiResponse(data=detail)


@router.get(
    "/{hospital_id}/beds",
    response_model=ApiResponse[list[BedInventoryOut]],
    summary="Get bed inventory for a specific hospital",
)
def get_hospital_beds(
    hospital_id: int, db: Session = Depends(get_db)
) -> ApiResponse[list[BedInventoryOut]]:
    beds = HospitalService(db).get_hospital_beds(hospital_id)
    return ApiResponse(message=SYNTHETIC_INVENTORY_DISCLAIMER, data=beds)


@router.patch(
    "/{hospital_id}/beds/{bed_id}",
    response_model=ApiResponse[BedInventoryOut],
    summary="Update hospital bed inventory (hospital_admin or platform_admin)",
)
def update_hospital_bed(
    hospital_id: int,
    bed_id: int,
    payload: BedInventoryUpdate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_roles("hospital_admin", "platform_admin")),
    db: Session = Depends(get_db),
) -> ApiResponse[BedInventoryOut]:
    updated = HospitalService(db).update_bed_inventory(hospital_id, bed_id, payload, current_user)
    event = InventoryUpdatedEvent(
        event_id=str(uuid.uuid4()),
        timestamp=datetime.now(timezone.utc),
        hospital_id=hospital_id,
        bed_inventory=InventoryBedPayload(
            bed_id=updated.id,
            category=updated.bed_category,
            total_beds=updated.total_beds,
            occupied_beds=updated.occupied_beds,
            available_beds=updated.available_beds,
            availability_status=updated.availability_status,
            last_updated=updated.last_updated,
        ),
    )
    background_tasks.add_task(inventory_manager.broadcast_event, event)
    return ApiResponse(message="Bed inventory updated (synthetic demo data).", data=updated)


@router.get(
    "/{hospital_id}/doctors",
    response_model=PaginatedResponse[DoctorOut],
    summary="List doctors affiliated with a hospital",
)
def get_hospital_doctors(
    hospital_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[DoctorOut]:
    repo = HospitalRepository(db)
    if repo.get_by_id(hospital_id) is None:
        raise AppException(
            f"Hospital {hospital_id} not found.",
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="HOSPITAL_NOT_FOUND",
        )
    doctors, total = repo.get_hospital_doctors(hospital_id, page=page, page_size=page_size)
    return PaginatedResponse(
        data=[DoctorOut.model_validate(d) for d in doctors],
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )
