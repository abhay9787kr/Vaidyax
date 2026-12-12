import { useCallback, useEffect, useRef, useState } from 'react'

import { fetchOsrmDrivingRoute } from '@/features/map/services/routing.service'
import type { RouteSummary, UserLocationState } from '@/features/map/types/map.types'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  sosService,
  type DoctorSlot,
  type SosDiscoveryEvent,
  type SosDoctorMatch,
  type SosHospitalCard,
  type SosHospitalDetailResponse,
  type SosHospitalSearchRequest,
} from '@/services/sos.service'

export type HospitalDiscoveryStatus =
  | 'idle'
  | 'awaiting_location'
  | 'searching'
  | 'results'
  | 'hospital_selected'
  | 'loading_details'
  | 'loading_doctors'
  | 'loading_slots'
  | 'route_ready'
  | 'empty'
  | 'error'

export interface HospitalDiscoveryFilters {
  radiusKm: number
  icuOnly: boolean
  emergencyOnly: boolean
  bedCategory?: 'General' | 'ICU' | 'Emergency' | 'HDU' | 'Pediatric ICU'
  specialty?: string
  query?: string
}

export interface HospitalDiscoveryState {
  status: HospitalDiscoveryStatus
  query: string
  searchRadiusKm: number
  hospitals: SosHospitalCard[]
  totalCount: number
  selectedHospitalId: number | null
  selectedHospitalDetail: SosHospitalDetailResponse | null
  doctors: SosDoctorMatch[]
  selectedDoctorId: number | null
  doctorSlots: DoctorSlot[]
  activeFilters: HospitalDiscoveryFilters
  route: RouteSummary | null
  routeLoading: boolean
  routeError: string | null
  lastUpdated: string | null
  error: string | null
  generationId: number
}

const INITIAL_FILTERS: HospitalDiscoveryFilters = {
  radiusKm: 25,
  icuOnly: false,
  emergencyOnly: false,
}

export interface SosExtractedContext {
  category?: string
  description?: string
  relevant_specialties?: string[]
  urgent?: boolean
  safety_headline?: string
  safety_guidance?: string
  doctors?: SosDoctorMatch[]
}

export interface UseHospitalDiscoveryOptions {
  onContextExtracted?: (ctx: SosExtractedContext) => void
  onStartNavigation?: (hospitalId: number) => void
}

export function useHospitalDiscovery(
  location: UserLocationState,
  options?: UseHospitalDiscoveryOptions,
) {
  const [state, setState] = useState<HospitalDiscoveryState>({
    status: 'idle',
    query: '',
    searchRadiusKm: 25,
    hospitals: [],
    totalCount: 0,
    selectedHospitalId: null,
    selectedHospitalDetail: null,
    doctors: [],
    selectedDoctorId: null,
    doctorSlots: [],
    activeFilters: INITIAL_FILTERS,
    route: null,
    routeLoading: false,
    routeError: null,
    lastUpdated: null,
    error: null,
    generationId: 0,
  })

  const generationRef = useRef(0)
  const routeAbortRef = useRef<AbortController | null>(null)
  const locationRef = useRef(location)
  locationRef.current = location
  const onContextExtractedRef = useRef(options?.onContextExtracted)
  onContextExtractedRef.current = options?.onContextExtracted
  const onStartNavigationRef = useRef(options?.onStartNavigation)
  onStartNavigationRef.current = options?.onStartNavigation
  const stateRef = useRef(state)
  stateRef.current = state

  const searchHospitals = useCallback(
    async (overrides?: Partial<HospitalDiscoveryFilters>) => {
      const nextGen = ++generationRef.current
      const loc = locationRef.current
      const merged: HospitalDiscoveryFilters = {
        ...stateRef.current.activeFilters,
        ...overrides,
      }

      setState((prev) => ({
        ...prev,
        status: 'searching',
        activeFilters: merged,
        searchRadiusKm: merged.radiusKm,
        query: merged.query ?? prev.query,
        error: null,
        generationId: nextGen,
      }))

      const payload: SosHospitalSearchRequest = {
        city: loc.city,
        latitude: loc.source === 'geolocation' ? loc.coords.lat : undefined,
        longitude: loc.source === 'geolocation' ? loc.coords.lon : undefined,
        radius_km: merged.radiusKm,
        icu_only: merged.icuOnly,
        emergency_only: merged.emergencyOnly,
        bed_category: merged.bedCategory,
        specialty: merged.specialty,
        query: merged.query,
        limit: 12,
      }

      try {
        const res = await sosService.searchHospitals(payload)
        if (generationRef.current !== nextGen) return
        const hospitals = res?.hospitals ?? []
        setState((prev) => ({
          ...prev,
          status: hospitals.length > 0 ? 'results' : 'empty',
          hospitals,
          totalCount: res?.total_count ?? hospitals.length,
          searchRadiusKm: res?.search_radius_km ?? merged.radiusKm,
          lastUpdated: res?.last_updated ?? null,
          error: null,
        }))
      } catch (err) {
        if (generationRef.current !== nextGen) return
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: extractApiErrorMessage(err),
        }))
      }
    },
    [],
  )

  const selectHospital = useCallback(async (hospitalId: number) => {
    const loc = locationRef.current
    const coords =
      loc.source === 'geolocation'
        ? { latitude: loc.coords.lat, longitude: loc.coords.lon }
        : { latitude: loc.coords.lat, longitude: loc.coords.lon }

    setState((prev) => ({
      ...prev,
      selectedHospitalId: hospitalId,
      status: 'loading_details',
      error: null,
    }))

    try {
      const detail = await sosService.getHospitalDetail(hospitalId, coords)
      setState((prev) => ({
        ...prev,
        selectedHospitalId: hospitalId,
        selectedHospitalDetail: detail,
        doctors: detail.doctors,
        status: 'hospital_selected',
        lastUpdated: detail.last_updated,
      }))
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: extractApiErrorMessage(err),
      }))
    }
  }, [])

  const loadHospitalDoctors = useCallback(async (hospitalId: number, specialty?: string) => {
    setState((prev) => ({
      ...prev,
      selectedHospitalId: hospitalId,
      status: 'loading_doctors',
      error: null,
    }))
    try {
      const docs = await sosService.getHospitalDoctors(hospitalId, specialty)
      setState((prev) => ({
        ...prev,
        doctors: docs,
        status: 'hospital_selected',
      }))
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: extractApiErrorMessage(err),
      }))
    }
  }, [])

  const loadDoctorSlots = useCallback(async (doctorId: number) => {
    setState((prev) => ({
      ...prev,
      selectedDoctorId: doctorId,
      status: 'loading_slots',
    }))
    try {
      const slots = await sosService.getDoctorSlots(doctorId)
      setState((prev) => ({
        ...prev,
        selectedDoctorId: doctorId,
        doctorSlots: slots,
        status: 'hospital_selected',
      }))
    } catch (err) {
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: extractApiErrorMessage(err),
      }))
    }
  }, [])

  const requestRouteToHospital = useCallback(async (hospital: SosHospitalCard) => {
    routeAbortRef.current?.abort()
    const controller = new AbortController()
    routeAbortRef.current = controller

    setState((prev) => ({
      ...prev,
      selectedHospitalId: hospital.hospital_id,
      routeLoading: true,
      routeError: null,
    }))

    try {
      const loc = locationRef.current
      const route = await fetchOsrmDrivingRoute(
        loc.coords,
        { lat: hospital.latitude, lon: hospital.longitude },
        hospital.hospital_id,
        hospital.hospital_name,
        controller.signal,
      )
      if (!controller.signal.aborted) {
        setState((prev) => ({
          ...prev,
          route,
          routeLoading: false,
          status: 'route_ready',
        }))
      }
    } catch (err) {
      if (controller.signal.aborted) return
      setState((prev) => ({
        ...prev,
        routeLoading: false,
        routeError: err instanceof Error ? err.message : 'Unable to calculate OSRM route.',
      }))
    }
  }, [])

  const clearRoute = useCallback(() => {
    routeAbortRef.current?.abort()
    setState((prev) => ({
      ...prev,
      route: null,
      routeLoading: false,
      routeError: null,
    }))
  }, [])

  const applyDiscoveryEvent = useCallback(
    (event: SosDiscoveryEvent) => {
      const p = event.payload
      if (event.event_type === 'hospital_search_started') {
        setState((prev) => ({ ...prev, status: 'searching', error: null }))
        return
      }
      if (
        event.event_type === 'hospital_results_updated' ||
        event.event_type === 'search_empty'
      ) {
        const hospitals = Array.isArray(p.hospitals) ? (p.hospitals as SosHospitalCard[]) : []
        const nextGen = ++generationRef.current
        const extracted = p.extracted_context as SosExtractedContext | undefined
        setState((prev) => ({
          ...prev,
          status: hospitals.length > 0 ? 'results' : 'empty',
          hospitals,
          doctors:
            extracted?.doctors && extracted.doctors.length > 0
              ? extracted.doctors
              : prev.doctors,
          totalCount: typeof p.total_count === 'number' ? p.total_count : hospitals.length,
          searchRadiusKm:
            typeof p.search_radius_km === 'number' ? p.search_radius_km : prev.searchRadiusKm,
          lastUpdated: typeof p.last_updated === 'string' ? p.last_updated : new Date().toISOString(),
          error: null,
          generationId: nextGen,
        }))

        if (extracted) {
          onContextExtractedRef.current?.(extracted)
        }

        if (hospitals.length > 0) {
          const autoId =
            typeof p.auto_select_hospital_id === 'number'
              ? p.auto_select_hospital_id
              : hospitals[0].hospital_id
          const targetHospital =
            hospitals.find((h) => h.hospital_id === autoId) ?? hospitals[0]
          if (targetHospital) {
            void selectHospital(targetHospital.hospital_id)
            if (p.auto_route !== false) {
              void requestRouteToHospital(targetHospital)
            }
          }
        }
        return
      }
      if (
        event.event_type === 'hospital_details_updated' ||
        event.event_type === 'bed_availability_updated'
      ) {
        const detail = p as unknown as SosHospitalDetailResponse
        if (detail?.hospital?.hospital_id) {
          setState((prev) => ({
            ...prev,
            selectedHospitalId: detail.hospital.hospital_id,
            selectedHospitalDetail: detail,
            doctors: Array.isArray(detail.doctors) ? detail.doctors : prev.doctors,
            hospitals: prev.hospitals.some((h) => h.hospital_id === detail.hospital.hospital_id)
              ? prev.hospitals.map((h) =>
                  h.hospital_id === detail.hospital.hospital_id ? detail.hospital : h,
                )
              : [detail.hospital, ...prev.hospitals],
            status: 'hospital_selected',
            lastUpdated: detail.last_updated ?? new Date().toISOString(),
          }))
          if (p.auto_route !== false) {
            void requestRouteToHospital(detail.hospital)
          }
        }
        return
      }
      if (event.event_type === 'hospital_selected' && typeof p.hospital_id === 'number') {
        void selectHospital(p.hospital_id)
        return
      }
      if (event.event_type === 'doctors_updated') {
        const doctors = Array.isArray(p.doctors) ? (p.doctors as SosDoctorMatch[]) : []
        setState((prev) => ({
          ...prev,
          doctors,
          selectedHospitalId:
            typeof p.hospital_id === 'number' ? p.hospital_id : prev.selectedHospitalId,
          status: 'hospital_selected',
        }))
        return
      }
      if (event.event_type === 'doctor_slots_updated') {
        const slots = Array.isArray(p.slots) ? (p.slots as DoctorSlot[]) : []
        setState((prev) => ({
          ...prev,
          selectedDoctorId:
            typeof p.doctor_id === 'number' ? p.doctor_id : prev.selectedDoctorId,
          doctorSlots: slots,
          status: 'hospital_selected',
        }))
        return
      }
      if (event.event_type === 'route_updated' && typeof p.hospital_id === 'number') {
        const hid = p.hospital_id
        void selectHospital(hid)
        const match = stateRef.current.hospitals.find((h) => h.hospital_id === hid)
        if (match) {
          void requestRouteToHospital(match)
        } else if (
          p.destination &&
          typeof (p.destination as { lat?: number; lon?: number }).lat === 'number' &&
          typeof (p.destination as { lat?: number; lon?: number }).lon === 'number'
        ) {
          const dest = p.destination as { lat: number; lon: number }
          void requestRouteToHospital({
            hospital_id: hid,
            hospital_name:
              typeof p.hospital_name === 'string' ? p.hospital_name : `Hospital #${hid}`,
            hospital_type: 'Multi-specialty',
            address: '',
            city: '',
            district: '',
            phone: '',
            latitude: dest.lat,
            longitude: dest.lon,
            emergency_available: true,
            operating_status: 'Operational',
            distance_km: null,
            estimated_travel_minutes: null,
            suitability_score: null,
            ranking_explanation: '',
            availability_state: 'unknown',
            icu_available_beds: null,
            general_available_beds: null,
            total_available_beds: null,
            beds: [],
            available_specialties: [],
            last_inventory_updated: null,
            data_source: 'synthetic_demo',
          })
        }
        return
      }
      if (event.event_type === 'start_navigation' && typeof p.hospital_id === 'number') {
        const hid = p.hospital_id
        void selectHospital(hid)
        onStartNavigationRef.current?.(hid)
        return
      }
      if (event.event_type === 'search_error') {
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: typeof p.message === 'string' ? p.message : 'Hospital search failed.',
        }))
      }
    },
    [requestRouteToHospital, selectHospital],
  )

  const refreshCurrent = useCallback(async () => {
    await searchHospitals()
    if (stateRef.current.selectedHospitalId !== null) {
      await selectHospital(stateRef.current.selectedHospitalId)
    }
  }, [searchHospitals, selectHospital])

  useEffect(() => {
    return () => {
      routeAbortRef.current?.abort()
    }
  }, [])

  return {
    state,
    searchHospitals,
    selectHospital,
    loadHospitalDoctors,
    loadDoctorSlots,
    requestRouteToHospital,
    clearRoute,
    applyDiscoveryEvent,
    refreshCurrent,
  }
}
