import L from 'leaflet'
import { useMemo } from 'react'
import { Marker, Popup } from 'react-leaflet'

import type { AvailabilityCategory } from '@/features/map/types/map.types'
import { formatDistanceKm, getHospitalAvailabilityInfo } from '@/features/map/utils/map.utils'
import type { NearbyHospital } from '@/types/api'

const COLOR_BY_CATEGORY: Record<AvailabilityCategory, string> = {
  available: '#059669',
  low: '#d97706',
  unavailable: '#dc2626',
}

const LABEL_BY_CATEGORY: Record<AvailabilityCategory, string> = {
  available: 'Available (Simulated)',
  low: 'Low Availability (Simulated)',
  unavailable: 'No Available Beds (Simulated)',
}

function createHospitalDivIcon(category: AvailabilityCategory, isSelected: boolean): L.DivIcon {
  const color = COLOR_BY_CATEGORY[category]
  const size = isSelected ? 26 : 20
  const ring = isSelected ? '0 0 0 4px rgba(15, 118, 110, 0.35)' : '0 1px 4px rgba(15, 23, 42, 0.35)'

  return L.divIcon({
    className: 'vaidyax-hospital-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:${ring};"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 2)],
  })
}

export function HospitalMarker({
  hospital,
  isSelected,
  onSelect,
  onInspectDetails,
  onRequestRoute,
}: {
  hospital: NearbyHospital
  isSelected: boolean
  onSelect: (hospital: NearbyHospital) => void
  onInspectDetails: (hospitalId: number) => void
  onRequestRoute: (hospital: NearbyHospital) => void
}) {
  const availability = useMemo(() => getHospitalAvailabilityInfo(hospital), [hospital])
  const icon = useMemo(
    () => createHospitalDivIcon(availability.category, isSelected),
    [availability.category, isSelected],
  )

  return (
    <Marker
      position={[hospital.latitude, hospital.longitude]}
      icon={icon}
      zIndexOffset={isSelected ? 500 : 0}
      eventHandlers={{
        click: () => onSelect(hospital),
      }}
    >
      <Popup minWidth={230} maxWidth={280}>
        <div className="space-y-2 text-xs text-slate-700">
          <div>
            <p className="text-sm font-semibold text-slate-900">{hospital.hospital_name}</p>
            <p className="text-[11px] text-slate-500">
              {hospital.address}, {hospital.locality}, {hospital.city}
            </p>
          </div>

          <div className="rounded-md bg-slate-50 p-2">
            <p className="font-medium text-slate-800">{LABEL_BY_CATEGORY[availability.category]}</p>
            <p className="mt-0.5 text-slate-600">
              Simulated Beds:{' '}
              <strong className="text-slate-900">
                {availability.availableBeds} / {availability.totalBeds}
              </strong>
            </p>
            <p className="text-[11px] text-slate-500">
              Straight-line: {formatDistanceKm(hospital.distance_km)}
            </p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => onInspectDetails(hospital.id)}
              className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              Details
            </button>
            <button
              type="button"
              onClick={() => onRequestRoute(hospital)}
              className="flex-1 rounded-md bg-teal-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-teal-800"
            >
              Road Route
            </button>
          </div>
        </div>
      </Popup>
    </Marker>
  )
}
