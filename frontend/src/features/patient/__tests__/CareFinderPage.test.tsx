import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CareFinderPage } from '@/features/patient/CareFinderPage'
import {
  intelligentCareService,
  type IntelligentCareResponse,
} from '@/services/intelligentCare.service'
import type { NearbyHospital } from '@/types/api'

vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: ({
    hospitals,
    selectedHospitalId,
    onSelectHospital,
  }: {
    hospitals: NearbyHospital[]
    selectedHospitalId: number | null
    onSelectHospital: (h: NearbyHospital) => void
  }) => (
    <div data-testid="care-finder-map" data-selected-id={selectedHospitalId ?? ''}>
      {hospitals.map((h) => (
        <button
          key={h.id}
          type="button"
          data-testid={`care-marker-${h.id}`}
          onClick={() => onSelectHospital(h)}
        >
          {h.hospital_name}
        </button>
      ))}
    </div>
  ),
}))

function renderCareFinder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CareFinderPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CareFinderPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(intelligentCareService, 'getModelInfo').mockResolvedValue({
      model_name: 'VaidyaX Operational Care Ranker',
      model_version: '1.0.0',
      model_type: 'CalibratedClassifierCV',
      inference_mode: 'ml_plus_baseline',
      target_definition: 'Synthetic service match',
      training_dataset_description: '450 scenarios',
      evaluation_metrics: { ml_roc_auc: 0.91 },
      feature_names: ['specialty_match'],
      disclaimer: 'Synthetic',
    })
  })

  it('validates empty input, renders ranked recommendations, suitability score, emergency escalation, and map selection', async () => {
    const mockResponse: IntelligentCareResponse = {
      request_id: 'req-1',
      parsed_requirements: {
        patient_reported: {},
        used_ai_extraction: false,
        location_confidence: 'city_center',
        requires_emergency_capability: true,
        emergency_escalation: true,
        emergency_red_flags: ['chest pain or discomfort'],
        emergency_guidance: 'Call 112 immediately.',
      },
      emergency_escalation: true,
      recommendations: [
        {
          hospital_id: 1,
          hospital_code: 'OD-HOSP-0001',
          hospital_name: 'Kalinga Care Hospital (Demo)',
          hospital_type: 'Private',
          address: 'Plot 12, Patia',
          locality: 'Patia',
          city: 'Bhubaneswar',
          district: 'Khordha',
          phone: '+916742300001',
          latitude: 20.35,
          longitude: 85.82,
          emergency_available: true,
          operating_status: 'Operational',
          suitability_score: 88.5,
          baseline_score: 84.0,
          operational_probability: 0.915,
          distance_km: 4.2,
          matched_specialty: 'Cardiology',
          matching_doctor_count: 2,
          bed_inventories: [],
          availability_status: 'Available',
          match_reasons: ['Matched specialty: Cardiology (2 active doctor(s) in demo directory)'],
          limitations: ['Synthetic demonstration data'],
          data_source: 'synthetic_demo',
          last_updated: '2026-12-12T08:00:00Z',
        },
      ],
      total_candidates_evaluated: 200,
      eligible_candidates: 12,
      model_version: '1.0.0',
      inference_mode: 'ml_plus_baseline',
      disclaimer: 'Synthetic demo',
    }

    vi.spyOn(intelligentCareService, 'recommend').mockResolvedValueOnce(mockResponse)

    renderCareFinder()

    // Empty submit triggers validation
    fireEvent.click(screen.getByRole('button', { name: /Analyze & Recommend Hospitals/i }))
    expect(
      await screen.findByText(/Please describe your symptoms or select at least a specialty/i),
    ).toBeInTheDocument()

    // Enter emergency symptoms and submit
    fireEvent.change(screen.getByLabelText(/Symptoms or care requirements/i), {
      target: { value: 'Severe chest pain in Bhubaneswar' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Analyze & Recommend Hospitals/i }))

    expect(
      await screen.findByText(/Emergency Safety Escalation — Call 112 Immediately/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Score 88.5/100')).toBeInTheDocument()
    expect(screen.getByTestId('care-finder-map')).toHaveAttribute('data-selected-id', '1')

    await waitFor(() => {
      expect(screen.getByTestId('care-marker-1')).toBeInTheDocument()
    })
  })
})
