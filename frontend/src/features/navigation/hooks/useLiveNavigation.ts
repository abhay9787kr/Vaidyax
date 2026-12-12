import axios from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { fetchOsrmRouteAlternatives } from '@/features/map/services/routing.service'
import type {
  GpsTrackingStatus,
  LatLngPoint,
  NavigationStatus,
  RouteOption,
  UserLocationState,
} from '@/features/map/types/map.types'
import {
  haversineDistanceKm,
  isValidCoordinate,
  ODISHA_CITY_CENTERS,
} from '@/features/map/utils/map.utils'
import {
  ARRIVAL_THRESHOLD_KM,
  computeRemainingRouteMetrics,
  GPS_INACCURACY_THRESHOLD_METERS,
  GPS_STALE_THRESHOLD_MS,
  type RemainingRouteMetrics,
} from '@/features/map/utils/navigation.utils'

const REFETCH_MIN_DISTANCE_KM = 0.15
const REFETCH_MIN_INTERVAL_MS = 15_000

export interface NavigationDestination {
  hospitalId: number
  hospitalName: string
  coords: LatLngPoint
}

export function useLiveNavigation(
  destination: NavigationDestination | null,
  defaultCity = 'Bhubaneswar',
) {
  const fallbackCenter = ODISHA_CITY_CENTERS[defaultCity] ?? ODISHA_CITY_CENTERS.Bhubaneswar

  const [navStatus, setNavStatus] = useState<NavigationStatus>('setup')
  const [gpsStatus, setGpsStatus] = useState<GpsTrackingStatus>('inactive')
  const [gpsError, setGpsError] = useState<string | null>(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null)
  const [arrivalConfirmedAt, setArrivalConfirmedAt] = useState<number | null>(null)

  const [userLocation, setUserLocation] = useState<UserLocationState>({
    coords: fallbackCenter,
    accuracyMeters: null,
    source: 'manual',
    label: `${defaultCity} center (manual starting point)`,
    city: defaultCity,
    status: 'idle',
    error: null,
  })

  const [routes, setRoutes] = useState<RouteOption[]>([])
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [routesLoading, setRoutesLoading] = useState(false)
  const [routesError, setRoutesError] = useState<string | null>(null)

  const watchIdRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const lastRoutedOriginRef = useRef<LatLngPoint | null>(null)
  const lastRouteFetchAtRef = useRef<number>(0)
  const navStatusRef = useRef<NavigationStatus>(navStatus)
  navStatusRef.current = navStatus

  const stopWatcher = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
  }, [])

  const loadRoutes = useCallback(
    async (origin: LatLngPoint, preserveSelection = false) => {
      if (!destination || !isValidCoordinate(destination.coords.lat, destination.coords.lon)) {
        setRoutes([])
        setRoutesError('Selected hospital does not have valid map coordinates.')
        return
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setRoutesLoading(true)
      setRoutesError(null)

      try {
        const fetched = await fetchOsrmRouteAlternatives(
          origin,
          destination.coords,
          destination.hospitalId,
          destination.hospitalName,
          controller.signal,
        )
        if (controller.signal.aborted) return
        setRoutes(fetched)
        lastRoutedOriginRef.current = origin
        lastRouteFetchAtRef.current = Date.now()
        setSelectedRouteId((prev) => {
          if (preserveSelection && prev && fetched.some((r) => r.id === prev)) {
            return prev
          }
          return (fetched.find((r) => r.isRecommended) ?? fetched[0])?.id ?? null
        })
        setRoutesLoading(false)
      } catch (err) {
        if (axios.isCancel(err) || controller.signal.aborted) return
        setRoutesError(err instanceof Error ? err.message : 'Unable to fetch driving routes.')
        setRoutesLoading(false)
      }
    },
    [destination],
  )

  // Fetch initial routes when destination or manual starting city changes in setup mode
  useEffect(() => {
    if (!destination) {
      setRoutes([])
      setSelectedRouteId(null)
      return
    }
    if (navStatus === 'setup') {
      void loadRoutes(userLocation.coords, false)
    }
    // Only trigger when destination changes or when user explicitly changes manual city in setup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination?.hospitalId, destination?.coords.lat, destination?.coords.lon])

  const setManualCity = useCallback(
    (city: string) => {
      const center = ODISHA_CITY_CENTERS[city]
      if (!center) return
      stopWatcher()
      setGpsStatus('inactive')
      setGpsError(null)
      setUserLocation({
        coords: center,
        accuracyMeters: null,
        source: 'manual',
        label: `${city} center (manual starting point)`,
        city,
        status: 'idle',
        error: null,
      })
      if (destination) {
        void loadRoutes(center, false)
      }
    },
    [destination, loadRoutes, stopWatcher],
  )

  const handlePositionUpdate = useCallback(
    (pos: GeolocationPosition) => {
      const nextCoords: LatLngPoint = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lon: Number(pos.coords.longitude.toFixed(6)),
      }
      const accuracy = Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : null
      const now = Date.now()

      const isInaccurate =
        accuracy !== null && accuracy > GPS_INACCURACY_THRESHOLD_METERS

      setLastUpdatedAt(now)
      setGpsStatus(isInaccurate ? 'inaccurate' : 'active')
      setGpsError(
        isInaccurate
          ? `GPS accuracy is low (±${accuracy} m). Position may be approximate.`
          : null,
      )
      setUserLocation((prev) => ({
        ...prev,
        coords: nextCoords,
        accuracyMeters: accuracy,
        source: 'geolocation',
        label: 'Your live GPS location',
        status: 'success',
        error: null,
      }))

      // Throttled route recalculation while active
      if (navStatusRef.current === 'active' && destination) {
        const prevOrigin = lastRoutedOriginRef.current
        const movedKm = prevOrigin ? haversineDistanceKm(prevOrigin, nextCoords) : null
        const elapsedMs = now - lastRouteFetchAtRef.current
        if (
          prevOrigin === null ||
          ((movedKm === null || movedKm >= REFETCH_MIN_DISTANCE_KM) &&
            elapsedMs >= REFETCH_MIN_INTERVAL_MS)
        ) {
          void loadRoutes(nextCoords, true)
        }
      }
    },
    [destination, loadRoutes],
  )

  const handlePositionError = useCallback((geoErr: GeolocationPositionError) => {
    if (geoErr.code === geoErr.PERMISSION_DENIED) {
      setGpsStatus('denied')
      setGpsError(
        'Location permission was denied. You can continue using the manual Odisha city fallback.',
      )
      stopWatcher()
    } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
      setGpsStatus('unavailable')
      setGpsError('GPS position is currently unavailable on this device.')
    } else if (geoErr.code === geoErr.TIMEOUT) {
      setGpsStatus('unavailable')
      setGpsError('GPS location request timed out. Retrying or using last known position.')
    } else {
      setGpsStatus('unavailable')
      setGpsError('Unable to read GPS location.')
    }

    setUserLocation((prev) => ({
      ...prev,
      status: 'error',
      error: 'Location permission or signal unavailable.',
    }))
  }, [stopWatcher])

  const requestCurrentLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unsupported')
      setGpsError('Browser geolocation is not supported. Using manual Odisha city fallback.')
      return
    }
    setGpsStatus('requesting')
    setGpsError(null)
    setUserLocation((prev) => ({ ...prev, status: 'loading', error: null }))

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handlePositionUpdate(pos)
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
        }
        if (destination) {
          void loadRoutes(coords, false)
        }
      },
      handlePositionError,
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      },
    )
  }, [destination, handlePositionError, handlePositionUpdate, loadRoutes])

  const startNavigation = useCallback(() => {
    if (!destination || !isValidCoordinate(destination.coords.lat, destination.coords.lon)) {
      setRoutesError('Cannot start navigation without valid hospital coordinates.')
      return
    }

    setNavStatus('active')
    setArrivalConfirmedAt(null)

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('unsupported')
      setGpsError(
        'Browser geolocation is not supported. Showing route from manual starting city.',
      )
      return
    }

    // Ensure at most one active watcher
    stopWatcher()
    setGpsStatus('requesting')
    setGpsError(null)

    watchIdRef.current = navigator.geolocation.watchPosition(
      handlePositionUpdate,
      handlePositionError,
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      },
    )
  }, [destination, handlePositionError, handlePositionUpdate, stopWatcher])

  const confirmArrival = useCallback(() => {
    stopWatcher()
    setGpsStatus('inactive')
    setArrivalConfirmedAt(Date.now())
    setNavStatus('arrived')
  }, [stopWatcher])

  const endNavigation = useCallback(() => {
    stopWatcher()
    abortRef.current?.abort()
    setGpsStatus('inactive')
    setNavStatus('ended')
  }, [stopWatcher])

  const resetToSetup = useCallback(() => {
    stopWatcher()
    setGpsStatus('inactive')
    setGpsError(null)
    setArrivalConfirmedAt(null)
    setNavStatus('setup')
  }, [stopWatcher])

  // Detect stale GPS updates when active
  useEffect(() => {
    if (navStatus !== 'active') return
    const timer = window.setInterval(() => {
      if (lastUpdatedAt && Date.now() - lastUpdatedAt > GPS_STALE_THRESHOLD_MS) {
        setGpsStatus((prev) => (prev === 'active' || prev === 'inaccurate' ? 'stale' : prev))
      }
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [navStatus, lastUpdatedAt])

  // Clean up geolocation watcher & abort controller on unmount
  useEffect(() => {
    return () => {
      stopWatcher()
      abortRef.current?.abort()
    }
  }, [stopWatcher])

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId],
  )

  const alternativeRoutes = useMemo(
    () => (selectedRoute ? routes.filter((r) => r.id !== selectedRoute.id) : []),
    [routes, selectedRoute],
  )

  const metrics: RemainingRouteMetrics | null = useMemo(
    () =>
      computeRemainingRouteMetrics(
        userLocation.coords,
        selectedRoute,
        destination?.coords ?? null,
        ARRIVAL_THRESHOLD_KM,
      ),
    [userLocation.coords, selectedRoute, destination?.coords],
  )

  return {
    navStatus,
    gpsStatus,
    gpsError,
    lastUpdatedAt,
    arrivalConfirmedAt,
    userLocation,
    routes,
    selectedRoute,
    alternativeRoutes,
    routesLoading,
    routesError,
    metrics,
    setSelectedRouteId,
    setManualCity,
    requestCurrentLocation,
    reloadRoutes: () => loadRoutes(userLocation.coords, true),
    startNavigation,
    confirmArrival,
    endNavigation,
    resetToSetup,
  }
}
