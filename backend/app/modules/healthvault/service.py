import json
import secrets
from datetime import date, datetime, timezone
from typing import List, Optional, Tuple

from fastapi import status
from sqlalchemy import and_, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.config import get_settings
from app.core.exceptions import AppException
from app.core.storage import get_storage_backend
from app.core.storage.validation import validate_upload_file
from app.models.consent_grant import ConsentGrant
from app.models.doctor import Doctor
from app.models.doctor_availability import DoctorAvailability
from app.models.hospital import Hospital
from app.models.medical_record import MedicalRecord
from app.models.patient import Patient
from app.models.user import User
from app.modules.healthvault.models import (
    Appointment,
    HealthVaultAuditLog,
    HealthVaultDocument,
    Prescription,
    PrescriptionAmendment,
    PrescriptionMedication,
)
from app.modules.healthvault.pdf_service import (
    generate_document_summary_pdf,
    generate_prescription_pdf,
)
from app.modules.healthvault.schemas import (
    AppointmentCancelRequest,
    AppointmentCreateRequest,
    AppointmentOut,
    AuthorizedPatientOut,
    HealthVaultDocumentOut,
    HealthVaultDocumentUpdate,
    HealthVaultSummaryOut,
    PrescriptionAmendRequest,
    PrescriptionCreateRequest,
    PrescriptionOut,
    TimelineEventOut,
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _generate_code(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(4).upper()}"


class HealthVaultService:
    """Business logic, authorization, storage orchestration, and audit logging for HealthVault."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.settings = get_settings()
        self.storage = get_storage_backend()

    def _audit(
        self,
        *,
        patient_id: Optional[int],
        actor_user_id: int,
        entity_type: str,
        entity_id: int,
        action: str,
        detail: str,
    ) -> None:
        entry = HealthVaultAuditLog(
            patient_id=patient_id,
            actor_user_id=actor_user_id,
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            detail=detail[:255],
        )
        self.db.add(entry)

    def _require_patient(self, user: User) -> Patient:
        patient = self.db.scalar(select(Patient).where(Patient.user_id == user.id))
        if patient is None:
            raise AppException(
                "Patient profile not found for the authenticated user.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        return patient

    def _require_doctor(self, user: User) -> Doctor:
        doctor = self.db.scalar(select(Doctor).where(Doctor.user_id == user.id))
        if doctor is None:
            raise AppException(
                "Doctor profile not found for the authenticated user.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_PROFILE_NOT_FOUND",
            )
        return doctor

    def _is_doctor_authorized_for_patient(self, doctor: Doctor, patient_id: int) -> bool:
        now = _utc_now()
        has_consent = (
            self.db.scalar(
                select(ConsentGrant.id).where(
                    ConsentGrant.patient_id == patient_id,
                    ConsentGrant.granted_to_user_id == doctor.user_id,
                    ConsentGrant.consent_status == "Active",
                    ConsentGrant.revoked_at.is_(None),
                    ConsentGrant.expires_at > now,
                )
            )
            is not None
        )
        if has_consent:
            return True

        has_appointment = (
            self.db.scalar(
                select(Appointment.id).where(
                    Appointment.patient_id == patient_id,
                    Appointment.doctor_id == doctor.id,
                    Appointment.status.in_(("REQUESTED", "CONFIRMED", "COMPLETED")),
                )
            )
            is not None
        )
        if has_appointment:
            return True

        has_prescription = (
            self.db.scalar(
                select(Prescription.id).where(
                    Prescription.patient_id == patient_id,
                    Prescription.doctor_id == doctor.id,
                )
            )
            is not None
        )
        return has_prescription

    def _doc_to_out(self, doc: HealthVaultDocument) -> HealthVaultDocumentOut:
        hospital_name = doc.hospital.hospital_name if doc.hospital else None
        doctor_name = doc.doctor.full_name if doc.doctor else None
        return HealthVaultDocumentOut(
            id=doc.id,
            patient_id=doc.patient_id,
            title=doc.title,
            category=doc.category,  # type: ignore[arg-type]
            description=doc.description,
            original_filename=doc.original_filename,
            mime_type=doc.mime_type,
            file_size=doc.file_size,
            sha256_checksum=doc.sha256_checksum,
            source=doc.source,  # type: ignore[arg-type]
            verification_status=doc.verification_status,  # type: ignore[arg-type]
            hospital_id=doc.hospital_id,
            hospital_name=hospital_name,
            doctor_id=doc.doctor_id,
            doctor_name=doctor_name,
            appointment_id=doc.appointment_id,
            record_date=doc.record_date,
            is_archived=doc.is_archived,
            created_at=doc.created_at,
            updated_at=doc.updated_at,
        )

    def _rx_to_out(self, rx: Prescription) -> PrescriptionOut:
        patient_name = rx.patient.user.full_name if rx.patient and rx.patient.user else None
        doctor_name = rx.doctor.full_name if rx.doctor else None
        doctor_spec = rx.doctor.specialization if rx.doctor else None
        doctor_qual = rx.doctor.qualifications if rx.doctor else None
        hospital_name = rx.hospital.hospital_name if rx.hospital else None
        return PrescriptionOut(
            id=rx.id,
            prescription_code=rx.prescription_code,
            patient_id=rx.patient_id,
            patient_name=patient_name,
            doctor_id=rx.doctor_id,
            doctor_name=doctor_name,
            doctor_specialization=doctor_spec,
            doctor_qualifications=doctor_qual,
            hospital_id=rx.hospital_id,
            hospital_name=hospital_name,
            appointment_id=rx.appointment_id,
            status=rx.status,  # type: ignore[arg-type]
            clinical_instructions=rx.clinical_instructions,
            issued_at=rx.issued_at,
            created_at=rx.created_at,
            updated_at=rx.updated_at,
            medications=rx.medications,  # type: ignore[arg-type]
            amendments=rx.amendments,  # type: ignore[arg-type]
        )

    def _apt_to_out(self, apt: Appointment) -> AppointmentOut:
        return AppointmentOut(
            id=apt.id,
            appointment_code=apt.appointment_code,
            patient_id=apt.patient_id,
            patient_name=apt.patient.user.full_name if apt.patient and apt.patient.user else None,
            doctor_id=apt.doctor_id,
            doctor_name=apt.doctor.full_name if apt.doctor else None,
            hospital_id=apt.hospital_id,
            hospital_name=apt.hospital.hospital_name if apt.hospital else None,
            doctor_availability_id=apt.doctor_availability_id,
            specialty=apt.specialty,
            scheduled_at=apt.scheduled_at,
            status=apt.status,  # type: ignore[arg-type]
            reason=apt.reason,
            cancellation_reason=apt.cancellation_reason,
            cancelled_at=apt.cancelled_at,
            created_at=apt.created_at,
            updated_at=apt.updated_at,
        )

    # ------------------------------------------------------------------
    # Documents
    # ------------------------------------------------------------------
    def upload_patient_document(
        self,
        *,
        current_user: User,
        title: str,
        category: str,
        description: Optional[str],
        record_date: date,
        raw_filename: Optional[str],
        declared_mime_type: Optional[str],
        file_bytes: bytes,
        appointment_id: Optional[int] = None,
    ) -> HealthVaultDocumentOut:
        patient = self._require_patient(current_user)
        validated = validate_upload_file(
            raw_filename=raw_filename,
            declared_mime_type=declared_mime_type,
            content=file_bytes,
            max_bytes=self.settings.healthvault_max_upload_bytes,
        )

        if appointment_id is not None:
            apt = self.db.get(Appointment, appointment_id)
            if apt is None or apt.patient_id != patient.id:
                raise AppException(
                    "Referenced appointment was not found for this patient.",
                    status_code=status.HTTP_404_NOT_FOUND,
                    error_code="APPOINTMENT_NOT_FOUND",
                )

        stored = self.storage.save(validated.content, validated.extension)
        try:
            doc = HealthVaultDocument(
                patient_id=patient.id,
                title=title.strip(),
                category=category,
                description=description.strip() if description else None,
                original_filename=validated.safe_original_filename,
                storage_key=stored.storage_key,
                mime_type=validated.canonical_mime_type,
                file_size=stored.byte_size,
                sha256_checksum=stored.sha256_checksum,
                # Patient uploads are ALWAYS strictly labelled as unverified patient uploads
                source="PATIENT_UPLOADED",
                verification_status="UNVERIFIED_PATIENT_UPLOAD",
                uploaded_by_user_id=current_user.id,
                appointment_id=appointment_id,
                record_date=record_date,
                is_archived=False,
            )
            self.db.add(doc)
            self.db.flush()
            self._audit(
                patient_id=patient.id,
                actor_user_id=current_user.id,
                entity_type="DOCUMENT",
                entity_id=doc.id,
                action="DOCUMENT_UPLOAD",
                detail=f"Uploaded patient document ({category})",
            )
            self.db.commit()
            self.db.refresh(doc)
        except Exception:
            self.db.rollback()
            self.storage.delete(stored.storage_key)
            raise

        return self._doc_to_out(doc)

    def list_documents(
        self,
        *,
        current_user: User,
        q: Optional[str] = None,
        category: Optional[str] = None,
        source: Optional[str] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
        sort: str = "newest",
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[HealthVaultDocumentOut], int]:
        if current_user.role != "patient":
            raise AppException(
                "Only patients can browse their personal HealthVault drive.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)

        stmt = (
            select(HealthVaultDocument)
            .options(
                selectinload(HealthVaultDocument.hospital),
                selectinload(HealthVaultDocument.doctor),
            )
            .where(
                HealthVaultDocument.patient_id == patient.id,
                HealthVaultDocument.is_archived.is_(False),
            )
        )

        if q:
            like = f"%{q.strip()}%"
            stmt = stmt.where(
                or_(
                    HealthVaultDocument.title.ilike(like),
                    HealthVaultDocument.original_filename.ilike(like),
                )
            )
        if category:
            stmt = stmt.where(HealthVaultDocument.category == category)
        if source:
            stmt = stmt.where(HealthVaultDocument.source == source)
        if date_from:
            stmt = stmt.where(HealthVaultDocument.record_date >= date_from)
        if date_to:
            stmt = stmt.where(HealthVaultDocument.record_date <= date_to)

        order_col = (
            HealthVaultDocument.created_at.asc()
            if sort == "oldest"
            else HealthVaultDocument.created_at.desc()
        )
        rows = list(self.db.scalars(stmt.order_by(order_col)).all())
        total = len(rows)
        offset = (page - 1) * page_size
        return [self._doc_to_out(r) for r in rows[offset : offset + page_size]], total

    def _get_authorized_document(
        self, document_id: int, current_user: User, *, action: str
    ) -> HealthVaultDocument:
        doc = self.db.scalar(
            select(HealthVaultDocument)
            .options(
                selectinload(HealthVaultDocument.hospital),
                selectinload(HealthVaultDocument.doctor),
                selectinload(HealthVaultDocument.patient).selectinload(Patient.user),
            )
            .where(
                HealthVaultDocument.id == document_id,
                HealthVaultDocument.is_archived.is_(False),
            )
        )
        if doc is None:
            raise AppException(
                f"Document {document_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCUMENT_NOT_FOUND",
            )

        authorized = False
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            authorized = doc.patient_id == patient.id
        elif current_user.role == "doctor":
            doctor = self._require_doctor(current_user)
            authorized = self._is_doctor_authorized_for_patient(doctor, doc.patient_id)

        if not authorized:
            self._audit(
                patient_id=doc.patient_id,
                actor_user_id=current_user.id,
                entity_type="DOCUMENT",
                entity_id=doc.id,
                action="ACCESS_DENIED",
                detail=f"Denied {action} on document {doc.id}",
            )
            self.db.commit()
            raise AppException(
                "You do not have permission to access this medical document.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="DOCUMENT_ACCESS_DENIED",
            )

        self._audit(
            patient_id=doc.patient_id,
            actor_user_id=current_user.id,
            entity_type="DOCUMENT",
            entity_id=doc.id,
            action=action,
            detail=f"{action} on document {doc.id}",
        )
        self.db.commit()
        return doc

    def get_document_detail(
        self, document_id: int, current_user: User
    ) -> HealthVaultDocumentOut:
        doc = self._get_authorized_document(document_id, current_user, action="DOCUMENT_VIEW")
        return self._doc_to_out(doc)

    def download_document(
        self, document_id: int, current_user: User
    ) -> Tuple[bytes, str, str]:
        doc = self._get_authorized_document(
            document_id, current_user, action="DOCUMENT_DOWNLOAD"
        )
        try:
            content = self.storage.read(doc.storage_key)
        except FileNotFoundError:
            raise AppException(
                "Stored file is missing from private storage.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="STORED_FILE_MISSING",
            )
        return content, doc.mime_type, doc.original_filename

    def download_document_summary_pdf(
        self, document_id: int, current_user: User
    ) -> Tuple[bytes, str]:
        doc = self._get_authorized_document(
            document_id, current_user, action="DOCUMENT_DOWNLOAD"
        )
        patient_name = doc.patient.user.full_name if doc.patient and doc.patient.user else f"Patient #{doc.patient_id}"
        pdf_bytes = generate_document_summary_pdf(
            document=doc,
            patient_name=patient_name,
            doctor_name=doc.doctor.full_name if doc.doctor else None,
            hospital_name=doc.hospital.hospital_name if doc.hospital else None,
        )
        return pdf_bytes, f"healthvault-document-{doc.id}-summary.pdf"

    def update_document_metadata(
        self,
        document_id: int,
        payload: HealthVaultDocumentUpdate,
        current_user: User,
    ) -> HealthVaultDocumentOut:
        if current_user.role != "patient":
            raise AppException(
                "Only the owning patient can update uploaded document metadata.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)
        doc = self.db.scalar(
            select(HealthVaultDocument).where(
                HealthVaultDocument.id == document_id,
                HealthVaultDocument.is_archived.is_(False),
            )
        )
        if doc is None:
            raise AppException(
                f"Document {document_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCUMENT_NOT_FOUND",
            )
        if doc.patient_id != patient.id:
            raise AppException(
                "You do not have permission to update this document.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="DOCUMENT_ACCESS_DENIED",
            )
        if doc.source != "PATIENT_UPLOADED":
            raise AppException(
                "Healthcare-issued records cannot be modified by patients.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="IMMUTABLE_VERIFIED_RECORD",
            )

        if payload.title is not None:
            doc.title = payload.title.strip()
        if payload.category is not None:
            doc.category = payload.category
        if payload.description is not None:
            doc.description = payload.description.strip()
        if payload.record_date is not None:
            doc.record_date = payload.record_date

        self._audit(
            patient_id=patient.id,
            actor_user_id=current_user.id,
            entity_type="DOCUMENT",
            entity_id=doc.id,
            action="DOCUMENT_UPDATE",
            detail=f"Updated metadata for document {doc.id}",
        )
        self.db.commit()
        self.db.refresh(doc)
        return self._doc_to_out(doc)

    def delete_document(self, document_id: int, current_user: User) -> None:
        if current_user.role != "patient":
            raise AppException(
                "Only the owning patient can delete patient-uploaded documents.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)
        doc = self.db.scalar(
            select(HealthVaultDocument).where(
                HealthVaultDocument.id == document_id,
                HealthVaultDocument.is_archived.is_(False),
            )
        )
        if doc is None:
            raise AppException(
                f"Document {document_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCUMENT_NOT_FOUND",
            )
        if doc.patient_id != patient.id:
            raise AppException(
                "You do not have permission to delete this document.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="DOCUMENT_ACCESS_DENIED",
            )
        if doc.source != "PATIENT_UPLOADED":
            raise AppException(
                "Doctor-issued and hospital-issued records cannot be deleted by patients.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="RETENTION_PROTECTED",
            )

        doc.is_archived = True
        doc.archived_at = _utc_now()
        self._audit(
            patient_id=patient.id,
            actor_user_id=current_user.id,
            entity_type="DOCUMENT",
            entity_id=doc.id,
            action="DOCUMENT_ARCHIVE",
            detail=f"Archived patient-uploaded document {doc.id}",
        )
        self.db.commit()
        # Remove underlying file after DB commit succeeds
        self.storage.delete(doc.storage_key)

    # ------------------------------------------------------------------
    # Prescriptions
    # ------------------------------------------------------------------
    def list_authorized_patients_for_doctor(
        self, current_user: User
    ) -> List[AuthorizedPatientOut]:
        doctor = self._require_doctor(current_user)
        now = _utc_now()
        authorized: dict[int, AuthorizedPatientOut] = {}

        # 1. Active consents
        consents = self.db.scalars(
            select(ConsentGrant)
            .options(selectinload(ConsentGrant.patient).selectinload(Patient.user))
            .where(
                ConsentGrant.granted_to_user_id == doctor.user_id,
                ConsentGrant.consent_status == "Active",
                ConsentGrant.revoked_at.is_(None),
                ConsentGrant.expires_at > now,
            )
        ).all()
        for c in consents:
            if c.patient and c.patient.user:
                authorized[c.patient_id] = AuthorizedPatientOut(
                    patient_id=c.patient_id,
                    full_name=c.patient.user.full_name,
                    city=c.patient.city,
                    blood_group=c.patient.blood_group,
                    relationship_source="Active Consent Grant",
                )

        # 2. Appointments with this doctor
        appts = self.db.scalars(
            select(Appointment)
            .options(selectinload(Appointment.patient).selectinload(Patient.user))
            .where(
                Appointment.doctor_id == doctor.id,
                Appointment.status.in_(("REQUESTED", "CONFIRMED", "COMPLETED")),
            )
        ).all()
        for a in appts:
            if a.patient and a.patient.user and a.patient_id not in authorized:
                authorized[a.patient_id] = AuthorizedPatientOut(
                    patient_id=a.patient_id,
                    full_name=a.patient.user.full_name,
                    city=a.patient.city,
                    blood_group=a.patient.blood_group,
                    relationship_source="Doctor Appointment",
                )

        return list(authorized.values())

    def create_prescription(
        self, payload: PrescriptionCreateRequest, current_user: User
    ) -> PrescriptionOut:
        doctor = self._require_doctor(current_user)
        patient = self.db.get(Patient, payload.patient_id)
        if patient is None:
            raise AppException(
                f"Patient {payload.patient_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_NOT_FOUND",
            )

        if not self._is_doctor_authorized_for_patient(doctor, patient.id):
            raise AppException(
                "You are not authorized to prescribe for this patient without an appointment or active consent.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="PATIENT_NOT_AUTHORIZED",
            )

        if payload.appointment_id is not None:
            apt = self.db.get(Appointment, payload.appointment_id)
            if apt is None or apt.patient_id != patient.id or apt.doctor_id != doctor.id:
                raise AppException(
                    "Appointment does not match the selected patient and doctor.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                    error_code="INVALID_APPOINTMENT_LINK",
                )

        now = _utc_now()
        rx = Prescription(
            prescription_code=_generate_code("RX"),
            patient_id=patient.id,
            doctor_id=doctor.id,
            hospital_id=doctor.hospital_id,
            appointment_id=payload.appointment_id,
            status="ISSUED" if payload.issue_immediately else "DRAFT",
            clinical_instructions=payload.clinical_instructions,
            issued_at=now if payload.issue_immediately else None,
        )
        for med in payload.medications:
            rx.medications.append(
                PrescriptionMedication(
                    medication_name=med.medication_name.strip(),
                    strength=med.strength,
                    dosage=med.dosage.strip(),
                    route=med.route,
                    frequency=med.frequency.strip(),
                    duration=med.duration.strip(),
                    quantity=med.quantity,
                    instructions=med.instructions,
                )
            )

        self.db.add(rx)
        self.db.flush()
        self._audit(
            patient_id=patient.id,
            actor_user_id=current_user.id,
            entity_type="PRESCRIPTION",
            entity_id=rx.id,
            action="PRESCRIPTION_ISSUE" if payload.issue_immediately else "PRESCRIPTION_CREATE",
            detail=f"Doctor created prescription {rx.prescription_code} ({rx.status})",
        )
        self.db.commit()
        return self.get_prescription_detail(rx.id, current_user)

    def issue_prescription(
        self, prescription_id: int, current_user: User
    ) -> PrescriptionOut:
        doctor = self._require_doctor(current_user)
        rx = self.db.get(Prescription, prescription_id)
        if rx is None:
            raise AppException(
                f"Prescription {prescription_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PRESCRIPTION_NOT_FOUND",
            )
        if rx.doctor_id != doctor.id:
            raise AppException(
                "Only the creating doctor can issue this prescription.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        if rx.status != "DRAFT":
            raise AppException(
                f"Prescription {rx.prescription_code} is already {rx.status}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_PRESCRIPTION_TRANSITION",
            )
        rx.status = "ISSUED"
        rx.issued_at = _utc_now()
        self._audit(
            patient_id=rx.patient_id,
            actor_user_id=current_user.id,
            entity_type="PRESCRIPTION",
            entity_id=rx.id,
            action="PRESCRIPTION_ISSUE",
            detail=f"Issued prescription {rx.prescription_code}",
        )
        self.db.commit()
        return self.get_prescription_detail(rx.id, current_user)

    def amend_prescription(
        self,
        prescription_id: int,
        payload: PrescriptionAmendRequest,
        current_user: User,
    ) -> PrescriptionOut:
        doctor = self._require_doctor(current_user)
        rx = self.db.scalar(
            select(Prescription)
            .options(selectinload(Prescription.medications))
            .where(Prescription.id == prescription_id)
        )
        if rx is None:
            raise AppException(
                f"Prescription {prescription_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PRESCRIPTION_NOT_FOUND",
            )
        if rx.doctor_id != doctor.id:
            raise AppException(
                "Only the issuing doctor can amend this prescription.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        if rx.status not in ("ISSUED", "AMENDED"):
            raise AppException(
                "Only issued prescriptions can be amended.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_PRESCRIPTION_TRANSITION",
            )

        snapshot = [
            {
                "medication_name": m.medication_name,
                "strength": m.strength,
                "dosage": m.dosage,
                "route": m.route,
                "frequency": m.frequency,
                "duration": m.duration,
                "quantity": m.quantity,
                "instructions": m.instructions,
            }
            for m in rx.medications
        ]
        amendment = PrescriptionAmendment(
            prescription_id=rx.id,
            amended_by_doctor_id=doctor.id,
            previous_instructions=rx.clinical_instructions,
            previous_medications_json=json.dumps(snapshot),
            amendment_reason=payload.amendment_reason.strip(),
        )
        self.db.add(amendment)

        rx.status = "AMENDED"
        rx.clinical_instructions = payload.clinical_instructions
        rx.medications.clear()
        for med in payload.medications:
            rx.medications.append(
                PrescriptionMedication(
                    medication_name=med.medication_name.strip(),
                    strength=med.strength,
                    dosage=med.dosage.strip(),
                    route=med.route,
                    frequency=med.frequency.strip(),
                    duration=med.duration.strip(),
                    quantity=med.quantity,
                    instructions=med.instructions,
                )
            )

        self._audit(
            patient_id=rx.patient_id,
            actor_user_id=current_user.id,
            entity_type="PRESCRIPTION",
            entity_id=rx.id,
            action="PRESCRIPTION_AMEND",
            detail=f"Amended prescription {rx.prescription_code}",
        )
        self.db.commit()
        return self.get_prescription_detail(rx.id, current_user)

    def list_my_prescriptions(
        self, current_user: User, page: int = 1, page_size: int = 20
    ) -> Tuple[List[PrescriptionOut], int]:
        stmt = select(Prescription).options(
            selectinload(Prescription.medications),
            selectinload(Prescription.amendments),
            selectinload(Prescription.doctor),
            selectinload(Prescription.hospital),
            selectinload(Prescription.patient).selectinload(Patient.user),
        )
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            stmt = stmt.where(
                Prescription.patient_id == patient.id,
                Prescription.status.in_(("ISSUED", "AMENDED")),
            )
        elif current_user.role == "doctor":
            doctor = self._require_doctor(current_user)
            stmt = stmt.where(Prescription.doctor_id == doctor.id)
        else:
            raise AppException(
                "Only patients and doctors can view prescriptions.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        rows = list(self.db.scalars(stmt.order_by(Prescription.created_at.desc())).all())
        total = len(rows)
        offset = (page - 1) * page_size
        return [self._rx_to_out(r) for r in rows[offset : offset + page_size]], total

    def _get_authorized_prescription(
        self, prescription_id: int, current_user: User, *, action: str
    ) -> Prescription:
        rx = self.db.scalar(
            select(Prescription)
            .options(
                selectinload(Prescription.medications),
                selectinload(Prescription.amendments),
                selectinload(Prescription.doctor),
                selectinload(Prescription.hospital),
                selectinload(Prescription.patient).selectinload(Patient.user),
            )
            .where(Prescription.id == prescription_id)
        )
        if rx is None:
            raise AppException(
                f"Prescription {prescription_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PRESCRIPTION_NOT_FOUND",
            )

        authorized = False
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            authorized = rx.patient_id == patient.id and rx.status in ("ISSUED", "AMENDED")
        elif current_user.role == "doctor":
            doctor = self._require_doctor(current_user)
            authorized = rx.doctor_id == doctor.id

        if not authorized:
            self._audit(
                patient_id=rx.patient_id,
                actor_user_id=current_user.id,
                entity_type="PRESCRIPTION",
                entity_id=rx.id,
                action="ACCESS_DENIED",
                detail=f"Denied {action} on prescription {rx.prescription_code}",
            )
            self.db.commit()
            raise AppException(
                "You do not have permission to access this prescription.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="PRESCRIPTION_ACCESS_DENIED",
            )

        self._audit(
            patient_id=rx.patient_id,
            actor_user_id=current_user.id,
            entity_type="PRESCRIPTION",
            entity_id=rx.id,
            action=action,
            detail=f"{action} on prescription {rx.prescription_code}",
        )
        self.db.commit()
        return rx

    def get_prescription_detail(
        self, prescription_id: int, current_user: User
    ) -> PrescriptionOut:
        rx = self._get_authorized_prescription(
            prescription_id, current_user, action="PRESCRIPTION_VIEW"
        )
        return self._rx_to_out(rx)

    def download_prescription_pdf(
        self, prescription_id: int, current_user: User
    ) -> Tuple[bytes, str]:
        rx = self._get_authorized_prescription(
            prescription_id, current_user, action="PRESCRIPTION_PDF_DOWNLOAD"
        )
        patient_name = (
            rx.patient.user.full_name
            if rx.patient and rx.patient.user
            else f"Patient #{rx.patient_id}"
        )
        doctor_name = rx.doctor.full_name if rx.doctor else f"Doctor #{rx.doctor_id}"
        pdf_bytes = generate_prescription_pdf(
            prescription=rx,
            patient_name=patient_name,
            doctor_name=doctor_name,
            doctor_qualifications=rx.doctor.qualifications if rx.doctor else "",
            doctor_specialization=rx.doctor.specialization if rx.doctor else "",
            hospital_name=rx.hospital.hospital_name if rx.hospital else None,
        )
        return pdf_bytes, f"{rx.prescription_code}.pdf"

    # ------------------------------------------------------------------
    # Appointments
    # ------------------------------------------------------------------
    def create_appointment(
        self, payload: AppointmentCreateRequest, current_user: User
    ) -> AppointmentOut:
        if current_user.role != "patient":
            raise AppException(
                "Only patients can request doctor appointments.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)
        doctor = self.db.get(Doctor, payload.doctor_id)
        if doctor is None or not doctor.is_active:
            raise AppException(
                f"Active doctor {payload.doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )

        apt = Appointment(
            appointment_code=_generate_code("APT"),
            patient_id=patient.id,
            doctor_id=doctor.id,
            hospital_id=doctor.hospital_id,
            specialty=doctor.specialization,
            scheduled_at=_as_utc(payload.scheduled_at),
            status="REQUESTED",
            reason=payload.reason.strip() if payload.reason else None,
        )
        self.db.add(apt)
        self.db.flush()
        self._audit(
            patient_id=patient.id,
            actor_user_id=current_user.id,
            entity_type="APPOINTMENT",
            entity_id=apt.id,
            action="APPOINTMENT_CREATE",
            detail=f"Requested appointment {apt.appointment_code}",
        )
        self.db.commit()
        return self.get_appointment_detail(apt.id, current_user)

    def list_my_appointments(
        self, current_user: User, page: int = 1, page_size: int = 20
    ) -> Tuple[List[AppointmentOut], int]:
        stmt = select(Appointment).options(
            selectinload(Appointment.patient).selectinload(Patient.user),
            selectinload(Appointment.doctor),
            selectinload(Appointment.hospital),
        )
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            stmt = stmt.where(Appointment.patient_id == patient.id)
        elif current_user.role == "doctor":
            doctor = self._require_doctor(current_user)
            stmt = stmt.where(Appointment.doctor_id == doctor.id)
        else:
            raise AppException(
                "Only patients and doctors can list personal appointments.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        rows = list(self.db.scalars(stmt.order_by(Appointment.scheduled_at.desc())).all())
        total = len(rows)
        offset = (page - 1) * page_size
        return [self._apt_to_out(r) for r in rows[offset : offset + page_size]], total

    def get_appointment_detail(
        self, appointment_id: int, current_user: User
    ) -> AppointmentOut:
        apt = self.db.scalar(
            select(Appointment)
            .options(
                selectinload(Appointment.patient).selectinload(Patient.user),
                selectinload(Appointment.doctor),
                selectinload(Appointment.hospital),
            )
            .where(Appointment.id == appointment_id)
        )
        if apt is None:
            raise AppException(
                f"Appointment {appointment_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="APPOINTMENT_NOT_FOUND",
            )
        authorized = False
        if current_user.role == "patient":
            patient = self._require_patient(current_user)
            authorized = apt.patient_id == patient.id
        elif current_user.role == "doctor":
            doctor = self._require_doctor(current_user)
            authorized = apt.doctor_id == doctor.id
        if not authorized:
            raise AppException(
                "You do not have permission to view this appointment.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="APPOINTMENT_ACCESS_DENIED",
            )
        return self._apt_to_out(apt)

    def cancel_appointment(
        self,
        appointment_id: int,
        payload: Optional[AppointmentCancelRequest],
        current_user: User,
    ) -> AppointmentOut:
        apt = self.db.get(Appointment, appointment_id)
        if apt is None:
            raise AppException(
                f"Appointment {appointment_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="APPOINTMENT_NOT_FOUND",
            )
        authorized = False
        if current_user.role == "patient":
            authorized = apt.patient_id == self._require_patient(current_user).id
        elif current_user.role == "doctor":
            authorized = apt.doctor_id == self._require_doctor(current_user).id
        if not authorized:
            raise AppException(
                "You do not have permission to cancel this appointment.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        if apt.status not in ("REQUESTED", "CONFIRMED"):
            raise AppException(
                f"Cannot cancel appointment in status {apt.status}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_APPOINTMENT_TRANSITION",
            )
        apt.status = "CANCELLED"
        apt.cancelled_at = _utc_now()
        apt.cancellation_reason = (
            payload.cancellation_reason.strip()
            if payload and payload.cancellation_reason
            else None
        )
        if apt.doctor_availability_id is not None:
            self.db.execute(
                update(DoctorAvailability)
                .where(
                    DoctorAvailability.id == apt.doctor_availability_id,
                    DoctorAvailability.availability_status == "Booked",
                )
                .values(availability_status="Available", last_updated=_utc_now())
            )
        self._audit(
            patient_id=apt.patient_id,
            actor_user_id=current_user.id,
            entity_type="APPOINTMENT",
            entity_id=apt.id,
            action="APPOINTMENT_CANCEL",
            detail=f"Cancelled appointment {apt.appointment_code}",
        )
        self.db.commit()
        return self.get_appointment_detail(apt.id, current_user)

    def confirm_appointment(
        self, appointment_id: int, current_user: User
    ) -> AppointmentOut:
        doctor = self._require_doctor(current_user)
        apt = self.db.get(Appointment, appointment_id)
        if apt is None:
            raise AppException(
                f"Appointment {appointment_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="APPOINTMENT_NOT_FOUND",
            )
        if apt.doctor_id != doctor.id:
            raise AppException(
                "Only the assigned doctor can confirm this appointment.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        if apt.status != "REQUESTED":
            raise AppException(
                f"Cannot confirm appointment in status {apt.status}.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="INVALID_APPOINTMENT_TRANSITION",
            )
        apt.status = "CONFIRMED"
        self.db.commit()
        return self.get_appointment_detail(apt.id, current_user)

    # ------------------------------------------------------------------
    # Timeline & Summary
    # ------------------------------------------------------------------
    def _build_timeline_events(
        self, patient_id: int, event_type: Optional[str] = None
    ) -> List[TimelineEventOut]:
        events: List[TimelineEventOut] = []

        if not event_type or event_type == "DOCUMENT":
            docs = self.db.scalars(
                select(HealthVaultDocument)
                .options(
                    selectinload(HealthVaultDocument.doctor),
                    selectinload(HealthVaultDocument.hospital),
                )
                .where(
                    HealthVaultDocument.patient_id == patient_id,
                    HealthVaultDocument.is_archived.is_(False),
                )
            ).all()
            for d in docs:
                events.append(
                    TimelineEventOut(
                        event_id=f"doc-{d.id}",
                        event_type="DOCUMENT",
                        title=d.title,
                        timestamp=_as_utc(d.created_at),
                        source=d.source,
                        verification_status=d.verification_status,
                        status=d.category,
                        doctor_name=d.doctor.full_name if d.doctor else None,
                        hospital_name=d.hospital.hospital_name if d.hospital else None,
                        entity_id=d.id,
                        summary=d.description or d.original_filename,
                    )
                )

        if not event_type or event_type == "PRESCRIPTION":
            rxs = self.db.scalars(
                select(Prescription)
                .options(
                    selectinload(Prescription.doctor),
                    selectinload(Prescription.hospital),
                    selectinload(Prescription.medications),
                )
                .where(
                    Prescription.patient_id == patient_id,
                    Prescription.status.in_(("ISSUED", "AMENDED")),
                )
            ).all()
            for r in rxs:
                med_names = ", ".join(m.medication_name for m in r.medications[:3])
                events.append(
                    TimelineEventOut(
                        event_id=f"rx-{r.id}",
                        event_type="PRESCRIPTION",
                        title=f"Prescription {r.prescription_code}",
                        timestamp=_as_utc(r.issued_at or r.created_at),
                        source="DOCTOR_ISSUED",
                        verification_status="VERIFIED_HEALTHCARE_RECORD",
                        status=r.status,
                        doctor_name=r.doctor.full_name if r.doctor else None,
                        hospital_name=r.hospital.hospital_name if r.hospital else None,
                        entity_id=r.id,
                        summary=med_names or r.clinical_instructions,
                    )
                )

        if not event_type or event_type == "APPOINTMENT":
            apts = self.db.scalars(
                select(Appointment)
                .options(
                    selectinload(Appointment.doctor),
                    selectinload(Appointment.hospital),
                )
                .where(Appointment.patient_id == patient_id)
            ).all()
            for a in apts:
                events.append(
                    TimelineEventOut(
                        event_id=f"apt-{a.id}",
                        event_type="APPOINTMENT",
                        title=f"{a.specialty} Consultation ({a.appointment_code})",
                        timestamp=_as_utc(a.scheduled_at),
                        source="SYSTEM_GENERATED",
                        verification_status="VERIFIED_HEALTHCARE_RECORD",
                        status=a.status,
                        doctor_name=a.doctor.full_name if a.doctor else None,
                        hospital_name=a.hospital.hospital_name if a.hospital else None,
                        entity_id=a.id,
                        summary=a.reason,
                    )
                )

        if not event_type or event_type == "LEGACY_RECORD":
            legacy = self.db.scalars(
                select(MedicalRecord)
                .options(
                    selectinload(MedicalRecord.doctor),
                    selectinload(MedicalRecord.hospital),
                )
                .where(MedicalRecord.patient_id == patient_id)
            ).all()
            for m in legacy:
                events.append(
                    TimelineEventOut(
                        event_id=f"rec-{m.id}",
                        event_type="LEGACY_RECORD",
                        title=m.title,
                        timestamp=_as_utc(m.created_at),
                        source="HOSPITAL_ISSUED" if m.hospital_id else "SYSTEM_GENERATED",
                        verification_status="VERIFIED_HEALTHCARE_RECORD",
                        status=m.record_type,
                        doctor_name=m.doctor.full_name if m.doctor else None,
                        hospital_name=m.hospital.hospital_name if m.hospital else None,
                        entity_id=m.id,
                        summary=m.description,
                    )
                )

        events.sort(key=lambda e: e.timestamp, reverse=True)
        return events

    def get_timeline(
        self,
        current_user: User,
        event_type: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[TimelineEventOut], int]:
        if current_user.role != "patient":
            raise AppException(
                "Only patients can view their personal medical timeline.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)
        events = self._build_timeline_events(patient.id, event_type=event_type)
        total = len(events)
        offset = (page - 1) * page_size
        return events[offset : offset + page_size], total

    def get_summary(self, current_user: User) -> HealthVaultSummaryOut:
        if current_user.role != "patient":
            raise AppException(
                "Only patients can view their HealthVault summary.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self._require_patient(current_user)
        now = _utc_now()

        docs = self.db.scalars(
            select(HealthVaultDocument).where(
                HealthVaultDocument.patient_id == patient.id,
                HealthVaultDocument.is_archived.is_(False),
            )
        ).all()
        patient_uploaded = sum(1 for d in docs if d.source == "PATIENT_UPLOADED")
        verified_docs = sum(
            1 for d in docs if d.verification_status == "VERIFIED_HEALTHCARE_RECORD"
        )

        issued_rx_count = len(
            self.db.scalars(
                select(Prescription.id).where(
                    Prescription.patient_id == patient.id,
                    Prescription.status.in_(("ISSUED", "AMENDED")),
                )
            ).all()
        )

        legacy_count = len(
            self.db.scalars(
                select(MedicalRecord.id).where(MedicalRecord.patient_id == patient.id)
            ).all()
        )

        apts = self.db.scalars(
            select(Appointment).where(Appointment.patient_id == patient.id)
        ).all()
        upcoming = sum(
            1
            for a in apts
            if _as_utc(a.scheduled_at) >= now and a.status in ("REQUESTED", "CONFIRMED")
        )
        past = len(apts) - upcoming

        recent = self._build_timeline_events(patient.id)[:6]

        return HealthVaultSummaryOut(
            total_documents=len(docs),
            verified_healthcare_records=verified_docs + issued_rx_count + legacy_count,
            patient_uploaded_documents=patient_uploaded,
            issued_prescriptions=issued_rx_count,
            upcoming_appointments=upcoming,
            past_appointments=past,
            legacy_medical_records=legacy_count,
            recent_activity=recent,
        )
