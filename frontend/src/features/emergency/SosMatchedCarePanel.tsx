import { useMutation } from '@tanstack/react-query'
import {
  Building2,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Navigation,
  Stethoscope,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Modal } from '@/components/ui/Modal'
import { formatDistanceKm } from '@/features/map/utils/map.utils'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  sosService,
  type DoctorSlot,
  type SosAnalyzeResponse,
  type SosAppointmentChallenge,
  type SosDoctorMatch,
  type SosSlotBookingResult,
} from '@/services/sos.service'
import { formatDate } from '@/utils/format'

interface SelectedSlotState {
  doctor: SosDoctorMatch
  slot: DoctorSlot
}

export function SosMatchedCarePanel({ analysis }: { analysis: SosAnalyzeResponse }) {
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlotState | null>(null)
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
        doctor_id: selectedSlot.doctor.id,
        doctor_availability_id: selectedSlot.slot.id,
        reason: `SOS 2.0 (${analysis.reported_category})`,
        idempotency_key: idempotencyKey,
        confirmation_token: challenge.confirmation_token,
      })
    },
    onSuccess: (res) => {
      setBookingResult(res)
      setSelectedSlot(null)
      setChallenge(null)
      setBookingError(null)
    },
    onError: (err) => {
      setBookingError(extractApiErrorMessage(err))
    },
  })

  const openConfirmModal = async (doctor: SosDoctorMatch, slot: DoctorSlot) => {
    setSelectedSlot({ doctor, slot })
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
    <Card className="space-y-4 border-teal-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Intelligent SOS Matching Results
          </h2>
          <p className="text-xs text-slate-600">
            Relevant specialties: <strong>{analysis.relevant_specialties.join(', ')}</strong> ·
            Ranking: {analysis.inference_mode} ({analysis.model_version})
          </p>
        </div>
        <Badge tone="blue">Synthetic Demonstration Data</Badge>
      </div>

      {/* Deterministic safety guidance */}
      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-950">
        <p className="font-semibold">{analysis.safety_guidance.headline}</p>
        <p className="mt-0.5">{analysis.safety_guidance.guidance}</p>
      </div>

      {/* Confirmed Appointment Result Banner */}
      {bookingResult ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span className="font-semibold">
                Appointment Request Submitted: {bookingResult.appointment_code}
              </span>
            </div>
            <Badge tone="amber">{bookingResult.status}</Badge>
          </div>
          <p className="mt-1">
            Doctor: <strong>{bookingResult.doctor_name}</strong> at{' '}
            <strong>{bookingResult.hospital_name}</strong> ({bookingResult.consultation_mode})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              to={`/patient/navigation?hospitalId=${bookingResult.hospital_id}`}
              className="inline-flex min-h-8 items-center gap-1 rounded-md bg-teal-700 px-3 py-1 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Navigate to Hospital
            </Link>
            <Link
              to="/patient/healthvault"
              className="inline-flex min-h-8 items-center rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View in HealthVault
            </Link>
          </div>
        </div>
      ) : null}

      {/* Ranked Hospitals + Matched Doctors */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Ranked Hospitals ({analysis.hospitals.length})
          </h3>
          {analysis.hospitals.length === 0 ? (
            <p className="text-xs text-slate-500">
              No hospitals matched the current distance and capability filters.
            </p>
          ) : (
            analysis.hospitals.slice(0, 4).map((h) => (
              <div
                key={h.hospital_id}
                className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{h.hospital_name}</p>
                    <p className="text-slate-500">
                      {h.city} · Score {Math.round(h.suitability_score)}/100
                    </p>
                  </div>
                  {h.distance_km !== null && h.distance_km !== undefined ? (
                    <Badge tone="blue">{formatDistanceKm(h.distance_km)}</Badge>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {h.emergency_available ? <Badge tone="red">Emergency</Badge> : null}
                  <Badge tone="neutral">{h.availability_status}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to={`/patient/navigation?hospitalId=${h.hospital_id}`}
                    className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                  >
                    <Navigation className="h-3 w-3" aria-hidden="true" />
                    Navigate
                  </Link>
                  <Link
                    to={`/patient/hospitals/${h.hospital_id}/availability`}
                    className="font-medium text-slate-700 hover:underline"
                  >
                    Bed Availability
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Stethoscope className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Matched Doctors &amp; Slots ({analysis.doctors.length})
          </h3>
          {analysis.doctors.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active matching doctors found at the top hospitals.
            </p>
          ) : (
            analysis.doctors.slice(0, 4).map((doc) => (
              <div
                key={doc.id}
                className="rounded-lg border border-slate-200 p-3 text-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{doc.full_name}</p>
                    <p className="text-slate-600">
                      {doc.specialization} · {doc.hospital_name}
                    </p>
                  </div>
                  <span className="font-medium text-slate-700">₹{doc.consultation_fee}</span>
                </div>

                {doc.available_slots.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No open availability slots listed right now.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {doc.available_slots.map((slot) => (
                      <Button
                        key={slot.id}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void openConfirmModal(doc, slot)}
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatDate(slot.availability_date)} {slot.start_time.slice(0, 5)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Explicit Patient Confirmation Modal for Appointment Slot Booking */}
      <Modal
        open={selectedSlot !== null}
        onClose={() => setSelectedSlot(null)}
        title="Confirm Doctor Appointment Request"
      >
        {selectedSlot ? (
          <div className="space-y-3 text-xs text-slate-700">
            <p>
              Please review and explicitly confirm this synthetic demonstration appointment request:
            </p>
            <div className="rounded-lg bg-slate-50 p-3 space-y-1">
              <p>
                <strong>Doctor:</strong> {selectedSlot.doctor.full_name} (
                {selectedSlot.doctor.specialization})
              </p>
              <p>
                <strong>Hospital:</strong> {selectedSlot.doctor.hospital_name}
              </p>
              <p>
                <strong>Slot:</strong> {formatDate(selectedSlot.slot.availability_date)}{' '}
                {selectedSlot.slot.start_time.slice(0, 5)} –{' '}
                {selectedSlot.slot.end_time.slice(0, 5)} ({selectedSlot.slot.consultation_mode})
              </p>
            </div>
            <p className="text-[11px] text-amber-900">
              Note: Submitting creates a <strong>REQUESTED</strong> appointment (not an emergency
              admission). If this is a life-threatening emergency, call 112 immediately.
            </p>
            {bookingError ? (
              <p role="alert" className="rounded bg-red-50 p-2 text-red-700">
                {bookingError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedSlot(null)}>
                Cancel
              </Button>
              <Button
                disabled={!challenge || challengeLoading}
                isLoading={bookMutation.isPending}
                onClick={() => bookMutation.mutate()}
              >
                <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                Confirm Appointment
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </Card>
  )
}
