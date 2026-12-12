from datetime import date
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.doctor import Doctor
from app.models.doctor_availability import DoctorAvailability
from app.models.hospital import Hospital


class DoctorRepository:
    """Data access methods for Doctors and DoctorAvailability."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, doctor_id: int) -> Optional[Tuple[Doctor, Hospital]]:
        stmt = (
            select(Doctor, Hospital)
            .join(Hospital, Doctor.hospital_id == Hospital.id)
            .where(Doctor.id == doctor_id)
        )
        row = self.db.execute(stmt).first()
        return (row[0], row[1]) if row else None

    def get_by_user_id(self, user_id: int) -> Optional[Doctor]:
        return self.db.scalar(select(Doctor).where(Doctor.user_id == user_id))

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
    ) -> Tuple[List[Tuple[Doctor, Hospital]], int]:
        stmt = (
            select(Doctor, Hospital)
            .join(Hospital, Doctor.hospital_id == Hospital.id)
            .where(Doctor.is_active.is_(True))
        )
        count_stmt = (
            select(func.count(func.distinct(Doctor.id)))
            .select_from(Doctor)
            .join(Hospital, Doctor.hospital_id == Hospital.id)
            .where(Doctor.is_active.is_(True))
        )

        if consultation_mode is not None or availability_date is not None:
            stmt = stmt.join(DoctorAvailability, DoctorAvailability.doctor_id == Doctor.id)
            count_stmt = count_stmt.join(
                DoctorAvailability, DoctorAvailability.doctor_id == Doctor.id
            )
            if consultation_mode is not None:
                stmt = stmt.where(DoctorAvailability.consultation_mode == consultation_mode)
                count_stmt = count_stmt.where(
                    DoctorAvailability.consultation_mode == consultation_mode
                )
            if availability_date is not None:
                stmt = stmt.where(DoctorAvailability.availability_date == availability_date)
                count_stmt = count_stmt.where(
                    DoctorAvailability.availability_date == availability_date
                )

        filters = []
        if q:
            like_q = f"%{q.strip()}%"
            filters.append(
                or_(
                    Doctor.full_name.ilike(like_q),
                    Doctor.specialization.ilike(like_q),
                    Doctor.qualifications.ilike(like_q),
                    Doctor.doctor_code.ilike(like_q),
                    Hospital.hospital_name.ilike(like_q),
                )
            )
        if specialization:
            filters.append(Doctor.specialization.ilike(specialization.strip()))
        if hospital_id is not None:
            filters.append(Doctor.hospital_id == hospital_id)
        if city:
            filters.append(Hospital.city.ilike(city.strip()))
        if language:
            filters.append(Doctor.languages.ilike(f"%{language.strip()}%"))

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = self.db.scalar(count_stmt) or 0
        stmt = (
            stmt.distinct()
            .order_by(Doctor.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = [(row[0], row[1]) for row in self.db.execute(stmt).all()]
        return rows, total

    def list_specialties(self) -> List[Tuple[str, int]]:
        stmt = (
            select(Doctor.specialization, func.count(Doctor.id))
            .where(Doctor.is_active.is_(True))
            .group_by(Doctor.specialization)
            .order_by(Doctor.specialization.asc())
        )
        return [(row[0], int(row[1])) for row in self.db.execute(stmt).all()]

    def get_availability(
        self,
        doctor_id: int,
        *,
        availability_date: Optional[date] = None,
        availability_status: Optional[str] = None,
    ) -> List[DoctorAvailability]:
        stmt = select(DoctorAvailability).where(DoctorAvailability.doctor_id == doctor_id)
        if availability_date is not None:
            stmt = stmt.where(DoctorAvailability.availability_date == availability_date)
        if availability_status is not None:
            stmt = stmt.where(DoctorAvailability.availability_status == availability_status)
        stmt = stmt.order_by(
            DoctorAvailability.availability_date.asc(),
            DoctorAvailability.start_time.asc(),
        )
        return list(self.db.scalars(stmt).all())
