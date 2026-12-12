import type { NearbyHospital } from '@/types/api'
import type {
  AvailabilityCategory,
  HospitalAvailabilityInfo,
  LatLngPoint,
  MapBedFilter,
} from '@/features/map/types/map.types'

const EARTH_RADIUS_KM = 6371

export const ODISHA_CITY_CENTERS: Record<string, LatLngPoint> = {
  Bhubaneswar: { lat: 20.2961, lon: 85.8245 },
  Cuttack: { lat: 20.4625, lon: 85.883 },
  Puri: { lat: 19.8135, lon: 85.8312 },
  Rourkela: { lat: 22.2604, lon: 84.8536 },
  Sambalpur: { lat: 21.4669, lon: 83.9812 },
  Berhampur: { lat: 19.315, lon: 84.7941 },
  Balasore: { lat: 21.4934, lon: 86.9135 },
  Angul: { lat: 20.8409, lon: 85.1012 },
  Jajpur: { lat: 20.8378, lon: 86.3377 },
  Jharsuguda: { lat: 21.8554, lon: 84.0062 },
}

export function isValidCoordinate(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  )
}

export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number | null {
  if (!isValidCoordinate(a.lat, a.lon) || !isValidCoordinate(b.lat, b.lon)) {
    return null
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const phi1 = toRad(a.lat)
  const phi2 = toRad(b.lat)
  const dPhi = toRad(b.lat - a.lat)
  const dLambda = toRad(b.lon - a.lon)

  const sinDPhi = Math.sin(dPhi / 2)
  const sinDLambda = Math.sin(dLambda / 2)
  const h = sinDPhi * sinDPhi + Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100
}

export function formatDistanceKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km) || km < 0) {
    return '—'
  }
  if (km < 1) {
    return `${Math.round(km * 1000)} m`
  }
  return `${km.toFixed(1)} km`
}

export function formatDurationMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0) {
    return '—'
  }
  const rounded = Math.max(1, Math.round(minutes))
  if (rounded < 60) {
    return `${rounded} min`
  }
  const hrs = Math.floor(rounded / 60)
  const mins = rounded % 60
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`
}

export function getHospitalAvailabilityInfo(hospital: NearbyHospital): HospitalAvailabilityInfo {
  const inventories = hospital.bed_inventories ?? []
  const totalBeds = inventories.reduce((sum, b) => sum + b.total_beds, 0)
  const availableBeds = inventories.reduce((sum, b) => sum + b.available_beds, 0)

  let category: AvailabilityCategory = 'unavailable'
  if (availableBeds > 0) {
    const ratio = totalBeds > 0 ? availableBeds / totalBeds : 0
    category = availableBeds <= 5 || ratio <= 0.2 ? 'low' : 'available'
  }

  return { totalBeds, availableBeds, category }
}

export function filterHospitalsByMapFilter(
  hospitals: NearbyHospital[],
  filter: MapBedFilter,
): NearbyHospital[] {
  if (filter === 'all') return hospitals
  if (filter === 'available') {
    return hospitals.filter((h) => getHospitalAvailabilityInfo(h).availableBeds > 0)
  }
  if (filter === 'unavailable') {
    return hospitals.filter((h) => getHospitalAvailabilityInfo(h).availableBeds === 0)
  }
  return hospitals.filter((h) =>
    h.bed_inventories.some((b) => b.bed_category === filter && b.available_beds > 0),
  )
}

export function toOsrmCoordinatePair(point: LatLngPoint): string {
  if (!isValidCoordinate(point.lat, point.lon)) {
    throw new Error('Invalid coordinates for routing.')
  }
  return `${point.lon},${point.lat}`
}
