import L from 'leaflet'
import { useEffect } from 'react'
import { Polyline, useMap } from 'react-leaflet'

import type { RouteSummary } from '@/features/map/types/map.types'

interface RouteLayerProps {
  route: RouteSummary | null
  alternativeRoutes?: RouteSummary[]
}

export function RouteLayer({ route, alternativeRoutes = [] }: RouteLayerProps) {
  const map = useMap()

  useEffect(() => {
    if (!route || route.coordinates.length < 2) return
    const bounds = L.latLngBounds(route.coordinates)
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 })
  }, [map, route])

  if (!route || route.coordinates.length < 2) return null

  return (
    <>
      {alternativeRoutes.map((alt, idx) =>
        alt.coordinates.length >= 2 ? (
          <Polyline
            key={`alt-route-${idx}`}
            positions={alt.coordinates}
            pathOptions={{
              color: '#64748b',
              weight: 3.5,
              opacity: 0.65,
              dashArray: '6 8',
            }}
          />
        ) : null,
      )}
      <Polyline
        positions={route.coordinates}
        pathOptions={{
          color: '#0f766e',
          weight: 5,
          opacity: 0.85,
        }}
      />
    </>
  )
}
