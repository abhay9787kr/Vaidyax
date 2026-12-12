import { apiClient } from '@/lib/api-client'
import type { ApiResponse, PatientProfile } from '@/types/api'

export interface PatientUpdatePayload {
  emergency_contact?: string
  city?: string
  state?: string
  blood_group?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-'
}

export const patientService = {
  async getMe(): Promise<PatientProfile> {
    const res = await apiClient.get<ApiResponse<PatientProfile>>('/patients/me')
    return res.data.data
  },

  async updateMe(payload: PatientUpdatePayload): Promise<PatientProfile> {
    const res = await apiClient.patch<ApiResponse<PatientProfile>>('/patients/me', payload)
    return res.data.data
  },
}
