import { describe, expect, it } from 'vitest'

import {
  computeEtaRange,
  computeRemainingRouteMetrics,
  scoreRouteAlternatives,
} from '@/features/map/utils/navigation.utils'

describe('navigation.utils', () => {
  it('computes transparent ETA ranges', () => {
    const range = computeEtaRange(20)
    expect(range.etaMinMinutes).toBe(18)
    expect(range.etaMaxMinutes).toBe(25)
  })

  it('scores and ranks multiple route alternatives deterministically', () => {
    const scored = scoreRouteAlternatives([
      {
        id: 'route-0',
        hospitalId: 1,
        hospitalName: 'Demo Hospital',
        roadDistanceKm: 12,
        durationMinutes: 30,
        etaMinMinutes: 27,
        etaMaxMinutes: 38,
        summaryLabel: 'Longer Highway',
        stepCount: 15,
        coordinates: [
          [20.29, 85.82],
          [20.35, 85.85],
        ],
        limitations: [],
      },
      {
        id: 'route-1',
        hospitalId: 1,
        hospitalName: 'Demo Hospital',
        roadDistanceKm: 8,
        durationMinutes: 16,
        etaMinMinutes: 14,
        etaMaxMinutes: 20,
        summaryLabel: 'Direct Link Road',
        stepCount: 6,
        coordinates: [
          [20.29, 85.82],
          [20.35, 85.85],
        ],
        limitations: [],
      },
    ])

    expect(scored[0].id).toBe('route-1')
    expect(scored[0].isRecommended).toBe(true)
    expect(scored[0].suitabilityScore).toBe(100)
    expect(scored[1].isRecommended).toBe(false)
    expect(scored[1].recommendationReason).toContain('slower than recommended')
  })

  it('handles a single returned route without inventing alternatives', () => {
    const scored = scoreRouteAlternatives([
      {
        id: 'route-0',
        hospitalId: 1,
        hospitalName: 'Demo Hospital',
        roadDistanceKm: 5,
        durationMinutes: 12,
        etaMinMinutes: 11,
        etaMaxMinutes: 15,
        summaryLabel: 'Only Route',
        stepCount: 4,
        coordinates: [
          [20.29, 85.82],
          [20.32, 85.84],
        ],
        limitations: [],
      },
    ])

    expect(scored).toHaveLength(1)
    expect(scored[0].isRecommended).toBe(true)
    expect(scored[0].recommendationReason).toContain('Only one drivable route')
  })

  it('detects arrival when within threshold', () => {
    const route = scoreRouteAlternatives([
      {
        id: 'route-0',
        hospitalId: 1,
        hospitalName: 'Demo Hospital',
        roadDistanceKm: 5,
        durationMinutes: 12,
        etaMinMinutes: 11,
        etaMaxMinutes: 15,
        summaryLabel: 'Main Road',
        stepCount: 4,
        coordinates: [
          [20.29, 85.82],
          [20.32, 85.84],
        ],
        limitations: [],
      },
    ])[0]

    const near = computeRemainingRouteMetrics(
      { lat: 20.3202, lon: 85.8402 },
      route,
      { lat: 20.32, lon: 85.84 },
    )
    expect(near?.withinArrivalThreshold).toBe(true)
    expect(near?.progressPercent).toBe(100)
  })
})
