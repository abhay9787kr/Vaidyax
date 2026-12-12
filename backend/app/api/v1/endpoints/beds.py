from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import PaginatedResponse, PaginationMeta
from app.schemas.hospital import (
    SYNTHETIC_INVENTORY_DISCLAIMER,
    BedInventoryWithHospitalOut,
)
from app.services.hospital_service import HospitalService

router = APIRouter(prefix="/beds", tags=["Bed Inventory"])


@router.get(
    "",
    response_model=PaginatedResponse[BedInventoryWithHospitalOut],
    summary="Search bed inventory across hospitals",
)
def search_beds(
    hospital_id: Optional[int] = Query(default=None, ge=1),
    city: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    bed_category: Optional[str] = Query(default=None),
    availability_status: Optional[str] = Query(default=None),
    min_available_beds: Optional[int] = Query(default=None, ge=0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[BedInventoryWithHospitalOut]:
    items, total = HospitalService(db).search_beds(
        hospital_id=hospital_id,
        city=city,
        district=district,
        bed_category=bed_category,
        availability_status=availability_status,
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
    "/available",
    response_model=PaginatedResponse[BedInventoryWithHospitalOut],
    summary="Find available beds across hospitals",
)
def find_available_beds(
    bed_category: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    min_available_beds: int = Query(default=1, ge=1),
    emergency_available: Optional[bool] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[BedInventoryWithHospitalOut]:
    items, total = HospitalService(db).search_beds(
        city=city,
        district=district,
        bed_category=bed_category,
        min_available_beds=min_available_beds,
        emergency_available=emergency_available,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
        disclaimer=SYNTHETIC_INVENTORY_DISCLAIMER,
    )
