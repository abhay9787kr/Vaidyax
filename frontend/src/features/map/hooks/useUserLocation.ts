import { useCallback, useState } from 'react'

import type { UserLocationState } from '@/features/map/types/map.types'
import { ODISHA_CITY_CENTERS } from '@/features/map/utils/map.utils'

export function useUserLocation(defaultCity = 'Bhubaneswar') {
  const initial = ODISHA_CITY_CENTERS[defaultCity] ?? ODISHA_CITY_CENTERS.Bhubaneswar
  const [location, setLocation] = useState<UserLocationState>({
    coords: initial,
    accuracyMeters: null,
    source: 'manual',
    label: `${defaultCity} center (manual fallback)`,
    city: defaultCity,
    status: 'idle',
    error: null,
  })

  const setManualCity = useCallback((city: string) => {
    const center = ODISHA_CITY_CENTERS[city]
    if (!center) return
    setLocation({
      coords: center,
      accuracyMeters: null,
      source: 'manual',
      label: `${city} center (manual fallback)`,
      city,
      status: 'idle',
      error: null,
    })
  }, [])

  const requestBrowserLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocation((prev) => ({
        ...prev,
        status: 'error',
        error: 'Geolocation is not supported by your browser. Using manual city fallback.',
      }))
      return
    }

    setLocation((prev) => ({
      ...prev,
      status: 'loading',
      error: null,
    }))

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation((prev) => ({
          ...prev,
          coords: {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lon: Number(pos.coords.longitude.toFixed(5)),
          },
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
          source: 'geolocation',
          label: 'Your browser location',
          status: 'success',
          error: null,
        }))
      },
      (geoErr) => {
        let message = 'Unable to retrieve your location. Using manual Odisha city fallback.'
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          message = 'Location permission was denied. Using manual Odisha city fallback.'
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          message = 'Location information is unavailable right now. Using manual fallback.'
        } else if (geoErr.code === geoErr.TIMEOUT) {
          message = 'Location request timed out. Using manual Odisha city fallback.'
        }
        setLocation((prev) => ({
          ...prev,
          status: 'error',
          error: message,
        }))
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }, [])

  return {
    location,
    setManualCity,
    requestBrowserLocation,
  }
}
