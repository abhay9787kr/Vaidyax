import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ambulance, CheckCircle2, Navigation, Phone, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SelectField } from '@/components/ui/FormFields'
import { AmbulanceGridMap } from '@/features/ambulance/components/AmbulanceGridMap'
import type { UserLocationState } from '@/features/map/types/map.types'
import { extractApiErrorMessage, getStoredToken } from '@/lib/api-client'
import { ambulanceService } from '@/services/ambulance.service'

const CATEGORIES = [
  { value: 'GENERAL_EMERGENCY', label: 'General Emergency' },
  { value: 'CARDIAC_EMERGENCY', label: 'Cardiac Emergency' },
  { value: 'RESPIRATORY_EMERGENCY', label: 'Respiratory Emergency' },
  { value: 'TRAUMA_INJURY', label: 'Trauma & Injury' },
  { value: 'NEUROLOGICAL_EMERGENCY', label: 'Neurological Emergency' },
  { value: 'CRITICAL_EMERGENCY', label: 'Critical Emergency' },
  { value: 'SPECIAL_TRANSPORT', label: 'Special / Neonatal' },
]

interface AmbulanceQuickDispatchCardProps {
  location: UserLocationState
  title?: string
  defaultCategory?: string
  targetHospitalId?: number | null
  targetHospitalName?: string | null
  externalIncidentId?: number | null
  onClearTargetHospital?: () => void
}

export function AmbulanceQuickDispatchCard({
  location,
  title = 'CareGrid ML Ambulance Dispatch & Live Fleet',
  defaultCategory = 'GENERAL_EMERGENCY',
  targetHospitalId = null,
  targetHospitalName = null,
  externalIncidentId = null,
  onClearTargetHospital,
}: AmbulanceQuickDispatchCardProps) {
  const isAuthenticated = Boolean(getStoredToken())
  const queryClient = useQueryClient()
  const [category, setCategory] = useState(defaultCategory)
  const [activeIncidentId, setActiveIncidentId] = useState<number | null>(externalIncidentId)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (externalIncidentId !== null && externalIncidentId !== undefined) {
      setActiveIncidentId(externalIncidentId)
    }
  }, [externalIncidentId])

  const fleetQuery = useQuery({
    queryKey: ['ambulance-grid', 'quick-fleet'],
    queryFn: () => ambulanceService.listFleet('live', 'AVAILABLE'),
    enabled: isAuthenticated,
    refetchInterval: 2000,
  })

  const incidentsQuery = useQuery({
    queryKey: ['ambulance-grid', 'quick-incidents'],
    queryFn: () => ambulanceService.listIncidents('live'),
    enabled: isAuthenticated,
    refetchInterval: 5000,
  })

  const currentIncidentId =
    activeIncidentId ??
    incidentsQuery.data?.find(
      (i) => !['COMPLETED', 'CANCELLED', 'FAILED', 'NO_VEHICLE_AVAILABLE'].includes(i.incident_status),
    )?.id ??
    null

  const trackingQuery = useQuery({
    queryKey: ['ambulance-incident-tracking', currentIncidentId],
    queryFn: () => ambulanceService.getIncidentTracking(currentIncidentId!),
    enabled: isAuthenticated && currentIncidentId !== null,
    refetchInterval: 2000,
  })

  const bookMut = useMutation({
    mutationFn: () =>
      ambulanceService.createIncident({
        emergency_category: category,
        description: targetHospitalName
          ? `CareGrid dispatch toward ${targetHospitalName}`
          : `CareGrid dispatch from ${location.label}`,
        latitude: location.coords.lat,
        longitude: location.coords.lon,
        location_accuracy: location.accuracyMeters ?? undefined,
        location_consent: true,
        preferred_hospital_id: targetHospitalId ?? undefined,
        auto_dispatch: true,
        is_simulation: false,
      }),
    onSuccess: (tracking) => {
      setErrorMsg(null)
      setActiveIncidentId(tracking.incident.id)
      void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
      void queryClient.invalidateQueries({ queryKey: ['ambulance-incident-tracking'] })
    },
    onError: (err) => setErrorMsg(extractApiErrorMessage(err)),
  })

  const cancelMut = useMutation({
    mutationFn: (id: number) => ambulanceService.cancelIncident(id),
    onSuccess: () => {
      setActiveIncidentId(null)
      void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
      void queryClient.invalidateQueries({ queryKey: ['ambulance-incident-tracking'] })
    },
  })

  if (!isAuthenticated) {
    return (
      <Card className="border-slate-200 bg-white p-3.5 text-xs text-slate-600">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Ambulance className="h-4 w-4 text-teal-700" aria-hidden="true" />
            {title}
          </div>
          <Link
            to="/login"
            className="rounded-md bg-teal-700 px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
          >
            Sign in to Dispatch
          </Link>
        </div>
      </Card>
    )
  }

  const tracking = trackingQuery.data
  const availableFleet = fleetQuery.data?.data ?? []
  const mapAmbulances = tracking?.ambulance
    ? [tracking.ambulance, ...availableFleet.filter((a) => a.id !== tracking.ambulance!.id)]
    : availableFleet

  return (
    <Card className="space-y-3 border-teal-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Ambulance className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="emerald">{availableFleet.length} Fleet Units Moving</Badge>
          <Link
            to="/patient/ambulance"
            className="text-xs font-medium text-teal-700 hover:underline"
          >
            Full Tracker
          </Link>
        </div>
      </div>

      {targetHospitalName ? (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs text-teal-950">
          <span>
            Target Hospital: <strong>{targetHospitalName}</strong> (ML prioritizes closest eligible
            unit)
          </span>
          {onClearTargetHospital ? (
            <button
              type="button"
              onClick={onClearTargetHospital}
              className="font-semibold text-teal-800 hover:underline"
            >
              Clear
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          <SelectField
            id={`quick-amb-cat-${title.slice(0, 8)}`}
            label={`Pickup: ${location.label} (${location.coords.lat.toFixed(3)}, ${location.coords.lon.toFixed(3)})`}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectField>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => bookMut.mutate()}
          isLoading={bookMut.isPending}
        >
          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          Book & Dispatch Ambulance
        </Button>
      </div>

      {errorMsg ? (
        <p role="alert" className="rounded bg-red-50 p-2 text-xs text-red-800">
          {errorMsg}
        </p>
      ) : null}

      {tracking?.mission && tracking.ambulance ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/60 p-2.5 text-xs">
          <div className="space-y-0.5">
            <p className="flex items-center gap-1.5 font-bold text-teal-950">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Assigned: {tracking.ambulance.vehicle_code} ({tracking.ambulance.ambulance_type}) ·{' '}
              {tracking.incident.incident_status}
            </p>
            {tracking.ambulance.driver ? (
              <p className="flex flex-wrap items-center gap-2 text-xs text-slate-900">
                <span>
                  Driver: <strong>{tracking.ambulance.driver.full_name}</strong>
                </span>
                {tracking.ambulance.driver.phone ? (
                  <a
                    href={`tel:${tracking.ambulance.driver.phone}`}
                    className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
                  >
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {tracking.ambulance.driver.phone}
                  </a>
                ) : null}
              </p>
            ) : null}
            <p className="text-[11px] text-teal-900">{tracking.mission.assignment_reason}</p>
            {tracking.mission.destination_hospital_name ? (
              <p className="text-[11px] text-slate-700">
                Hospital: <strong>{tracking.mission.destination_hospital_name}</strong> · Est.{' '}
                {tracking.mission.estimated_duration_min} min (
                {tracking.mission.estimated_distance_km} km)
              </p>
            ) : null}
          </div>
          {!['COMPLETED', 'CANCELLED'].includes(tracking.incident.incident_status) ? (
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => cancelMut.mutate(tracking.incident.id)}
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}

      <AmbulanceGridMap
        ambulances={mapAmbulances}
        incidents={tracking ? [tracking.incident] : []}
        routeCoordinates={tracking?.mission?.route_coordinates ?? []}
        dispatchedTracking={tracking}
        heightClassName="h-[240px]"
      />
    </Card>
  )
}
