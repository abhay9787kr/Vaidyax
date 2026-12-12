import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as routingService from '@/features/map/services/routing.service'
import { NavigationPage } from '@/features/navigation/NavigationPage'
import { bookingService } from '@/services/booking.service'
import { hospitalService } from '@/services/hospital.service'
import type { HospitalDetail } from '@/types/api'
import type { BookingRecord } from '@/services/booking.service'

vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: ({
    userLocation,
    route,
  }: {
    userLocation: { coords: { lat: number; lon: number } }
    route: { summaryLabel?: string } | null
  }) => (
    <div data-testid="mock-hospital-map">
      <span data-testid="map-user-coords">
        {userLocation.coords.lat.toFixed(4)},{userLocation.coords.lon.toFixed(4)}
      </span>
      <span data-testid="map-route-label">{route?.summaryLabel ?? 'none'}</span>
    </div>
  ),
}))

const SAMPLE_HOSPITAL: HospitalDetail = {
  id: 1,
  hospital_code: 'VX-BBSR-001',
  hospital_name: 'Kalinga Care Demo Hospital',
  hospital_type: 'Multi-specialty',
  address: 'Patia Main Road',
  locality: 'Patia',
  city: 'Bhubaneswar',
  district: 'Khordha',
  state: 'Odisha',
  postal_code: '751024',
  latitude: 20.3555,
  longitude: 85.8189,
  phone: '0674-2000001',
  emergency_available: true,
  operating_status: 'Operational',
  bed_inventories: [],
  data_notice: 'Synthetic demo',
  updated_at: '2026-12-12T10:00:00Z',
}

const SAMPLE_ROUTES = [
  {
    id: 'route-0',
    hospitalId: 1,
    hospitalName: 'Kalinga Care Demo Hospital',
    roadDistanceKm: 7.2,
    durationMinutes: 15,
    etaMinMinutes: 13,
    etaMaxMinutes: 19,
    summaryLabel: 'Nandankanan Rd',
    stepCount: 6,
    coordinates: [
      [20.2961, 85.8245],
      [20.3555, 85.8189],
    ] as [number, number][],
    suitabilityScore: 100,
    isRecommended: true,
    recommendationReason: 'Recommended: fastest/most balanced option.',
    limitations: ['Estimated using public OSRM routing without live traffic data.'],
  },
  {
    id: 'route-1',
    hospitalId: 1,
    hospitalName: 'Kalinga Care Demo Hospital',
    roadDistanceKm: 9.5,
    durationMinutes: 22,
    etaMinMinutes: 19,
    etaMaxMinutes: 28,
    summaryLabel: 'NH16 Bypass',
    stepCount: 10,
    coordinates: [
      [20.2961, 85.8245],
      [20.3555, 85.8189],
    ] as [number, number][],
    suitabilityScore: 20,
    isRecommended: false,
    recommendationReason: 'Alternative option (~7 min slower than recommended).',
    limitations: ['Estimated using public OSRM routing without live traffic data.'],
  },
]

function renderNav(initialEntry: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/patient/navigation" element={<NavigationPage />} />
          <Route path="/patient/bookings" element={<div>Bookings Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('NavigationPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads hospital, compares routes, tracks GPS via watchPosition, detects arrival, and cleans up', async () => {
    vi.spyOn(hospitalService, 'getDetail').mockResolvedValue(SAMPLE_HOSPITAL)
    vi.spyOn(routingService, 'fetchOsrmRouteAlternatives').mockResolvedValue(SAMPLE_ROUTES)

    let watchSuccessCb: ((pos: GeolocationPosition) => void) | null = null
    const clearWatchMock = vi.fn()
    const watchPositionMock = vi.fn((success: (pos: GeolocationPosition) => void) => {
      watchSuccessCb = success
      return 42
    })

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn(),
        watchPosition: watchPositionMock,
        clearWatch: clearWatchMock,
      },
    })

    const { unmount } = renderNav('/patient/navigation?hospitalId=1')

    expect(await screen.findByText(/Navigate to Kalinga Care Demo Hospital/i)).toBeInTheDocument()
    const primaryRouteMatches = await screen.findAllByText('Nandankanan Rd')
    expect(primaryRouteMatches.length).toBeGreaterThan(0)
    expect(screen.getByText('NH16 Bypass')).toBeInTheDocument()

    // Select alternative route
    fireEvent.click(screen.getByText('NH16 Bypass'))
    expect(screen.getByTestId('map-route-label')).toHaveTextContent('NH16 Bypass')

    // Start navigation -> starts watchPosition
    fireEvent.click(screen.getByRole('button', { name: /Start Navigation/i }))
    expect(watchPositionMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Navigation Active')).toBeInTheDocument()

    // Simulate GPS movement with low accuracy first
    act(() => {
      watchSuccessCb?.({
        coords: {
          latitude: 20.32,
          longitude: 85.82,
          accuracy: 400,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
      } as GeolocationPosition)
    })

    expect(screen.getByText('GPS Inaccurate')).toBeInTheDocument()
    expect(screen.getByTestId('map-user-coords')).toHaveTextContent('20.3200,85.8200')

    // Simulate arrival within 150m of hospital (20.3555, 85.8189)
    act(() => {
      watchSuccessCb?.({
        coords: {
          latitude: 20.3556,
          longitude: 85.819,
          accuracy: 15,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
      } as GeolocationPosition)
    })

    expect(screen.getByText('GPS Active')).toBeInTheDocument()
    expect(await screen.findByText(/You appear to have arrived/i)).toBeInTheDocument()

    // Confirm arrival manually -> stops watcher
    fireEvent.click(screen.getByRole('button', { name: /Confirm Arrival/i }))
    expect(clearWatchMock).toHaveBeenCalledWith(42)
    expect(screen.getByText('Arrival Confirmed')).toBeInTheDocument()

    unmount()
  })

  it('handles GPS permission denied and routing failure gracefully', async () => {
    vi.spyOn(hospitalService, 'getDetail').mockResolvedValue(SAMPLE_HOSPITAL)
    vi.spyOn(routingService, 'fetchOsrmRouteAlternatives').mockRejectedValue(
      new Error('Public OSRM routing service is currently unreachable.'),
    )

    const getCurrentPositionMock = vi.fn(
      (_s: unknown, errorCb: (err: GeolocationPositionError) => void) => {
        errorCb({
          code: 1,
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
          message: 'User denied geolocation',
        } as GeolocationPositionError)
      },
    )

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: getCurrentPositionMock,
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
    })

    renderNav('/patient/navigation?hospitalId=1')

    expect(
      await screen.findByText(/Public OSRM routing service is currently unreachable/i),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Use My GPS Location/i }))
    expect(await screen.findByText('GPS Permission Denied')).toBeInTheDocument()
  })

  it('shows warning when linked booking is cancelled', async () => {
    vi.spyOn(hospitalService, 'getDetail').mockResolvedValue(SAMPLE_HOSPITAL)
    vi.spyOn(routingService, 'fetchOsrmRouteAlternatives').mockResolvedValue(SAMPLE_ROUTES)
    vi.spyOn(bookingService, 'getBooking').mockResolvedValue({
      id: 10,
      booking_reference: 'VX-CANCEL1',
      patient_id: 1,
      hospital_id: 1,
      bed_inventory_id: 2,
      bed_category: 'ICU',
      status: 'CANCELLED',
      requested_at: '2026-12-12T10:00:00Z',
      expires_at: '2026-12-12T10:10:00Z',
      updated_at: '2026-12-12T10:02:00Z',
      disclaimer: 'Synthetic demo',
    } as BookingRecord)

    renderNav('/patient/navigation?hospitalId=1&bookingRef=VX-CANCEL1')

    await waitFor(() => {
      expect(screen.getByText(/VX-CANCEL1/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/is cancelled and is no longer active/i)).toBeInTheDocument()
  })

  it('handles missing hospital coordinates without crashing', async () => {
    vi.spyOn(hospitalService, 'getDetail').mockResolvedValue({
      ...SAMPLE_HOSPITAL,
      latitude: 999,
      longitude: 999,
    })

    renderNav('/patient/navigation?hospitalId=1')

    expect(
      await screen.findByText(/does not have valid coordinates in the database/i),
    ).toBeInTheDocument()
  })
})

// Keep TypeScript happy if ReactNode imported
export type { ReactNode }
