from typing import List, Optional, Tuple

from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.models.user import User
from app.repositories.hospital_repository import HospitalRepository
from app.schemas.hospital import (
    BedInventoryOut,
    BedInventoryUpdate,
    BedInventoryWithHospitalOut,
    HospitalDetailOut,
    HospitalSummaryOut,
    NearbyHospitalOut,
)
from app.utils.geo import haversine_km

VALID_BED_CATEGORIES = {"General", "ICU", "Emergency", "HDU", "Pediatric ICU"}


class HospitalService:
    """Business logic for hospital discovery and bed inventory management."""

    def __init__(self, db: Session) -> None:
        self.repo = HospitalRepository(db)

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
    ) -> Tuple[List[HospitalSummaryOut], int]:
        rows, total = self.repo.list_hospitals(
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
        return [HospitalSummaryOut.model_validate(h) for h in rows], total

    def get_hospital_detail(self, hospital_id: int) -> HospitalDetailOut:
        hospital = self.repo.get_by_id(hospital_id)
        if hospital is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )
        return HospitalDetailOut.model_validate(hospital)

    def get_hospital_beds(self, hospital_id: int) -> List[BedInventoryOut]:
        if self.repo.get_by_id(hospital_id) is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )
        beds = self.repo.get_hospital_beds(hospital_id)
        return [BedInventoryOut.model_validate(b) for b in beds]

    def find_nearby_hospitals(
        self,
        *,
        latitude: float,
        longitude: float,
        radius_km: float = 25.0,
        emergency_available: Optional[bool] = None,
        bed_category: Optional[str] = None,
        min_available_beds: Optional[int] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[NearbyHospitalOut], int]:
        candidates = self.repo.list_all_for_nearby(
            emergency_available=emergency_available,
            bed_category=bed_category,
            min_available_beds=min_available_beds,
        )
        within_radius: List[Tuple[float, object]] = []
        for hosp in candidates:
            dist = haversine_km(latitude, longitude, hosp.latitude, hosp.longitude)
            if dist <= radius_km:
                within_radius.append((dist, hosp))

        within_radius.sort(key=lambda item: (item[0], item[1].id))
        total = len(within_radius)
        start = (page - 1) * page_size
        page_slice = within_radius[start : start + page_size]

        results: List[NearbyHospitalOut] = []
        for dist, hosp in page_slice:
            base = HospitalSummaryOut.model_validate(hosp).model_dump()
            results.append(
                NearbyHospitalOut(
                    **base,
                    distance_km=dist,
                    bed_inventories=[BedInventoryOut.model_validate(b) for b in hosp.bed_inventories],
                )
            )
        return results, total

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
    ) -> Tuple[List[BedInventoryWithHospitalOut], int]:
        rows, total = self.repo.search_beds(
            hospital_id=hospital_id,
            city=city,
            district=district,
            bed_category=bed_category,
            availability_status=availability_status,
            min_available_beds=min_available_beds,
            emergency_available=emergency_available,
            page=page,
            page_size=page_size,
        )
        items = [
            BedInventoryWithHospitalOut(
                id=bed.id,
                hospital_id=bed.hospital_id,
                bed_category=bed.bed_category,
                total_beds=bed.total_beds,
                occupied_beds=bed.occupied_beds,
                available_beds=bed.available_beds,
                availability_status=bed.availability_status,
                last_updated=bed.last_updated,
                hospital_name=hosp.hospital_name,
                hospital_code=hosp.hospital_code,
                city=hosp.city,
                district=hosp.district,
                emergency_available=hosp.emergency_available,
            )
            for bed, hosp in rows
        ]
        return items, total

    def update_bed_inventory(
        self,
        hospital_id: int,
        bed_id: int,
        payload: BedInventoryUpdate,
        current_user: User,
    ) -> BedInventoryOut:
        if current_user.role == "hospital_admin" and current_user.hospital_id != hospital_id:
            raise AppException(
                "Hospital administrators can only update inventory for their own hospital.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="HOSPITAL_OWNERSHIP_REQUIRED",
            )

        hospital = self.repo.get_by_id(hospital_id)
        if hospital is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )

        bed = self.repo.get_bed_by_id(bed_id)
        if bed is None or bed.hospital_id != hospital_id:
            raise AppException(
                f"Bed inventory {bed_id} not found for hospital {hospital_id}.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="BED_INVENTORY_NOT_FOUND",
            )

        new_category = payload.bed_category if payload.bed_category is not None else bed.bed_category
        if new_category not in VALID_BED_CATEGORIES:
            raise AppException(
                f"Invalid bed_category '{new_category}'.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="INVALID_BED_CATEGORY",
            )

        new_total = payload.total_beds if payload.total_beds is not None else bed.total_beds
        new_occupied = payload.occupied_beds if payload.occupied_beds is not None else bed.occupied_beds

        if new_total < 0 or new_occupied < 0:
            raise AppException(
                "Bed counts cannot be negative.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="NEGATIVE_BED_COUNT",
            )
        if new_occupied + bed.reserved_beds > new_total:
            raise AppException(
                "occupied_beds + reserved_beds cannot exceed total_beds.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="INVALID_BED_OCCUPANCY",
            )

        new_available = new_total - new_occupied - bed.reserved_beds
        if new_available == 0:
            new_status = "Full"
        elif new_available <= max(2, int(new_total * 0.2)):
            new_status = "Limited"
        else:
            new_status = "Available"

        updated = self.repo.update_bed_inventory(
            bed,
            total_beds=new_total,
            occupied_beds=new_occupied,
            available_beds=new_available,
            availability_status=new_status,
            bed_category=new_category,
        )
        return BedInventoryOut.model_validate(updated)
