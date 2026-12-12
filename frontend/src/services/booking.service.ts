import { apiClient } from '@/lib/api-client'
import type { ApiResponse, PaginatedResponse } from '@/types/api'

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'CHECKED_IN'
  | 'COMPLETED'

export interface BedAvailabilityDetail {
  id: number
  hospital_id: number
  bed_category: string
  total_beds: number
  occupied_beds: number
  reserved_beds: number
  available_beds: number
  bookable_beds: number
  availability_status: string
  last_updated: string
}

export interface HospitalAvailabilityPortal {
  hospital_id: number
  hospital_code: string
  hospital_name: string
  hospital_type: string
  address: string
  locality: string
  city: string
  district: string
  phone: string
  latitude: number
  longitude: number
  emergency_available: boolean
  operating_status: string
  specialties: string[]
  bed_categories: BedAvailabilityDetail[]
  hold_duration_minutes: number
  last_updated: string
  disclaimer: string
}

export interface BookingRecord {
  id: number
  booking_reference: string
  patient_id: number
  patient_name?: string | null
  hospital_id: number
  hospital_name?: string | null
  hospital_city?: string | null
  bed_inventory_id: number
  bed_category: string
  status: ReservationStatus
  requested_at: string
  held_at?: string | null
  expires_at: string
  confirmed_at?: string | null
  rejected_at?: string | null
  cancelled_at?: string | null
  checked_in_at?: string | null
  released_at?: string | null
  patient_notes?: string | null
  admin_notes?: string | null
  updated_at: string
  is_demo_reservation: boolean
  disclaimer: string
}

export interface HospitalBookingSummary {
  hospital_id: number
  pending: number
  confirmed: number
  rejected: number
  cancelled: number
  expired: number
  checked_in: number
  completed: number
}

export interface HospitalBookingsPage extends PaginatedResponse<BookingRecord> {
  summary: HospitalBookingSummary
}

export interface CreateBookingPayload {
  hospital_id: number
  bed_inventory_id?: number
  bed_category?: 'General' | 'ICU' | 'Emergency' | 'HDU' | 'Pediatric ICU'
  patient_notes?: string
  idempotency_key?: string
}

export const bookingService = {
  async getHospitalAvailability(hospitalId: number): Promise<HospitalAvailabilityPortal> {
    const res = await apiClient.get<ApiResponse<HospitalAvailabilityPortal>>(
      `/hospitals/${hospitalId}/availability`,
    )
    return res.data.data
  },

  async createBooking(payload: CreateBookingPayload): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>('/bookings', payload)
    return res.data.data
  },

  async listMyBookings(
    params: { status?: string; page?: number; page_size?: number } = {},
  ): Promise<PaginatedResponse<BookingRecord>> {
    const res = await apiClient.get<PaginatedResponse<BookingRecord>>('/bookings/me', { params })
    return res.data
  },

  async getBooking(bookingReference: string): Promise<BookingRecord> {
    const res = await apiClient.get<ApiResponse<BookingRecord>>(`/bookings/${bookingReference}`)
    return res.data.data
  },

  async cancelBooking(bookingReference: string): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>(
      `/bookings/${bookingReference}/cancel`,
    )
    return res.data.data
  },

  async listHospitalBookings(
    params: { status?: string; page?: number; page_size?: number } = {},
  ): Promise<HospitalBookingsPage> {
    const res = await apiClient.get<HospitalBookingsPage>('/hospital/bookings', { params })
    return res.data
  },

  async confirmHospitalBooking(ref: string, admin_notes?: string): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>(
      `/hospital/bookings/${ref}/confirm`,
      admin_notes ? { admin_notes } : {},
    )
    return res.data.data
  },

  async rejectHospitalBooking(ref: string, admin_notes?: string): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>(
      `/hospital/bookings/${ref}/reject`,
      admin_notes ? { admin_notes } : {},
    )
    return res.data.data
  },

  async checkInHospitalBooking(ref: string, admin_notes?: string): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>(
      `/hospital/bookings/${ref}/check-in`,
      admin_notes ? { admin_notes } : {},
    )
    return res.data.data
  },

  async completeHospitalBooking(ref: string, admin_notes?: string): Promise<BookingRecord> {
    const res = await apiClient.post<ApiResponse<BookingRecord>>(
      `/hospital/bookings/${ref}/complete`,
      admin_notes ? { admin_notes } : {},
    )
    return res.data.data
  },
}
