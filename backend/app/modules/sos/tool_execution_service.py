from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.hospital import Hospital
from app.models.patient import Patient
from app.models.user import User
from app.modules.bookings.models import BedReservation
from app.modules.healthvault.models import Appointment
from app.modules.sos.schemas import (
    SosAnalyzeRequest,
    SosHospitalSearchRequest,
)
from app.modules.sos.service import SosService
from app.services.doctor_service import DoctorService
from app.services.hospital_service import HospitalService
from app.utils.geo import haversine_km

ALLOWED_SOS_TOOLS = {
    "get_patient_location",
    "find_nearby_hospitals",
    "get_hospital_details",
    "search_bed_availability",
    "find_doctors",
    "get_doctor_slots",
    "get_navigation_route",
    "start_navigation",
    "update_hospital_panel",
    "book_ambulance",
    "dispatch_ambulance",
    # Backward-compatible aliases
    "analyze_reported_emergency",
    "find_relevant_hospitals",
    "find_relevant_doctors",
    "get_doctor_availability",
    "get_appointment_slots",
    "get_booking_status",
}

ALLOWED_PANEL_EVENTS = {
    "hospital_search_started",
    "hospital_results_updated",
    "hospital_selected",
    "hospital_details_updated",
    "bed_availability_updated",
    "doctors_updated",
    "doctor_slots_updated",
    "route_updated",
    "start_navigation",
    "ambulance_dispatched",
    "search_empty",
    "search_error",
}


class SosToolExecutionService:
    """Strictly validated, read-only tool executor for Gemini Live function calling."""

    def __init__(
        self,
        db: Session,
        user: User,
        session_location: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.db = db
        self.user = user
        self.session_location = session_location or {}

    def _coords_from_args_or_session(
        self, args: Dict[str, Any]
    ) -> tuple[Optional[float], Optional[float], Optional[str]]:
        lat = args.get("latitude")
        lon = args.get("longitude")
        city = str(args.get("city") or "").strip() or None
        if lat is not None and lon is not None:
            return float(lat), float(lon), city
        if self.session_location.get("authorized"):
            s_lat = self.session_location.get("latitude")
            s_lon = self.session_location.get("longitude")
            s_city = self.session_location.get("city") or city
            if s_lat is not None and s_lon is not None:
                return float(s_lat), float(s_lon), s_city
        if not city and self.session_location.get("city"):
            city = str(self.session_location["city"])
        return None, None, city

    def _resolve_hospital_id(self, args: Dict[str, Any]) -> int:
        if args.get("hospital_id") is not None:
            return int(args["hospital_id"])
        name = str(args.get("hospital_name") or args.get("name") or "").strip()
        if not name:
            raise ValueError("hospital_id or hospital_name is required.")
        hosp = self.db.scalar(
            select(Hospital).where(Hospital.hospital_name.ilike(f"%{name}%")).limit(1)
        )
        if hosp is None:
            for token in [t for t in name.split() if len(t) >= 3]:
                hosp = self.db.scalar(
                    select(Hospital).where(Hospital.hospital_name.ilike(f"%{token}%")).limit(1)
                )
                if hosp is not None:
                    break
        if hosp is None:
            raise ValueError(f"Hospital '{name}' not found.")
        return hosp.id

    def execute(self, tool_name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        if tool_name not in ALLOWED_SOS_TOOLS:
            return {"error": f"Tool '{tool_name}' is not permitted."}

        try:
            if tool_name == "get_patient_location":
                if self.session_location.get("authorized") and (
                    self.session_location.get("latitude") is not None
                    and self.session_location.get("longitude") is not None
                ):
                    return {
                        "authorized": True,
                        "latitude": self.session_location["latitude"],
                        "longitude": self.session_location["longitude"],
                        "city": self.session_location.get("city"),
                        "source": self.session_location.get("source", "geolocation"),
                    }
                return {
                    "authorized": False,
                    "city": self.session_location.get("city"),
                    "note": "Patient has not granted GPS location permission yet. Ask for permission or ask which Odisha city they are in.",
                }

            if tool_name in ("find_nearby_hospitals", "find_relevant_hospitals"):
                lat, lon, city = self._coords_from_args_or_session(args)
                radius_km = min(200.0, max(1.0, float(args.get("radius_km", 25.0))))
                limit = min(15, max(1, int(args.get("limit", 8))))
                req = SosHospitalSearchRequest(
                    city=city,
                    latitude=lat,
                    longitude=lon,
                    radius_km=radius_km,
                    bed_category=args.get("bed_category"),
                    specialty=str(args.get("specialty") or "").strip() or None,
                    emergency_only=bool(args.get("emergency_only", False)),
                    icu_only=bool(args.get("icu_only", False)),
                    query=str(args.get("query") or "").strip() or None,
                    limit=limit,
                )
                res = SosService(self.db).search_hospitals(req)
                payload = res.model_dump(mode="json")
                if res.hospitals:
                    payload["auto_select_hospital_id"] = res.hospitals[0].hospital_id
                    payload["auto_route"] = True
                event_type = (
                    "hospital_results_updated" if res.hospitals else "search_empty"
                )
                return {
                    "hospitals": [
                        {
                            "id": h.hospital_id,
                            "name": h.hospital_name,
                            "city": h.city,
                            "distance_km": h.distance_km,
                            "estimated_travel_minutes": h.estimated_travel_minutes,
                            "emergency_available": h.emergency_available,
                            "icu_available_beds": h.icu_available_beds,
                            "total_available_beds": h.total_available_beds,
                            "availability_state": h.availability_state,
                        }
                        for h in res.hospitals[:6]
                    ],
                    "total_count": res.total_count,
                    "search_radius_km": res.search_radius_km,
                    "data_source": "synthetic_demo",
                    "_discovery_event": {
                        "event_type": event_type,
                        "payload": payload,
                    },
                }

            if tool_name == "search_bed_availability":
                lat, lon, city = self._coords_from_args_or_session(args)
                hospital_id = args.get("hospital_id")
                bed_cat = args.get("bed_category")
                icu_only = str(bed_cat or "").upper() == "ICU" or bool(args.get("icu_only", False))
                if hospital_id is not None:
                    hid = int(hospital_id)
                    detail = SosService(self.db).get_hospital_detail_bundle(
                        hid, latitude=lat, longitude=lon
                    )
                    return {
                        "hospital_id": hid,
                        "hospital_name": detail.hospital.hospital_name,
                        "beds": [b.model_dump(mode="json") for b in detail.hospital.beds],
                        "data_source": "synthetic_demo",
                        "_discovery_event": {
                            "event_type": "bed_availability_updated",
                            "payload": detail.model_dump(mode="json"),
                        },
                    }
                req = SosHospitalSearchRequest(
                    city=city,
                    latitude=lat,
                    longitude=lon,
                    radius_km=min(200.0, max(1.0, float(args.get("radius_km", 25.0)))),
                    bed_category=bed_cat if bed_cat in ("General", "ICU", "Emergency", "HDU", "Pediatric ICU") else None,
                    icu_only=icu_only,
                    limit=min(15, max(1, int(args.get("limit", 8)))),
                )
                res = SosService(self.db).search_hospitals(req)
                return {
                    "hospitals": [
                        {
                            "id": h.hospital_id,
                            "name": h.hospital_name,
                            "icu_available_beds": h.icu_available_beds,
                            "general_available_beds": h.general_available_beds,
                            "total_available_beds": h.total_available_beds,
                            "last_inventory_updated": (
                                h.last_inventory_updated.isoformat()
                                if h.last_inventory_updated
                                else None
                            ),
                        }
                        for h in res.hospitals[:6]
                    ],
                    "data_source": "synthetic_demo",
                    "_discovery_event": {
                        "event_type": "hospital_results_updated" if res.hospitals else "search_empty",
                        "payload": res.model_dump(mode="json"),
                    },
                }

            if tool_name == "get_hospital_details":
                hospital_id = self._resolve_hospital_id(args)
                lat, lon, _ = self._coords_from_args_or_session(args)
                bundle = SosService(self.db).get_hospital_detail_bundle(
                    hospital_id, latitude=lat, longitude=lon
                )
                h = bundle.hospital
                bundle_payload = bundle.model_dump(mode="json")
                bundle_payload["auto_route"] = bool(args.get("include_route", True))
                return {
                    "id": h.hospital_id,
                    "name": h.hospital_name,
                    "address": h.address,
                    "city": h.city,
                    "phone": h.phone,
                    "distance_km": h.distance_km,
                    "estimated_travel_minutes": h.estimated_travel_minutes,
                    "emergency_available": h.emergency_available,
                    "operating_status": h.operating_status,
                    "beds": [b.model_dump(mode="json") for b in h.beds],
                    "specialties": h.available_specialties,
                    "doctor_count": len(bundle.doctors),
                    "data_source": "synthetic_demo",
                    "_discovery_event": {
                        "event_type": "hospital_details_updated",
                        "payload": bundle_payload,
                    },
                }

            if tool_name in ("find_doctors", "find_relevant_doctors"):
                hospital_id = args.get("hospital_id")
                spec = str(args.get("specialty") or "").strip() or None
                _, _, city = self._coords_from_args_or_session(args)
                if hospital_id is not None:
                    hid = int(hospital_id)
                    docs = SosService(self.db).get_hospital_doctors(hid, specialty=spec)
                    docs_payload = [d.model_dump(mode="json") for d in docs]
                else:
                    items, _ = DoctorService(self.db).search_doctors(
                        specialty=spec, city=city, page=1, page_size=8
                    )
                    sos_svc = SosService(self.db)
                    docs_payload = []
                    for d in items:
                        slots = sos_svc.get_doctor_slots(d.id)
                        hosp_name = d.hospital.hospital_name if getattr(d, "hospital", None) else f"Hospital #{d.hospital_id}"
                        docs_payload.append(
                            {
                                "id": d.id,
                                "doctor_code": d.doctor_code,
                                "full_name": d.full_name,
                                "specialization": d.specialization,
                                "qualifications": d.qualifications,
                                "experience_years": d.experience_years,
                                "hospital_id": d.hospital_id,
                                "hospital_name": hosp_name,
                                "consultation_type": d.consultation_type,
                                "languages": d.languages,
                                "consultation_fee": float(d.consultation_fee),
                                "available_slots": [s.model_dump(mode="json") for s in slots[:6]],
                            }
                        )
                return {
                    "doctors": [
                        {
                            "id": d["id"],
                            "name": d["full_name"],
                            "specialization": d["specialization"],
                            "hospital_id": d["hospital_id"],
                            "hospital_name": d["hospital_name"],
                            "available_slot_count": len(d["available_slots"]),
                        }
                        for d in docs_payload
                    ],
                    "data_source": "synthetic_demo",
                    "_discovery_event": {
                        "event_type": "doctors_updated",
                        "payload": {
                            "hospital_id": int(hospital_id) if hospital_id is not None else None,
                            "doctors": docs_payload,
                        },
                    },
                }

            if tool_name in ("get_doctor_slots", "get_doctor_availability", "get_appointment_slots"):
                doctor_id = int(args["doctor_id"])
                slots = SosService(self.db).get_doctor_slots(doctor_id)
                slots_json = [s.model_dump(mode="json") for s in slots[:10]]
                return {
                    "doctor_id": doctor_id,
                    "available_slots": slots_json,
                    "note": "To book a slot, the patient must explicitly confirm in the VaidyaX interface.",
                    "_discovery_event": {
                        "event_type": "doctor_slots_updated",
                        "payload": {"doctor_id": doctor_id, "slots": slots_json},
                    },
                }

            if tool_name == "get_navigation_route":
                hospital_id = self._resolve_hospital_id(args)
                lat, lon, _ = self._coords_from_args_or_session(args)
                detail = HospitalService(self.db).get_hospital_detail(hospital_id)
                dist_km = (
                    round(haversine_km(lat, lon, detail.latitude, detail.longitude), 2)
                    if lat is not None and lon is not None
                    else None
                )
                eta_min = max(2, round((dist_km / 30.0) * 60)) if dist_km is not None else None
                eta_range = (
                    f"{max(2, round(eta_min * 0.85))}-{max(3, round(eta_min * 1.25))} minutes"
                    if eta_min is not None
                    else "Depends on your starting location (OSRM route will calculate on map)"
                )
                start_nav = bool(args.get("start_navigation", False))
                route_payload = {
                    "hospital_id": detail.id,
                    "hospital_name": detail.hospital_name,
                    "destination": {"lat": detail.latitude, "lon": detail.longitude},
                    "origin": (
                        {"lat": lat, "lon": lon}
                        if lat is not None and lon is not None
                        else None
                    ),
                    "straight_line_distance_km": dist_km,
                    "estimated_travel_minutes": eta_min,
                    "estimated_time_interval": eta_range,
                    "start_navigation": start_nav,
                    "estimated_minutes_note": "OSRM driving route & duration estimate will be displayed on the map.",
                }
                return {
                    **route_payload,
                    "_discovery_event": {
                        "event_type": "start_navigation" if start_nav else "route_updated",
                        "payload": route_payload,
                    },
                }

            if tool_name == "start_navigation":
                hospital_id = self._resolve_hospital_id(args)
                lat, lon, _ = self._coords_from_args_or_session(args)
                detail = HospitalService(self.db).get_hospital_detail(hospital_id)
                nav_payload = {
                    "hospital_id": detail.id,
                    "hospital_name": detail.hospital_name,
                    "destination": {"lat": detail.latitude, "lon": detail.longitude},
                    "origin": (
                        {"lat": lat, "lon": lon}
                        if lat is not None and lon is not None
                        else None
                    ),
                }
                return {
                    **nav_payload,
                    "navigation_started": True,
                    "_discovery_event": {
                        "event_type": "start_navigation",
                        "payload": nav_payload,
                    },
                }

            if tool_name == "update_hospital_panel":
                event_type = str(args.get("event_type") or "").strip()
                if event_type not in ALLOWED_PANEL_EVENTS:
                    return {"error": f"Panel event '{event_type}' is not permitted."}
                panel_payload: Dict[str, Any] = {}
                if args.get("hospital_id") is not None:
                    panel_payload["hospital_id"] = int(args["hospital_id"])
                if args.get("doctor_id") is not None:
                    panel_payload["doctor_id"] = int(args["doctor_id"])
                if args.get("message"):
                    panel_payload["message"] = str(args["message"])[:200]
                return {
                    "acknowledged": True,
                    "event_type": event_type,
                    "_discovery_event": {
                        "event_type": event_type,
                        "payload": panel_payload,
                    },
                }

            if tool_name == "analyze_reported_emergency":
                lat, lon, city = self._coords_from_args_or_session(args)
                req = SosAnalyzeRequest(
                    category=args.get("category"),
                    description=str(args.get("description") or "").strip() or None,
                    language=args.get("language") or "en",
                    city=city,
                    latitude=lat,
                    longitude=lon,
                    limit=min(6, max(1, int(args.get("limit", 5)))),
                )
                res = SosService(self.db).analyze(req)
                search_res = SosService(self.db).search_hospitals(
                    SosHospitalSearchRequest(
                        city=city,
                        latitude=lat,
                        longitude=lon,
                        specialty=res.relevant_specialties[0] if res.relevant_specialties else None,
                        emergency_only=res.safety_guidance.urgent,
                        query=req.description,
                        limit=6,
                    )
                )
                if not search_res.hospitals:
                    search_res = SosService(self.db).search_hospitals(
                        SosHospitalSearchRequest(
                            city=city,
                            latitude=lat,
                            longitude=lon,
                            emergency_only=res.safety_guidance.urgent,
                            limit=6,
                        )
                    )
                search_payload = search_res.model_dump(mode="json")
                if search_res.hospitals:
                    search_payload["auto_select_hospital_id"] = search_res.hospitals[0].hospital_id
                    search_payload["auto_route"] = True
                search_payload["extracted_context"] = {
                    "category": res.reported_category,
                    "description": req.description or "",
                    "relevant_specialties": res.relevant_specialties,
                    "urgent": res.safety_guidance.urgent,
                    "safety_headline": res.safety_guidance.headline,
                    "safety_guidance": res.safety_guidance.guidance,
                    "doctors": [d.model_dump(mode="json") for d in res.doctors[:6]],
                }
                return {
                    "reported_category": res.reported_category,
                    "relevant_specialties": res.relevant_specialties,
                    "safety_headline": res.safety_guidance.headline,
                    "safety_guidance": res.safety_guidance.guidance,
                    "hospitals": [
                        {
                            "id": h.hospital_id,
                            "name": h.hospital_name,
                            "city": h.city,
                            "distance_km": h.distance_km,
                            "estimated_travel_minutes": h.estimated_travel_minutes,
                            "emergency_available": h.emergency_available,
                            "icu_available_beds": h.icu_available_beds,
                            "total_available_beds": h.total_available_beds,
                            "suitability_score": h.suitability_score,
                        }
                        for h in search_res.hospitals[:4]
                    ],
                    "doctors": [
                        {
                            "id": d.id,
                            "name": d.full_name,
                            "specialization": d.specialization,
                            "hospital_name": d.hospital_name,
                            "available_slot_count": len(d.available_slots),
                        }
                        for d in res.doctors[:4]
                    ],
                    "disclaimer": res.disclaimer,
                    "_discovery_event": {
                        "event_type": "hospital_results_updated" if search_res.hospitals else "search_empty",
                        "payload": search_payload,
                    },
                }

            if tool_name in ("book_ambulance", "dispatch_ambulance"):
                from app.modules.ambulance_grid.schemas import AmbulanceIncidentCreateRequest
                from app.modules.ambulance_grid.service import AmbulanceGridService

                lat, lon, _city = self._coords_from_args_or_session(args)
                pickup_lat = lat if lat is not None else 20.2961
                pickup_lon = lon if lon is not None else 85.8245

                preferred_hospital_id: Optional[int] = None
                if args.get("hospital_id") is not None or args.get("hospital_name"):
                    try:
                        preferred_hospital_id = self._resolve_hospital_id(args)
                    except ValueError:
                        preferred_hospital_id = None

                category = str(args.get("emergency_category") or "GENERAL_EMERGENCY").strip()
                desc = str(args.get("description") or "Voice-initiated CareGrid ambulance request").strip()

                tracking = AmbulanceGridService(self.db).create_incident(
                    AmbulanceIncidentCreateRequest(
                        emergency_category=category,
                        description=desc,
                        latitude=pickup_lat,
                        longitude=pickup_lon,
                        location_consent=True,
                        preferred_hospital_id=preferred_hospital_id,
                        auto_dispatch=True,
                        is_simulation=False,
                    ),
                    actor=self.user,
                )
                msn = tracking.mission
                amb = tracking.ambulance
                drv = amb.driver if amb else None
                if msn is None or amb is None:
                    return {
                        "assigned": False,
                        "incident_id": tracking.incident.id,
                        "incident_status": tracking.incident.incident_status,
                        "message": "No eligible ambulance is currently available. Please call 112 immediately.",
                        "_discovery_event": {
                            "event_type": "ambulance_dispatched",
                            "payload": tracking.model_dump(mode="json"),
                        },
                    }
                return {
                    "assigned": True,
                    "incident_id": tracking.incident.id,
                    "incident_code": tracking.incident.incident_code,
                    "mission_code": msn.mission_code,
                    "vehicle_code": amb.vehicle_code,
                    "ambulance_type": amb.ambulance_type,
                    "operator_name": amb.operator_name,
                    "driver_name": drv.full_name if drv else "Assigned Demo Crew",
                    "driver_phone": drv.phone if drv else "+91986100101",
                    "destination_hospital": msn.destination_hospital_name,
                    "estimated_duration_min": msn.estimated_duration_min,
                    "estimated_distance_km": msn.estimated_distance_km,
                    "ml_dispatch_score": msn.dispatch_score,
                    "assignment_reason": msn.assignment_reason,
                    "note": "Synthetic demonstration dispatch; real-time movement active on map.",
                    "_discovery_event": {
                        "event_type": "ambulance_dispatched",
                        "payload": tracking.model_dump(mode="json"),
                    },
                }

            if tool_name == "get_booking_status":
                ref = str(args.get("reference") or "").strip()
                patient = self.db.scalar(
                    select(Patient).where(Patient.user_id == self.user.id)
                )
                if patient is None:
                    return {"error": "No patient profile linked to current user."}
                apt = self.db.scalar(
                    select(Appointment).where(
                        Appointment.appointment_code == ref,
                        Appointment.patient_id == patient.id,
                    )
                )
                if apt is not None:
                    return {
                        "type": "doctor_appointment",
                        "reference": apt.appointment_code,
                        "status": apt.status,
                        "scheduled_at": apt.scheduled_at.isoformat(),
                    }
                bed_res = self.db.scalar(
                    select(BedReservation).where(
                        BedReservation.booking_reference == ref,
                        BedReservation.patient_id == patient.id,
                    )
                )
                if bed_res is not None:
                    return {
                        "type": "bed_reservation",
                        "reference": bed_res.booking_reference,
                        "status": bed_res.status,
                    }
                return {"error": "Booking reference not found for your account."}

        except Exception as exc:
            return {"error": f"Invalid tool parameters ({type(exc).__name__})."}

        return {"error": "Unhandled tool."}
