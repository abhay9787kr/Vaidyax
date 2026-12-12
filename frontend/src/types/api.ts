export type UserRole = 'patient' | 'doctor' | 'hospital_admin' | 'platform_admin' | 'driver'

export interface PaginationMeta {
  page: number
  page_size: number
  total_items: number
  total_pages: number
}

export interface ApiResponse<T> {
  success: boolean
  message: string
  data: T
}

export interface PaginatedResponse<T> {
  success: boolean
  message: string
  data: T[]
  pagination: PaginationMeta
  disclaimer?: string | null
}

export interface ApiErrorPayload {
  success: false
  error: {
    code: string
    message: string
    details?: unknown
  }
}

export interface UserPublic {
  id: number
  full_name: string
  email: string
  phone: string
  role: UserRole
  hospital_id?: number | null
  is_active: boolean
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: UserPublic
}

export interface BedInventory {
  id: number
  hospital_id: number
  bed_category: string
  total_beds: number
  occupied_beds: number
  available_beds: number
  availability_status: string
  last_updated: string
}

export interface BedInventoryWithHospital extends BedInventory {
  hospital_name: string
  hospital_code: string
  city: string
  district: string
  emergency_available: boolean
}

export interface HospitalSummary {
  id: number
  hospital_code: string
  hospital_name: string
  hospital_type: string
  address: string
  locality: string
  city: string
  district: string
  state: string
  postal_code: string
  latitude: number
  longitude: number
  phone: string
  emergency_available: boolean
  operating_status: string
  updated_at: string
}

export interface HospitalDetail extends HospitalSummary {
  bed_inventories: BedInventory[]
  data_notice: string
}

export interface NearbyHospital extends HospitalSummary {
  distance_km: number
  distance_note: string
  bed_inventories: BedInventory[]
}

export interface Doctor {
  id: number
  user_id: number
  doctor_code: string
  full_name: string
  specialization: string
  qualifications: string
  experience_years: number
  hospital_id: number
  consultation_type: string
  languages: string
  consultation_fee: number
  is_active: boolean
  hospital_name?: string | null
  hospital_city?: string | null
}

export interface DoctorAvailability {
  id: number
  doctor_id: number
  hospital_id: number
  availability_date: string
  start_time: string
  end_time: string
  availability_status: string
  consultation_mode: string
  last_updated: string
}

export interface SpecialtyCount {
  specialization: string
  doctor_count: number
}

export interface PatientProfile {
  id: number
  user_id: number
  full_name: string
  email: string
  phone: string
  date_of_birth: string
  gender: string
  blood_group: string
  emergency_contact: string
  city: string
  state: string
  created_at: string
}

export interface MedicalRecord {
  id: number
  patient_id: number
  record_type: string
  title: string
  description: string
  document_reference: string
  hospital_id?: number | null
  doctor_id?: number | null
  record_date: string
  created_at: string
}

export interface ConsentGrant {
  id: number
  patient_id: number
  granted_to_user_id: number
  record_id: number
  purpose: string
  granted_at: string
  expires_at: string
  revoked_at?: string | null
  consent_status: 'Active' | 'Expired' | 'Revoked' | string
}

export interface PatientDashboardSummary {
  role: 'patient'
  profile_complete: boolean
  patient_id?: number
  city?: string
  blood_group?: string
  medical_record_count: number
  active_consent_count: number
}

export interface DoctorDashboardSummary {
  role: 'doctor'
  profile_complete?: boolean
  doctor_profile?: Doctor
  hospital?: HospitalSummary | null
  availability_summary?: {
    total_slots: number
    available_slots: number
  }
}

export interface HospitalAdminDashboardSummary {
  role: 'hospital_admin'
  hospital: HospitalSummary | null
  total_beds?: number
  occupied_beds?: number
  available_beds?: number
  bed_categories: BedInventory[]
  last_inventory_update?: string | null
  data_notice?: string
}

export interface PlatformAdminDashboardSummary {
  role: 'platform_admin'
  total_hospitals: number
  total_doctors: number
  total_patients: number
  total_bed_inventory: number
  total_available_beds: number
  dataset_status: string
  data_notice: string
}

export type DashboardSummary =
  | PatientDashboardSummary
  | DoctorDashboardSummary
  | HospitalAdminDashboardSummary
  | PlatformAdminDashboardSummary

export type AssistantLanguage = 'en' | 'hi' | 'or'

export type SafeActionType =
  | 'OPEN_HOSPITAL'
  | 'OPEN_DOCTOR'
  | 'OPEN_EMERGENCY_DISCOVERY'
  | 'OPEN_HOSPITALS'
  | 'OPEN_DOCTORS'
  | 'OPEN_MEDICAL_RECORDS'
  | 'OPEN_CONSENTS'

export interface AssistantHospitalResult {
  result_type: 'hospital'
  id: number
  hospital_name: string
  hospital_type: string
  address: string
  locality: string
  city: string
  district: string
  phone: string
  emergency_available: boolean
  distance_km?: number | null
  bed_summary?: string | null
  bed_category?: string | null
  available_beds?: number | null
}

export interface AssistantDoctorResult {
  result_type: 'doctor'
  id: number
  full_name: string
  specialization: string
  qualifications: string
  experience_years: number
  hospital_id: number
  hospital_name?: string | null
  hospital_city?: string | null
  consultation_type: string
  languages: string
  consultation_fee: number
}

export type AssistantResultItem = AssistantHospitalResult | AssistantDoctorResult

export interface AssistantAction {
  type: SafeActionType
  label: string
  target_id?: number | null
}

export interface AssistantChatRequest {
  message: string
  language?: AssistantLanguage
  conversation_id?: string
  location_hint?: string
  shared_coordinates?: {
    latitude: number
    longitude: number
  }
}

export interface AssistantChatResponse {
  reply: string
  language: AssistantLanguage
  intent: string
  conversation_id: string
  urgency: 'normal' | 'urgent' | 'emergency'
  results: AssistantResultItem[]
  actions: AssistantAction[]
  data_disclaimer: string
}
