import { apiClient } from '@/lib/api-client'
import type { ApiResponse, DashboardSummary } from '@/types/api'

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    const res = await apiClient.get<ApiResponse<DashboardSummary>>('/dashboard/summary')
    return res.data.data
  },
}
