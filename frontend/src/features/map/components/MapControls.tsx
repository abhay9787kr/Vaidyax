import { LocateFixed, Minus, Plus } from 'lucide-react'
import { useEffect } from 'react'
import { useMap } from 'react-leaflet'

import type { LatLngPoint } from '@/features/map/types/map.types'

export function MapControls({
  recenterTarget,
  selectedPoint,
}: {
  recenterTarget: LatLngPoint
  selectedPoint: LatLngPoint | null
}) {
  const map = useMap()

  // Ensure Leaflet recalculates tile bounds when container becomes visible or resizes.
  useEffect(() => {
    const container = map.getContainer()
    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 100)

    const observer = new ResizeObserver(() => {
      map.invalidateSize()
    })
    observer.observe(container)

    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [map])

  // Pan smoothly when a hospital is selected from the list.
  useEffect(() => {
    if (!selectedPoint) return
    map.panTo([selectedPoint.lat, selectedPoint.lon], { animate: true })
  }, [map, selectedPoint])

  return (
    <div className="leaflet-top leaflet-right pointer-events-auto m-3 flex flex-col gap-1.5">
      <div className="flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label="Zoom in"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Zoom out"
          className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => map.setView([recenterTarget.lat, recenterTarget.lon], 13, { animate: true })}
          aria-label="Recenter map on your location"
          title="Recenter on your location"
          className="flex h-9 w-9 items-center justify-center text-teal-700 hover:bg-teal-50"
        >
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
