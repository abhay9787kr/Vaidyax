import secrets
import uuid
from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException
from app.models.doctor import Doctor
from app.models.doctor_availability import DoctorAvailability
from app.models.hospital import Hospital
from app.models.patient import Patient
from app.models.user import User
from app.modules.healthvault.models import Appointment, HealthVaultAuditLog
from app.modules.intelligent_care.schemas import PatientRequirementRequest
from app.modules.intelligent_care.service import IntelligentCareService
from app.modules.sos.confirmation_challenge import appointment_challenge_store
from app.modules.sos.schemas import (
    DoctorSlotOut,
    SosAnalyzeRequest,
    SosAnalyzeResponse,
    SosAppointmentChallengeOut,
    SosAppointmentChallengeRequest,
    SosBedCategorySummary,
    SosDoctorMatchOut,
    SosHospitalCardOut,
    SosHospitalDetailResponse,
    SosHospitalSearchRequest,
    SosHospitalSearchResponse,
    SosSlotBookingOut,
    SosSlotBookingRequest,
)
from app.modules.sos.specialty_mapping import (
    CATEGORY_TO_CARE_TYPE,
    resolve_specialties_and_guidance,
)
from app.utils.geo import haversine_km


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SosService:
    """Unified SOS 2.0 matching, doctor slot retrieval, and atomic slot booking."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def analyze(self, payload: SosAnalyzeRequest) -> SosAnalyzeResponse:
        request_id = str(uuid.uuid4())
        resolved_cat, specialties, safety = resolve_specialties_and_guidance(
            payload.category, payload.description, payload.language
        )

        symptoms_text = (payload.description or "").strip() or f"Reported category: {resolved_cat}"
        care_category = CATEGORY_TO_CARE_TYPE[resolved_cat]

        care_req = PatientRequirementRequest(
            symptoms_text=symptoms_text,
            required_specialty=specialties[0],
            preferred_location=payload.city,
            latitude=payload.latitude,
            longitude=payload.longitude,
            care_category=care_category,  # type: ignore[arg-type]
            urgency="emergency" if safety.urgent else "urgent",
            max_distance_km=payload.max_distance_km,
            limit=payload.limit,
        )

        # Reuse Intelligent Care Engine (deterministic + ML ranking + graceful fallback)
        care_res = IntelligentCareService(self.db).recommend(
            care_req, allow_ai_extraction=False
        )

        hospital_ids = [h.hospital_id for h in care_res.recommendations]
        doctors_out: List[SosDoctorMatchOut] = []

        if hospital_ids:
            today = date.today()
            docs = list(
                self.db.scalars(
                    select(Doctor)
                    .options(
                        selectinload(Doctor.hospital),
                        selectinload(Doctor.availabilities),
                    )
                    .where(
                        Doctor.hospital_id.in_(hospital_ids),
                        Doctor.is_active.is_(True),
                        Doctor.specialization.in_(specialties),
                    )
                    .limit(12)
                ).all()
            )
            # If no specialty-exact match in top hospitals, include Emergency/General Medicine at those hospitals
            if not docs:
                docs = list(
                    self.db.scalars(
                        select(Doctor)
                        .options(
                            selectinload(Doctor.hospital),
                            selectinload(Doctor.availabilities),
                        )
                        .where(
                            Doctor.hospital_id.in_(hospital_ids),
                            Doctor.is_active.is_(True),
                        )
                        .limit(10)
                    ).all()
                )

            for doc in docs:
                avail_slots = sorted(
                    [
                        s
                        for s in doc.availabilities
                        if s.availability_status == "Available" and s.availability_date >= today
                    ],
                    key=lambda s: (s.availability_date, s.start_time),
                )[:5]
                doctors_out.append(
                    SosDoctorMatchOut(
                        id=doc.id,
                        doctor_code=doc.doctor_code,
                        full_name=doc.full_name,
                        specialization=doc.specialization,
                        qualifications=doc.qualifications,
                        experience_years=doc.experience_years,
                        hospital_id=doc.hospital_id,
                        hospital_name=doc.hospital.hospital_name if doc.hospital else "",
                        consultation_type=doc.consultation_type,
                        languages=doc.languages,
                        consultation_fee=float(doc.consultation_fee),
                        available_slots=[DoctorSlotOut.model_validate(s) for s in avail_slots],
                    )
                )

        limitations = [
            "Hospital, bed, and doctor availability records are synthetic demonstration data.",
            "ML suitability ranking estimates operational fit and is never a clinical diagnosis.",
        ]
        if care_res.inference_mode != "ml_plus_baseline":
            limitations.append(
                "ML model artifact was unavailable or bypassed; deterministic baseline ranking used."
            )

        return SosAnalyzeResponse(
            request_id=request_id,
            language=payload.language,
            reported_category=resolved_cat,
            relevant_specialties=specialties,
            safety_guidance=safety,
            hospitals=care_res.recommendations,
            doctors=doctors_out,
            inference_mode=care_res.inference_mode,
            model_version=care_res.model_version,
            limitations=limitations,
        )

    def get_doctor_slots(self, doctor_id: int) -> List[DoctorSlotOut]:
        doc = self.db.get(Doctor, doctor_id)
        if doc is None or not doc.is_active:
            raise AppException(
                f"Active doctor {doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )
        today = date.today()
        slots = list(
            self.db.scalars(
                select(DoctorAvailability)
                .where(
                    DoctorAvailability.doctor_id == doctor_id,
                    DoctorAvailability.availability_status == "Available",
                    DoctorAvailability.availability_date >= today,
                )
                .order_by(DoctorAvailability.availability_date.asc(), DoctorAvailability.start_time.asc())
                .limit(20)
            ).all()
        )
        return [DoctorSlotOut.model_validate(s) for s in slots]

    def create_appointment_challenge(
        self, payload: SosAppointmentChallengeRequest, current_user: User
    ) -> SosAppointmentChallengeOut:
        if current_user.role != "patient":
            raise AppException(
                "Only authenticated patients can initiate appointment confirmation.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )
        patient = self.db.scalar(select(Patient).where(Patient.user_id == current_user.id))
        if patient is None:
            raise AppException(
                "Patient profile not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )
        doctor = self.db.get(Doctor, payload.doctor_id)
        if doctor is None or not doctor.is_active:
            raise AppException(
                f"Active doctor {payload.doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )
        slot = self.db.get(DoctorAvailability, payload.doctor_availability_id)
        if slot is None or slot.doctor_id != doctor.id:
            raise AppException(
                "Selected availability slot was not found for this doctor.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="SLOT_NOT_FOUND",
            )
        if slot.availability_status != "Available":
            raise AppException(
                "This appointment slot is no longer available.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="SLOT_UNAVAILABLE",
            )
        hospital = self.db.get(Hospital, slot.hospital_id)
        token, ttl = appointment_challenge_store.issue(
            patient_id=patient.id,
            doctor_id=doctor.id,
            doctor_availability_id=slot.id,
        )
        return SosAppointmentChallengeOut(
            confirmation_token=token,
            expires_in_seconds=ttl,
            doctor_id=doctor.id,
            doctor_name=doctor.full_name,
            specialization=doctor.specialization,
            hospital_id=slot.hospital_id,
            hospital_name=hospital.hospital_name if hospital else "",
            doctor_availability_id=slot.id,
            availability_date=slot.availability_date,
            start_time=slot.start_time,
            end_time=slot.end_time,
            consultation_mode=slot.consultation_mode,
        )

    def book_appointment_slot(
        self, payload: SosSlotBookingRequest, current_user: User
    ) -> SosSlotBookingOut:
        if current_user.role != "patient":
            raise AppException(
                "Only authenticated patients can book doctor appointments.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="FORBIDDEN",
            )

        patient = self.db.scalar(select(Patient).where(Patient.user_id == current_user.id))
        if patient is None:
            raise AppException(
                "Patient profile not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="PATIENT_PROFILE_NOT_FOUND",
            )

        # Idempotency check (runs before challenge consumption so safe retries succeed)
        if payload.idempotency_key:
            existing = self.db.scalar(
                select(Appointment).where(
                    Appointment.patient_id == patient.id,
                    Appointment.idempotency_key == payload.idempotency_key,
                )
            )
            if existing is not None:
                doc = self.db.get(Doctor, existing.doctor_id)
                hosp = self.db.get(Hospital, existing.hospital_id)
                slot = (
                    self.db.get(DoctorAvailability, existing.doctor_availability_id)
                    if existing.doctor_availability_id
                    else None
                )
                return SosSlotBookingOut(
                    appointment_id=existing.id,
                    appointment_code=existing.appointment_code,
                    status=existing.status,  # type: ignore[arg-type]
                    doctor_id=existing.doctor_id,
                    doctor_name=doc.full_name if doc else "",
                    hospital_id=existing.hospital_id,
                    hospital_name=hosp.hospital_name if hosp else "",
                    doctor_availability_id=existing.doctor_availability_id or 0,
                    scheduled_at=existing.scheduled_at,
                    consultation_mode=slot.consultation_mode if slot else "In-person",
                )

        # Consume single-use confirmation challenge bound to (patient, doctor, slot)
        if not appointment_challenge_store.consume(
            payload.confirmation_token,
            patient_id=patient.id,
            doctor_id=payload.doctor_id,
            doctor_availability_id=payload.doctor_availability_id,
        ):
            raise AppException(
                "Invalid, expired, or already-used appointment confirmation challenge.",
                status_code=status.HTTP_403_FORBIDDEN,
                error_code="INVALID_CONFIRMATION_CHALLENGE",
            )

        doctor = self.db.get(Doctor, payload.doctor_id)
        if doctor is None or not doctor.is_active:
            raise AppException(
                f"Active doctor {payload.doctor_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="DOCTOR_NOT_FOUND",
            )

        slot = self.db.get(DoctorAvailability, payload.doctor_availability_id)
        if slot is None or slot.doctor_id != doctor.id:
            raise AppException(
                "Selected availability slot was not found for this doctor.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="SLOT_NOT_FOUND",
            )

        # Atomic conditional SQL UPDATE prevents concurrent double-booking
        now = _utc_now()
        res = self.db.execute(
            update(DoctorAvailability)
            .where(
                DoctorAvailability.id == slot.id,
                DoctorAvailability.doctor_id == doctor.id,
                DoctorAvailability.availability_status == "Available",
            )
            .values(availability_status="Booked", last_updated=now)
        )
        if res.rowcount != 1:
            self.db.rollback()
            raise AppException(
                "This appointment slot is no longer available. Please choose another slot.",
                status_code=status.HTTP_409_CONFLICT,
                error_code="SLOT_UNAVAILABLE",
            )

        scheduled_dt = datetime.combine(
            slot.availability_date, slot.start_time, tzinfo=timezone.utc
        )
        apt = Appointment(
            appointment_code=f"APT-{secrets.token_hex(4).upper()}",
            patient_id=patient.id,
            doctor_id=doctor.id,
            hospital_id=slot.hospital_id,
            doctor_availability_id=slot.id,
            idempotency_key=payload.idempotency_key,
            specialty=doctor.specialization,
            scheduled_at=scheduled_dt,
            status="REQUESTED",
            reason=payload.reason.strip() if payload.reason else None,
        )
        self.db.add(apt)
        self.db.flush()

        self.db.add(
            HealthVaultAuditLog(
                patient_id=patient.id,
                actor_user_id=current_user.id,
                entity_type="APPOINTMENT",
                entity_id=apt.id,
                action="APPOINTMENT_CREATE",
                detail=f"Booked SOS slot {slot.id} ({apt.appointment_code})",
            )
        )
        self.db.commit()
        self.db.refresh(apt)

        hospital = self.db.get(Hospital, slot.hospital_id)
        return SosSlotBookingOut(
            appointment_id=apt.id,
            appointment_code=apt.appointment_code,
            status=apt.status,  # type: ignore[arg-type]
            doctor_id=doctor.id,
            doctor_name=doctor.full_name,
            hospital_id=slot.hospital_id,
            hospital_name=hospital.hospital_name if hospital else "",
            doctor_availability_id=slot.id,
            scheduled_at=apt.scheduled_at,
            consultation_mode=slot.consultation_mode,
        )

    def _build_hospital_card(
        self,
        hosp: Hospital,
        *,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        suitability_score: Optional[float] = None,
        ranking_explanation: str = "Matched using verified database location, capabilities, and inventory.",
    ) -> SosHospitalCardOut:
        dist_km: Optional[float] = None
        eta_min: Optional[int] = None
        if latitude is not None and longitude is not None:
            dist_km = round(haversine_km(latitude, longitude, hosp.latitude, hosp.longitude), 2)
            eta_min = max(2, round((dist_km / 30.0) * 60))

        beds_sorted = sorted(hosp.bed_inventories, key=lambda b: b.bed_category)
        bed_summaries = [
            SosBedCategorySummary(
                bed_category=b.bed_category,
                total_beds=b.total_beds,
                occupied_beds=b.occupied_beds,
                reserved_beds=b.reserved_beds,
                available_beds=b.available_beds,
                availability_status=b.availability_status,
                last_updated=b.last_updated,
            )
            for b in beds_sorted
        ]

        if not bed_summaries:
            avail_state = "unknown"
            icu_avail = None
            gen_avail = None
            total_avail = None
            last_inv_updated = None
        else:
            total_avail = sum(b.available_beds for b in bed_summaries)
            icu_rows = [b for b in bed_summaries if b.bed_category == "ICU"]
            gen_rows = [b for b in bed_summaries if b.bed_category == "General"]
            icu_avail = sum(b.available_beds for b in icu_rows) if icu_rows else None
            gen_avail = sum(b.available_beds for b in gen_rows) if gen_rows else None
            last_inv_updated = max(b.last_updated for b in bed_summaries)
            if total_avail <= 0:
                avail_state = "full"
            elif total_avail <= 5:
                avail_state = "limited"
            else:
                avail_state = "available"

        specialties = sorted(
            {d.specialization for d in hosp.doctors if d.is_active and d.specialization}
        )

        return SosHospitalCardOut(
            hospital_id=hosp.id,
            hospital_name=hosp.hospital_name,
            hospital_type=hosp.hospital_type,
            address=hosp.address,
            city=hosp.city,
            district=hosp.district,
            phone=hosp.phone,
            latitude=hosp.latitude,
            longitude=hosp.longitude,
            emergency_available=hosp.emergency_available,
            operating_status=hosp.operating_status,
            distance_km=dist_km,
            estimated_travel_minutes=eta_min,
            suitability_score=suitability_score,
            ranking_explanation=ranking_explanation,
            availability_state=avail_state,  # type: ignore[arg-type]
            icu_available_beds=icu_avail,
            general_available_beds=gen_avail,
            total_available_beds=total_avail,
            beds=bed_summaries,
            available_specialties=specialties,
            last_inventory_updated=last_inv_updated,
        )

    def search_hospitals(self, payload: SosHospitalSearchRequest) -> SosHospitalSearchResponse:
        # Reuse Intelligent Care Engine for ML/deterministic suitability ranking
        care_req = PatientRequirementRequest(
            symptoms_text=(payload.query or "").strip() or "Nearby hospital discovery",
            required_specialty=payload.specialty,
            preferred_location=payload.city,
            latitude=payload.latitude,
            longitude=payload.longitude,
            care_category="emergency" if payload.emergency_only else ("icu" if payload.icu_only else "general"),
            bed_category_preference="ICU" if payload.icu_only else payload.bed_category,
            urgency="emergency" if (payload.emergency_only or payload.icu_only) else "urgent",
            max_distance_km=payload.radius_km,
            limit=20,
        )
        care_res = IntelligentCareService(self.db).recommend(care_req, allow_ai_extraction=False)
        care_by_id = {r.hospital_id: r for r in care_res.recommendations}

        stmt = select(Hospital).options(
            selectinload(Hospital.bed_inventories),
            selectinload(Hospital.doctors),
        )
        if payload.city and not (payload.latitude is not None and payload.longitude is not None):
            stmt = stmt.where(Hospital.city.ilike(f"%{payload.city.strip()}%"))
        if payload.emergency_only:
            stmt = stmt.where(Hospital.emergency_available.is_(True))

        all_hospitals = list(self.db.scalars(stmt).all())
        cards: List[SosHospitalCardOut] = []
        for hosp in all_hospitals:
            rec = care_by_id.get(hosp.id)
            explanation = (
                "; ".join(rec.match_reasons[:2])
                if rec and rec.match_reasons
                else "Matched from verified synthetic hospital database."
            )
            card = self._build_hospital_card(
                hosp,
                latitude=payload.latitude,
                longitude=payload.longitude,
                suitability_score=round(rec.suitability_score, 3) if rec else None,
                ranking_explanation=explanation,
            )
            if (
                payload.latitude is not None
                and payload.longitude is not None
                and card.distance_km is not None
                and card.distance_km > payload.radius_km
            ):
                continue
            if payload.icu_only and not (card.icu_available_beds is not None and card.icu_available_beds > 0):
                continue
            if payload.bed_category:
                cat_match = next((b for b in card.beds if b.bed_category == payload.bed_category), None)
                if not cat_match or cat_match.available_beds <= 0:
                    continue
            if payload.specialty:
                spec_lower = payload.specialty.strip().lower()
                if not any(spec_lower in s.lower() for s in card.available_specialties):
                    continue
            if payload.query:
                q = payload.query.strip().lower()
                # Apply query filter only if it matches hospital name/city/specialty (avoid filtering out natural-language phrases)
                if len(q.split()) <= 2 and q not in {"hospital", "hospitals", "nearby", "icu", "beds", "emergency"}:
                    haystack = " ".join(
                        [card.hospital_name, card.city, card.district, *card.available_specialties]
                    ).lower()
                    if q not in haystack:
                        continue
            cards.append(card)

        cards.sort(
            key=lambda c: (
                -(c.suitability_score if c.suitability_score is not None else 0.0),
                c.distance_km if c.distance_km is not None else 9999.0,
                -(c.total_available_beds if c.total_available_beds is not None else -1),
            )
        )
        limited = cards[: payload.limit]
        loc_source = (
            "authorized_coordinates"
            if payload.latitude is not None and payload.longitude is not None
            else (f"city:{payload.city}" if payload.city else "odisha_all")
        )
        return SosHospitalSearchResponse(
            hospitals=limited,
            total_count=len(cards),
            search_radius_km=payload.radius_km,
            location_source=loc_source,
            inference_mode=care_res.inference_mode,
            last_updated=_utc_now(),
        )

    def get_hospital_doctors(
        self, hospital_id: int, specialty: Optional[str] = None
    ) -> List[SosDoctorMatchOut]:
        hosp = self.db.get(Hospital, hospital_id)
        if hosp is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )
        today = date.today()
        stmt = (
            select(Doctor)
            .options(selectinload(Doctor.hospital), selectinload(Doctor.availabilities))
            .where(Doctor.hospital_id == hospital_id, Doctor.is_active.is_(True))
        )
        if specialty and specialty.strip():
            stmt = stmt.where(Doctor.specialization.ilike(f"%{specialty.strip()}%"))
        docs = list(self.db.scalars(stmt.limit(20)).all())
        out: List[SosDoctorMatchOut] = []
        for d in docs:
            avail_slots = [
                DoctorSlotOut.model_validate(s)
                for s in sorted(
                    [
                        av
                        for av in d.availabilities
                        if av.availability_status == "Available" and av.availability_date >= today
                    ],
                    key=lambda av: (av.availability_date, av.start_time),
                )[:6]
            ]
            out.append(
                SosDoctorMatchOut(
                    id=d.id,
                    doctor_code=d.doctor_code,
                    full_name=d.full_name,
                    specialization=d.specialization,
                    qualifications=d.qualifications,
                    experience_years=d.experience_years,
                    hospital_id=d.hospital_id,
                    hospital_name=hosp.hospital_name,
                    consultation_type=d.consultation_type,
                    languages=d.languages,
                    consultation_fee=float(d.consultation_fee),
                    available_slots=avail_slots,
                )
            )
        return out

    def get_hospital_availability(self, hospital_id: int) -> List[SosBedCategorySummary]:
        hosp = self.db.scalar(
            select(Hospital)
            .options(selectinload(Hospital.bed_inventories))
            .where(Hospital.id == hospital_id)
        )
        if hosp is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )
        return [
            SosBedCategorySummary(
                bed_category=b.bed_category,
                total_beds=b.total_beds,
                occupied_beds=b.occupied_beds,
                reserved_beds=b.reserved_beds,
                available_beds=b.available_beds,
                availability_status=b.availability_status,
                last_updated=b.last_updated,
            )
            for b in sorted(hosp.bed_inventories, key=lambda item: item.bed_category)
        ]

    def get_hospital_detail_bundle(
        self,
        hospital_id: int,
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
    ) -> SosHospitalDetailResponse:
        hosp = self.db.scalar(
            select(Hospital)
            .options(
                selectinload(Hospital.bed_inventories),
                selectinload(Hospital.doctors),
            )
            .where(Hospital.id == hospital_id)
        )
        if hosp is None:
            raise AppException(
                f"Hospital {hospital_id} not found.",
                status_code=status.HTTP_404_NOT_FOUND,
                error_code="HOSPITAL_NOT_FOUND",
            )
        card = self._build_hospital_card(hosp, latitude=latitude, longitude=longitude)
        doctors = self.get_hospital_doctors(hospital_id)
        return SosHospitalDetailResponse(
            hospital=card,
            doctors=doctors,
            last_updated=_utc_now(),
        )
