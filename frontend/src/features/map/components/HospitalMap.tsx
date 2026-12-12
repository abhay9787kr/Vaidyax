import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { useMemo, useState } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet'

import { env } from '@/app/config/env'
import { DispatchedAmbulanceOverlay } from '@/features/ambulance/components/DispatchedAmbulanceOverlay'
import { HospitalMarker } from '@/features/map/components/HospitalMarker'
import { MapControls } from '@/features/map/components/MapControls'
import { MapLegend } from '@/features/map/components/MapLegend'
import { RouteLayer } from '@/features/map/components/RouteLayer'
import { UserLocationMarker } from '@/features/map/components/UserLocationMarker'
import type { RouteSummary, UserLocationState } from '@/features/map/types/map.types'
import { isValidCoordinate } from '@/features/map/utils/map.utils'
import type { AmbulanceItem, IncidentTracking } from '@/services/ambulance.service'
import type { NearbyHospital } from '@/types/api'

// Fix default Leaflet marker icon paths in Vite dev & production bundles
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

function makeMovingAmbulanceIcon(status: string): L.DivIcon {
  const color =
    status === 'AVAILABLE'
      ? '#15803d'
      : status === 'TRANSPORTING'
        ? '#7e22ce'
        : '#0284c7'
  return L.divIcon({
    className: 'vx-amb-marker',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">A</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

interface HospitalMapProps {
  hospitals: NearbyHospital[]
  userLocation: UserLocationState
  selectedHospitalId: number | null
  route: RouteSummary | null
  alternativeRoutes?: RouteSummary[]
  ambulances?: AmbulanceItem[]
  ambulanceRouteCoordinates?: number[][]
  dispatchedTracking?: IncidentTracking | null
  showLegend?: boolean
  mapHeightClassName?: string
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
  ambulances = [],
  ambulanceRouteCoordinates = [],
  dispatchedTracking = null,
  showLegend = true,
  mapHeightClassName = 'h-[360px] sm:h-[420px] lg:h-[560px]',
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

      <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${mapHeightClassName}`}>
        <MapContainer
          center={[userLocation.coords.lat, userLocation.coords.lon]}
          zoom={12}
          zoomControl={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url={env.VITE_OSM_TILE_URL}
            keepBuffer={4}
            updateWhenIdle
            updateWhenZooming={false}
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

          {ambulanceRouteCoordinates.length >= 2 ? (
            <Polyline
              positions={ambulanceRouteCoordinates as [number, number][]}
              pathOptions={{ color: '#0284c7', weight: 4, opacity: 0.85, dashArray: '6 6' }}
            />
          ) : null}

          {ambulances
            .filter(
              (a) => typeof a.current_latitude === 'number' && typeof a.current_longitude === 'number',
            )
            .map((amb) => (
              <Marker
                key={`hosp-map-amb-${amb.id}`}
                position={[amb.current_latitude!, amb.current_longitude!]}
                icon={makeMovingAmbulanceIcon(amb.operational_status)}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-semibold text-slate-900">
                      {amb.vehicle_code} · {amb.ambulance_type}
                    </p>
                    <p className="text-slate-600">{amb.operational_status}</p>
                    {amb.driver ? (
                      <p className="text-slate-700">
                        Driver: {amb.driver.full_name} ({amb.driver.phone ?? '—'})
                      </p>
                    ) : null}
                  </div>
                </Popup>
              </Marker>
            ))}
        </MapContainer>
      </div>

      <DispatchedAmbulanceOverlay tracking={dispatchedTracking} placement="below" />
      {showLegend ? <MapLegend /> : null}
    </div>
  )
}
