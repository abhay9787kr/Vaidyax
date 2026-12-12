import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ambulance,
  CheckCircle2,
  LocateFixed,
  Navigation,
  PhoneCall,
  Siren,
  XCircle,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField, TextareaField } from '@/components/ui/FormFields'
import { AmbulanceGridMap } from '@/features/ambulance/components/AmbulanceGridMap'
import { useUserLocation } from '@/features/map/hooks/useUserLocation'
import { ODISHA_CITY_CENTERS } from '@/features/map/utils/map.utils'
import { ambulanceService } from '@/services/ambulance.service'
import { extractApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/utils/format'

const EMERGENCY_CATEGORIES = [
  { value: 'CARDIAC_EMERGENCY', label: 'Cardiac Emergency (Chest pain / heart distress)' },
  { value: 'RESPIRATORY_EMERGENCY', label: 'Respiratory Emergency (Severe breathing difficulty)' },
  { value: 'TRAUMA_INJURY', label: 'Trauma & Severe Injury (Accident / bleeding)' },
  { value: 'NEUROLOGICAL_EMERGENCY', label: 'Neurological Emergency (Stroke / seizure)' },
  { value: 'CRITICAL_EMERGENCY', label: 'Critical Emergency (Unresponsive / critical)' },
  { value: 'SPECIAL_TRANSPORT', label: 'Special / Neonatal Transport' },
  { value: 'GENERAL_EMERGENCY', label: 'General Emergency Transport' },
  { value: 'NON_CRITICAL_TRANSPORT', label: 'Non-Critical Medical Transport' },
]

const LIFECYCLE_STEPS = [
  'REQUESTED',
  'ASSIGNED',
  'DRIVER_ACCEPTED',
  'EN_ROUTE_TO_PICKUP',
  'ARRIVED_AT_PICKUP',
  'PATIENT_PICKED_UP',
  'EN_ROUTE_TO_HOSPITAL',
  'COMPLETED',
]

export function PatientAmbulancePage() {
  const queryClient = useQueryClient()
  const { location, setManualCity, requestBrowserLocation } = useUserLocation('Bhubaneswar')

  const [category, setCategory] = useState('GENERAL_EMERGENCY')
  const [description, setDescription] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [locationConfirmed, setLocationConfirmed] = useState(false)
  const [activeIncidentId, setActiveIncidentId] = useState<number | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const myIncidentsQuery = useQuery({
    queryKey: ['ambulance-grid', 'patient-incidents'],
    queryFn: () => ambulanceService.listIncidents('live'),
  })

  const nearbyFleetQuery = useQuery({
    queryKey: ['ambulance-grid', 'patient-nearby-fleet'],
    queryFn: () => ambulanceService.listFleet('live', 'AVAILABLE'),
    refetchInterval: 8000,
  })

  const latestActiveId =
    activeIncidentId ??
    myIncidentsQuery.data?.find(
      (i) => !['COMPLETED', 'CANCELLED', 'FAILED'].includes(i.incident_status),
    )?.id ??
    null

  const trackingQuery = useQuery({
    queryKey: ['ambulance-incident-tracking', latestActiveId],
    queryFn: () => ambulanceService.getIncidentTracking(latestActiveId!),
    enabled: latestActiveId !== null,
    refetchInterval: 4000,
  })

  const createMut = useMutation({
    mutationFn: () =>
      ambulanceService.createIncident({
        emergency_category: category,
        description: description.trim() || undefined,
        latitude: location.coords.lat,
        longitude: location.coords.lon,
        location_accuracy: location.accuracyMeters ?? undefined,
        location_consent: true,
        contact_phone: contactPhone.trim() || undefined,
        auto_dispatch: true,
        is_simulation: false,
      }),
    onSuccess: (tracking) => {
      setFormError(null)
      setActiveIncidentId(tracking.incident.id)
      void queryClient.invalidateQueries({ queryKey: ['ambulance-grid', 'patient-incidents'] })
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err))
    },
  })

  const cancelMut = useMutation({
    mutationFn: (id: number) => ambulanceService.cancelIncident(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ambulance-incident-tracking'] })
      void queryClient.invalidateQueries({ queryKey: ['ambulance-grid', 'patient-incidents'] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!locationConfirmed && location.source !== 'geolocation') {
      setFormError('Please share your GPS location or confirm the manual pickup location first.')
      return
    }
    createMut.mutate()
  }

  const tracking = trackingQuery.data

  return (
    <div className="space-y-5">
      {/* Immediate 112 Safety Bar */}
      <Card className="border-red-300 bg-red-50/90 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-800">
              <Siren className="h-4 w-4" aria-hidden="true" />
              Emergency Access · India 112
            </div>
            <p className="text-xs text-red-950">
              For life-threatening emergencies, call 112 directly. VaidyaX coordinates demonstration
              ambulances and does not replace national emergency services.
            </p>
          </div>
          <a
            href="tel:112"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Call 112 Now
          </a>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Request Form */}
        <Card className="space-y-4 border-slate-200 bg-white p-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Ambulance className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h1 className="text-base font-bold text-slate-900">Request Ambulance (CareGrid)</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <SelectField
              id="patient-amb-category"
              label="Emergency Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EMERGENCY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </SelectField>

            <TextareaField
              id="patient-amb-desc"
              label="Situation Notes (Optional)"
              rows={2}
              placeholder="Briefly describe pickup landmarks or mobility needs..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <InputField
              id="patient-amb-phone"
              label="Contact Phone (Optional)"
              placeholder="+91..."
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Pickup Location</span>
                <span className="text-slate-600">{location.label}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    requestBrowserLocation()
                    setLocationConfirmed(true)
                  }}
                  isLoading={location.status === 'loading'}
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  Use My GPS Location
                </Button>
              </div>

              <SelectField
                id="patient-amb-city"
                label="Or Select Reference City (Manual Fallback)"
                value={location.city}
                onChange={(e) => {
                  setManualCity(e.target.value)
                  setLocationConfirmed(true)
                }}
              >
                {Object.keys(ODISHA_CITY_CENTERS).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectField>

              <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-slate-700">
                <input
                  type="checkbox"
                  checked={locationConfirmed || location.source === 'geolocation'}
                  onChange={(e) => setLocationConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                <span>I explicitly consent to share this pickup location for ambulance dispatch.</span>
              </label>
            </div>

            {formError ? (
              <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-800">
                {formError}
              </p>
            ) : null}

            <Button type="submit" className="w-full" isLoading={createMut.isPending}>
              <Ambulance className="h-4 w-4" aria-hidden="true" />
              Request Ambulance
            </Button>
          </form>
        </Card>

        {/* Live Tracking Panel */}
        <div className="space-y-4 lg:col-span-7">
          {trackingQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : trackingQuery.isError ? (
            <ErrorState
              message="Unable to load ambulance tracking."
              onRetry={() => void trackingQuery.refetch()}
            />
          ) : tracking ? (
            <Card className="space-y-4 border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {tracking.incident.incident_code} · {tracking.incident.emergency_category}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Requested {formatDateTime(tracking.incident.requested_at)}
                  </p>
                </div>
                <Badge
                  tone={
                    tracking.incident.incident_status === 'NO_VEHICLE_AVAILABLE'
                      ? 'red'
                      : tracking.incident.incident_status === 'COMPLETED'
                        ? 'emerald'
                        : 'blue'
                  }
                >
                  {tracking.incident.incident_status}
                </Badge>
              </div>

              {/* Lifecycle Stepper */}
              <div className="flex flex-wrap gap-1.5">
                {LIFECYCLE_STEPS.map((step) => {
                  const active = tracking.incident.incident_status === step
                  return (
                    <span
                      key={step}
                      className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                        active
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {step.replace(/_/g, ' ')}
                    </span>
                  )
                })}
              </div>

              {tracking.incident.incident_status === 'NO_VEHICLE_AVAILABLE' ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <p className="font-semibold">No eligible ambulance is currently available.</p>
                  <p className="mt-1">
                    Please call <strong>112</strong> immediately for emergency assistance, or check{' '}
                    <Link to="/patient/emergency" className="underline">
                      Emergency SOS
                    </Link>
                    .
                  </p>
                </div>
              ) : null}

              {tracking.mission && tracking.ambulance ? (
                <div className="grid gap-3 rounded-lg border border-teal-200 bg-teal-50/60 p-3 text-xs sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="font-semibold text-teal-950">
                      Assigned Vehicle: {tracking.ambulance.vehicle_code} (
                      {tracking.ambulance.ambulance_type})
                    </p>
                    <p className="text-teal-900">{tracking.ambulance.operator_name}</p>
                    {tracking.ambulance.is_gps_stale ? (
                      <p className="font-medium text-amber-800">
                        Vehicle GPS signal is temporarily stale (last seen{' '}
                        {formatDateTime(tracking.ambulance.last_location_update)})
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    {tracking.mission.estimated_duration_min ? (
                      <p className="font-semibold text-teal-950">
                        Est. Arrival: ~{tracking.mission.estimated_duration_min} min (
                        {tracking.mission.estimated_distance_km} km via OSRM, no live traffic)
                      </p>
                    ) : null}
                    {tracking.mission.destination_hospital_name ? (
                      <p className="text-teal-900">
                        Destination: {tracking.mission.destination_hospital_name}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <AmbulanceGridMap
                ambulances={
                  tracking.ambulance
                    ? [tracking.ambulance, ...(nearbyFleetQuery.data?.data ?? []).filter((a) => a.id !== tracking.ambulance!.id)]
                    : (nearbyFleetQuery.data?.data ?? [])
                }
                incidents={[tracking.incident]}
                routeCoordinates={tracking.mission?.route_coordinates ?? []}
                heightClassName="h-[320px]"
              />

              {!['COMPLETED', 'CANCELLED', 'FAILED'].includes(tracking.incident.incident_status) ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => cancelMut.mutate(tracking.incident.id)}
                    isLoading={cancelMut.isPending}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Cancel Request
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>This ambulance request is in state {tracking.incident.incident_status}.</span>
                </div>
              )}
            </Card>
          ) : (
            <Card className="space-y-3 border-slate-200 bg-white p-4 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900">
                    Available CareGrid Fleet Nearby ({nearbyFleetQuery.data?.data.length ?? 0})
                  </span>
                </div>
              </div>
              <p>
                Submit a request on the left to match an eligible ambulance using CareGrid
                dispatch intelligence and track its route here in real time.
              </p>
              <AmbulanceGridMap
                ambulances={nearbyFleetQuery.data?.data ?? []}
                heightClassName="h-[300px]"
              />
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
