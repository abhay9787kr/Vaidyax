import L from 'leaflet'
import { useMemo } from 'react'
import { Circle, Marker, Popup } from 'react-leaflet'

import type { UserLocationState } from '@/features/map/types/map.types'

export function UserLocationMarker({ location }: { location: UserLocationState }) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: 'vaidyax-user-marker',
        html: '<div style="width:18px;height:18px;border-radius:9999px;background:#0284c7;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(2,132,199,0.28);"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      }),
    [],
  )

  return (
    <>
      {location.source === 'geolocation' &&
      location.accuracyMeters !== null &&
      location.accuracyMeters > 0 ? (
        <Circle
          center={[location.coords.lat, location.coords.lon]}
          radius={Math.min(location.accuracyMeters, 2000)}
          pathOptions={{
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.12,
            weight: 1,
          }}
        />
      ) : null}
      <Marker position={[location.coords.lat, location.coords.lon]} icon={icon} zIndexOffset={600}>
        <Popup>
          <div className="text-xs text-slate-700">
            <p className="font-semibold text-slate-900">{location.label}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {location.coords.lat.toFixed(4)}, {location.coords.lon.toFixed(4)}
            </p>
            {location.accuracyMeters !== null ? (
              <p className="mt-0.5 text-[11px] text-slate-500">
                Accuracy: ±{location.accuracyMeters} m
              </p>
            ) : null}
          </div>
        </Popup>
      </Marker>
    </>
  )
}
