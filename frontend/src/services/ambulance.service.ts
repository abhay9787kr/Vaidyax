import { z } from 'zod'

import { apiClient } from '@/lib/api-client'
import type { ApiResponse, PaginatedResponse } from '@/types/api'

export type AmbulanceOperationalMode = 'simulation' | 'live'

export type AmbulanceStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'EN_ROUTE'
  | 'ON_SCENE'
  | 'TRANSPORTING'
  | 'MAINTENANCE'
  | 'OFFLINE'

export type DriverDutyStatus = 'OFF_DUTY' | 'ON_DUTY' | 'ON_MISSION' | 'BREAK'

export interface AmbulanceCapability {
  capability_code: string
  label: string
  verified_in_fleet: boolean
}

export interface AmbulanceDriverSummary {
  id: number
  user_id: number
  full_name: string
  phone?: string | null
  duty_status: DriverDutyStatus
  verification_status: string
  last_seen_at?: string | null
}

export interface AmbulanceItem {
  id: number
  vehicle_code: string
  registration_number?: string | null
  ambulance_type: string
  operator_name: string
  hospital_id?: number | null
  operational_status: AmbulanceStatus
  current_latitude?: number | null
  current_longitude?: number | null
  last_location_update?: string | null
  is_gps_stale: boolean
  is_active: boolean
  is_simulation: boolean
  data_source: string
  capabilities: AmbulanceCapability[]
  driver?: AmbulanceDriverSummary | null
  active_mission_id?: number | null
}

export interface AmbulanceIncident {
  id: number
  incident_code: string
  patient_id?: number | null
  requested_by_user_id?: number | null
  emergency_category: string
  description?: string | null
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
  latitude: number
  longitude: number
  location_accuracy?: number | null
  location_consent: boolean
  contact_phone?: string | null
  incident_status: string
  assigned_mission_id?: number | null
  is_simulation: boolean
  data_source: string
  requested_at: string
  classification_summary?: {
    category_code: string
    label: string
    required_capabilities: string[]
    relevant_specialties: string[]
    guidance_note: string
  } | null
}

export interface DestinationHospitalRecommendation {
  hospital_id: number
  hospital_name: string
  hospital_type: string
  city: string
  latitude: number
  longitude: number
  emergency_available: boolean
  available_beds_total: number
  icu_beds_available: number
  matching_specialty_doctors: number
  estimated_distance_km: number
  estimated_duration_min: number
  suitability_score: number
  reason: string
  inventory_last_updated?: string | null
  acceptance_disclaimer: string
}

export interface AmbulanceMission {
  id: number
  mission_code: string
  incident_id: number
  ambulance_id: number
  vehicle_code?: string | null
  driver_id?: number | null
  pickup_latitude: number
  pickup_longitude: number
  destination_hospital_id?: number | null
  destination_hospital_name?: string | null
  destination_hospital_latitude?: number | null
  destination_hospital_longitude?: number | null
  mission_status: string
  assigned_at: string
  accepted_at?: string | null
  dispatched_at?: string | null
  arrived_at?: string | null
  pickup_completed_at?: string | null
  hospital_arrived_at?: string | null
  completed_at?: string | null
  cancelled_at?: string | null
  estimated_arrival_at?: string | null
  estimated_distance_km?: number | null
  estimated_duration_min?: number | null
  assignment_reason: string
  dispatch_score?: number | null
  handover_confirmed_by_hospital: boolean
  is_simulation: boolean
  route_coordinates: number[][]
}

export interface IncidentTracking {
  incident: AmbulanceIncident
  mission?: AmbulanceMission | null
  ambulance?: AmbulanceItem | null
  recommended_hospitals: DestinationHospitalRecommendation[]
}

export interface DispatchCandidate {
  ambulance_id: number
  vehicle_code: string
  ambulance_type: string
  operational_status: string
  eligible: boolean
  ineligible_reasons: string[]
  total_score: number
  estimated_distance_km?: number | null
  estimated_duration_min?: number | null
  route_source: string
  score_breakdown: Record<string, number>
  explanation: string
}

export interface FleetMetrics {
  mode: AmbulanceOperationalMode
  total_ambulances: number
  available_ambulances: number
  assigned_ambulances: number
  en_route_ambulances: number
  on_scene_ambulances: number
  transporting_ambulances: number
  offline_ambulances: number
  maintenance_ambulances: number
  active_incidents: number
  completed_missions: number
  average_dispatch_seconds?: number | null
  average_estimated_response_minutes?: number | null
  computed_at: string
}

export interface SimulationStatus {
  running: boolean
  paused: boolean
  speed_multiplier: number
  tick_count: number
  active_simulated_missions: number
  last_tick_at?: string | null
  mode_banner: string
}

export const createIncidentSchema = z.object({
  emergency_category: z.string().min(2),
  description: z.string().max(600).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  location_accuracy: z.number().nonnegative().optional(),
  location_consent: z.literal(true, {
    errorMap: () => ({ message: 'Location consent or manual pickup confirmation is required.' }),
  }),
  contact_phone: z.string().max(30).optional(),
  auto_dispatch: z.boolean().default(true),
  is_simulation: z.boolean().default(false),
})

export const ambulanceService = {
  async listFleet(mode: AmbulanceOperationalMode, statusFilter?: string) {
    const { data } = await apiClient.get<PaginatedResponse<AmbulanceItem>>('/ambulances', {
      params: { mode, status_filter: statusFilter, page_size: 100 },
    })
    return data
  },

  async getMetrics(mode: AmbulanceOperationalMode) {
    const { data } = await apiClient.get<ApiResponse<FleetMetrics>>('/ambulances/metrics', {
      params: { mode },
    })
    return data.data
  },

  async createAmbulance(payload: {
    vehicle_code: string
    registration_number: string
    ambulance_type: string
    operator_name: string
    hospital_id?: number | null
    current_latitude?: number
    current_longitude?: number
    capability_codes: string[]
    is_simulation?: boolean
  }) {
    const { data } = await apiClient.post<ApiResponse<AmbulanceItem>>('/ambulances', payload)
    return data.data
  },

  async updateAmbulance(
    ambulanceId: number,
    payload: { operational_status?: AmbulanceStatus; is_active?: boolean; hospital_id?: number | null },
  ) {
    const { data } = await apiClient.patch<ApiResponse<AmbulanceItem>>(
      `/ambulances/${ambulanceId}`,
      payload,
    )
    return data.data
  },

  async listIncidents(mode: AmbulanceOperationalMode) {
    const { data } = await apiClient.get<ApiResponse<AmbulanceIncident[]>>(
      '/ambulance-incidents',
      { params: { mode } },
    )
    return data.data
  },

  async createIncident(payload: {
    emergency_category: string
    description?: string
    priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
    latitude: number
    longitude: number
    location_accuracy?: number
    location_consent: boolean
    contact_phone?: string
    idempotency_key?: string
    preferred_hospital_id?: number
    auto_dispatch?: boolean
    is_simulation?: boolean
  }) {
    const { data } = await apiClient.post<ApiResponse<IncidentTracking>>(
      '/ambulance-incidents',
      payload,
    )
    return data.data
  },

  async getIncidentTracking(incidentId: number) {
    const { data } = await apiClient.get<ApiResponse<IncidentTracking>>(
      `/ambulance-incidents/${incidentId}/tracking`,
    )
    return data.data
  },

  async cancelIncident(incidentId: number) {
    const { data } = await apiClient.post<ApiResponse<AmbulanceIncident>>(
      `/ambulance-incidents/${incidentId}/cancel`,
    )
    return data.data
  },

  async analyzeIncident(incidentId: number) {
    const { data } = await apiClient.post<
      ApiResponse<{
        classification: Record<string, unknown>
        candidates: DispatchCandidate[]
        recommended_hospitals: DestinationHospitalRecommendation[]
      }>
    >(`/ambulance-dispatch/${incidentId}/analyze`)
    return data.data
  },

  async assignAmbulance(
    incidentId: number,
    payload: { ambulance_id?: number; destination_hospital_id?: number; override_reason?: string },
  ) {
    const { data } = await apiClient.post<ApiResponse<IncidentTracking>>(
      `/ambulance-dispatch/${incidentId}/assign`,
      payload,
    )
    return data.data
  },

  async reassignAmbulance(
    incidentId: number,
    payload: { ambulance_id?: number; destination_hospital_id?: number; override_reason?: string },
  ) {
    const { data } = await apiClient.post<ApiResponse<IncidentTracking>>(
      `/ambulance-dispatch/${incidentId}/reassign`,
      payload,
    )
    return data.data
  },

  async listMissions(mode: AmbulanceOperationalMode, activeOnly = false) {
    const { data } = await apiClient.get<ApiResponse<AmbulanceMission[]>>(
      '/ambulance-missions',
      { params: { mode, active_only: activeOnly } },
    )
    return data.data
  },

  async updateMissionStatus(missionId: number, status: string, note?: string) {
    const { data } = await apiClient.post<ApiResponse<AmbulanceMission>>(
      `/ambulance-missions/${missionId}/status`,
      { mission_id: missionId, status, note },
    )
    return data.data
  },

  // Driver endpoints
  async getDriverMission() {
    const { data } = await apiClient.get<
      ApiResponse<{
        driver_id: number
        duty_status: DriverDutyStatus
        ambulance: AmbulanceItem | null
        mission: AmbulanceMission | null
      }>
    >('/ambulances/driver/mission')
    return data.data
  },

  async setDriverDuty(duty_status: DriverDutyStatus) {
    const { data } = await apiClient.post<
      ApiResponse<{ driver_id: number; duty_status: DriverDutyStatus; ambulance_status: string | null }>
    >('/ambulances/driver/duty', { duty_status })
    return data.data
  },

  async driverAcceptMission(mission_id: number) {
    const { data } = await apiClient.post<ApiResponse<AmbulanceMission>>(
      '/ambulances/driver/accept',
      { mission_id, status: 'DRIVER_ACCEPTED' },
    )
    return data.data
  },

  async driverRejectMission(mission_id: number, reason: string) {
    const { data } = await apiClient.post<
      ApiResponse<{ rejected_mission_id: number; reassigned_mission_id: number | null }>
    >('/ambulances/driver/reject', { mission_id, reason })
    return data.data
  },

  async driverUpdateStatus(mission_id: number, status: string, note?: string) {
    const { data } = await apiClient.post<ApiResponse<AmbulanceMission>>(
      '/ambulances/driver/status',
      { mission_id, status, note },
    )
    return data.data
  },

  async driverSendLocation(payload: {
    latitude: number
    longitude: number
    accuracy_meters?: number
    speed_kmh?: number
    heading_deg?: number
  }) {
    const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
      '/ambulances/driver/location',
      payload,
    )
    return data.data
  },

  // Simulation endpoints
  async getSimulationStatus() {
    const { data } = await apiClient.get<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/status',
    )
    return data.data
  },

  async startSimulation() {
    const { data } = await apiClient.post<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/start',
    )
    return data.data
  },

  async pauseSimulation() {
    const { data } = await apiClient.post<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/pause',
    )
    return data.data
  },

  async resumeSimulation() {
    const { data } = await apiClient.post<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/resume',
    )
    return data.data
  },

  async resetSimulation() {
    const { data } = await apiClient.post<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/reset',
    )
    return data.data
  },

  async setSimulationSpeed(speed_multiplier: 1 | 2 | 5 | 10) {
    const { data } = await apiClient.post<ApiResponse<SimulationStatus>>(
      '/ambulance-simulation/speed',
      { speed_multiplier },
    )
    return data.data
  },

  async generateSimulatedIncident(emergency_category?: string) {
    const { data } = await apiClient.post<ApiResponse<IncidentTracking>>(
      '/ambulance-simulation/generate-incident',
      { emergency_category, auto_dispatch: true },
    )
    return data.data
  },

  async clearCompletedSimulation() {
    const { data } = await apiClient.post<ApiResponse<{ cleared_missions: number; cleared_incidents: number }>>(
      '/ambulance-simulation/clear-completed',
    )
    return data.data
  },
}
