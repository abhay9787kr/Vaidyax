import { useQuery } from '@tanstack/react-query'
import { Navigation, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/Button'
import { HospitalMap } from '@/features/map/components/HospitalMap'
import type { RouteSummary, UserLocationState } from '@/features/map/types/map.types'
import { formatDistanceKm, formatDurationMinutes } from '@/features/map/utils/map.utils'
import { getStoredToken } from '@/lib/api-client'
import { ambulanceService } from '@/services/ambulance.service'
import type { SosHospitalCard } from '@/services/sos.service'
import type { NearbyHospital } from '@/types/api'

interface HospitalMapPanelProps {
  hospitals: SosHospitalCard[]
  userLocation: UserLocationState
  selectedHospitalId: number | null
  route: RouteSummary | null
  routeLoading: boolean
  routeError: string | null
  dispatchedIncidentId?: number | null
  sizeVariant?: 'square' | 'wide'
  onSelectHospital: (hospitalId: number) => void
  onRequestRoute: (hospital: SosHospitalCard) => void
  onClearRoute: () => void
}

export function HospitalMapPanel({
  hospitals,
  userLocation,
  selectedHospitalId,
  route,
  routeLoading,
  routeError,
  dispatchedIncidentId = null,
  sizeVariant = 'square',
  onSelectHospital,
  onRequestRoute,
  onClearRoute,
}: HospitalMapPanelProps) {
  const isAuthenticated = Boolean(getStoredToken())

  const fleetQuery = useQuery({
    queryKey: ['ambulance-grid', 'map-panel-fleet'],
    queryFn: () => ambulanceService.listFleet('live', 'AVAILABLE'),
    enabled: isAuthenticated,
    refetchInterval: 2000,
  })

  const incidentsQuery = useQuery({
    queryKey: ['ambulance-grid', 'map-panel-incidents'],
    queryFn: () => ambulanceService.listIncidents('live'),
    enabled: isAuthenticated,
    refetchInterval: 4000,
  })

  const activeIncidentId =
    dispatchedIncidentId ??
    incidentsQuery.data?.find(
      (i) => !['COMPLETED', 'CANCELLED', 'FAILED', 'NO_VEHICLE_AVAILABLE'].includes(i.incident_status),
    )?.id ??
    null

  const trackingQuery = useQuery({
    queryKey: ['ambulance-incident-tracking', activeIncidentId],
    queryFn: () => ambulanceService.getIncidentTracking(activeIncidentId!),
    enabled: isAuthenticated && activeIncidentId !== null,
    refetchInterval: 2000,
  })

  const tracking = trackingQuery.data ?? null
  const availableFleet = useMemo(() => fleetQuery.data?.data ?? [], [fleetQuery.data?.data])
  const mapAmbulances = useMemo(() => {
    if (tracking?.ambulance) {
      return [
        tracking.ambulance,
        ...availableFleet.filter((a) => a.id !== tracking.ambulance!.id),
      ]
    }
    return availableFleet
  }, [tracking, availableFleet])
  const mapHospitals = useMemo<NearbyHospital[]>(
    () =>
      hospitals.map((h) => ({
        id: h.hospital_id,
        hospital_code: `SOS-${h.hospital_id}`,
        hospital_name: h.hospital_name,
        hospital_type: h.hospital_type,
        address: h.address,
        locality: h.city,
        city: h.city,
        district: h.district,
        state: 'Odisha',
        postal_code: '',
        latitude: h.latitude,
        longitude: h.longitude,
        phone: h.phone,
        emergency_available: h.emergency_available,
        operating_status: h.operating_status,
        updated_at: h.last_inventory_updated ?? new Date().toISOString(),
        distance_km: h.distance_km ?? 0,
        distance_note: 'Approximate straight-line distance from reference point',
        bed_inventories: h.beds.map((b, idx) => ({
          id: idx + 1,
          hospital_id: h.hospital_id,
          bed_category: b.bed_category,
          total_beds: b.total_beds,
          occupied_beds: b.occupied_beds,
          reserved_beds: b.reserved_beds,
          available_beds: b.available_beds,
          availability_status: b.availability_status,
          last_updated: b.last_updated,
        })),
      })),
    [hospitals],
  )

  return (
    <div className="space-y-2">
      {route ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-950">
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>
              OSRM Estimated Route to <strong>{route.hospitalName}</strong>:{' '}
              <strong>{formatDistanceKm(route.roadDistanceKm)}</strong> (~
              {formatDurationMinutes(route.durationMinutes)},{' '}
              {Math.max(2, Math.round(route.durationMinutes * 0.85))}–
              {Math.max(3, Math.round(route.durationMinutes * 1.25))} min est. without live traffic)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/patient/care-finder?tab=navigation&hospitalId=${route.hospitalId}&autostart=1`}
              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 font-semibold text-white hover:bg-teal-800"
            >
              <Navigation className="h-3 w-3" aria-hidden="true" />
              Start Live Navigation
            </Link>
            <Button type="button" size="sm" variant="ghost" onClick={onClearRoute}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Route
            </Button>
          </div>
        </div>
      ) : null}

      {routeLoading ? (
        <p className="text-xs text-slate-600">Calculating OSRM route estimate...</p>
      ) : null}

      {routeError ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {routeError}
        </p>
      ) : null}

      <HospitalMap
        hospitals={mapHospitals}
        userLocation={userLocation}
        selectedHospitalId={selectedHospitalId}
        route={route}
        ambulances={mapAmbulances}
        ambulanceRouteCoordinates={tracking?.mission?.route_coordinates ?? []}
        dispatchedTracking={tracking}
        showLegend={false}
        mapHeightClassName={
          sizeVariant === 'wide'
            ? 'h-[360px] sm:h-[420px] lg:h-[460px]'
            : 'aspect-square min-h-[300px] max-h-[520px]'
        }
        onSelectHospital={(hosp) => onSelectHospital(hosp.id)}
        onInspectDetails={(hospitalId) => onSelectHospital(hospitalId)}
        onRequestRoute={(hosp) => {
          const found = hospitals.find((item) => item.hospital_id === hosp.id)
          if (found) onRequestRoute(found)
        }}
      />
    </div>
  )
}
