from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.common import ApiResponse, PaginatedResponse, PaginationMeta
from app.schemas.doctor import (
    DoctorAvailabilityOut,
    DoctorWithHospitalOut,
    SpecialtyCountOut,
)
from app.services.doctor_service import DoctorService

router = APIRouter(prefix="/doctors", tags=["Doctors"])


@router.get(
    "",
    response_model=PaginatedResponse[DoctorWithHospitalOut],
    summary="List doctors with optional filters",
)
def list_doctors(
    specialization: Optional[str] = Query(default=None),
    hospital_id: Optional[int] = Query(default=None, ge=1),
    city: Optional[str] = Query(default=None),
    consultation_mode: Optional[str] = Query(default=None),
    availability_date: Optional[date] = Query(default=None),
    language: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[DoctorWithHospitalOut]:
    items, total = DoctorService(db).list_doctors(
        specialization=specialization,
        hospital_id=hospital_id,
        city=city,
        consultation_mode=consultation_mode,
        availability_date=availability_date,
        language=language,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )


@router.get(
    "/search",
    response_model=PaginatedResponse[DoctorWithHospitalOut],
    summary="Search and filter doctors",
)
def search_doctors(
    q: Optional[str] = Query(default=None, description="Search by name, specialty, qualifications, or hospital"),
    specialization: Optional[str] = Query(default=None),
    hospital_id: Optional[int] = Query(default=None, ge=1),
    city: Optional[str] = Query(default=None),
    consultation_mode: Optional[str] = Query(default=None),
    availability_date: Optional[date] = Query(default=None),
    language: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PaginatedResponse[DoctorWithHospitalOut]:
    items, total = DoctorService(db).list_doctors(
        q=q,
        specialization=specialization,
        hospital_id=hospital_id,
        city=city,
        consultation_mode=consultation_mode,
        availability_date=availability_date,
        language=language,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        data=items,
        pagination=PaginationMeta.from_counts(page, page_size, total),
    )


@router.get(
    "/specialties",
    response_model=ApiResponse[list[SpecialtyCountOut]],
    summary="List available medical specialties with doctor counts",
)
def list_specialties(db: Session = Depends(get_db)) -> ApiResponse[list[SpecialtyCountOut]]:
    specialties = DoctorService(db).list_specialties()
    return ApiResponse(data=specialties)


@router.get(
    "/{doctor_id}",
    response_model=ApiResponse[DoctorWithHospitalOut],
    summary="Get doctor profile details",
)
def get_doctor(doctor_id: int, db: Session = Depends(get_db)) -> ApiResponse[DoctorWithHospitalOut]:
    doctor = DoctorService(db).get_doctor(doctor_id)
    return ApiResponse(data=doctor)


@router.get(
    "/{doctor_id}/availability",
    response_model=ApiResponse[list[DoctorAvailabilityOut]],
    summary="Get doctor availability schedule",
)
def get_doctor_availability(
    doctor_id: int,
    availability_date: Optional[date] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> ApiResponse[list[DoctorAvailabilityOut]]:
    slots = DoctorService(db).get_doctor_availability(
        doctor_id,
        availability_date=availability_date,
        availability_status=status_filter,
    )
    return ApiResponse(data=slots)
