import axios from 'axios'

import { env } from '@/app/config/env'
import type { LatLngPoint, RouteOption, RouteSummary } from '@/features/map/types/map.types'
import { isValidCoordinate, toOsrmCoordinatePair } from '@/features/map/utils/map.utils'
import {
  computeEtaRange,
  DEFAULT_ROUTE_LIMITATIONS,
  scoreRouteAlternatives,
} from '@/features/map/utils/navigation.utils'

interface OsrmLeg {
  summary?: string
  steps?: unknown[]
}

interface OsrmRouteResponse {
  code: string
  message?: string
  routes?: Array<{
    distance: number
    duration: number
    legs?: OsrmLeg[]
    geometry?: {
      type: string
      coordinates?: Array<[number, number]>
    }
  }>
}

export async function fetchOsrmRouteAlternatives(
  origin: LatLngPoint,
  destination: LatLngPoint,
  hospitalId: number,
  hospitalName: string,
  signal?: AbortSignal,
): Promise<RouteOption[]> {
  if (!isValidCoordinate(origin.lat, origin.lon) || !isValidCoordinate(destination.lat, destination.lon)) {
    throw new Error('Cannot calculate route: origin or hospital coordinates are invalid.')
  }

  const startCoord = toOsrmCoordinatePair(origin)
  const endCoord = toOsrmCoordinatePair(destination)
  const url = `${env.VITE_OSRM_BASE_URL}/route/v1/driving/${startCoord};${endCoord}`

  let data: OsrmRouteResponse
  try {
    const response = await axios.get<OsrmRouteResponse>(url, {
      params: {
        overview: 'full',
        geometries: 'geojson',
        alternatives: 'true',
        steps: 'true',
      },
      timeout: 10000,
      signal,
    })
    data = response.data
  } catch (err) {
    if (axios.isCancel(err)) {
      throw err
    }
    throw new Error(
      'Public OSRM routing service is currently unreachable. Straight-line distance remains available.',
    )
  }

  if (!data || data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
    throw new Error(data?.message || 'No drivable road route was found between these locations.')
  }

  const parsed: Array<
    Omit<RouteOption, 'suitabilityScore' | 'isRecommended' | 'recommendationReason'>
  > = []

  data.routes.forEach((rawRoute, idx) => {
    const rawCoords = rawRoute.geometry?.coordinates
    if (
      !Array.isArray(rawCoords) ||
      rawCoords.length < 2 ||
      !Number.isFinite(rawRoute.distance) ||
      !Number.isFinite(rawRoute.duration)
    ) {
      return
    }

    // OSRM GeoJSON returns [longitude, latitude]; Leaflet Polyline expects [latitude, longitude].
    const leafletCoords: [number, number][] = rawCoords.map(([lon, lat]) => [lat, lon])
    const durationMinutes = Math.max(1, Math.round(rawRoute.duration / 60))
    const { etaMinMinutes, etaMaxMinutes } = computeEtaRange(durationMinutes)
    const firstLeg = Array.isArray(rawRoute.legs) && rawRoute.legs.length > 0 ? rawRoute.legs[0] : null
    const legSummary = firstLeg?.summary?.trim()
    const stepCount = Array.isArray(firstLeg?.steps) ? firstLeg.steps.length : null

    const limitations: string[] = [...DEFAULT_ROUTE_LIMITATIONS]
    if (!legSummary) {
      limitations.push('Road name summary was not provided by OSRM for this route.')
    }

    parsed.push({
      id: `route-${idx}`,
      hospitalId,
      hospitalName,
      roadDistanceKm: Math.round((rawRoute.distance / 1000) * 100) / 100,
      durationMinutes,
      etaMinMinutes,
      etaMaxMinutes,
      summaryLabel: legSummary || `Route Option ${idx + 1}`,
      stepCount,
      coordinates: leafletCoords,
      limitations,
    })
  })

  if (parsed.length === 0) {
    throw new Error('Received malformed route geometry from OSRM.')
  }

  return scoreRouteAlternatives(parsed)
}

export async function fetchOsrmDrivingRoute(
  origin: LatLngPoint,
  destination: LatLngPoint,
  hospitalId: number,
  hospitalName: string,
  signal?: AbortSignal,
): Promise<RouteSummary> {
  const routes = await fetchOsrmRouteAlternatives(
    origin,
    destination,
    hospitalId,
    hospitalName,
    signal,
  )
  const primary = routes.find((r) => r.isRecommended) ?? routes[0]
  return {
    hospitalId: primary.hospitalId,
    hospitalName: primary.hospitalName,
    roadDistanceKm: primary.roadDistanceKm,
    durationMinutes: primary.durationMinutes,
    coordinates: primary.coordinates,
  }
}
