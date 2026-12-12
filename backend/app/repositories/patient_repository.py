from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.patient import Patient


class PatientRepository:
    """Data access methods for Patient profiles."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, patient_id: int) -> Optional[Patient]:
        stmt = select(Patient).options(selectinload(Patient.user)).where(Patient.id == patient_id)
        return self.db.scalar(stmt)

    def get_by_user_id(self, user_id: int) -> Optional[Patient]:
        stmt = select(Patient).options(selectinload(Patient.user)).where(Patient.user_id == user_id)
        return self.db.scalar(stmt)

    def update(self, patient: Patient, **fields) -> Patient:
        for key, value in fields.items():
            if value is not None:
                setattr(patient, key, value)
        self.db.commit()
        self.db.refresh(patient)
        return patient
