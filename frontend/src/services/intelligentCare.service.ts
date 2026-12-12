import { apiClient } from '@/lib/api-client'
import type { ApiResponse, BedInventory } from '@/types/api'

export interface PatientRequirementPayload {
  symptoms_text?: string
  known_condition?: string
  required_specialty?: string
  preferred_location?: string
  latitude?: number
  longitude?: number
  care_category?:
    | 'general'
    | 'emergency'
    | 'icu'
    | 'pediatric'
    | 'maternity'
    | 'surgical'
    | 'specialist'
  bed_category_preference?: 'General' | 'ICU' | 'Emergency' | 'HDU' | 'Pediatric ICU'
  urgency: 'routine' | 'urgent' | 'emergency'
  accessibility_required?: boolean
  additional_notes?: string
  max_distance_km?: number
  limit?: number
}

export interface HospitalRecommendation {
  hospital_id: number
  hospital_code: string
  hospital_name: string
  hospital_type: string
  address: string
  locality: string
  city: string
  district: string
  phone: string
  latitude: number
  longitude: number
  emergency_available: boolean
  operating_status: string
  suitability_score: number
  baseline_score: number
  operational_probability?: number | null
  distance_km?: number | null
  matched_specialty?: string | null
  matching_doctor_count: number
  bed_inventories: BedInventory[]
  availability_status: string
  match_reasons: string[]
  limitations: string[]
  data_source: 'synthetic_demo'
  last_updated: string
}

export interface IntelligentCareResponse {
  request_id: string
  parsed_requirements: {
    patient_reported: Record<string, unknown>
    used_ai_extraction: boolean
    effective_specialty?: string | null
    effective_bed_category?: string | null
    effective_city?: string | null
    location_confidence: string
    requires_emergency_capability: boolean
    emergency_escalation: boolean
    emergency_red_flags: string[]
    emergency_guidance?: string | null
  }
  emergency_escalation: boolean
  recommendations: HospitalRecommendation[]
  total_candidates_evaluated: number
  eligible_candidates: number
  model_version: string
  inference_mode: 'ml_plus_baseline' | 'deterministic_fallback'
  data_freshness?: string | null
  disclaimer: string
}

export interface IntelligentCareModelInfo {
  model_name: string
  model_version: string
  model_type: string
  inference_mode: 'ml_plus_baseline' | 'deterministic_fallback'
  target_definition: string
  training_dataset_description: string
  trained_at?: string | null
  evaluation_metrics: Record<string, number>
  feature_names: string[]
  disclaimer: string
}

export const intelligentCareService = {
  async recommend(payload: PatientRequirementPayload): Promise<IntelligentCareResponse> {
    const res = await apiClient.post<ApiResponse<IntelligentCareResponse>>(
      '/intelligent-care/recommendations',
      payload,
    )
    return res.data.data
  },

  async getModelInfo(): Promise<IntelligentCareModelInfo> {
    const res = await apiClient.get<ApiResponse<IntelligentCareModelInfo>>(
      '/intelligent-care/model-info',
    )
    return res.data.data
  },
}
