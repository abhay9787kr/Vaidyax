from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.bed_inventory import BedInventory
from app.models.doctor import Doctor
from app.models.hospital import Hospital


class HospitalRepository:
    """Data access methods for Hospitals and BedInventory."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, hospital_id: int) -> Optional[Hospital]:
        stmt = (
            select(Hospital)
            .options(selectinload(Hospital.bed_inventories))
            .where(Hospital.id == hospital_id)
        )
        return self.db.scalar(stmt)

    def list_hospitals(
        self,
        *,
        q: Optional[str] = None,
        city: Optional[str] = None,
        district: Optional[str] = None,
        hospital_type: Optional[str] = None,
        emergency_available: Optional[bool] = None,
        bed_category: Optional[str] = None,
        min_available_beds: Optional[int] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[Hospital], int]:
        stmt = select(Hospital)
        count_stmt = select(func.count(func.distinct(Hospital.id))).select_from(Hospital)

        if bed_category is not None or min_available_beds is not None:
            stmt = stmt.join(BedInventory, BedInventory.hospital_id == Hospital.id)
            count_stmt = count_stmt.join(BedInventory, BedInventory.hospital_id == Hospital.id)
            if bed_category is not None:
                stmt = stmt.where(BedInventory.bed_category == bed_category)
                count_stmt = count_stmt.where(BedInventory.bed_category == bed_category)
            if min_available_beds is not None:
                stmt = stmt.where(BedInventory.available_beds >= min_available_beds)
                count_stmt = count_stmt.where(BedInventory.available_beds >= min_available_beds)

        filters = []
        if q:
            like_q = f"%{q.strip()}%"
            filters.append(
                or_(
                    Hospital.hospital_name.ilike(like_q),
                    Hospital.locality.ilike(like_q),
                    Hospital.city.ilike(like_q),
                    Hospital.district.ilike(like_q),
                    Hospital.hospital_code.ilike(like_q),
                )
            )
        if city:
            filters.append(Hospital.city.ilike(city.strip()))
        if district:
            filters.append(Hospital.district.ilike(district.strip()))
        if hospital_type:
            filters.append(Hospital.hospital_type == hospital_type)
        if emergency_available is not None:
            filters.append(Hospital.emergency_available == emergency_available)

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = self.db.scalar(count_stmt) or 0
        stmt = (
            stmt.distinct()
            .order_by(Hospital.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = list(self.db.scalars(stmt).all())
        return rows, total

    def list_all_for_nearby(
        self,
        *,
        emergency_available: Optional[bool] = None,
        bed_category: Optional[str] = None,
        min_available_beds: Optional[int] = None,
    ) -> List[Hospital]:
        stmt = select(Hospital).options(selectinload(Hospital.bed_inventories))
        if bed_category is not None or min_available_beds is not None:
            stmt = stmt.join(BedInventory, BedInventory.hospital_id == Hospital.id)
            if bed_category is not None:
                stmt = stmt.where(BedInventory.bed_category == bed_category)
            if min_available_beds is not None:
                stmt = stmt.where(BedInventory.available_beds >= min_available_beds)
        if emergency_available is not None:
            stmt = stmt.where(Hospital.emergency_available == emergency_available)
        return list(self.db.scalars(stmt.distinct()).all())

    def get_hospital_beds(self, hospital_id: int) -> List[BedInventory]:
        stmt = (
            select(BedInventory)
            .where(BedInventory.hospital_id == hospital_id)
            .order_by(BedInventory.bed_category.asc())
        )
        return list(self.db.scalars(stmt).all())

    def get_bed_by_id(self, bed_id: int) -> Optional[BedInventory]:
        return self.db.get(BedInventory, bed_id)

    def get_hospital_doctors(
        self, hospital_id: int, page: int = 1, page_size: int = 20
    ) -> Tuple[List[Doctor], int]:
        count_stmt = (
            select(func.count())
            .select_from(Doctor)
            .where(Doctor.hospital_id == hospital_id, Doctor.is_active.is_(True))
        )
        total = self.db.scalar(count_stmt) or 0
        stmt = (
            select(Doctor)
            .where(Doctor.hospital_id == hospital_id, Doctor.is_active.is_(True))
            .order_by(Doctor.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def search_beds(
        self,
        *,
        hospital_id: Optional[int] = None,
        city: Optional[str] = None,
        district: Optional[str] = None,
        bed_category: Optional[str] = None,
        availability_status: Optional[str] = None,
        min_available_beds: Optional[int] = None,
        emergency_available: Optional[bool] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[Tuple[BedInventory, Hospital]], int]:
        stmt = select(BedInventory, Hospital).join(
            Hospital, BedInventory.hospital_id == Hospital.id
        )
        count_stmt = (
            select(func.count())
            .select_from(BedInventory)
            .join(Hospital, BedInventory.hospital_id == Hospital.id)
        )

        filters = []
        if hospital_id is not None:
            filters.append(BedInventory.hospital_id == hospital_id)
        if city:
            filters.append(Hospital.city.ilike(city.strip()))
        if district:
            filters.append(Hospital.district.ilike(district.strip()))
        if bed_category:
            filters.append(BedInventory.bed_category == bed_category)
        if availability_status:
            filters.append(BedInventory.availability_status == availability_status)
        if min_available_beds is not None:
            filters.append(BedInventory.available_beds >= min_available_beds)
        if emergency_available is not None:
            filters.append(Hospital.emergency_available == emergency_available)

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = self.db.scalar(count_stmt) or 0
        stmt = (
            stmt.order_by(BedInventory.available_beds.desc(), BedInventory.id.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = [(row[0], row[1]) for row in self.db.execute(stmt).all()]
        return rows, total

    def update_bed_inventory(
        self,
        bed: BedInventory,
        *,
        total_beds: int,
        occupied_beds: int,
        available_beds: int,
        availability_status: str,
        bed_category: str,
    ) -> BedInventory:
        bed.total_beds = total_beds
        bed.occupied_beds = occupied_beds
        bed.available_beds = available_beds
        bed.availability_status = availability_status
        bed.bed_category = bed_category
        bed.last_updated = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(bed)
        return bed
