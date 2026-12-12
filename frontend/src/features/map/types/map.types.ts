import type { NearbyHospital } from '@/types/api'

export interface LatLngPoint {
  lat: number
  lon: number
}

export type AvailabilityCategory = 'available' | 'low' | 'unavailable'

export type MapBedFilter = 'all' | 'available' | 'unavailable' | 'General' | 'ICU'

export interface UserLocationState {
  coords: LatLngPoint
  accuracyMeters: number | null
  source: 'geolocation' | 'manual'
  label: string
  city: string
  status: 'idle' | 'loading' | 'success' | 'error'
  error: string | null
}

export interface RouteSummary {
  hospitalId: number
  hospitalName: string
  roadDistanceKm: number
  durationMinutes: number
  coordinates: [number, number][] // [lat, lon] pairs for Leaflet Polyline
}

export interface RouteOption extends RouteSummary {
  id: string
  summaryLabel: string
  stepCount: number | null
  etaMinMinutes: number
  etaMaxMinutes: number
  suitabilityScore: number
  isRecommended: boolean
  recommendationReason: string
  limitations: string[]
}

export type NavigationStatus = 'setup' | 'active' | 'arrived' | 'ended'

export type GpsTrackingStatus =
  | 'inactive'
  | 'requesting'
  | 'active'
  | 'inaccurate'
  | 'stale'
  | 'denied'
  | 'unavailable'
  | 'unsupported'

export interface HospitalAvailabilityInfo {
  totalBeds: number
  availableBeds: number
  category: AvailabilityCategory
}

export interface MapHospitalItem extends NearbyHospital {
  availabilityInfo: HospitalAvailabilityInfo
}
