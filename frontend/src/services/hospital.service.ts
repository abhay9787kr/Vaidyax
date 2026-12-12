import { apiClient } from '@/lib/api-client'
import type {
  ApiResponse,
  BedInventory,
  Doctor,
  HospitalDetail,
  HospitalSummary,
  NearbyHospital,
  PaginatedResponse,
} from '@/types/api'

export interface HospitalSearchParams {
  q?: string
  city?: string
  district?: string
  hospital_type?: string
  emergency_available?: boolean
  bed_category?: string
  min_available_beds?: number
  page?: number
  page_size?: number
}

export interface NearbyHospitalParams {
  latitude: number
  longitude: number
  radius_km?: number
  emergency_available?: boolean
  bed_category?: string
  min_available_beds?: number
  page?: number
  page_size?: number
}

export const hospitalService = {
  async list(params: HospitalSearchParams = {}): Promise<PaginatedResponse<HospitalSummary>> {
    const res = await apiClient.get<PaginatedResponse<HospitalSummary>>('/hospitals', { params })
    return res.data
  },

  async search(params: HospitalSearchParams = {}): Promise<PaginatedResponse<HospitalSummary>> {
    const res = await apiClient.get<PaginatedResponse<HospitalSummary>>('/hospitals/search', {
      params,
    })
    return res.data
  },

  async nearby(params: NearbyHospitalParams): Promise<PaginatedResponse<NearbyHospital>> {
    const res = await apiClient.get<PaginatedResponse<NearbyHospital>>('/hospitals/nearby', {
      params,
    })
    return res.data
  },

  async getDetail(hospitalId: number): Promise<HospitalDetail> {
    const res = await apiClient.get<ApiResponse<HospitalDetail>>(`/hospitals/${hospitalId}`)
    return res.data.data
  },

  async getBeds(hospitalId: number): Promise<BedInventory[]> {
    const res = await apiClient.get<ApiResponse<BedInventory[]>>(`/hospitals/${hospitalId}/beds`)
    return res.data.data
  },

  async getDoctors(hospitalId: number, page = 1, page_size = 20): Promise<PaginatedResponse<Doctor>> {
    const res = await apiClient.get<PaginatedResponse<Doctor>>(
      `/hospitals/${hospitalId}/doctors`,
      { params: { page, page_size } },
    )
    return res.data
  },
}
