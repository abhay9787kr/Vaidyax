from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.models.patient import Patient
from app.models.user import User
from app.repositories.patient_repository import PatientRepository
from app.schemas.patient import PatientProfileOut, PatientProfileUpdate


def _to_profile_out(patient: Patient) -> PatientProfileOut:
    return PatientProfileOut(
        id=patient.id,
        user_id=patient.user_id,
        full_name=patient.user.full_name,
        email=patient.user.email,
        phone=patient.user.phone,
        date_of_birth=patient.date_of_birth,
        gender=patient.gender,
        blood_group=patient.blood_group,
        emergency_contact=patient.emergency_contact,
        city=patient.city,
        state=patient.state,
        created_at=patient.created_at,
    )


class PatientService:
    """Business logic for patient profiles and ownership enforcement."""

    def __init__(self, db: Session) -> None:
        self.repo = PatientRepository(db)

    def get_own_profile(self, current_user: User) -> PatientProfileOut:
        patient = self.repo.get_by_user_id(current_user.id)
        if patient is None:
            raise AppException(
                "Patient profile not found for the authenticated user.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        return _to_profile_out(patient)

    def update_own_profile(
        self, current_user: User, payload: PatientProfileUpdate
    ) -> PatientProfileOut:
        patient = self.repo.get_by_user_id(current_user.id)
        if patient is None:
            raise AppException(
                "Patient profile not found for the authenticated user.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        updated = self.repo.update(
            patient,
            emergency_contact=payload.emergency_contact,
            city=payload.city,
            state=payload.state,
            blood_group=payload.blood_group,
        )
        return _to_profile_out(updated)

    def get_patient_by_id(self, patient_id: int, current_user: User) -> PatientProfileOut:
        patient = self.repo.get_by_id(patient_id)
        if patient is None:
            raise AppException(
                f"Patient {patient_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_NOT_FOUND",
            )

        if current_user.role == "patient" and patient.user_id != current_user.id:
            raise AppException(
                "Patients can only view their own profile.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="PATIENT_OWNERSHIP_REQUIRED",
            )

        return _to_profile_out(patient)
