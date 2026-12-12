import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EmergencyDiscoveryPage } from '@/features/emergency/EmergencyDiscoveryPage'
import * as routingService from '@/features/map/services/routing.service'
import { apiClient } from '@/lib/api-client'
import { hospitalService } from '@/services/hospital.service'
import { sosService } from '@/services/sos.service'

vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: () => <div data-testid="mock-hospital-map" />,
}))

function renderSosV2() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <EmergencyDiscoveryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('VaidyaX Intelligent SOS 2.0', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(hospitalService, 'nearby').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [],
      pagination: { page: 1, page_size: 20, total_items: 0, total_pages: 1 },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('analyzes situation, renders matched hospitals/doctors/slots, and books slot with explicit confirmation', async () => {
    vi.spyOn(sosService, 'analyze').mockResolvedValue({
      request_id: 'req-1',
      language: 'en',
      reported_category: 'CHEST_PAIN',
      relevant_specialties: ['Cardiology', 'Emergency Medicine'],
      safety_guidance: {
        urgent: true,
        emergency_number: '112',
        headline: 'Possible cardiac emergency — Call 112 immediately',
        guidance: 'Do not wait for an appointment if chest pain is severe.',
        non_diagnostic_notice: 'Not a diagnosis',
      },
      hospitals: [
        {
          hospital_id: 1,
          hospital_code: 'OD-HOSP-0001',
          hospital_name: 'Kalinga Heart Demo Hospital',
          hospital_type: 'Multi-specialty',
          address: 'Patia',
          locality: 'Patia',
          city: 'Bhubaneswar',
          district: 'Khordha',
          phone: '0674-2000001',
          latitude: 20.35,
          longitude: 85.82,
          emergency_available: true,
          operating_status: 'Operational',
          suitability_score: 91,
          baseline_score: 88,
          operational_probability: 0.9,
          distance_km: 4.5,
          matched_specialty: 'Cardiology',
          matching_doctor_count: 2,
          bed_inventories: [],
          availability_status: 'Available',
          match_reasons: ['Cardiology available'],
          limitations: [],
          data_source: 'synthetic_demo',
          last_updated: '2026-12-12T10:00:00Z',
        },
      ],
      doctors: [
        {
          id: 5,
          doctor_code: 'DOC-0005',
          full_name: 'Dr. Ananya Patnaik',
          specialization: 'Cardiology',
          qualifications: 'MD, DM',
          experience_years: 12,
          hospital_id: 1,
          hospital_name: 'Kalinga Heart Demo Hospital',
          consultation_type: 'Both',
          languages: 'English, Odia',
          consultation_fee: 600,
          available_slots: [
            {
              id: 77,
              doctor_id: 5,
              hospital_id: 1,
              availability_date: '2026-12-14',
              start_time: '10:30:00',
              end_time: '11:00:00',
              availability_status: 'Available',
              consultation_mode: 'In-person',
            },
          ],
        },
      ],
      inference_mode: 'ml_plus_baseline',
      model_version: '1.0.0',
      limitations: ['Synthetic data'],
      disclaimer: 'Synthetic demo',
    })

    const challengeSpy = vi
      .spyOn(sosService, 'createAppointmentChallenge')
      .mockResolvedValue({
        confirmation_token: 'chal-token-1234567890abcdef',
        expires_in_seconds: 120,
        doctor_id: 5,
        doctor_name: 'Dr. Ananya Patnaik',
        specialization: 'Cardiology',
        hospital_id: 1,
        hospital_name: 'Kalinga Heart Demo Hospital',
        doctor_availability_id: 77,
        availability_date: '2026-12-14',
        start_time: '10:30:00',
        end_time: '11:00:00',
        consultation_mode: 'In-person',
      })

    const bookSpy = vi.spyOn(sosService, 'bookSlot').mockResolvedValue({
      appointment_id: 12,
      appointment_code: 'APT-SOS9999',
      status: 'REQUESTED',
      doctor_id: 5,
      doctor_name: 'Dr. Ananya Patnaik',
      hospital_id: 1,
      hospital_name: 'Kalinga Heart Demo Hospital',
      doctor_availability_id: 77,
      scheduled_at: '2026-12-14T10:30:00Z',
      consultation_mode: 'In-person',
      disclaimer: 'Synthetic demo',
    })

    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        success: true,
        message: 'OK',
        data: { ticket: 'live-ticket-slot', expires_in_seconds: 45 },
      },
    })

    const mockWs = {
      readyState: 1,
      send: vi.fn(),
      close: vi.fn(),
      onmessage: null as ((evt: MessageEvent) => void) | null,
      onerror: null as (() => void) | null,
      onclose: null as (() => void) | null,
    }
    class MockWebSocket {
      static OPEN = 1
      constructor() {
        return mockWs
      }
    }
    vi.stubGlobal('WebSocket', MockWebSocket)

    renderSosV2()

    fireEvent.click(screen.getByRole('button', { name: /Start Live Voice Session/i }))
    await waitFor(() => expect(mockWs.onmessage).not.toBeNull())

    act(() => {
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'discovery_event',
          event_type: 'doctors_updated',
          payload: {
            hospital_id: 1,
            doctors: [
              {
                id: 5,
                doctor_code: 'DOC-005',
                full_name: 'Dr. Ananya Patnaik',
                specialization: 'Cardiology',
                qualifications: 'MBBS, MD, DM',
                experience_years: 11,
                hospital_id: 1,
                hospital_name: 'Kalinga Heart Demo Hospital',
                consultation_type: 'In-person',
                languages: 'Odia, Hindi, English',
                consultation_fee: 600,
                available_slots: [
                  {
                    id: 77,
                    doctor_id: 5,
                    hospital_id: 1,
                    availability_date: '2026-12-14',
                    start_time: '10:30:00',
                    end_time: '11:00:00',
                    availability_status: 'Available',
                    consultation_mode: 'In-person',
                  },
                ],
              },
            ],
          },
        }),
      } as MessageEvent)
    })

    expect(await screen.findByText('Dr. Ananya Patnaik')).toBeInTheDocument()

    // Select slot -> issues challenge & opens confirmation modal
    fireEvent.click(screen.getByRole('button', { name: /10:30/i }))
    expect(await screen.findByText('Confirm Doctor Appointment Request')).toBeInTheDocument()
    await waitFor(() => {
      expect(challengeSpy).toHaveBeenCalledWith({ doctor_id: 5, doctor_availability_id: 77 })
    })

    // Explicit confirmation
    const confirmBtn = screen.getByRole('button', { name: /Confirm Appointment/i })
    await waitFor(() => expect(confirmBtn).not.toBeDisabled())
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(bookSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          doctor_id: 5,
          doctor_availability_id: 77,
          confirmation_token: 'chal-token-1234567890abcdef',
        }),
      )
    })
    expect(await screen.findByText(/APT-SOS9999/i)).toBeInTheDocument()
  })

  it('connects Gemini Live panel with ticket, handles fallback/transcripts/interrupt, and ends cleanly', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        success: true,
        message: 'OK',
        data: { ticket: 'live-ticket-1', expires_in_seconds: 45 },
      },
    })

    const mockWs = {
      readyState: 1,
      send: vi.fn(),
      close: vi.fn(),
      onmessage: null as ((evt: MessageEvent) => void) | null,
      onerror: null as (() => void) | null,
      onclose: null as (() => void) | null,
    }

    class MockWebSocket {
      static OPEN = 1
      constructor() {
        return mockWs
      }
    }
    vi.stubGlobal('WebSocket', MockWebSocket)

    renderSosV2()

    fireEvent.click(screen.getByRole('button', { name: /Start Live Voice Session/i }))

    await waitFor(() => {
      expect(mockWs.onmessage).not.toBeNull()
    })

    act(() => {
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'status',
          state: 'live',
          model: 'gemini-3.8-live',
        }),
      } as MessageEvent)
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'transcript',
          role: 'assistant',
          text: 'Call 112 immediately if symptoms are severe.',
        }),
      } as MessageEvent)
    })

    expect(screen.getByText('VaidyaX Live Voice Connected')).toBeInTheDocument()
    expect(screen.getByTestId('voice-activity-dots')).toBeInTheDocument()
    expect(
      screen.queryByText(/Call 112 immediately if symptoms are severe/i),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mute Mic/i })).toBeInTheDocument()

    // Send text message in Live panel
    fireEvent.change(screen.getByLabelText(/Text message in Live session/i), {
      target: { value: 'Show cardiologists' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^Send$/i }))
    expect(mockWs.send).toHaveBeenCalledWith(
      expect.stringContaining('"text":"Show cardiologists"'),
    )

    // Interrupt works in live mode
    fireEvent.click(screen.getByRole('button', { name: /Interrupt/i }))
    expect(screen.getByText('Interrupted')).toBeInTheDocument()

    // Switching to fallback hides mic/interrupt controls and shows Retry + text input
    act(() => {
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'status',
          state: 'fallback',
          message: 'Voice connection unavailable — Text Assistant Active.',
        }),
      } as MessageEvent)
    })

    expect(
      screen.getByText('Voice connection unavailable — Text Assistant Active'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mute Mic/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Interrupt/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Retry Voice Connection/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /End Session/i }))
    expect(mockWs.close).toHaveBeenCalled()
    expect(screen.getByText('Session Ended')).toBeInTheDocument()
  })

  it('synchronizes Gemini Live discovery_event updates to the right-side Hospital Discovery Panel', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        success: true,
        message: 'OK',
        data: { ticket: 'live-ticket-2', expires_in_seconds: 45 },
      },
    })

    const mockWs = {
      readyState: 1,
      send: vi.fn(),
      close: vi.fn(),
      onmessage: null as ((evt: MessageEvent) => void) | null,
      onerror: null as (() => void) | null,
      onclose: null as (() => void) | null,
    }
    class MockWebSocket {
      static OPEN = 1
      constructor() {
        return mockWs
      }
    }
    vi.stubGlobal('WebSocket', MockWebSocket)

    const detailSpy = vi.spyOn(sosService, 'getHospitalDetail').mockResolvedValue({
      hospital: {
        hospital_id: 101,
        hospital_name: 'Kalinga Care Demo Hospital',
        hospital_type: 'Multi-specialty',
        address: 'Jaydev Vihar',
        city: 'Bhubaneswar',
        district: 'Khordha',
        phone: '0674-5550101',
        latitude: 20.2961,
        longitude: 85.8245,
        emergency_available: true,
        operating_status: 'Operational',
        distance_km: 2.4,
        estimated_travel_minutes: 5,
        suitability_score: 92,
        ranking_explanation: 'Strong emergency & ICU match',
        availability_state: 'available',
        icu_available_beds: 6,
        general_available_beds: 18,
        total_available_beds: 24,
        beds: [],
        available_specialties: ['Cardiology', 'Emergency Medicine'],
        last_inventory_updated: '2026-12-12T10:00:00Z',
        data_source: 'synthetic_demo',
      },
      doctors: [],
      last_updated: '2026-12-12T10:00:00Z',
      data_source: 'synthetic_demo',
      disclaimer: 'Synthetic demo',
    })
    const routeSpy = vi.spyOn(routingService, 'fetchOsrmDrivingRoute').mockResolvedValue({
      hospitalId: 101,
      hospitalName: 'Kalinga Care Demo Hospital',
      roadDistanceKm: 3.1,
      durationMinutes: 8,
      coordinates: [
        [20.2961, 85.8245],
        [20.305, 85.835],
      ],
    })

    renderSosV2()

    // Two-panel workspace renders both Assistant and Nearby Healthcare Facilities
    expect(screen.getByText('VaidyaX Live Two-Way Voice Assistant')).toBeInTheDocument()
    expect(screen.getByText('Nearby Healthcare Facilities')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Assistant/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Nearby Hospitals \(0\)/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Start Live Voice Session/i }))
    await waitFor(() => expect(mockWs.onmessage).not.toBeNull())

    act(() => {
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'status',
          state: 'live',
          model: 'gemini-3.8-live',
        }),
      } as MessageEvent)
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'discovery_event',
          event_type: 'hospital_results_updated',
          payload: {
            total_count: 1,
            search_radius_km: 25,
            last_updated: '2026-12-12T10:00:00Z',
            auto_select_hospital_id: 101,
            auto_route: true,
            extracted_context: {
              category: 'CHEST_PAIN',
              description: 'There is a cardiac arrest',
              relevant_specialties: ['Cardiology', 'Emergency Medicine'],
              urgent: true,
            },
            hospitals: [
              {
                hospital_id: 101,
                hospital_name: 'Kalinga Care Demo Hospital',
                hospital_type: 'Multi-specialty',
                address: 'Jaydev Vihar',
                city: 'Bhubaneswar',
                district: 'Khordha',
                phone: '0674-5550101',
                latitude: 20.2961,
                longitude: 85.8245,
                emergency_available: true,
                operating_status: 'Operational',
                distance_km: 2.4,
                estimated_travel_minutes: 5,
                suitability_score: 92,
                ranking_explanation: 'Strong emergency & ICU match',
                availability_state: 'available',
                icu_available_beds: 6,
                general_available_beds: 18,
                total_available_beds: 24,
                beds: [
                  {
                    bed_category: 'ICU',
                    total_beds: 10,
                    occupied_beds: 4,
                    reserved_beds: 0,
                    available_beds: 6,
                    availability_status: 'Available',
                    last_updated: '2026-12-12T10:00:00Z',
                  },
                ],
                available_specialties: ['Cardiology', 'Emergency Medicine'],
                last_inventory_updated: '2026-12-12T10:00:00Z',
                data_source: 'synthetic_demo',
              },
            ],
          },
        }),
      } as MessageEvent)
    })

    expect(screen.getByText('Kalinga Care Demo Hospital')).toBeInTheDocument()
    expect(screen.getByText('1 hospitals found')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Nearby Hospitals \(1\)/i })).toBeInTheDocument()
    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith(101, expect.any(Object))
      expect(routeSpy).toHaveBeenCalled()
    })
    expect(await screen.findByText(/OSRM Estimated Route to/i)).toBeInTheDocument()
    expect(screen.getByText(/There is a cardiac arrest/i)).toBeInTheDocument()

    // Switching to another hospital via route_updated updates detail & OSRM route to that hospital
    act(() => {
      mockWs.onmessage?.({
        data: JSON.stringify({
          type: 'discovery_event',
          event_type: 'route_updated',
          payload: {
            hospital_id: 202,
            hospital_name: 'Utkal Specialty Demo Hospital',
            destination: { lat: 20.31, lon: 85.84 },
          },
        }),
      } as MessageEvent)
    })

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith(202, expect.any(Object))
    })
  })
})
