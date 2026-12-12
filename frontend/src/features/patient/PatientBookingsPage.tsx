import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, MapPin, RefreshCw, Stethoscope, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SelectField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  bookingService,
  type BookingRecord,
  type ReservationStatus,
} from '@/services/booking.service'
import { healthvaultService, type Appointment } from '@/services/healthvault.service'
import { formatDateTime } from '@/utils/format'

function reservationTone(status: ReservationStatus) {
  switch (status) {
    case 'CONFIRMED':
    case 'COMPLETED':
      return 'emerald'
    case 'PENDING':
      return 'amber'
    case 'CHECKED_IN':
      return 'blue'
    case 'REJECTED':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'red'
  }
}

export function PatientBookingsPage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null)
  const [cancelAppointmentTarget, setCancelAppointmentTarget] = useState<Appointment | null>(null)

  const bookingsQuery = useQuery({
    queryKey: ['bookings', 'me', statusFilter, page],
    queryFn: () =>
      bookingService.listMyBookings({
        status: statusFilter || undefined,
        page,
        page_size: 20,
      }),
  })

  const appointmentsQuery = useQuery({
    queryKey: ['appointments', 'me'],
    queryFn: () => healthvaultService.listMyAppointments(1, 20),
  })

  const cancelMutation = useMutation({
    mutationFn: (ref: string) => bookingService.cancelBooking(ref),
    onSuccess: () => {
      setCancelTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['hospital', 'availability'] })
    },
  })

  const cancelAppointmentMutation = useMutation({
    mutationFn: (id: number) => healthvaultService.cancelAppointment(id, 'Cancelled by patient'),
    onSuccess: () => {
      setCancelAppointmentTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['appointments'] })
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">My Bed Reservations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your synthetic demonstration bed requests, hold expiries, and hospital
            confirmations.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void bookingsQuery.refetch()
            void appointmentsQuery.refetch()
          }}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh Status
        </Button>
      </div>

      <SyntheticNotice text="Prototype reservations use synthetic hospital data and do not represent confirmed real-world hospital admission." />

      <Card className="p-4">
        <div className="max-w-xs">
          <SelectField
            id="my-booking-status"
            label="Filter by Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="CHECKED_IN">CHECKED_IN</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="EXPIRED">EXPIRED</option>
          </SelectField>
        </div>
      </Card>

      {bookingsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : bookingsQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(bookingsQuery.error)}
          onRetry={() => void bookingsQuery.refetch()}
        />
      ) : bookingsQuery.data && bookingsQuery.data.data.length === 0 ? (
        <EmptyState
          title="No bed reservations yet"
          description="Use Care Finder or the Hospital Directory to inspect availability and submit a demonstration bed request."
          action={
            <Link
              to="/patient/care-finder"
              className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Open Care Finder
            </Link>
          }
        />
      ) : bookingsQuery.data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {bookingsQuery.data.data.map((b) => {
              const canCancel = b.status === 'PENDING' || b.status === 'CONFIRMED'
              return (
                <Card key={b.booking_reference} className="flex flex-col justify-between p-5">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-teal-700">
                          {b.booking_reference}
                        </p>
                        <h2 className="text-base font-semibold text-slate-900">
                          {b.hospital_name ?? `Hospital #${b.hospital_id}`}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {b.bed_category} Bed · {b.hospital_city ?? 'Odisha'}
                        </p>
                      </div>
                      <Badge tone={reservationTone(b.status)}>{b.status}</Badge>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>Requested: {formatDateTime(b.requested_at)}</span>
                      </p>
                      {b.status === 'PENDING' ? (
                        <p className="font-medium text-amber-800">
                          Hold expires: {formatDateTime(b.expires_at)}
                        </p>
                      ) : null}
                      <p className="text-[11px] text-slate-400">
                        Last updated: {formatDateTime(b.updated_at)}
                      </p>
                      {b.admin_notes ? (
                        <p className="rounded bg-slate-50 p-2 text-xs text-slate-700">
                          <strong>Hospital note:</strong> {b.admin_notes}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Link
                      to={`/patient/hospitals/${b.hospital_id}/availability`}
                      className="inline-flex min-h-9 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Hospital Availability
                    </Link>

                    <Link
                      to={`/patient/navigation?hospitalId=${b.hospital_id}&bookingRef=${b.booking_reference}`}
                      className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                        b.status === 'CONFIRMED'
                          ? 'bg-teal-700 text-white hover:bg-teal-800'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      Navigate
                    </Link>

                    {canCancel ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-700 hover:bg-red-50"
                        onClick={() => setCancelTarget(b)}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </Card>
              )
            })}
          </div>

          <PaginationControls
            pagination={bookingsQuery.data.pagination}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      ) : null}

      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Cancel Bed Reservation"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to cancel reservation{' '}
          <strong>{cancelTarget?.booking_reference}</strong> for{' '}
          <strong>{cancelTarget?.bed_category}</strong>? Reserved capacity will be released
          immediately.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelTarget(null)}>
            Keep Reservation
          </Button>
          <Button
            variant="danger"
            isLoading={cancelMutation.isPending}
            onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.booking_reference)}
          >
            Confirm Cancellation
          </Button>
        </div>
      </Modal>

      {/* Doctor Appointments Section */}
      <div className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Stethoscope className="h-5 w-5 text-teal-700" aria-hidden="true" />
              My Doctor Appointments
            </h2>
            <p className="text-xs text-slate-600">
              Doctor slot bookings created from SOS 2.0, AI Assistant, or HealthVault.
            </p>
          </div>
          <Link
            to="/patient/assistant"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Find & Book Doctor
          </Link>
        </div>

        {appointmentsQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
        {appointmentsQuery.isError ? (
          <ErrorState
            message={extractApiErrorMessage(appointmentsQuery.error)}
            onRetry={() => void appointmentsQuery.refetch()}
          />
        ) : null}

        {appointmentsQuery.data && appointmentsQuery.data.data.length === 0 ? (
          <EmptyState
            title="No doctor appointments yet"
            description="Book a doctor slot via the AI Assistant, SOS 2.0, or Care Finder to see it here."
          />
        ) : null}

        {appointmentsQuery.data && appointmentsQuery.data.data.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {appointmentsQuery.data.data.map((apt) => (
              <Card key={apt.id} className="flex flex-col justify-between p-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-teal-800">
                        {apt.appointment_code}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {apt.doctor_name ?? `Doctor #${apt.doctor_id}`}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {apt.specialty} · {apt.hospital_name ?? `Hospital #${apt.hospital_id}`}
                      </p>
                    </div>
                    <Badge
                      tone={
                        apt.status === 'CONFIRMED' || apt.status === 'COMPLETED'
                          ? 'emerald'
                          : apt.status === 'REQUESTED'
                            ? 'amber'
                            : 'red'
                      }
                    >
                      {apt.status}
                    </Badge>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>Scheduled: {formatDateTime(apt.scheduled_at)}</span>
                  </p>
                  {apt.reason ? (
                    <p className="text-xs text-slate-500">Reason: {apt.reason}</p>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Link
                    to={`/patient/navigation?hospitalId=${apt.hospital_id}`}
                    className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Navigate
                  </Link>
                  {(apt.status === 'REQUESTED' || apt.status === 'CONFIRMED') ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setCancelAppointmentTarget(apt)}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        ) : null}
      </div>

      <Modal
        open={cancelAppointmentTarget !== null}
        onClose={() => setCancelAppointmentTarget(null)}
        title="Cancel Doctor Appointment"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to cancel appointment{' '}
          <strong>{cancelAppointmentTarget?.appointment_code}</strong> with{' '}
          <strong>{cancelAppointmentTarget?.doctor_name}</strong>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelAppointmentTarget(null)}>
            Keep Appointment
          </Button>
          <Button
            variant="danger"
            isLoading={cancelAppointmentMutation.isPending}
            onClick={() =>
              cancelAppointmentTarget &&
              cancelAppointmentMutation.mutate(cancelAppointmentTarget.id)
            }
          >
            Confirm Cancellation
          </Button>
        </div>
      </Modal>
    </div>
  )
}
