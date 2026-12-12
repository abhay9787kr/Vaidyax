import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck2, CheckCircle2, Clock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  sosService,
  type DoctorSlot,
  type SosAppointmentChallenge,
  type SosDoctorMatch,
  type SosSlotBookingResult,
} from '@/services/sos.service'
import { formatDate } from '@/utils/format'

export function DoctorAppointmentSlots({
  doctor,
  slots,
}: {
  doctor: SosDoctorMatch
  slots?: DoctorSlot[]
}) {
  const queryClient = useQueryClient()
  const effectiveSlots = slots && slots.length > 0 ? slots : doctor.available_slots
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null)
  const [challenge, setChallenge] = useState<SosAppointmentChallenge | null>(null)
  const [challengeLoading, setChallengeLoading] = useState(false)
  const [bookingResult, setBookingResult] = useState<SosSlotBookingResult | null>(null)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState('')

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!selectedSlot || !challenge) {
        throw new Error('Missing server confirmation challenge.')
      }
      return sosService.bookSlot({
        doctor_id: doctor.id,
        doctor_availability_id: selectedSlot.id,
        reason: 'SOS 2.0 Conversational Discovery',
        idempotency_key: idempotencyKey,
        confirmation_token: challenge.confirmation_token,
      })
    },
    onSuccess: (res) => {
      setBookingResult(res)
      setSelectedSlot(null)
      setChallenge(null)
      setBookingError(null)
      void queryClient.invalidateQueries({ queryKey: ['appointments'] })
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
    },
    onError: (err) => {
      setBookingError(extractApiErrorMessage(err))
    },
  })

  const openConfirmModal = async (slot: DoctorSlot) => {
    setSelectedSlot(slot)
    setChallenge(null)
    setBookingError(null)
    setChallengeLoading(true)
    setIdempotencyKey(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sos-apt-${Date.now()}-${slot.id}`,
    )
    try {
      const issued = await sosService.createAppointmentChallenge({
        doctor_id: doctor.id,
        doctor_availability_id: slot.id,
      })
      setChallenge(issued)
    } catch (err) {
      setBookingError(extractApiErrorMessage(err))
    } finally {
      setChallengeLoading(false)
    }
  }

  return (
    <div className="space-y-2">
      {bookingResult ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-950"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Appointment Requested ({bookingResult.appointment_code})
          </div>
          <p className="mt-1">
            {bookingResult.doctor_name} at {bookingResult.hospital_name} · Status:{' '}
            <strong>{bookingResult.status}</strong>.{' '}
            <Link to="/patient/profile?tab=bookings" className="font-medium underline">
              View in My Bookings
            </Link>{' '}
            ·{' '}
            <Link to="/patient/profile?tab=healthvault" className="underline">
              HealthVault
            </Link>
          </p>
        </div>
      ) : null}

      {effectiveSlots.length === 0 ? (
        <p className="text-xs text-slate-500">
          No open appointment slots recorded for this doctor.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {effectiveSlots.slice(0, 6).map((slot) => (
            <Button
              key={slot.id}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void openConfirmModal(slot)}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDate(slot.availability_date)} {slot.start_time.slice(0, 5)}
            </Button>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedSlot)}
        onClose={() => {
          setSelectedSlot(null)
          setChallenge(null)
          setBookingError(null)
        }}
        title="Confirm Doctor Appointment Request"
      >
        {selectedSlot ? (
          <div className="space-y-3 text-sm text-slate-700">
            <p className="text-xs text-slate-600">
              Synthetic demonstration booking. An outpatient appointment is not an emergency admission.
            </p>
            <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p>
                <strong>Doctor:</strong> {doctor.full_name} ({doctor.specialization})
              </p>
              <p>
                <strong>Hospital:</strong> {doctor.hospital_name}
              </p>
              <p>
                <strong>Slot:</strong> {formatDate(selectedSlot.availability_date)} ·{' '}
                {selectedSlot.start_time.slice(0, 5)}–{selectedSlot.end_time.slice(0, 5)} (
                {selectedSlot.consultation_mode})
              </p>
              {challenge ? (
                <Badge tone="blue">
                  Single-use challenge valid for {challenge.expires_in_seconds}s
                </Badge>
              ) : null}
            </div>
            {challengeLoading ? (
              <p className="text-xs text-slate-500">Preparing confirmation challenge...</p>
            ) : null}
            {bookingError ? (
              <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-800">
                {bookingError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedSlot(null)
                  setChallenge(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={challengeLoading || !challenge || bookMutation.isPending}
                onClick={() => bookMutation.mutate()}
              >
                <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                {bookMutation.isPending ? 'Booking...' : 'Confirm Appointment'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
