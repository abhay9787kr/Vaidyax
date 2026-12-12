import { apiClient } from '@/lib/api-client'
import type { ApiResponse, ConsentGrant, PaginatedResponse } from '@/types/api'

export interface CreateConsentPayload {
  granted_to_user_id: number
  record_id: number
  purpose: string
  expires_in_days: number
}

export const consentService = {
  async list(page = 1, page_size = 20): Promise<PaginatedResponse<ConsentGrant>> {
    const res = await apiClient.get<PaginatedResponse<ConsentGrant>>('/consents', {
      params: { page, page_size },
    })
    return res.data
  },

  async create(payload: CreateConsentPayload): Promise<ConsentGrant> {
    const res = await apiClient.post<ApiResponse<ConsentGrant>>('/consents', payload)
    return res.data.data
  },

  async revoke(consentId: number): Promise<ConsentGrant> {
    const res = await apiClient.patch<ApiResponse<ConsentGrant>>(`/consents/${consentId}/revoke`)
    return res.data.data
  },
}
