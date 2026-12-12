import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HospitalBookingsPage } from '@/features/administration/HospitalBookingsPage'
import { HospitalAvailabilityPage } from '@/features/patient/HospitalAvailabilityPage'
import { PatientBookingsPage } from '@/features/patient/PatientBookingsPage'
import {
  bookingService,
  type BookingRecord,
  type HospitalAvailabilityPortal,
} from '@/services/booking.service'

const SAMPLE_PORTAL: HospitalAvailabilityPortal = {
  hospital_id: 1,
  hospital_code: 'OD-HOSP-0001',
  hospital_name: 'Kalinga Care Hospital (Demo)',
  hospital_type: 'Multi-specialty',
  address: 'Plot 12, Patia',
  locality: 'Patia',
  city: 'Bhubaneswar',
  district: 'Khordha',
  phone: '+916742300001',
  latitude: 20.35,
  longitude: 85.82,
  emergency_available: true,
  operating_status: 'Operational',
  specialties: ['Cardiology', 'General Medicine'],
  bed_categories: [
    {
      id: 10,
      hospital_id: 1,
      bed_category: 'General',
      total_beds: 40,
      occupied_beds: 25,
      reserved_beds: 2,
      available_beds: 13,
      bookable_beds: 13,
      availability_status: 'Available',
      last_updated: '2026-12-12T10:00:00Z',
    },
    {
      id: 11,
      hospital_id: 1,
      bed_category: 'ICU',
      total_beds: 10,
      occupied_beds: 10,
      reserved_beds: 0,
      available_beds: 0,
      bookable_beds: 0,
      availability_status: 'Full',
      last_updated: '2026-12-12T10:00:00Z',
    },
  ],
  hold_duration_minutes: 10,
  last_updated: '2026-12-12T10:00:00Z',
  disclaimer: 'Synthetic demonstration reservation only.',
}

const SAMPLE_BOOKING: BookingRecord = {
  id: 1,
  booking_reference: 'VX-ABCD1234',
  patient_id: 1,
  patient_name: 'Demo Patient',
  hospital_id: 1,
  hospital_name: 'Kalinga Care Hospital (Demo)',
  hospital_city: 'Bhubaneswar',
  bed_inventory_id: 10,
  bed_category: 'General',
  status: 'PENDING',
  requested_at: '2026-12-12T10:05:00Z',
  held_at: '2026-12-12T10:05:00Z',
  expires_at: '2026-12-12T10:15:00Z',
  updated_at: '2026-12-12T10:05:00Z',
  is_demo_reservation: true,
  disclaimer: 'Synthetic demonstration reservation only.',
}

function renderWithQuery(ui: React.ReactElement, initialEntry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Smart Bed Booking Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders HospitalAvailabilityPage, opens confirmation modal, and creates reservation', async () => {
    vi.spyOn(bookingService, 'getHospitalAvailability').mockResolvedValue(SAMPLE_PORTAL)
    const createSpy = vi.spyOn(bookingService, 'createBooking').mockResolvedValue(SAMPLE_BOOKING)

    renderWithQuery(
      <Routes>
        <Route
          path="/patient/hospitals/:hospitalId/availability"
          element={<HospitalAvailabilityPage />}
        />
      </Routes>,
      '/patient/hospitals/1/availability',
    )

    expect(await screen.findByText('Kalinga Care Hospital (Demo)')).toBeInTheDocument()
    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('ICU')).toBeInTheDocument()

    // Click Request Bed on General
    const bookBtn = screen.getByRole('button', { name: /Request Bed \/ Book Bed/i })
    fireEvent.click(bookBtn)

    expect(await screen.findByText(/Confirm Prototype Bed Reservation/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Confirm Demonstration Request/i }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByText(/Booking Reference: VX-ABCD1234/i)).toBeInTheDocument()
  })

  it('renders PatientBookingsPage and supports cancellation', async () => {
    vi.spyOn(bookingService, 'listMyBookings').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [SAMPLE_BOOKING],
      pagination: { page: 1, page_size: 20, total_items: 1, total_pages: 1 },
    })
    const cancelSpy = vi
      .spyOn(bookingService, 'cancelBooking')
      .mockResolvedValue({ ...SAMPLE_BOOKING, status: 'CANCELLED' })

    renderWithQuery(<PatientBookingsPage />)

    expect(await screen.findByText('VX-ABCD1234')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Cancellation/i }))

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('VX-ABCD1234')
    })
  })

  it('renders HospitalBookingsPage and supports admin confirmation', async () => {
    vi.spyOn(bookingService, 'listHospitalBookings').mockResolvedValue({
      success: true,
      message: 'OK',
      data: [SAMPLE_BOOKING],
      pagination: { page: 1, page_size: 20, total_items: 1, total_pages: 1 },
      summary: {
        hospital_id: 1,
        pending: 1,
        confirmed: 0,
        rejected: 0,
        cancelled: 0,
        expired: 0,
        checked_in: 0,
        completed: 0,
      },
    })
    const confirmSpy = vi
      .spyOn(bookingService, 'confirmHospitalBooking')
      .mockResolvedValue({ ...SAMPLE_BOOKING, status: 'CONFIRMED' })

    renderWithQuery(<HospitalBookingsPage />)

    expect(await screen.findByText('VX-ABCD1234')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }))
    const confirmButtons = await screen.findAllByRole('button', { name: /^Confirm$/i })
    fireEvent.click(confirmButtons[confirmButtons.length - 1])

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith('VX-ABCD1234', undefined)
    })
  })
})
