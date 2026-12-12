from datetime import datetime, timedelta, timezone
from typing import List, Tuple

from fastapi import status
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.models.consent_grant import ConsentGrant
from app.models.medical_record import MedicalRecord
from app.models.user import User
from app.repositories.doctor_repository import DoctorRepository
from app.repositories.patient_repository import PatientRepository
from app.repositories.record_consent_repository import RecordConsentRepository
from app.repositories.user_repository import UserRepository
from app.schemas.record_consent import (
    ConsentGrantCreate,
    ConsentGrantOut,
    MedicalRecordCreate,
    MedicalRecordOut,
)


class RecordConsentService:
    """Business logic for consent-governed medical records and audit logging."""

    def __init__(self, db: Session) -> None:
        self.repo = RecordConsentRepository(db)
        self.patients = PatientRepository(db)
        self.doctors = DoctorRepository(db)
        self.users = UserRepository(db)

    def _require_patient_profile(self, user_id: int):
        patient = self.patients.get_by_user_id(user_id)
        if patient is None:
            raise AppException(
                "Patient profile not found for the authenticated user.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        return patient

    def list_authorized_records(
        self, current_user: User, page: int = 1, page_size: int = 20
    ) -> Tuple[List[MedicalRecordOut], int]:
        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            rows, total = self.repo.list_records_for_patient(patient.id, page, page_size)
        elif current_user.role in ("doctor", "hospital_admin"):
            rows, total = self.repo.list_consented_records_for_user(
                current_user.id, page, page_size
            )
        else:
            rows, total = self.repo.list_all_records(page, page_size)

        return [MedicalRecordOut.model_validate(r) for r in rows], total

    def get_record_detail(self, record_id: int, current_user: User) -> MedicalRecordOut:
        record = self.repo.get_record_by_id(record_id)
        if record is None:
            raise AppException(
                f"Medical record {record_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="RECORD_NOT_FOUND",
            )

        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            if record.patient_id != patient.id:
                self.repo.log_access(
                    patient_id=record.patient_id,
                    accessed_by_user_id=current_user.id,
                    record_id=record.id,
                    action="DENIED",
                    purpose="Unauthorized patient record access attempt",
                )
                raise AppException(
                    "You do not have permission to view this medical record.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="RECORD_ACCESS_DENIED",
                )
            self.repo.log_access(
                patient_id=record.patient_id,
                accessed_by_user_id=current_user.id,
                record_id=record.id,
                action="VIEW",
                purpose="Patient viewed own record",
            )
            return MedicalRecordOut.model_validate(record)

        if current_user.role in ("doctor", "hospital_admin"):
            consent = self.repo.get_active_consent(record.id, current_user.id)
            if consent is None:
                self.repo.log_access(
                    patient_id=record.patient_id,
                    accessed_by_user_id=current_user.id,
                    record_id=record.id,
                    action="DENIED",
                    purpose="No active consent grant",
                )
                raise AppException(
                    "Active patient consent is required to access this medical record.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="CONSENT_REQUIRED",
                )
            self.repo.log_access(
                patient_id=record.patient_id,
                accessed_by_user_id=current_user.id,
                record_id=record.id,
                action="VIEW",
                purpose=consent.purpose,
            )
            return MedicalRecordOut.model_validate(record)

        # platform_admin
        self.repo.log_access(
            patient_id=record.patient_id,
            accessed_by_user_id=current_user.id,
            record_id=record.id,
            action="VIEW",
            purpose="Platform administration audit",
        )
        return MedicalRecordOut.model_validate(record)

    def create_record(
        self, payload: MedicalRecordCreate, current_user: User
    ) -> MedicalRecordOut:
        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            target_patient_id = patient.id
            doctor_id = payload.doctor_id
        elif current_user.role == "doctor":
            if payload.patient_id is None:
                raise AppException(
                    "patient_id is required when creating a record as a doctor.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                    error_code="PATIENT_ID_REQUIRED",
                )
            if self.patients.get_by_id(payload.patient_id) is None:
                raise AppException(
                    f"Patient {payload.patient_id} not found.",
                    status_code=status.HTTP_404_NOT_FOUND,
                    error_code="PATIENT_NOT_FOUND",
                )
            target_patient_id = payload.patient_id
            doc = self.doctors.get_by_user_id(current_user.id)
            doctor_id = doc.id if doc else payload.doctor_id
        elif current_user.role == "platform_admin":
            if payload.patient_id is None or self.patients.get_by_id(payload.patient_id) is None:
                raise AppException(
                    "Valid patient_id is required.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                    error_code="INVALID_PATIENT_ID",
                )
            target_patient_id = payload.patient_id
            doctor_id = payload.doctor_id
        else:
            raise AppException(
                "Only patients, doctors, or platform admins can create medical records.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        record = MedicalRecord(
            patient_id=target_patient_id,
            record_type=payload.record_type,
            title=payload.title,
            description=payload.description,
            document_reference=payload.document_reference,
            hospital_id=payload.hospital_id,
            doctor_id=doctor_id,
            record_date=payload.record_date,
        )
        created = self.repo.create_record(record)
        return MedicalRecordOut.model_validate(created)

    def delete_record(self, record_id: int, current_user: User) -> None:
        record = self.repo.get_record_by_id(record_id)
        if record is None:
            raise AppException(
                f"Medical record {record_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="RECORD_NOT_FOUND",
            )

        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            if record.patient_id != patient.id:
                raise AppException(
                    "Patients can only delete their own medical records.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="RECORD_ACCESS_DENIED",
                )
        elif current_user.role != "platform_admin":
            raise AppException(
                "You do not have permission to delete this medical record.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        self.repo.delete_record(record)

    def list_consents(
        self, current_user: User, page: int = 1, page_size: int = 20
    ) -> Tuple[List[ConsentGrantOut], int]:
        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            rows, total = self.repo.list_consents_for_patient(patient.id, page, page_size)
        elif current_user.role in ("doctor", "hospital_admin"):
            rows, total = self.repo.list_consents_for_recipient(current_user.id, page, page_size)
        else:
            rows, total = self.repo.list_all_consents(page, page_size)
        return [ConsentGrantOut.model_validate(c) for c in rows], total

    def create_consent(
        self, payload: ConsentGrantCreate, current_user: User
    ) -> ConsentGrantOut:
        patient = self._require_patient_profile(current_user.id)
        record = self.repo.get_record_by_id(payload.record_id)
        if record is None:
            raise AppException(
                f"Medical record {payload.record_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="RECORD_NOT_FOUND",
            )
        if record.patient_id != patient.id:
            raise AppException(
                "You can only grant consent for your own medical records.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="RECORD_OWNERSHIP_REQUIRED",
            )

        recipient = self.users.get_by_id(payload.granted_to_user_id)
        if recipient is None or not recipient.is_active:
            raise AppException(
                f"Recipient user {payload.granted_to_user_id} not found or inactive.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="RECIPIENT_NOT_FOUND",
            )

        now_utc = datetime.now(timezone.utc)
        grant = ConsentGrant(
            patient_id=patient.id,
            granted_to_user_id=recipient.id,
            record_id=record.id,
            purpose=payload.purpose,
            granted_at=now_utc,
            expires_at=now_utc + timedelta(days=payload.expires_in_days),
            revoked_at=None,
            consent_status="Active",
        )
        created = self.repo.create_consent(grant)
        return ConsentGrantOut.model_validate(created)

    def revoke_consent(self, consent_id: int, current_user: User) -> ConsentGrantOut:
        grant = self.repo.get_consent_by_id(consent_id)
        if grant is None:
            raise AppException(
                f"Consent grant {consent_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="CONSENT_NOT_FOUND",
            )

        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            if grant.patient_id != patient.id:
                raise AppException(
                    "Patients can only revoke their own consent grants.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="CONSENT_OWNERSHIP_REQUIRED",
                )
        elif current_user.role != "platform_admin":
            raise AppException(
                "Only the owning patient or platform admin can revoke consent.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        if grant.consent_status == "Revoked":
            raise AppException(
                "Consent grant is already revoked.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="CONSENT_ALREADY_REVOKED",
            )

        updated = self.repo.revoke_consent(grant)
        return ConsentGrantOut.model_validate(updated)

    def get_consent_detail(self, consent_id: int, current_user: User) -> ConsentGrantOut:
        grant = self.repo.get_consent_by_id(consent_id)
        if grant is None:
            raise AppException(
                f"Consent grant {consent_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="CONSENT_NOT_FOUND",
            )

        if current_user.role == "patient":
            patient = self._require_patient_profile(current_user.id)
            if grant.patient_id != patient.id:
                raise AppException(
                    "You do not have permission to view this consent grant.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="FORBIDDEN",
                )
        elif current_user.role in ("doctor", "hospital_admin"):
            if grant.granted_to_user_id != current_user.id:
                raise AppException(
                    "You do not have permission to view this consent grant.",
                    status_code=status.HTTP_403_FORBIDDEN,
                    error_code="FORBIDDEN",
                )

        return ConsentGrantOut.model_validate(grant)
