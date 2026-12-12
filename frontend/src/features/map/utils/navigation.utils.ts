import type { LatLngPoint, RouteOption } from '@/features/map/types/map.types'
import { haversineDistanceKm } from '@/features/map/utils/map.utils'

export const ARRIVAL_THRESHOLD_KM = 0.15
export const GPS_INACCURACY_THRESHOLD_METERS = 250
export const GPS_STALE_THRESHOLD_MS = 45_000

export const ROUTE_SCORING_WEIGHTS = {
  duration: 0.65,
  distance: 0.25,
  simplicity: 0.1,
} as const

export const DEFAULT_ROUTE_LIMITATIONS = [
  'Estimated using public OSRM routing without live traffic data.',
  'Actual travel time may vary due to road conditions, signals, or local closures.',
] as const

export function computeEtaRange(
  durationMinutes: number,
  minFactor = 0.9,
  maxFactor = 1.25,
): { etaMinMinutes: number; etaMaxMinutes: number } {
  const safeBase = Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : 1
  const etaMinMinutes = Math.max(1, Math.floor(safeBase * minFactor))
  const etaMaxMinutes = Math.max(etaMinMinutes + 1, Math.ceil(safeBase * maxFactor))
  return { etaMinMinutes, etaMaxMinutes }
}

export function formatEtaClockRange(
  minMinutes: number,
  maxMinutes: number,
  now = new Date(),
): string {
  const minDate = new Date(now.getTime() + minMinutes * 60_000)
  const maxDate = new Date(now.getTime() + maxMinutes * 60_000)
  const fmt = (d: Date) =>
    d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
  return `${fmt(minDate)} – ${fmt(maxDate)}`
}

export function scoreRouteAlternatives(
  rawRoutes: Array<
    Omit<RouteOption, 'suitabilityScore' | 'isRecommended' | 'recommendationReason'>
  >,
): RouteOption[] {
  if (rawRoutes.length === 0) return []

  const minDur = Math.min(...rawRoutes.map((r) => r.durationMinutes))
  const maxDur = Math.max(...rawRoutes.map((r) => r.durationMinutes))
  const minDist = Math.min(...rawRoutes.map((r) => r.roadDistanceKm))
  const maxDist = Math.max(...rawRoutes.map((r) => r.roadDistanceKm))

  const stepCounts = rawRoutes
    .map((r) => r.stepCount)
    .filter((s): s is number => s !== null && Number.isFinite(s))
  const minSteps = stepCounts.length > 0 ? Math.min(...stepCounts) : null
  const maxSteps = stepCounts.length > 0 ? Math.max(...stepCounts) : null

  const normalizeInverse = (val: number, min: number, max: number): number => {
    if (max <= min) return 1
    return Math.max(0, Math.min(1, (max - val) / (max - min)))
  }

  const scored = rawRoutes.map((route) => {
    const durationScore = normalizeInverse(route.durationMinutes, minDur, maxDur)
    const distanceScore = normalizeInverse(route.roadDistanceKm, minDist, maxDist)
    const simplicityScore =
      route.stepCount !== null && minSteps !== null && maxSteps !== null
        ? normalizeInverse(route.stepCount, minSteps, maxSteps)
        : 0.5

    const weighted =
      ROUTE_SCORING_WEIGHTS.duration * durationScore +
      ROUTE_SCORING_WEIGHTS.distance * distanceScore +
      ROUTE_SCORING_WEIGHTS.simplicity * simplicityScore

    const suitabilityScore = Math.round(weighted * 100)
    return {
      ...route,
      suitabilityScore,
      isRecommended: false,
      recommendationReason: '',
    }
  })

  scored.sort((a, b) => {
    if (b.suitabilityScore !== a.suitabilityScore) {
      return b.suitabilityScore - a.suitabilityScore
    }
    if (a.durationMinutes !== b.durationMinutes) {
      return a.durationMinutes - b.durationMinutes
    }
    return a.roadDistanceKm - b.roadDistanceKm
  })

  return scored.map((route, idx) => {
    const isRecommended = idx === 0
    let reason = `Scored ${route.suitabilityScore}/100 using weighted heuristic (65% estimated duration, 25% distance, 10% route simplicity).`
    if (scored.length === 1) {
      reason =
        'Only one drivable route was returned by OSRM; selected as the available option.'
    } else if (isRecommended) {
      reason = `Recommended: fastest/most balanced option (${route.etaMinMinutes}–${route.etaMaxMinutes} min, ${route.roadDistanceKm.toFixed(1)} km) by heuristic score (${route.suitabilityScore}/100).`
    } else {
      const top = scored[0]
      const extraMin = route.durationMinutes - top.durationMinutes
      const deltaText =
        extraMin > 0
          ? `~${extraMin} min slower than recommended`
          : `${(route.roadDistanceKm - top.roadDistanceKm).toFixed(1)} km distance difference`
      reason = `Alternative option (${deltaText}; heuristic score ${route.suitabilityScore}/100).`
    }

    return {
      ...route,
      isRecommended,
      recommendationReason: reason,
    }
  })
}

export interface RemainingRouteMetrics {
  remainingStraightKm: number | null
  remainingRoadKm: number
  remainingEtaMin: number
  remainingEtaMax: number
  progressPercent: number
  withinArrivalThreshold: boolean
}

export function computeRemainingRouteMetrics(
  currentLocation: LatLngPoint | null,
  route: RouteOption | null,
  destination: LatLngPoint | null,
  arrivalThresholdKm = ARRIVAL_THRESHOLD_KM,
): RemainingRouteMetrics | null {
  if (!route || !destination) return null

  if (!currentLocation) {
    return {
      remainingStraightKm: null,
      remainingRoadKm: route.roadDistanceKm,
      remainingEtaMin: route.etaMinMinutes,
      remainingEtaMax: route.etaMaxMinutes,
      progressPercent: 0,
      withinArrivalThreshold: false,
    }
  }

  const straightKm = haversineDistanceKm(currentLocation, destination)
  const originPoint =
    route.coordinates.length > 0
      ? { lat: route.coordinates[0][0], lon: route.coordinates[0][1] }
      : null
  const totalStraightKm = originPoint ? haversineDistanceKm(originPoint, destination) : null

  const withinArrivalThreshold = straightKm !== null && straightKm <= arrivalThresholdKm

  if (withinArrivalThreshold) {
    return {
      remainingStraightKm: straightKm,
      remainingRoadKm: straightKm ?? 0,
      remainingEtaMin: 1,
      remainingEtaMax: 2,
      progressPercent: 100,
      withinArrivalThreshold: true,
    }
  }

  // Estimate remaining ratio from straight-line progress, clamped to [0.05, 1]
  let ratio = 1
  if (straightKm !== null && totalStraightKm !== null && totalStraightKm > 0.05) {
    ratio = Math.max(0.05, Math.min(1, straightKm / totalStraightKm))
  }

  const remainingRoadKm =
    straightKm !== null
      ? Math.round(Math.max(straightKm, route.roadDistanceKm * ratio) * 100) / 100
      : route.roadDistanceKm

  const estimatedBaseMinutes = Math.max(1, Math.round(route.durationMinutes * ratio))
  const { etaMinMinutes, etaMaxMinutes } = computeEtaRange(estimatedBaseMinutes)
  const progressPercent = Math.max(0, Math.min(99, Math.round((1 - ratio) * 100)))

  return {
    remainingStraightKm: straightKm,
    remainingRoadKm,
    remainingEtaMin: etaMinMinutes,
    remainingEtaMax: etaMaxMinutes,
    progressPercent,
    withinArrivalThreshold: false,
  }
}
