import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AmbulanceCommandCentrePage } from '@/features/ambulance/AmbulanceCommandCentrePage'
import { DriverAmbulancePage } from '@/features/ambulance/DriverAmbulancePage'
import { PatientAmbulancePage } from '@/features/ambulance/PatientAmbulancePage'
import { ambulanceService } from '@/services/ambulance.service'
import { hospitalService } from '@/services/hospital.service'

vi.mock('@/features/ambulance/components/AmbulanceGridMap', () => ({
  AmbulanceGridMap: ({
    ambulances,
    incidents = [],
  }: {
    ambulances: { id: number; vehicle_code: string }[]
    incidents?: { id: number; incident_code: string }[]
  }) => (
    <div data-testid="mock-ambulance-grid-map">
      {ambulances.map((a) => (
        <span key={a.id} data-testid={`amb-marker-${a.id}`}>
          {a.vehicle_code}
        </span>
      ))}
      {incidents.map((i) => (
        <span key={i.id} data-testid={`inc-marker-${i.id}`}>
          {i.incident_code}
        </span>
      ))}
    </div>
  ),
}))

vi.mock('@/features/authentication/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1041,
      full_name: 'Platform Admin',
      email: 'platform.admin.1041@demo.vaidyax.in',
      phone: '+919800000000',
      role: 'platform_admin',
      is_active: true,
      created_at: '2026-12-12T00:00:00Z',
    },
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}))

function renderWithClient(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('VaidyaX Ambulance Grid Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(hospitalService, 'nearby').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [],
      pagination: { page: 1, page_size: 20, total_items: 0, total_pages: 1 },
    })
  })

  it('renders Ambulance Command Centre with simulation banner, fleet markers, and controls', async () => {
    vi.spyOn(ambulanceService, 'getSimulationStatus').mockResolvedValue({
      running: false,
      paused: false,
      speed_multiplier: 2,
      tick_count: 0,
      active_simulated_missions: 0,
      mode_banner: 'SIMULATION MODE — SYNTHETIC DATA',
    })
    vi.spyOn(ambulanceService, 'listFleet').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [
        {
          id: 1,
          vehicle_code: 'SIM-AMB-001',
          ambulance_type: 'ALS',
          operator_name: 'CareGrid Demo Fleet',
          operational_status: 'AVAILABLE',
          current_latitude: 20.3533,
          current_longitude: 85.8266,
          is_gps_stale: false,
          is_active: true,
          is_simulation: true,
          data_source: 'synthetic_demo',
          capabilities: [{ capability_code: 'ADVANCED_LIFE_SUPPORT', label: 'ALS', verified_in_fleet: true }],
        },
      ],
      pagination: { page: 1, page_size: 100, total_items: 1, total_pages: 1 },
    })
    vi.spyOn(ambulanceService, 'getMetrics').mockResolvedValue({
      mode: 'simulation',
      total_ambulances: 24,
      available_ambulances: 22,
      assigned_ambulances: 0,
      en_route_ambulances: 0,
      on_scene_ambulances: 0,
      transporting_ambulances: 0,
      offline_ambulances: 1,
      maintenance_ambulances: 1,
      active_incidents: 0,
      completed_missions: 3,
      average_dispatch_seconds: 18.0,
      average_estimated_response_minutes: 11.5,
      computed_at: '2026-12-12T10:00:00Z',
    })
    vi.spyOn(ambulanceService, 'listIncidents').mockResolvedValue([])
    vi.spyOn(ambulanceService, 'listMissions').mockResolvedValue([])
    const startSpy = vi.spyOn(ambulanceService, 'startSimulation').mockResolvedValue({
      running: true,
      paused: false,
      speed_multiplier: 2,
      tick_count: 1,
      active_simulated_missions: 2,
      mode_banner: 'SIMULATION MODE — SYNTHETIC DATA',
    })

    renderWithClient(<AmbulanceCommandCentrePage />)

    expect(await screen.findByText('SIMULATION MODE — SYNTHETIC DATA')).toBeInTheDocument()
    expect(await screen.findByTestId('amb-marker-1')).toBeInTheDocument()
    expect(screen.getByText('24')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Start Simulation/i }))
    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledTimes(1)
    })
  })

  it('renders Patient Ambulance booking flow with 112 access and consent validation', async () => {
    vi.spyOn(ambulanceService, 'listIncidents').mockResolvedValue([])
    vi.spyOn(ambulanceService, 'listFleet').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [],
      pagination: { page: 1, page_size: 100, total_items: 0, total_pages: 1 },
    })
    const createSpy = vi.spyOn(ambulanceService, 'createIncident').mockResolvedValue({
      incident: {
        id: 10,
        incident_code: 'INC-LIVE-10',
        emergency_category: 'GENERAL_EMERGENCY',
        priority: 'HIGH',
        latitude: 20.2961,
        longitude: 85.8245,
        location_consent: true,
        incident_status: 'ASSIGNED',
        is_simulation: false,
        data_source: 'live_request',
        requested_at: '2026-12-12T10:00:00Z',
      },
      mission: {
        id: 5,
        mission_code: 'MSN-LIVE-5',
        incident_id: 10,
        ambulance_id: 25,
        vehicle_code: 'AMB-OD-001',
        pickup_latitude: 20.2961,
        pickup_longitude: 85.8245,
        mission_status: 'ASSIGNED',
        assigned_at: '2026-12-12T10:00:05Z',
        estimated_distance_km: 3.5,
        estimated_duration_min: 9.0,
        assignment_reason: 'AMB-OD-001 selected',
        handover_confirmed_by_hospital: false,
        is_simulation: false,
        route_coordinates: [],
      },
      ambulance: {
        id: 25,
        vehicle_code: 'AMB-OD-001',
        ambulance_type: 'ALS',
        operator_name: 'VaidyaX Demo Unit',
        operational_status: 'ASSIGNED',
        current_latitude: 20.31,
        current_longitude: 85.82,
        is_gps_stale: false,
        is_active: true,
        is_simulation: false,
        data_source: 'synthetic_demo',
        capabilities: [],
      },
      recommended_hospitals: [],
    })

    renderWithClient(<PatientAmbulancePage />)
    expect(screen.getByRole('link', { name: /Call 112 Now/i })).toHaveAttribute('href', 'tel:112')

    // Confirm manual pickup consent checkbox
    const consentBox = screen.getByRole('checkbox')
    fireEvent.click(consentBox)

    fireEvent.click(screen.getByRole('button', { name: /Request Ambulance/i }))
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })
  })

  it('renders Driver Ambulance dashboard with duty controls and mission accept button', async () => {
    vi.spyOn(ambulanceService, 'getDriverMission').mockResolvedValue({
      driver_id: 1,
      duty_status: 'ON_DUTY',
      ambulance: {
        id: 25,
        vehicle_code: 'AMB-OD-001',
        ambulance_type: 'ALS',
        operator_name: 'VaidyaX Demo Unit',
        operational_status: 'ASSIGNED',
        current_latitude: 20.31,
        current_longitude: 85.82,
        is_gps_stale: false,
        is_active: true,
        is_simulation: false,
        data_source: 'synthetic_demo',
        capabilities: [],
      },
      mission: {
        id: 9,
        mission_code: 'MSN-LIVE-9',
        incident_id: 20,
        ambulance_id: 25,
        pickup_latitude: 20.2961,
        pickup_longitude: 85.8245,
        destination_hospital_name: 'Kalinga Care Hospital (Demo)',
        mission_status: 'ASSIGNED',
        assigned_at: '2026-12-12T10:00:00Z',
        assignment_reason: 'Closest eligible ALS vehicle',
        handover_confirmed_by_hospital: false,
        is_simulation: false,
        route_coordinates: [],
      },
    })
    const acceptSpy = vi.spyOn(ambulanceService, 'driverAcceptMission').mockResolvedValue({
      id: 9,
      mission_code: 'MSN-LIVE-9',
      incident_id: 20,
      ambulance_id: 25,
      pickup_latitude: 20.2961,
      pickup_longitude: 85.8245,
      mission_status: 'DRIVER_ACCEPTED',
      assigned_at: '2026-12-12T10:00:00Z',
      assignment_reason: 'Closest eligible ALS vehicle',
      handover_confirmed_by_hospital: false,
      is_simulation: false,
      route_coordinates: [],
    })

    renderWithClient(<DriverAmbulancePage />)
    expect(await screen.findByText(/Active Mission: MSN-LIVE-9/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Accept Assignment/i }))
    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(9)
    })
  })
})
