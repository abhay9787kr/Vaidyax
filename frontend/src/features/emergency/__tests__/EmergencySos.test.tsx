import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EmergencyDiscoveryPage } from '@/features/emergency/EmergencyDiscoveryPage'
import { LanguageProvider } from '@/features/i18n/LanguageContext'
import { UniversalLanguageSwitcher } from '@/features/i18n/UniversalLanguageSwitcher'
import { hospitalService } from '@/services/hospital.service'

vi.mock('@/features/map/components/HospitalMap', () => ({
  HospitalMap: () => <div data-testid="mock-hospital-map" />,
}))

function renderSos() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={qc}>
      <LanguageProvider>
        <MemoryRouter>
          <UniversalLanguageSwitcher />
          <EmergencyDiscoveryPage />
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  )
}

describe('VaidyaX SOS (Phase 11)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
    vi.spyOn(hospitalService, 'nearby').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [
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
          distance_km: 4.2,
          distance_note: 'Straight-line',
          bed_inventories: [],
        },
      ],
      pagination: { page: 1, page_size: 20, total_items: 1, total_pages: 1 },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('displays 112 immediately, supports English/Hindi/Odia switching, and renders two-panel workspace', () => {
    renderSos()

    const callLink = screen.getByRole('link', { name: /Call 112 Now/i })
    expect(callLink).toHaveAttribute('href', 'tel:112')

    // Two-panel coordinated workspace is immediately available
    expect(screen.getByText('VaidyaX Live Two-Way Voice Assistant')).toBeInTheDocument()
    expect(screen.getByText('Nearby Healthcare Facilities')).toBeInTheDocument()

    // Switch to Hindi via universal taskbar switcher
    fireEvent.click(screen.getByRole('button', { name: /Change application language/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'हिन्दी' }))
    expect(screen.getByRole('link', { name: /अभी 112 पर कॉल करें/i })).toBeInTheDocument()

    // Switch to Odia via universal taskbar switcher
    fireEvent.click(screen.getByRole('button', { name: /Change application language/i }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'ଓଡ଼ିଆ' }))
    expect(screen.getByRole('link', { name: /ଏବେ 112 କୁ କଲ୍ କରନ୍ତୁ/i })).toBeInTheDocument()
  })

  it('keeps 112 emergency guidance visible without waiting for AI or network', () => {
    renderSos()
    expect(screen.getByRole('link', { name: /Call 112 Now/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Start Live Voice Session/i })).toBeInTheDocument()
  })

  it('handles explicit location sharing, stop sharing, and hospital navigation link', async () => {
    const getCurrentPositionMock = vi.fn((success: (pos: GeolocationPosition) => void) => {
      success({
        coords: {
          latitude: 20.301,
          longitude: 85.831,
          accuracy: 25,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
      } as GeolocationPosition)
    })

    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: getCurrentPositionMock,
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
    })

    renderSos()

    // Auto-fetches real-time GPS location on SOS mount when geolocation is available
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('button', { name: /Stop Sharing Location/i })).toBeInTheDocument()

    // Stop sharing reverts to manual city fallback, and explicit re-share works
    fireEvent.click(screen.getByRole('button', { name: /Stop Sharing Location/i }))
    expect(screen.getByRole('button', { name: /Share My Current Location/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Share My Current Location/i }))
    expect(getCurrentPositionMock).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('button', { name: /Stop Sharing Location/i })).toBeInTheDocument()

    // Nearby hospital with phone & Phase 9 Navigate link
    expect(await screen.findByText('Kalinga Care Hospital (Demo)')).toBeInTheDocument()
    const navLink = screen.getByRole('link', { name: /Navigate/i })
    expect(navLink).toHaveAttribute('href', '/patient/navigation?hospitalId=1')
  })
})
