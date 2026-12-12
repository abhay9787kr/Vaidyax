import { apiClient } from '@/lib/api-client'
import type {
  ApiResponse,
  BedInventory,
  BedInventoryWithHospital,
  PaginatedResponse,
} from '@/types/api'

export interface BedSearchParams {
  hospital_id?: number
  city?: string
  district?: string
  bed_category?: string
  availability_status?: string
  min_available_beds?: number
  emergency_available?: boolean
  page?: number
  page_size?: number
}

export interface BedUpdatePayload {
  total_beds?: number
  occupied_beds?: number
  bed_category?: string
}

export const bedService = {
  async search(params: BedSearchParams = {}): Promise<PaginatedResponse<BedInventoryWithHospital>> {
    const res = await apiClient.get<PaginatedResponse<BedInventoryWithHospital>>('/beds', {
      params,
    })
    return res.data
  },

  async findAvailable(
    params: BedSearchParams = {},
  ): Promise<PaginatedResponse<BedInventoryWithHospital>> {
    const res = await apiClient.get<PaginatedResponse<BedInventoryWithHospital>>(
      '/beds/available',
      { params },
    )
    return res.data
  },

  async updateHospitalBed(
    hospitalId: number,
    bedId: number,
    payload: BedUpdatePayload,
  ): Promise<BedInventory> {
    const res = await apiClient.patch<ApiResponse<BedInventory>>(
      `/hospitals/${hospitalId}/beds/${bedId}`,
      payload,
    )
    return res.data.data
  },
}
