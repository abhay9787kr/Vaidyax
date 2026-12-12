import { apiClient } from '@/lib/api-client'
import type { EmergencyCategory, SosLanguage } from '@/features/emergency/sos.i18n'
import type { HospitalRecommendation } from '@/services/intelligentCare.service'
import type { ApiResponse } from '@/types/api'

export interface DoctorSlot {
  id: number
  doctor_id: number
  hospital_id: number
  availability_date: string
  start_time: string
  end_time: string
  availability_status: string
  consultation_mode: string
}

export interface SosDoctorMatch {
  id: number
  doctor_code: string
  full_name: string
  specialization: string
  qualifications: string
  experience_years: number
  hospital_id: number
  hospital_name: string
  consultation_type: string
  languages: string
  consultation_fee: number
  available_slots: DoctorSlot[]
}

export interface SosSafetyGuidance {
  urgent: boolean
  emergency_number: string
  headline: string
  guidance: string
  non_diagnostic_notice: string
}

export interface SosAnalyzeResponse {
  request_id: string
  language: SosLanguage
  reported_category: EmergencyCategory
  relevant_specialties: string[]
  safety_guidance: SosSafetyGuidance
  hospitals: HospitalRecommendation[]
  doctors: SosDoctorMatch[]
  inference_mode: string
  model_version: string
  limitations: string[]
  disclaimer: string
}

export interface SosBedCategorySummary {
  bed_category: string
  total_beds: number
  occupied_beds: number
  reserved_beds: number
  available_beds: number
  availability_status: string
  last_updated: string
}

export type SosAvailabilityState = 'available' | 'limited' | 'full' | 'unknown'

export interface SosHospitalCard {
  hospital_id: number
  hospital_name: string
  hospital_type: string
  address: string
  city: string
  district: string
  phone: string
  latitude: number
  longitude: number
  emergency_available: boolean
  operating_status: string
  distance_km: number | null
  estimated_travel_minutes: number | null
  suitability_score: number | null
  ranking_explanation: string
  availability_state: SosAvailabilityState
  icu_available_beds: number | null
  general_available_beds: number | null
  total_available_beds: number | null
  beds: SosBedCategorySummary[]
  available_specialties: string[]
  last_inventory_updated: string | null
  data_source: 'synthetic_demo'
}

export interface SosHospitalSearchRequest {
  city?: string
  latitude?: number
  longitude?: number
  radius_km?: number
  bed_category?: 'General' | 'ICU' | 'Emergency' | 'HDU' | 'Pediatric ICU'
  specialty?: string
  emergency_only?: boolean
  icu_only?: boolean
  query?: string
  limit?: number
}

export interface SosHospitalSearchResponse {
  hospitals: SosHospitalCard[]
  total_count: number
  search_radius_km: number
  location_source: string
  inference_mode: string
  last_updated: string
  data_source: 'synthetic_demo'
  disclaimer: string
}

export interface SosHospitalDetailResponse {
  hospital: SosHospitalCard
  doctors: SosDoctorMatch[]
  last_updated: string
  data_source: 'synthetic_demo'
  disclaimer: string
}

export type SosDiscoveryEventType =
  | 'hospital_search_started'
  | 'hospital_results_updated'
  | 'hospital_selected'
  | 'hospital_details_updated'
  | 'bed_availability_updated'
  | 'doctors_updated'
  | 'doctor_slots_updated'
  | 'route_updated'
  | 'start_navigation'
  | 'ambulance_dispatched'
  | 'search_empty'
  | 'search_error'

export interface SosDiscoveryEvent {
  event_type: SosDiscoveryEventType
  payload: Record<string, unknown>
}

export interface SosAppointmentChallenge {
  confirmation_token: string
  expires_in_seconds: number
  doctor_id: number
  doctor_name: string
  specialization: string
  hospital_id: number
  hospital_name: string
  doctor_availability_id: number
  availability_date: string
  start_time: string
  end_time: string
  consultation_mode: string
}

export interface SosSlotBookingResult {
  appointment_id: number
  appointment_code: string
  status: 'REQUESTED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW'
  doctor_id: number
  doctor_name: string
  hospital_id: number
  hospital_name: string
  doctor_availability_id: number
  scheduled_at: string
  consultation_mode: string
  disclaimer: string
}

export const sosService = {
  async analyze(payload: {
    category?: EmergencyCategory
    description?: string
    language: SosLanguage
    city?: string
    latitude?: number
    longitude?: number
  }): Promise<SosAnalyzeResponse> {
    const res = await apiClient.post<ApiResponse<SosAnalyzeResponse>>('/sos/analyze', payload)
    return res.data.data
  },

  async getDoctorSlots(doctorId: number): Promise<DoctorSlot[]> {
    const res = await apiClient.get<ApiResponse<DoctorSlot[]>>(`/sos/doctors/${doctorId}/slots`)
    return res.data.data
  },

  async createAppointmentChallenge(payload: {
    doctor_id: number
    doctor_availability_id: number
  }): Promise<SosAppointmentChallenge> {
    const res = await apiClient.post<ApiResponse<SosAppointmentChallenge>>(
      '/sos/appointments/challenge',
      payload,
    )
    return res.data.data
  },

  async bookSlot(payload: {
    doctor_id: number
    doctor_availability_id: number
    reason?: string
    idempotency_key: string
    confirmation_token: string
  }): Promise<SosSlotBookingResult> {
    const res = await apiClient.post<ApiResponse<SosSlotBookingResult>>(
      '/sos/appointments',
      payload,
    )
    return res.data.data
  },

  async searchHospitals(
    payload: SosHospitalSearchRequest,
  ): Promise<SosHospitalSearchResponse> {
    const res = await apiClient.post<ApiResponse<SosHospitalSearchResponse>>(
      '/sos/hospitals/search',
      payload,
    )
    return res.data.data
  },

  async getHospitalDetail(
    hospitalId: number,
    coords?: { latitude: number; longitude: number },
  ): Promise<SosHospitalDetailResponse> {
    const res = await apiClient.get<ApiResponse<SosHospitalDetailResponse>>(
      `/sos/hospitals/${hospitalId}`,
      { params: coords },
    )
    return res.data.data
  },

  async getHospitalAvailability(hospitalId: number): Promise<SosBedCategorySummary[]> {
    const res = await apiClient.get<ApiResponse<SosBedCategorySummary[]>>(
      `/sos/hospitals/${hospitalId}/availability`,
    )
    return res.data.data
  },

  async getHospitalDoctors(
    hospitalId: number,
    specialty?: string,
  ): Promise<SosDoctorMatch[]> {
    const res = await apiClient.get<ApiResponse<SosDoctorMatch[]>>(
      `/sos/hospitals/${hospitalId}/doctors`,
      { params: specialty ? { specialty } : undefined },
    )
    return res.data.data
  },
}
