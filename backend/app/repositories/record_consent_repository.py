from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.access_log import AccessLog
from app.models.consent_grant import ConsentGrant
from app.models.medical_record import MedicalRecord


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


class RecordConsentRepository:
    """Data access methods for MedicalRecord, ConsentGrant, and AccessLog."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_record_by_id(self, record_id: int) -> Optional[MedicalRecord]:
        return self.db.get(MedicalRecord, record_id)

    def list_records_for_patient(
        self, patient_id: int, page: int = 1, page_size: int = 20
    ) -> Tuple[List[MedicalRecord], int]:
        count_stmt = (
            select(func.count())
            .select_from(MedicalRecord)
            .where(MedicalRecord.patient_id == patient_id)
        )
        total = self.db.scalar(count_stmt) or 0
        stmt = (
            select(MedicalRecord)
            .where(MedicalRecord.patient_id == patient_id)
            .order_by(MedicalRecord.record_date.desc(), MedicalRecord.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def list_consented_records_for_user(
        self, user_id: int, page: int = 1, page_size: int = 20
    ) -> Tuple[List[MedicalRecord], int]:
        now_utc = datetime.now(timezone.utc)
        active_consent_filter = (
            ConsentGrant.granted_to_user_id == user_id,
            ConsentGrant.consent_status == "Active",
            ConsentGrant.revoked_at.is_(None),
            ConsentGrant.expires_at > now_utc,
        )
        count_stmt = (
            select(func.count(func.distinct(MedicalRecord.id)))
            .select_from(MedicalRecord)
            .join(ConsentGrant, ConsentGrant.record_id == MedicalRecord.id)
            .where(*active_consent_filter)
        )
        total = self.db.scalar(count_stmt) or 0
        stmt = (
            select(MedicalRecord)
            .join(ConsentGrant, ConsentGrant.record_id == MedicalRecord.id)
            .where(*active_consent_filter)
            .distinct()
            .order_by(MedicalRecord.record_date.desc(), MedicalRecord.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def list_all_records(
        self, page: int = 1, page_size: int = 20
    ) -> Tuple[List[MedicalRecord], int]:
        total = self.db.scalar(select(func.count()).select_from(MedicalRecord)) or 0
        stmt = (
            select(MedicalRecord)
            .order_by(MedicalRecord.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def create_record(self, record: MedicalRecord) -> MedicalRecord:
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def delete_record(self, record: MedicalRecord) -> None:
        self.db.delete(record)
        self.db.commit()

    def get_active_consent(self, record_id: int, user_id: int) -> Optional[ConsentGrant]:
        now_utc = datetime.now(timezone.utc)
        stmt = select(ConsentGrant).where(
            ConsentGrant.record_id == record_id,
            ConsentGrant.granted_to_user_id == user_id,
            ConsentGrant.consent_status == "Active",
            ConsentGrant.revoked_at.is_(None),
        )
        grants = list(self.db.scalars(stmt).all())
        for grant in grants:
            if _as_utc(grant.expires_at) > now_utc:
                return grant
        return None

    def get_consent_by_id(self, consent_id: int) -> Optional[ConsentGrant]:
        return self.db.get(ConsentGrant, consent_id)

    def list_consents_for_patient(
        self, patient_id: int, page: int = 1, page_size: int = 20
    ) -> Tuple[List[ConsentGrant], int]:
        total = (
            self.db.scalar(
                select(func.count())
                .select_from(ConsentGrant)
                .where(ConsentGrant.patient_id == patient_id)
            )
            or 0
        )
        stmt = (
            select(ConsentGrant)
            .where(ConsentGrant.patient_id == patient_id)
            .order_by(ConsentGrant.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def list_consents_for_recipient(
        self, user_id: int, page: int = 1, page_size: int = 20
    ) -> Tuple[List[ConsentGrant], int]:
        total = (
            self.db.scalar(
                select(func.count())
                .select_from(ConsentGrant)
                .where(ConsentGrant.granted_to_user_id == user_id)
            )
            or 0
        )
        stmt = (
            select(ConsentGrant)
            .where(ConsentGrant.granted_to_user_id == user_id)
            .order_by(ConsentGrant.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def list_all_consents(
        self, page: int = 1, page_size: int = 20
    ) -> Tuple[List[ConsentGrant], int]:
        total = self.db.scalar(select(func.count()).select_from(ConsentGrant)) or 0
        stmt = (
            select(ConsentGrant)
            .order_by(ConsentGrant.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return list(self.db.scalars(stmt).all()), total

    def create_consent(self, grant: ConsentGrant) -> ConsentGrant:
        self.db.add(grant)
        self.db.commit()
        self.db.refresh(grant)
        return grant

    def revoke_consent(self, grant: ConsentGrant) -> ConsentGrant:
        grant.consent_status = "Revoked"
        grant.revoked_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(grant)
        return grant

    def log_access(
        self,
        *,
        patient_id: int,
        accessed_by_user_id: int,
        record_id: int,
        action: str,
        purpose: str,
    ) -> None:
        entry = AccessLog(
            patient_id=patient_id,
            accessed_by_user_id=accessed_by_user_id,
            record_id=record_id,
            action=action,
            access_timestamp=datetime.now(timezone.utc),
            purpose=purpose,
        )
        self.db.add(entry)
        self.db.commit()
