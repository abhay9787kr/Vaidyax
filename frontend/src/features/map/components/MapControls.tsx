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

  // Ensure Leaflet recalculates tile bounds after route transitions, container resizes, or zoom.
  useEffect(() => {
    const container = map.getContainer()
    const timer1 = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
    }, 60)
    const timer2 = window.setTimeout(() => {
      map.invalidateSize({ animate: false })
    }, 280)

    const onZoomEnd = () => {
      map.invalidateSize({ animate: false })
    }
    map.on('zoomend', onZoomEnd)

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false })
    })
    observer.observe(container)

    return () => {
      window.clearTimeout(timer1)
      window.clearTimeout(timer2)
      map.off('zoomend', onZoomEnd)
      observer.disconnect()
    }
  }, [map])

  const selectedLat = selectedPoint?.lat ?? null
  const selectedLon = selectedPoint?.lon ?? null

  // Pan smoothly only when the selected hospital's actual coordinates change.
  useEffect(() => {
    if (selectedLat === null || selectedLon === null) return
    map.panTo([selectedLat, selectedLon], { animate: true })
  }, [map, selectedLat, selectedLon])

  return (
    <div className="leaflet-top leaflet-left pointer-events-auto m-3 flex flex-col gap-1.5">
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
