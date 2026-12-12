import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { ErrorState, LoadingSkeleton, SyntheticNotice } from '@/components/feedback/StateFeedback'
import { Badge, bedStatusTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { TextareaField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  bookingService,
  type BedAvailabilityDetail,
  type BookingRecord,
} from '@/services/booking.service'
import type { HospitalRecommendation } from '@/services/intelligentCare.service'
import { formatDateTime } from '@/utils/format'

export function HospitalAvailabilityPage() {
  const { hospitalId } = useParams<{ hospitalId: string }>()
  const parsedHospitalId = Number(hospitalId)
  const location = useLocation()
  const recommendationContext = (
    location.state as { recommendation?: HospitalRecommendation } | null
  )?.recommendation

  const queryClient = useQueryClient()
  const { status: wsStatus, reconnect } = useInventoryUpdates()

  const [selectedBed, setSelectedBed] = useState<BedAvailabilityDetail | null>(null)
  const [patientNotes, setPatientNotes] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null)

  const availabilityQuery = useQuery({
    queryKey: ['hospital', 'availability', parsedHospitalId],
    queryFn: () => bookingService.getHospitalAvailability(parsedHospitalId),
    enabled: Number.isInteger(parsedHospitalId) && parsedHospitalId > 0,
  })

  const createBookingMutation = useMutation({
    mutationFn: () =>
      bookingService.createBooking({
        hospital_id: parsedHospitalId,
        bed_inventory_id: selectedBed!.id,
        patient_notes: patientNotes.trim() || undefined,
        idempotency_key: idempotencyKey || undefined,
      }),
    onSuccess: (booking) => {
      setSelectedBed(null)
      setBookingError(null)
      setConfirmedBooking(booking)
      void queryClient.invalidateQueries({
        queryKey: ['hospital', 'availability', parsedHospitalId],
      })
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['hospitals'] })
    },
    onError: (err) => {
      setBookingError(
        extractApiErrorMessage(err, 'Unable to reserve this bed category right now.'),
      )
    },
  })

  if (availabilityQuery.isLoading) return <LoadingSkeleton rows={4} />
  if (availabilityQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(availabilityQuery.error)}
        onRetry={() => void availabilityQuery.refetch()}
      />
    )
  }

  const portal = availabilityQuery.data!

  const openConfirmModal = (bed: BedAvailabilityDetail) => {
    setSelectedBed(bed)
    setBookingError(null)
    setIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${bed.id}`,
    )
  }

  if (confirmedBooking) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card className="border-emerald-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider">
                Prototype Reservation Created
              </p>
              <h1 className="text-xl font-semibold text-slate-900">
                Booking Reference: {confirmedBooking.booking_reference}
              </h1>
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            {confirmedBooking.disclaimer}
          </div>

          <dl className="mt-5 divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Hospital</dt>
              <dd className="font-medium text-slate-900">{portal.hospital_name}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Bed Category</dt>
              <dd className="font-medium text-slate-900">{confirmedBooking.bed_category}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Current Status</dt>
              <dd>
                <Badge tone="amber">{confirmedBooking.status}</Badge>
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Requested At</dt>
              <dd className="text-slate-800">{formatDateTime(confirmedBooking.requested_at)}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Temporary Hold Expires</dt>
              <dd className="font-medium text-slate-900">
                {formatDateTime(confirmedBooking.expires_at)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={`/patient/navigation?hospitalId=${portal.hospital_id}&bookingRef=${confirmedBooking.booking_reference}`}
              className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Navigate to Hospital
            </Link>
            <Link
              to="/patient/bookings"
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Track My Bookings
            </Link>
            <Button variant="outline" onClick={() => setConfirmedBooking(null)}>
              Back to Hospital Availability
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/patient/care-finder"
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Care Finder
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{portal.hospital_name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {portal.hospital_code} · {portal.hospital_type} · {portal.locality}, {portal.city}
          </p>
        </div>

        <ConnectionStatus
          status={wsStatus}
          onReconnect={reconnect}
          onManualRefresh={() => void availabilityQuery.refetch()}
        />
      </div>

      <SyntheticNotice text={portal.disclaimer} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Hospital Overview</h2>
          <div className="mt-3 grid gap-3 text-xs text-slate-700 sm:grid-cols-2">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <span>
                {portal.address}, {portal.locality}, {portal.city}, {portal.district}
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <span>{portal.phone}</span>
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone={portal.emergency_available ? 'emerald' : 'neutral'}>
              {portal.emergency_available ? 'Emergency Ready' : 'Standard Care'}
            </Badge>
            <Badge tone="teal">{portal.operating_status}</Badge>
            <Badge tone="neutral">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Hold duration: {portal.hold_duration_minutes} min
            </Badge>
          </div>
          {portal.specialties.length > 0 ? (
            <p className="mt-3 text-xs text-slate-600">
              <strong className="text-slate-800">Active Specialties:</strong>{' '}
              {portal.specialties.join(', ')}
            </p>
          ) : null}
          <p className="mt-2 text-[11px] text-slate-400">
            Inventory updated: {formatDateTime(portal.last_updated)}
          </p>
        </Card>

        {recommendationContext ? (
          <Card className="border-teal-200 bg-teal-50/50 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Care Finder Context</h2>
              <Badge tone="teal">Score {recommendationContext.suitability_score.toFixed(1)}</Badge>
            </div>
            <ul className="mt-2.5 space-y-1 text-xs text-slate-700">
              {recommendationContext.match_reasons.map((r) => (
                <li key={r}>• {r}</li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">
              Contextual guidance only; live availability is re-validated below.
            </p>
          </Card>
        ) : (
          <Card className="p-5">
            <div className="flex items-center gap-2 text-teal-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">Reservation Conditions</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Pending requests hold 1 synthetic bed for {portal.hold_duration_minutes} minutes
              while awaiting hospital-admin confirmation. Real-world coordination requires
              participating hospital systems.
            </p>
          </Card>
        )}
      </div>

      <div>
        <h2 className="text-base font-semibold text-slate-900">Select Bed Category</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {portal.bed_categories.map((bed) => {
            const isBookable =
              bed.bookable_beds > 0 && portal.operating_status !== 'Temporarily Closed'

            return (
              <Card
                key={bed.id}
                className={`flex flex-col justify-between p-5 ${
                  !isBookable ? 'bg-slate-50/80 opacity-80' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-slate-900">{bed.bed_category}</h3>
                    </div>
                    <Badge tone={bedStatusTone(bed.availability_status)}>
                      {bed.availability_status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">Bookable Now</span>
                      <p className="text-base font-semibold text-teal-700">{bed.bookable_beds}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Total Capacity</span>
                      <p className="text-base font-semibold text-slate-900">{bed.total_beds}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Occupied</span>
                      <p className="font-medium text-slate-800">{bed.occupied_beds}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Reserved (Hold)</span>
                      <p className="font-medium text-slate-800">{bed.reserved_beds}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2">
                  <Button
                    className="w-full"
                    disabled={!isBookable}
                    onClick={() => openConfirmModal(bed)}
                  >
                    {isBookable ? 'Request Bed / Book Bed' : 'Unavailable'}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      </div>

      <Modal
        open={selectedBed !== null}
        onClose={() => setSelectedBed(null)}
        title="Confirm Prototype Bed Reservation"
        subtitle={`${portal.hospital_name} · ${selectedBed?.bed_category ?? ''}`}
      >
        {selectedBed ? (
          <div className="space-y-4">
            {bookingError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {bookingError}
              </div>
            ) : null}

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              {portal.disclaimer}
            </div>

            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Hospital</dt>
                <dd className="font-semibold text-slate-900">{portal.hospital_name}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Bed Category</dt>
                <dd className="font-semibold text-slate-900">{selectedBed.bed_category}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Current Bookable Capacity</dt>
                <dd className="font-semibold text-teal-700">
                  {selectedBed.bookable_beds} of {selectedBed.total_beds}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Temporary Hold Duration</dt>
                <dd className="font-medium text-slate-900">
                  {portal.hold_duration_minutes} minutes
                </dd>
              </div>
            </dl>

            <TextareaField
              id="booking-notes"
              label="Notes for hospital coordinator (optional)"
              rows={2}
              placeholder="e.g. Arriving in 20 minutes..."
              value={patientNotes}
              onChange={(e) => setPatientNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={createBookingMutation.isPending}
                onClick={() => setSelectedBed(null)}
              >
                Cancel
              </Button>
              <Button
                isLoading={createBookingMutation.isPending}
                onClick={() => createBookingMutation.mutate()}
              >
                Confirm Demonstration Request
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
