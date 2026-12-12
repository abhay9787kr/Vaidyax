from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

AmbulanceType = Literal["BLS", "ALS", "ICU_CRITICAL", "NEONATAL", "PATIENT_TRANSPORT"]
AmbulanceStatus = Literal[
    "AVAILABLE",
    "ASSIGNED",
    "EN_ROUTE",
    "ON_SCENE",
    "TRANSPORTING",
    "MAINTENANCE",
    "OFFLINE",
]
DriverDutyStatus = Literal["OFF_DUTY", "ON_DUTY", "ON_MISSION", "BREAK"]
IncidentPriority = Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"]


class AmbulanceCapabilityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    capability_code: str
    label: str
    verified_in_fleet: bool


class AmbulanceDriverSummaryOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    phone: Optional[str] = None
    duty_status: str
    verification_status: str
    last_seen_at: Optional[datetime] = None


class AmbulanceOut(BaseModel):
    id: int
    vehicle_code: str
    registration_number: Optional[str] = None
    ambulance_type: str
    operator_name: str
    hospital_id: Optional[int] = None
    operational_status: str
    current_latitude: Optional[float] = None
    current_longitude: Optional[float] = None
    last_location_update: Optional[datetime] = None
    is_gps_stale: bool = False
    is_active: bool
    is_simulation: bool
    data_source: str
    capabilities: List[AmbulanceCapabilityOut] = Field(default_factory=list)
    driver: Optional[AmbulanceDriverSummaryOut] = None
    active_mission_id: Optional[int] = None


class AmbulanceCreateRequest(BaseModel):
    vehicle_code: str = Field(min_length=3, max_length=40)
    registration_number: str = Field(min_length=4, max_length=40)
    ambulance_type: AmbulanceType = "BLS"
    operator_name: str = Field(min_length=2, max_length=150)
    hospital_id: Optional[int] = None
    current_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    current_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    capability_codes: List[str] = Field(default_factory=list)
    is_simulation: bool = False


class AmbulanceUpdateRequest(BaseModel):
    operational_status: Optional[AmbulanceStatus] = None
    hospital_id: Optional[int] = None
    is_active: Optional[bool] = None
    operator_name: Optional[str] = Field(default=None, min_length=2, max_length=150)


class AmbulanceIncidentCreateRequest(BaseModel):
    emergency_category: str = Field(min_length=2, max_length=60)
    description: Optional[str] = Field(default=None, max_length=600)
    priority: Optional[IncidentPriority] = None
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    location_accuracy: Optional[float] = Field(default=None, ge=0)
    location_consent: bool = True
    contact_phone: Optional[str] = Field(default=None, max_length=30)
    idempotency_key: Optional[str] = Field(default=None, max_length=120)
    preferred_hospital_id: Optional[int] = None
    auto_dispatch: bool = True
    is_simulation: bool = False


class AmbulanceIncidentOut(BaseModel):
    id: int
    incident_code: str
    patient_id: Optional[int] = None
    requested_by_user_id: Optional[int] = None
    emergency_category: str
    description: Optional[str] = None
    priority: str
    latitude: float
    longitude: float
    location_accuracy: Optional[float] = None
    location_consent: bool
    contact_phone: Optional[str] = None
    incident_status: str
    assigned_mission_id: Optional[int] = None
    is_simulation: bool
    data_source: str
    requested_at: datetime
    classification_summary: Optional[Dict[str, object]] = None


class DestinationHospitalRecommendation(BaseModel):
    hospital_id: int
    hospital_name: str
    hospital_type: str
    city: str
    latitude: float
    longitude: float
    emergency_available: bool
    available_beds_total: int
    icu_beds_available: int
    matching_specialty_doctors: int
    estimated_distance_km: float
    estimated_duration_min: float
    suitability_score: float
    reason: str
    inventory_last_updated: Optional[datetime] = None
    acceptance_disclaimer: str = (
        "Synthetic bed estimate only; does not constitute emergency department acceptance."
    )


class DispatchCandidateOut(BaseModel):
    ambulance_id: int
    vehicle_code: str
    ambulance_type: str
    operational_status: str
    eligible: bool
    ineligible_reasons: List[str] = Field(default_factory=list)
    total_score: float
    ml_predicted_score: Optional[float] = None
    ml_model_version: Optional[str] = None
    hospital_proximity_km: Optional[float] = None
    estimated_distance_km: Optional[float] = None
    estimated_duration_min: Optional[float] = None
    route_source: str = "osrm"
    score_breakdown: Dict[str, float] = Field(default_factory=dict)
    explanation: str


class DispatchAssignRequest(BaseModel):
    ambulance_id: Optional[int] = None
    destination_hospital_id: Optional[int] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=120)
    override_reason: Optional[str] = Field(default=None, max_length=300)


class AmbulanceMissionOut(BaseModel):
    id: int
    mission_code: str
    incident_id: int
    ambulance_id: int
    vehicle_code: Optional[str] = None
    driver_id: Optional[int] = None
    pickup_latitude: float
    pickup_longitude: float
    destination_hospital_id: Optional[int] = None
    destination_hospital_name: Optional[str] = None
    destination_hospital_latitude: Optional[float] = None
    destination_hospital_longitude: Optional[float] = None
    mission_status: str
    assigned_at: datetime
    accepted_at: Optional[datetime] = None
    dispatched_at: Optional[datetime] = None
    arrived_at: Optional[datetime] = None
    pickup_completed_at: Optional[datetime] = None
    hospital_arrived_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    estimated_arrival_at: Optional[datetime] = None
    estimated_distance_km: Optional[float] = None
    estimated_duration_min: Optional[float] = None
    assignment_reason: str
    dispatch_score: Optional[float] = None
    handover_confirmed_by_hospital: bool
    is_simulation: bool
    route_coordinates: List[List[float]] = Field(default_factory=list)


class IncidentTrackingOut(BaseModel):
    incident: AmbulanceIncidentOut
    mission: Optional[AmbulanceMissionOut] = None
    ambulance: Optional[AmbulanceOut] = None
    recommended_hospitals: List[DestinationHospitalRecommendation] = Field(default_factory=list)


class DriverDutyRequest(BaseModel):
    duty_status: DriverDutyStatus


class DriverLocationRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_meters: Optional[float] = Field(default=None, ge=0)
    speed_kmh: Optional[float] = Field(default=None, ge=0)
    heading_deg: Optional[float] = Field(default=None, ge=0, le=360)
    location_source: str = Field(default="browser_gps", max_length=40)


class DriverMissionRejectRequest(BaseModel):
    mission_id: int
    reason: str = Field(min_length=3, max_length=300)


class DriverMissionActionRequest(BaseModel):
    mission_id: int
    status: Literal[
        "DRIVER_ACCEPTED",
        "DISPATCHED",
        "EN_ROUTE_TO_PICKUP",
        "ARRIVED_AT_PICKUP",
        "PATIENT_PICKED_UP",
        "EN_ROUTE_TO_HOSPITAL",
        "ARRIVED_AT_HOSPITAL",
        "COMPLETED",
    ]
    note: Optional[str] = Field(default=None, max_length=300)


class FleetMetricsOut(BaseModel):
    mode: Literal["simulation", "live"]
    total_ambulances: int
    available_ambulances: int
    assigned_ambulances: int
    en_route_ambulances: int
    on_scene_ambulances: int
    transporting_ambulances: int
    offline_ambulances: int
    maintenance_ambulances: int
    active_incidents: int
    completed_missions: int
    average_dispatch_seconds: Optional[float] = None
    average_estimated_response_minutes: Optional[float] = None
    computed_at: datetime


class SimulationStatusOut(BaseModel):
    running: bool
    paused: bool
    speed_multiplier: float
    tick_count: int
    active_simulated_missions: int
    last_tick_at: Optional[datetime] = None
    mode_banner: str = "SIMULATION MODE — SYNTHETIC DATA"


class SimulationSpeedRequest(BaseModel):
    speed_multiplier: Literal[1, 2, 5, 10]


class SimulationIncidentRequest(BaseModel):
    emergency_category: Optional[str] = None
    auto_dispatch: bool = True
