from datetime import date
from typing import List, Optional, Tuple

from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.repositories.doctor_repository import DoctorRepository
from app.schemas.doctor import (
    DoctorAvailabilityOut,
    DoctorOut,
    DoctorWithHospitalOut,
    SpecialtyCountOut,
)


class DoctorService:
    """Business logic for doctor discovery and availability queries."""

    def __init__(self, db: Session) -> None:
        self.repo = DoctorRepository(db)

    def list_doctors(
        self,
        *,
        q: Optional[str] = None,
        specialization: Optional[str] = None,
        hospital_id: Optional[int] = None,
        city: Optional[str] = None,
        consultation_mode: Optional[str] = None,
        availability_date: Optional[date] = None,
        language: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[DoctorWithHospitalOut], int]:
        rows, total = self.repo.list_doctors(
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
        items = [
            DoctorWithHospitalOut(
                **DoctorOut.model_validate(doc).model_dump(),
                hospital_name=hosp.hospital_name,
                hospital_city=hosp.city,
            )
            for doc, hosp in rows
        ]
        return items, total

    def get_doctor(self, doctor_id: int) -> DoctorWithHospitalOut:
        row = self.repo.get_by_id(doctor_id)
        if row is None:
            raise AppException(
                f"Doctor {doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )
        doc, hosp = row
        return DoctorWithHospitalOut(
            **DoctorOut.model_validate(doc).model_dump(),
            hospital_name=hosp.hospital_name,
            hospital_city=hosp.city,
        )

    def list_specialties(self) -> List[SpecialtyCountOut]:
        return [
            SpecialtyCountOut(specialization=spec, doctor_count=count)
            for spec, count in self.repo.list_specialties()
        ]

    def get_doctor_availability(
        self,
        doctor_id: int,
        *,
        availability_date: Optional[date] = None,
        availability_status: Optional[str] = None,
    ) -> List[DoctorAvailabilityOut]:
        if self.repo.get_by_id(doctor_id) is None:
            raise AppException(
                f"Doctor {doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )
        slots = self.repo.get_availability(
            doctor_id,
            availability_date=availability_date,
            availability_status=availability_status,
        )
        return [DoctorAvailabilityOut.model_validate(slot) for slot in slots]
