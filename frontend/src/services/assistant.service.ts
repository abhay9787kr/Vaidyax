import { apiClient } from '@/lib/api-client'
import type { ApiResponse, AssistantChatRequest, AssistantChatResponse } from '@/types/api'

export const assistantService = {
  async chat(payload: AssistantChatRequest): Promise<AssistantChatResponse> {
    const res = await apiClient.post<ApiResponse<AssistantChatResponse>>(
      '/assistant/chat',
      payload,
    )
    return res.data.data
  },
}
