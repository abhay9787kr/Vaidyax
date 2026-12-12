import { apiClient } from '@/lib/api-client'
import type {
  ApiResponse,
  Doctor,
  DoctorAvailability,
  PaginatedResponse,
  SpecialtyCount,
} from '@/types/api'

export interface DoctorSearchParams {
  q?: string
  specialization?: string
  hospital_id?: number
  city?: string
  consultation_mode?: string
  availability_date?: string
  language?: string
  page?: number
  page_size?: number
}

export const doctorService = {
  async list(params: DoctorSearchParams = {}): Promise<PaginatedResponse<Doctor>> {
    const res = await apiClient.get<PaginatedResponse<Doctor>>('/doctors', { params })
    return res.data
  },

  async search(params: DoctorSearchParams = {}): Promise<PaginatedResponse<Doctor>> {
    const res = await apiClient.get<PaginatedResponse<Doctor>>('/doctors/search', { params })
    return res.data
  },

  async getSpecialties(): Promise<SpecialtyCount[]> {
    const res = await apiClient.get<ApiResponse<SpecialtyCount[]>>('/doctors/specialties')
    return res.data.data
  },

  async getDetail(doctorId: number): Promise<Doctor> {
    const res = await apiClient.get<ApiResponse<Doctor>>(`/doctors/${doctorId}`)
    return res.data.data
  },

  async getAvailability(
    doctorId: number,
    params: { availability_date?: string; status?: string } = {},
  ): Promise<DoctorAvailability[]> {
    const res = await apiClient.get<ApiResponse<DoctorAvailability[]>>(
      `/doctors/${doctorId}/availability`,
      { params },
    )
    return res.data.data
  },
}
