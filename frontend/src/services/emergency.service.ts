import { apiClient } from '@/lib/api-client'
import type { EmergencyCategory, SosLanguage } from '@/features/emergency/sos.i18n'
import type { ApiResponse } from '@/types/api'

export interface EmergencySummaryResponse {
  reported_category: EmergencyCategory
  language: SosLanguage
  user_description: string
  person_affected: string | null
  reported_symptoms: string[]
  approximate_location: string | null
  additional_information: string | null
  missing_information: string[]
  extraction_source: 'gemini' | 'deterministic_fallback'
  ai_unavailable_reason: string | null
  emergency_number: string
  safety_disclaimer: string
}

export function buildClientFallbackSummary(
  description: string,
  category: EmergencyCategory,
  language: SosLanguage,
  reason: string,
): EmergencySummaryResponse {
  return {
    reported_category: category,
    language,
    user_description: description.trim(),
    person_affected: null,
    reported_symptoms: [description.trim()],
    approximate_location: null,
    additional_information: description.trim(),
    missing_information: [
      'Approximate location or nearby landmark',
      'Who is affected (self or another person)',
    ],
    extraction_source: 'deterministic_fallback',
    ai_unavailable_reason: reason,
    emergency_number: '112',
    safety_disclaimer:
      'User-reported emergency summary. VaidyaX is not an emergency service and does not diagnose or dispatch ambulances. Call 112 immediately.',
  }
}

export const emergencyService = {
  async generateSummary(payload: {
    description: string
    category?: EmergencyCategory
    language: SosLanguage
  }): Promise<EmergencySummaryResponse> {
    const res = await apiClient.post<ApiResponse<EmergencySummaryResponse>>(
      '/emergency/summary',
      payload,
    )
    return res.data.data
  },
}
