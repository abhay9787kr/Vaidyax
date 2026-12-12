import { apiClient } from '@/lib/api-client'
import type { ApiResponse, MedicalRecord, PaginatedResponse } from '@/types/api'

export interface CreateRecordPayload {
  record_type:
    | 'Prescription'
    | 'Laboratory Report'
    | 'Diagnostic Report'
    | 'Discharge Summary'
    | 'Consultation Note'
    | 'Vaccination Record'
  title: string
  description: string
  document_reference?: string
  record_date: string
}

export const recordsService = {
  async list(page = 1, page_size = 20): Promise<PaginatedResponse<MedicalRecord>> {
    const res = await apiClient.get<PaginatedResponse<MedicalRecord>>('/records', {
      params: { page, page_size },
    })
    return res.data
  },

  async getDetail(recordId: number): Promise<MedicalRecord> {
    const res = await apiClient.get<ApiResponse<MedicalRecord>>(`/records/${recordId}`)
    return res.data.data
  },

  async create(payload: CreateRecordPayload): Promise<MedicalRecord> {
    const res = await apiClient.post<ApiResponse<MedicalRecord>>('/records', payload)
    return res.data.data
  },

  async remove(recordId: number): Promise<void> {
    await apiClient.delete(`/records/${recordId}`)
  },
}
