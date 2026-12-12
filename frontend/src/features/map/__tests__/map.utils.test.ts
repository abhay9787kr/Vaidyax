import { describe, expect, it } from 'vitest'

import {
  filterHospitalsByMapFilter,
  formatDistanceKm,
  formatDurationMinutes,
  getHospitalAvailabilityInfo,
  haversineDistanceKm,
  isValidCoordinate,
  toOsrmCoordinatePair,
} from '@/features/map/utils/map.utils'
import type { NearbyHospital } from '@/types/api'

function makeHospital(overrides: Partial<NearbyHospital> = {}): NearbyHospital {
  return {
    id: 1,
    hospital_code: 'OD-HOSP-0001',
    hospital_name: 'Kalinga Care Hospital (Demo)',
    hospital_type: 'Multi-specialty',
    address: 'Plot 12, Patia',
    locality: 'Patia',
    city: 'Bhubaneswar',
    district: 'Khordha',
    state: 'Odisha',
    postal_code: '751024',
    latitude: 20.35,
    longitude: 85.82,
    phone: '+916742300001',
    emergency_available: true,
    operating_status: 'Operational',
    updated_at: '2026-12-12T08:00:00Z',
    distance_km: 6.1,
    distance_note: 'Straight-line',
    bed_inventories: [
      {
        id: 1,
        hospital_id: 1,
        bed_category: 'General',
        total_beds: 50,
        occupied_beds: 30,
        available_beds: 20,
        availability_status: 'Available',
        last_updated: '2026-12-12T08:00:00Z',
      },
      {
        id: 2,
        hospital_id: 1,
        bed_category: 'ICU',
        total_beds: 10,
        occupied_beds: 10,
        available_beds: 0,
        availability_status: 'Full',
        last_updated: '2026-12-12T08:00:00Z',
      },
    ],
    ...overrides,
  }
}

describe('map.utils', () => {
  it('validates coordinates safely', () => {
    expect(isValidCoordinate(20.2961, 85.8245)).toBe(true)
    expect(isValidCoordinate(95, 85)).toBe(false)
    expect(isValidCoordinate(20, 190)).toBe(false)
    expect(isValidCoordinate(Number.NaN, 85)).toBe(false)
  })

  it('computes Haversine distance in kilometers', () => {
    const bhubaneswar = { lat: 20.2961, lon: 85.8245 }
    const cuttack = { lat: 20.4625, lon: 85.883 }
    const dist = haversineDistanceKm(bhubaneswar, cuttack)
    expect(dist).not.toBeNull()
    expect(dist!).toBeGreaterThan(18)
    expect(dist!).toBeLessThan(22)
    expect(haversineDistanceKm({ lat: 999, lon: 0 }, cuttack)).toBeNull()
  })

  it('formats distances and durations sensibly', () => {
    expect(formatDistanceKm(0.45)).toBe('450 m')
    expect(formatDistanceKm(4.26)).toBe('4.3 km')
    expect(formatDistanceKm(null)).toBe('—')
    expect(formatDurationMinutes(18.4)).toBe('18 min')
    expect(formatDurationMinutes(75)).toBe('1 hr 15 min')
  })

  it('categorizes hospital availability and filters accurately', () => {
    const availableHosp = makeHospital({ id: 1 })
    const lowHosp = makeHospital({
      id: 2,
      bed_inventories: [
        {
          id: 3,
          hospital_id: 2,
          bed_category: 'General',
          total_beds: 40,
          occupied_beds: 37,
          available_beds: 3,
          availability_status: 'Limited',
          last_updated: '2026-12-12T08:00:00Z',
        },
      ],
    })
    const fullHosp = makeHospital({
      id: 3,
      bed_inventories: [
        {
          id: 4,
          hospital_id: 3,
          bed_category: 'General',
          total_beds: 20,
          occupied_beds: 20,
          available_beds: 0,
          availability_status: 'Full',
          last_updated: '2026-12-12T08:00:00Z',
        },
      ],
    })

    expect(getHospitalAvailabilityInfo(availableHosp).category).toBe('available')
    expect(getHospitalAvailabilityInfo(lowHosp).category).toBe('low')
    expect(getHospitalAvailabilityInfo(fullHosp).category).toBe('unavailable')

    const all = [availableHosp, lowHosp, fullHosp]
    expect(filterHospitalsByMapFilter(all, 'available').map((h) => h.id)).toEqual([1, 2])
    expect(filterHospitalsByMapFilter(all, 'unavailable').map((h) => h.id)).toEqual([3])
    expect(filterHospitalsByMapFilter(all, 'ICU')).toEqual([])
  })

  it('orders coordinates as longitude,latitude for OSRM', () => {
    expect(toOsrmCoordinatePair({ lat: 20.2961, lon: 85.8245 })).toBe('85.8245,20.2961')
    expect(() => toOsrmCoordinatePair({ lat: 120, lon: 85 })).toThrow()
  })
})
