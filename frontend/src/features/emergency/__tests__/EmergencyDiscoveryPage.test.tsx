import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EmergencyDiscoveryPage } from '@/features/emergency/EmergencyDiscoveryPage'
import * as routingService from '@/features/map/services/routing.service'
import { hospitalService } from '@/services/hospital.service'
import type { NearbyHospital, PaginatedResponse } from '@/types/api'

// Lightweight mock for HospitalMap so jsdom tests verify marker props, selection, and route state
vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: ({
    hospitals,
    selectedHospitalId,
    route,
    onSelectHospital,
  }: {
    hospitals: NearbyHospital[]
    selectedHospitalId: number | null
    route: { hospitalName: string } | null
    onSelectHospital: (h: NearbyHospital) => void
  }) => (
    <div data-testid="mock-hospital-map" data-selected-id={selectedHospitalId ?? ''}>
      {hospitals.map((h) => (
        <button
          key={h.id}
          type="button"
          data-testid={`map-marker-${h.id}`}
          onClick={() => onSelectHospital(h)}
        >
          Marker: {h.hospital_name}
        </button>
      ))}
      {route ? <div data-testid="map-route-active">{route.hospitalName}</div> : null}
    </div>
  ),
}))

const SAMPLE_HOSPITALS: NearbyHospital[] = [
  {
    id: 1,
    hospital_code: 'OD-HOSP-0001',
    hospital_name: 'Kalinga Care Hospital (Demo)',
    hospital_type: 'Private',
    address: 'Plot 12, Patia',
    locality: 'Patia',
    city: 'Bhubaneswar',
    district: 'Khordha',
    state: 'Odisha',
    postal_code: '751024',
    latitude: 20.35,
    longitude: 85.82,
    phone: '+916742300001',
    emergency_available: true,
    operating_status: 'Operational',
    updated_at: '2026-12-12T08:00:00Z',
    distance_km: 5.2,
    distance_note: 'Straight-line',
    bed_inventories: [
      {
        id: 1,
        hospital_id: 1,
        bed_category: 'General',
        total_beds: 40,
        occupied_beds: 25,
        available_beds: 15,
        availability_status: 'Available',
        last_updated: '2026-12-12T08:00:00Z',
      },
    ],
  },
  {
    id: 2,
    hospital_code: 'OD-HOSP-0002',
    hospital_name: 'Utkal General Hospital (Demo)',
    hospital_type: 'Government',
    address: 'Unit-6',
    locality: 'Unit-6',
    city: 'Bhubaneswar',
    district: 'Khordha',
    state: 'Odisha',
    postal_code: '751001',
    latitude: 20.27,
    longitude: 85.83,
    phone: '+916742300002',
    emergency_available: true,
    operating_status: 'Operational',
    updated_at: '2026-12-12T08:00:00Z',
    distance_km: 3.1,
    distance_note: 'Straight-line',
    bed_inventories: [
      {
        id: 2,
        hospital_id: 2,
        bed_category: 'General',
        total_beds: 30,
        occupied_beds: 30,
        available_beds: 0,
        availability_status: 'Full',
        last_updated: '2026-12-12T08:00:00Z',
      },
    ],
  },
]

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <EmergencyDiscoveryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('EmergencyDiscoveryPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders hospital markers, filters results, handles geolocation error, and requests OSRM route', async () => {
    const response: PaginatedResponse<NearbyHospital> = {
      success: true,
      message: 'OK',
      data: SAMPLE_HOSPITALS,
      pagination: { page: 1, page_size: 20, total_items: 2, total_pages: 1 },
    }
    vi.spyOn(hospitalService, 'nearby').mockResolvedValue(response)
    vi.spyOn(routingService, 'fetchOsrmDrivingRoute').mockResolvedValue({
      hospitalId: 1,
      hospitalName: 'Kalinga Care Hospital (Demo)',
      roadDistanceKm: 6.8,
      durationMinutes: 14,
      coordinates: [
        [20.2961, 85.8245],
        [20.35, 85.82],
      ],
    })

    renderPage()

    expect(await screen.findByTestId('map-marker-1')).toBeInTheDocument()
    expect(screen.getByTestId('map-marker-2')).toBeInTheDocument()
    expect(
      screen.getByText(/Hospital inventory shown in this demonstration uses simulated data/i),
    ).toBeInTheDocument()

    // Selecting marker updates selected hospital
    fireEvent.click(screen.getByTestId('map-marker-1'))
    const maps = screen.getAllByTestId('mock-hospital-map')
    expect(maps[maps.length - 1]).toHaveAttribute('data-selected-id', '1')

    // Filtering to "unavailable" hides hospital 1 and keeps hospital 2
    fireEvent.change(screen.getByLabelText(/Bed Availability Filter/i), {
      target: { value: 'unavailable' },
    })
    await waitFor(() => {
      expect(screen.queryByTestId('map-marker-1')).not.toBeInTheDocument()
      expect(screen.getByTestId('map-marker-2')).toBeInTheDocument()
    })

    // Reset filter to all and request Road Route for hospital 1
    fireEvent.change(screen.getByLabelText(/Bed Availability Filter/i), {
      target: { value: 'all' },
    })
    const routeButtons = await screen.findAllByRole('button', { name: /Road Route/i })
    fireEvent.click(routeButtons[0])

    expect(await screen.findByText(/Estimated Road Route \(OSRM\)/i)).toBeInTheDocument()
    expect(screen.getByText(/6\.8 km/)).toBeInTheDocument()
    expect(screen.getByText(/14 min/)).toBeInTheDocument()

    // Geolocation error is handled cleanly
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: unknown, err: (e: { code: number; PERMISSION_DENIED: number }) => void) =>
          err({ code: 1, PERMISSION_DENIED: 1 }),
      },
    })
    fireEvent.click(screen.getByRole('button', { name: /Share My Current Location/i }))
    expect(await screen.findByText(/Location permission was denied/i)).toBeInTheDocument()
  })

  it('displays empty state when no hospitals match', async () => {
    vi.spyOn(hospitalService, 'nearby').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [],
      pagination: { page: 1, page_size: 20, total_items: 0, total_pages: 0 },
    })
    renderPage()
    expect(await screen.findByText(/No hospitals match these filters/i)).toBeInTheDocument()
  })
})
