from datetime import date, datetime, time
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class DoctorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    doctor_code: str
    full_name: str
    specialization: str
    qualifications: str
    experience_years: int
    hospital_id: int
    consultation_type: str
    languages: str
    consultation_fee: int
    is_active: bool


class DoctorWithHospitalOut(DoctorOut):
    hospital_name: Optional[str] = None
    hospital_city: Optional[str] = None


class DoctorAvailabilityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    hospital_id: int
    availability_date: date
    start_time: time
    end_time: time
    availability_status: str
    consultation_mode: str
    last_updated: datetime


class SpecialtyCountOut(BaseModel):
    specialization: str
    doctor_count: int
