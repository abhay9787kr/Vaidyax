import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'

import { env } from '@/app/config/env'
import { DispatchedAmbulanceOverlay } from '@/features/ambulance/components/DispatchedAmbulanceOverlay'
import type {
  AmbulanceIncident,
  AmbulanceItem,
  AmbulanceMission,
  IncidentTracking,
} from '@/services/ambulance.service'
import type { NearbyHospital } from '@/types/api'

const DEFAULT_CENTER: [number, number] = [20.2961, 85.8245] // Bhubaneswar

const STATUS_COLORS: Record<string, string> = {
  AVAILABLE: '#15803d',
  ASSIGNED: '#0369a1',
  EN_ROUTE: '#0284c7',
  ON_SCENE: '#c2410c',
  TRANSPORTING: '#7e22ce',
  MAINTENANCE: '#64748b',
  OFFLINE: '#64748b',
}

function makeAmbulanceIcon(status: string, selected: boolean, stale: boolean): L.DivIcon {
  const color = stale ? '#64748b' : (STATUS_COLORS[status] ?? '#64748b')
  const ring = selected ? '0 0 0 3px #0f766e, 0 2px 6px rgba(0,0,0,0.3)' : '0 2px 5px rgba(0,0,0,0.25)'
  const pulse = status === 'EN_ROUTE' || status === 'TRANSPORTING' ? 'outline: 2px solid rgba(2,132,199,0.35);' : ''
  return L.divIcon({
    className: 'vx-amb-marker',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${color};border:2px solid #ffffff;box-shadow:${ring};${pulse}display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">A</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

function makeIncidentIcon(selected: boolean): L.DivIcon {
  const ring = selected ? '0 0 0 3px #172534' : '0 2px 6px rgba(185,28,28,0.4)'
  return L.divIcon({
    className: 'vx-inc-marker',
    html: `<div style="width:24px;height:24px;border-radius:6px;background:#b91c1c;border:2px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:700;">!</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

function makeHospitalIcon(): L.DivIcon {
  return L.divIcon({
    className: 'vx-hosp-marker',
    html: `<div style="width:22px;height:22px;border-radius:6px;background:#0f766e;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">H</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })
}

function FitBoundsHelper({
  points,
  fitTrigger,
}: {
  points: [number, number][]
  fitTrigger: number
}) {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 60)
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 280)
    const onZoomEnd = () => map.invalidateSize({ animate: false })
    map.on('zoomend', onZoomEnd)
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }))
    observer.observe(container)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      map.off('zoomend', onZoomEnd)
      observer.disconnect()
    }
  }, [map])

  useEffect(() => {
    if (points.length === 0) return
    if (points.length === 1) {
      map.setView(points[0], 13)
      return
    }
    const bounds = L.latLngBounds(points)
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrigger])
  return null
}

interface AmbulanceGridMapProps {
  ambulances: AmbulanceItem[]
  incidents?: AmbulanceIncident[]
  hospitals?: NearbyHospital[]
  activeMissions?: AmbulanceMission[]
  selectedAmbulanceId?: number | null
  selectedIncidentId?: number | null
  routeCoordinates?: number[][]
  dispatchedTracking?: IncidentTracking | null
  onSelectAmbulance?: (amb: AmbulanceItem) => void
  onSelectIncident?: (inc: AmbulanceIncident) => void
  fitTrigger?: number
  heightClassName?: string
}

export function AmbulanceGridMap({
  ambulances,
  incidents = [],
  hospitals = [],
  activeMissions = [],
  selectedAmbulanceId = null,
  selectedIncidentId = null,
  routeCoordinates = [],
  dispatchedTracking = null,
  onSelectAmbulance,
  onSelectIncident,
  fitTrigger = 0,
  heightClassName = 'h-[420px] lg:h-[560px]',
}: AmbulanceGridMapProps) {
  const validAmbulances = useMemo(
    () =>
      ambulances.filter(
        (a) => typeof a.current_latitude === 'number' && typeof a.current_longitude === 'number',
      ),
    [ambulances],
  )

  const activeIncidents = useMemo(
    () =>
      incidents.filter(
        (i) => !['COMPLETED', 'CANCELLED', 'FAILED'].includes(i.incident_status),
      ),
    [incidents],
  )

  const allPoints = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = []
    validAmbulances.forEach((a) => pts.push([a.current_latitude!, a.current_longitude!]))
    activeIncidents.forEach((i) => pts.push([i.latitude, i.longitude]))
    return pts
  }, [validAmbulances, activeIncidents])

  const missionRoutes = useMemo(
    () =>
      activeMissions
        .filter((m) => m.route_coordinates && m.route_coordinates.length >= 2)
        .map((m) => ({
          id: m.id,
          positions: m.route_coordinates as [number, number][],
          transporting: m.mission_status === 'EN_ROUTE_TO_HOSPITAL',
        })),
    [activeMissions],
  )

  return (
    <div className="space-y-2">
      <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClassName}`}>
        <MapContainer
          center={allPoints[0] ?? DEFAULT_CENTER}
          zoom={12}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url={env.VITE_OSM_TILE_URL}
            keepBuffer={4}
            updateWhenIdle
            updateWhenZooming={false}
          />
          <FitBoundsHelper points={allPoints} fitTrigger={fitTrigger} />

          {missionRoutes.map((r) => (
            <Polyline
              key={`msn-route-${r.id}`}
              positions={r.positions}
              pathOptions={{
                color: r.transporting ? '#7e22ce' : '#0284c7',
                weight: 4,
                opacity: 0.75,
                dashArray: r.transporting ? undefined : '6 6',
              }}
            />
          ))}

          {routeCoordinates.length >= 2 ? (
            <Polyline
              positions={routeCoordinates as [number, number][]}
              pathOptions={{ color: '#0f766e', weight: 5, opacity: 0.9 }}
            />
          ) : null}

          {hospitals.map((h) => (
            <Marker
              key={`hosp-${h.id}`}
              position={[h.latitude, h.longitude]}
              icon={makeHospitalIcon()}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">{h.hospital_name}</p>
                  <p className="text-slate-600">{h.city} · {h.hospital_type}</p>
                </div>
              </Popup>
            </Marker>
          ))}

          {activeIncidents.map((inc) => (
            <Marker
              key={`inc-${inc.id}`}
              position={[inc.latitude, inc.longitude]}
              icon={makeIncidentIcon(inc.id === selectedIncidentId)}
              eventHandlers={{
                click: () => onSelectIncident?.(inc),
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold text-red-800">{inc.incident_code}</p>
                  <p>{inc.emergency_category} · {inc.priority}</p>
                  <p className="text-slate-600">Status: {inc.incident_status}</p>
                </div>
              </Popup>
            </Marker>
          ))}

          {validAmbulances.map((amb) => (
            <Marker
              key={`amb-${amb.id}`}
              position={[amb.current_latitude!, amb.current_longitude!]}
              icon={makeAmbulanceIcon(
                amb.operational_status,
                amb.id === selectedAmbulanceId,
                amb.is_gps_stale,
              )}
              eventHandlers={{
                click: () => onSelectAmbulance?.(amb),
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">{amb.vehicle_code}</p>
                  <p>{amb.ambulance_type} · {amb.operational_status}</p>
                  <p className="text-slate-600">{amb.operator_name}</p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <DispatchedAmbulanceOverlay tracking={dispatchedTracking} placement="below" />

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-green-700" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-600" /> Assigned / En Route
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-700" /> On Scene
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-purple-700" /> Transporting
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Offline / Stale
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-700" /> Emergency Incident
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-700" /> Hospital
        </span>
      </div>
    </div>
  )
}
