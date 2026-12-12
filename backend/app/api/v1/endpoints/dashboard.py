from typing import Any, Dict

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.session import get_db
from app.models import (
    BedInventory,
    ConsentGrant,
    Doctor,
    DoctorAvailability,
    Hospital,
    MedicalRecord,
    Patient,
)
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.doctor import DoctorOut
from app.schemas.hospital import BedInventoryOut, HospitalSummaryOut, SYNTHETIC_INVENTORY_DISCLAIMER

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get(
    "/summary",
    response_model=ApiResponse[Dict[str, Any]],
    summary="Get role-specific dashboard summary for the authenticated user",
)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ApiResponse[Dict[str, Any]]:
    role = current_user.role

    if role == "patient":
        patient = db.scalar(select(Patient).where(Patient.user_id == current_user.id))
        if patient is None:
            return ApiResponse(
                data={
                    "role": "patient",
                    "profile_complete": False,
                    "medical_record_count": 0,
                    "active_consent_count": 0,
                }
            )
        record_count = (
            db.scalar(
                select(func.count())
                .select_from(MedicalRecord)
                .where(MedicalRecord.patient_id == patient.id)
            )
            or 0
        )
        active_consents = (
            db.scalar(
                select(func.count())
                .select_from(ConsentGrant)
                .where(
                    ConsentGrant.patient_id == patient.id,
                    ConsentGrant.consent_status == "Active",
                )
            )
            or 0
        )
        return ApiResponse(
            data={
                "role": "patient",
                "profile_complete": True,
                "patient_id": patient.id,
                "city": patient.city,
                "blood_group": patient.blood_group,
                "medical_record_count": record_count,
                "active_consent_count": active_consents,
            }
        )

    if role == "doctor":
        doctor = db.scalar(select(Doctor).where(Doctor.user_id == current_user.id))
        if doctor is None:
            return ApiResponse(data={"role": "doctor", "profile_complete": False})
        hospital = db.get(Hospital, doctor.hospital_id)
        total_slots = (
            db.scalar(
                select(func.count())
                .select_from(DoctorAvailability)
                .where(DoctorAvailability.doctor_id == doctor.id)
            )
            or 0
        )
        available_slots = (
            db.scalar(
                select(func.count())
                .select_from(DoctorAvailability)
                .where(
                    DoctorAvailability.doctor_id == doctor.id,
                    DoctorAvailability.availability_status == "Available",
                )
            )
            or 0
        )
        return ApiResponse(
            data={
                "role": "doctor",
                "doctor_profile": DoctorOut.model_validate(doctor).model_dump(),
                "hospital": (
                    HospitalSummaryOut.model_validate(hospital).model_dump() if hospital else None
                ),
                "availability_summary": {
                    "total_slots": total_slots,
                    "available_slots": available_slots,
                },
            }
        )

    if role == "hospital_admin":
        hospital = (
            db.get(Hospital, current_user.hospital_id) if current_user.hospital_id else None
        )
        if hospital is None:
            return ApiResponse(
                data={"role": "hospital_admin", "hospital": None, "bed_categories": []}
            )
        beds = list(
            db.scalars(
                select(BedInventory).where(BedInventory.hospital_id == hospital.id)
            ).all()
        )
        total_beds = sum(b.total_beds for b in beds)
        occupied_beds = sum(b.occupied_beds for b in beds)
        available_beds = sum(b.available_beds for b in beds)
        last_update = max((b.last_updated for b in beds), default=None)
        return ApiResponse(
            data={
                "role": "hospital_admin",
                "hospital": HospitalSummaryOut.model_validate(hospital).model_dump(),
                "total_beds": total_beds,
                "occupied_beds": occupied_beds,
                "available_beds": available_beds,
                "bed_categories": [BedInventoryOut.model_validate(b).model_dump() for b in beds],
                "last_inventory_update": last_update.isoformat() if last_update else None,
                "data_notice": SYNTHETIC_INVENTORY_DISCLAIMER,
            }
        )

    # platform_admin
    total_hospitals = db.scalar(select(func.count()).select_from(Hospital)) or 0
    total_doctors = db.scalar(select(func.count()).select_from(Doctor)) or 0
    total_patients = db.scalar(select(func.count()).select_from(Patient)) or 0
    total_beds = db.scalar(select(func.coalesce(func.sum(BedInventory.total_beds), 0))) or 0
    total_available = (
        db.scalar(select(func.coalesce(func.sum(BedInventory.available_beds), 0))) or 0
    )
    return ApiResponse(
        data={
            "role": "platform_admin",
            "total_hospitals": total_hospitals,
            "total_doctors": total_doctors,
            "total_patients": total_patients,
            "total_bed_inventory": int(total_beds),
            "total_available_beds": int(total_available),
            "dataset_status": "synthetic_demonstration",
            "data_notice": SYNTHETIC_INVENTORY_DISCLAIMER,
        }
    )
