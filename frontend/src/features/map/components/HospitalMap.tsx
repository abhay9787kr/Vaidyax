import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { useMemo, useState } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'

import { env } from '@/app/config/env'
import { HospitalMarker } from '@/features/map/components/HospitalMarker'
import { MapControls } from '@/features/map/components/MapControls'
import { MapLegend } from '@/features/map/components/MapLegend'
import { RouteLayer } from '@/features/map/components/RouteLayer'
import { UserLocationMarker } from '@/features/map/components/UserLocationMarker'
import type { RouteSummary, UserLocationState } from '@/features/map/types/map.types'
import { isValidCoordinate } from '@/features/map/utils/map.utils'
import type { NearbyHospital } from '@/types/api'

// Fix default Leaflet marker icon paths in Vite dev & production bundles
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

interface HospitalMapProps {
  hospitals: NearbyHospital[]
  userLocation: UserLocationState
  selectedHospitalId: number | null
  route: RouteSummary | null
  alternativeRoutes?: RouteSummary[]
  onSelectHospital: (hospital: NearbyHospital) => void
  onInspectDetails: (hospitalId: number) => void
  onRequestRoute: (hospital: NearbyHospital) => void
}

export function HospitalMap({
  hospitals,
  userLocation,
  selectedHospitalId,
  route,
  alternativeRoutes = [],
  onSelectHospital,
  onInspectDetails,
  onRequestRoute,
}: HospitalMapProps) {
  const [tileError, setTileError] = useState(false)

  const validHospitals = useMemo(
    () => hospitals.filter((h) => isValidCoordinate(h.latitude, h.longitude)),
    [hospitals],
  )

  const selectedHospital = useMemo(
    () => validHospitals.find((h) => h.id === selectedHospitalId) ?? null,
    [validHospitals, selectedHospitalId],
  )

  const selectedPoint = useMemo(
    () =>
      selectedHospital
        ? { lat: selectedHospital.latitude, lon: selectedHospital.longitude }
        : null,
    [selectedHospital],
  )

  return (
    <div className="space-y-2.5">
      {tileError ? (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          OpenStreetMap tiles could not be loaded right now. Hospital markers and list discovery
          remain active.
        </div>
      ) : null}

      <div className="relative h-[360px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-[420px] lg:h-[560px]">
        <MapContainer
          center={[userLocation.coords.lat, userLocation.coords.lon]}
          zoom={12}
          zoomControl={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url={env.VITE_OSM_TILE_URL}
            eventHandlers={{
              tileerror: () => setTileError(true),
              load: () => setTileError(false),
            }}
          />

          <MapControls recenterTarget={userLocation.coords} selectedPoint={selectedPoint} />
          <UserLocationMarker location={userLocation} />
          <RouteLayer route={route} alternativeRoutes={alternativeRoutes} />

          {validHospitals.map((hosp) => (
            <HospitalMarker
              key={hosp.id}
              hospital={hosp}
              isSelected={hosp.id === selectedHospitalId}
              onSelect={onSelectHospital}
              onInspectDetails={onInspectDetails}
              onRequestRoute={onRequestRoute}
            />
          ))}
        </MapContainer>
      </div>

      <MapLegend />
    </div>
  )
}
