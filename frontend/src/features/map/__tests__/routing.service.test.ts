import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchOsrmDrivingRoute } from '@/features/map/services/routing.service'

describe('routing.service', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses a valid OSRM response and converts [lon, lat] to [lat, lon]', async () => {
    vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: {
        code: 'Ok',
        routes: [
          {
            distance: 5400,
            duration: 720,
            geometry: {
              type: 'LineString',
              coordinates: [
                [85.8245, 20.2961],
                [85.83, 20.31],
              ],
            },
          },
        ],
      },
    })

    const route = await fetchOsrmDrivingRoute(
      { lat: 20.2961, lon: 85.8245 },
      { lat: 20.31, lon: 85.83 },
      1,
      'Demo Hospital',
    )

    expect(route.roadDistanceKm).toBe(5.4)
    expect(route.durationMinutes).toBe(12)
    expect(route.coordinates).toEqual([
      [20.2961, 85.8245],
      [20.31, 85.83],
    ])
  })

  it('handles no-route responses cleanly', async () => {
    vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: { code: 'NoRoute', message: 'Impossible route', routes: [] },
    })

    await expect(
      fetchOsrmDrivingRoute({ lat: 20.2961, lon: 85.8245 }, { lat: 20.31, lon: 85.83 }, 1, 'H'),
    ).rejects.toThrow('Impossible route')
  })

  it('rejects invalid coordinates before calling OSRM', async () => {
    const spy = vi.spyOn(axios, 'get')
    await expect(
      fetchOsrmDrivingRoute({ lat: 999, lon: 85 }, { lat: 20.31, lon: 85.83 }, 1, 'H'),
    ).rejects.toThrow('Cannot calculate route')
    expect(spy).not.toHaveBeenCalled()
  })

  it('handles network failures gracefully', async () => {
    vi.spyOn(axios, 'get').mockRejectedValueOnce(new Error('Network Error'))
    await expect(
      fetchOsrmDrivingRoute({ lat: 20.2961, lon: 85.8245 }, { lat: 20.31, lon: 85.83 }, 1, 'H'),
    ).rejects.toThrow('OSRM routing service is currently unreachable')
  })

  it('handles malformed route geometry', async () => {
    vi.spyOn(axios, 'get').mockResolvedValueOnce({
      data: { code: 'Ok', routes: [{ distance: 1000, duration: 120, geometry: { coordinates: [] } }] },
    })
    await expect(
      fetchOsrmDrivingRoute({ lat: 20.2961, lon: 85.8245 }, { lat: 20.31, lon: 85.83 }, 1, 'H'),
    ).rejects.toThrow('malformed route geometry')
  })
})
